/* HTTP-level load test for the PUBLIC static site, with a gradual ramp to N concurrent virtual users.
   Each virtual user repeats a realistic first-time page view (HTML, then the assets a browser would fetch, 6 at a time),
   sometimes opens the privacy page, then "thinks" for a random time. It never executes JavaScript.
   Target MUST be a local/isolated server (refuses anything but 127.0.0.1 / localhost unless --allow-remote is given).

   node loadtest/static-load.js --url http://127.0.0.1:8080 --stages 100,250,500,750,1000 --stage-seconds 20 --hold-seconds 60 \
        [--think 1000-3000] [--server-pid 1234] [--abort-error-rate 0.2] [--out result.json]                                    */
const http = require('http'), fs = require('fs'), os = require('os');

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > -1 ? process.argv[i + 1] : d; };
const url = new URL(arg('url', 'http://127.0.0.1:8080'));
if (!/^(127\.0\.0\.1|localhost|\[::1\])$/.test(url.hostname) && !process.argv.includes('--allow-remote')) { console.error('refusing to load-test a non-local host'); process.exit(2); }
const stages = arg('stages', '100,250,500,750,1000').split(',').map(Number);
const stageSec = Number(arg('stage-seconds', 20)), holdSec = Number(arg('hold-seconds', 60));
const [thinkMin, thinkMax] = arg('think', '1000-3000').split('-').map(Number);
const serverPid = arg('server-pid'), abortRate = Number(arg('abort-error-rate', 0.2)), outFile = arg('out');

const agent = new http.Agent({ keepAlive: true, maxSockets: 6000, maxFreeSockets: 6000 });
const LANGS = ['i18n-ar.js', 'i18n-en.js'];
const ASSETS = lang => ['styles.css', 'security.js', lang, 'lang.js', 'demo-data.js', 'vendor/qrcode.js', 'vendor/supabase.js', 'config.js', 'app.js', 'manifest.webmanifest', 'icon-512.png'];

let stageIdx = 0, running = true, aborted = null;
const samples = [];                         // {stage, ms, ok, bytes, kind}
const pageViews = [];                       // {stage, ms}
const get = path => new Promise(resolve => {
  const t0 = process.hrtime.bigint();
  const req = http.request({ host: url.hostname, port: url.port, path, method: 'GET', agent, headers: { 'accept-encoding': 'gzip' }, timeout: 15000 }, res => {
    let bytes = 0; res.on('data', c => { bytes += c.length; });
    res.on('end', () => resolve({ ok: res.statusCode === 200, ms: Number(process.hrtime.bigint() - t0) / 1e6, bytes }));
  });
  req.on('timeout', () => req.destroy(new Error('timeout')));
  req.on('error', () => resolve({ ok: false, ms: Number(process.hrtime.bigint() - t0) / 1e6, bytes: 0 }));
  req.end();
});
const rec = (r, kind) => samples.push({ stage: stageIdx, ms: r.ms, ok: r.ok, bytes: r.bytes, kind });
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function virtualUser(id) {
  await sleep(Math.random() * 1000);
  while (running) {
    const t0 = process.hrtime.bigint();
    const lang = LANGS[Math.random() < 0.6 ? 0 : 1];
    rec(await get('/index.html'), 'html');
    const list = ASSETS(lang);
    for (let i = 0; i < list.length && running; i += 6) (await Promise.all(list.slice(i, i + 6).map(p => get('/' + p)))).forEach(r => rec(r, 'asset'));
    if (Math.random() < 0.15) { rec(await get('/privacy.html'), 'html'); rec(await get('/legal.js'), 'asset'); }
    pageViews.push({ stage: stageIdx, ms: Number(process.hrtime.bigint() - t0) / 1e6 });
    await sleep(thinkMin + Math.random() * (thinkMax - thinkMin));
  }
}

const pct = (arr, p) => { if (!arr.length) return NaN; const s = [...arr].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.ceil(p / 100 * s.length) - 1)]; };
// instantaneous CPU of the server process (percent of ONE core) from /proc deltas; ps would give an average over the process lifetime
const TICK = 100; let prevTicks = null, prevAt = 0;
const cpuOf = pid => {
  try {
    const f = fs.readFileSync(`/proc/${pid}/stat`, 'utf8').split(') ')[1].split(' '), ticks = Number(f[11]) + Number(f[12]), now = Date.now();
    const rss = Number(fs.readFileSync(`/proc/${pid}/statm`, 'utf8').split(' ')[1]) * 4;       // pages -> KB
    const cpu = prevTicks === null ? NaN : (ticks - prevTicks) / TICK / ((now - prevAt) / 1000) * 100;
    prevTicks = ticks; prevAt = now; return [cpu, rss];
  } catch (e) { return [NaN, NaN]; }
};
const resource = [];                        // per-second {stage, serverCpu, serverRssMB, clientCpu, load1}
let lastCpu = process.cpuUsage(), lastT = Date.now();
const sampler = setInterval(() => {
  const now = Date.now(), c = process.cpuUsage(lastCpu), dt = (now - lastT) * 1000; lastCpu = process.cpuUsage(); lastT = now;
  const [scpu, srss] = serverPid ? cpuOf(serverPid) : [NaN, NaN];
  resource.push({ stage: stageIdx, serverCpu: scpu, serverRssMB: srss / 1024, clientCpu: (c.user + c.system) / dt * 100, load1: os.loadavg()[0] });
}, 1000);

