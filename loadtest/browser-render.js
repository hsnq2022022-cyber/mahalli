/* Real-browser check: time until the landing page is rendered (hero visible), repeated N times with a cold cache.
   Run it once on an idle server and once while loadtest/static-load.js is holding 1000 virtual users.
   node loadtest/browser-render.js [url=http://127.0.0.1:8080/index.html] [n=15] [ar|en]                                 */
const { chromium } = require('playwright');
const url = process.argv[2] || 'http://127.0.0.1:8080/index.html', n = Number(process.argv[3] || 15), lang = process.argv[4] || 'ar';
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(url)) { console.error('local targets only'); process.exit(2); }
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.ceil(p / 100 * s.length) - 1)]; };
(async () => {
  const b = await chromium.launch(); const times = [], errs = [];
  for (let i = 0; i < n; i++) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.addInitScript(l => localStorage.setItem('mahalli:lang', l), lang);          // explicit choice: no country lookup in this measurement
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    const t0 = Date.now(); await p.goto(url, { waitUntil: 'commit' }); await p.waitForSelector('.hero', { timeout: 20000 }); times.push(Date.now() - t0);
    await ctx.close();
  }
  await b.close();
  console.log(`landing rendered (cold cache, ${lang}) n=${n}: p50 ${pct(times, 50)} ms, p95 ${pct(times, 95)} ms, max ${Math.max(...times)} ms, JS errors ${errs.length}`);
})();