(async () => {
  console.log(`target ${url.origin} | stages ${stages.join(' → ')} VUs | ${stageSec}s per stage, then hold ${stages[stages.length - 1]} VUs for ${holdSec}s | think ${thinkMin}-${thinkMax} ms`);
  console.log(`machine: ${os.cpus().length} cores, ${(os.totalmem() / 1e9).toFixed(1)} GB RAM, node ${process.version}`);
  let started = 0;
  const t0 = Date.now();
  for (let s = 0; s < stages.length && running; s++) {
    stageIdx = s;
    for (; started < stages[s]; started++) virtualUser(started);
    await sleep(stageSec * 1000);
    const st = samples.filter(x => x.stage === s), errs = st.filter(x => !x.ok).length;
    if (st.length && errs / st.length > abortRate) { aborted = `stage ${s} (${stages[s]} VUs) error rate ${(errs / st.length * 100).toFixed(1)}%`; running = false; }
  }
  if (running) { stageIdx = stages.length; await sleep(holdSec * 1000); }   // hold stage at the final VU count
  running = false; clearInterval(sampler); await sleep(1500);
  const total = (Date.now() - t0) / 1000;

  const rows = [];
  for (let s = 0; s <= stages.length; s++) {
    const st = samples.filter(x => x.stage === s); if (!st.length) continue;
    const ok = st.filter(x => x.ok), lat = ok.map(x => x.ms), pv = pageViews.filter(x => x.stage === s).map(x => x.ms), res = resource.filter(x => x.stage === s);
    const secs = res.length || (s === stages.length ? holdSec : stageSec);
    rows.push({ stage: s === stages.length ? `hold ${stages[stages.length - 1]}` : String(stages[s]), vus: s === stages.length ? stages[stages.length - 1] : stages[s], requests: st.length, rps: +(st.length / secs).toFixed(0),
      errorPct: +((st.length - ok.length) / st.length * 100).toFixed(2), p50: +pct(lat, 50).toFixed(1), p95: +pct(lat, 95).toFixed(1), p99: +pct(lat, 99).toFixed(1), max: +lat.reduce((a, b) => (b > a ? b : a), 0).toFixed(0),
      pageP50: +pct(pv, 50).toFixed(0), pageP95: +pct(pv, 95).toFixed(0), pageP99: +pct(pv, 99).toFixed(0), mbps: +(ok.reduce((a, x) => a + x.bytes, 0) * 8 / 1e6 / secs).toFixed(0),
      serverCpuAvg: +(res.reduce((a, x) => a + (x.serverCpu || 0), 0) / (res.length || 1)).toFixed(0), serverCpuMax: +Math.max(0, ...res.map(x => x.serverCpu || 0)).toFixed(0),
      clientCpuAvg: +(res.reduce((a, x) => a + x.clientCpu, 0) / (res.length || 1)).toFixed(0), load1: +Math.max(0, ...res.map(x => x.load1)).toFixed(1) });
  }
  console.log('\nstage     VUs  requests   req/s  err%   p50ms  p95ms  p99ms  maxms | page p50/p95/p99 ms | Mbit/s | server CPU avg/max | client CPU | load1');
  for (const r of rows) console.log(`${r.stage.padEnd(9)} ${String(r.vus).padStart(4)} ${String(r.requests).padStart(9)} ${String(r.rps).padStart(7)} ${String(r.errorPct).padStart(5)} ${String(r.p50).padStart(7)} ${String(r.p95).padStart(6)} ${String(r.p99).padStart(6)} ${String(r.max).padStart(6)} | ${r.pageP50}/${r.pageP95}/${r.pageP99} | ${r.mbps} | ${r.serverCpuAvg}%/${r.serverCpuMax}% | ${r.clientCpuAvg}% | ${r.load1}`);
  const all = samples.filter(x => x.ok).map(x => x.ms);
  console.log(`\ntotal duration ${total.toFixed(0)} s, ${samples.length} requests, overall error rate ${((samples.length - all.length) / samples.length * 100).toFixed(3)}%, overall p50/p95/p99 = ${pct(all, 50).toFixed(1)}/${pct(all, 95).toFixed(1)}/${pct(all, 99).toFixed(1)} ms`);
  if (aborted) console.log('ABORTED EARLY: ' + aborted);
  if (outFile) fs.writeFileSync(outFile, JSON.stringify({ rows, aborted, total, machine: { cores: os.cpus().length, ramGB: +(os.totalmem() / 1e9).toFixed(1), node: process.version } }, null, 1));
  agent.destroy(); process.exit(0);
})();
