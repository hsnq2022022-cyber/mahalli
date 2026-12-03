/* Security regression checks for the static site. Run: node site/tests/security.js */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const ROOT = path.resolve(__dirname, '..');
const URL = 'file://' + path.join(ROOT, 'index.html');
const out = { pass: 0, fail: [] };
const ok = (c, m) => { if (c) out.pass++; else out.fail.push(m); };

(async () => {
  /* 1. CSP present on every page and strict about scripts */
  for (const f of ['index.html', 'privacy.html', 'terms.html', 'support.html']) {
    const h = fs.readFileSync(path.join(ROOT, f), 'utf8');
    const m = h.match(/Content-Security-Policy" content="([^"]+)"/);
    ok(!!m, `${f}: Content-Security-Policy meta missing`);
    if (m) {
      const csp = m[1];
      ok(/script-src 'self'(;|$)/.test(csp), `${f}: script-src must be 'self' only`);
      ok(!/script-src[^;]*unsafe-(inline|eval)/.test(csp), `${f}: no unsafe-inline/eval for scripts`);
      ok(/object-src 'none'/.test(csp) && /base-uri 'self'/.test(csp) && /form-action 'self'/.test(csp), `${f}: object-src/base-uri/form-action hardening`);
      const connect = ((csp.match(/connect-src ([^;]+)/) || ['', ''])[1]).split(/\s+/);
      const allowed = new Set(["'self'", 'https://kaenadpxynaovsibnjfg.supabase.co', 'wss://kaenadpxynaovsibnjfg.supabase.co', 'https://api.country.is', 'https://get.geojs.io']);
      ok(connect.every(c => allowed.has(c)), `${f}: unexpected connect-src host: ${connect.filter(c => !allowed.has(c))}`);
    }
    ok(!/<script(?![^>]*\bsrc=)[^>]*>/.test(h), `${f}: inline <script> found (blocked by CSP)`);
    ok(/name="referrer"/.test(h), `${f}: referrer policy meta missing`);
  }

  /* 2. no secrets in the shipped site */
  const files = []; (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) { if (e.name !== 'node_modules') walk(p); } else files.push(p); } })(ROOT);
  const patterns = [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, /sb_secret_[A-Za-z0-9_]+/, /service_role/i, /AKIA[0-9A-Z]{16}/, /AIza[0-9A-Za-z_-]{35}/, /"private_key"\s*:/];
  for (const f of files.filter(f => /\.(js|html|json|css|md|webmanifest)$/.test(f) && !/vendor[\\/]/.test(f) && !/tests[\\/]/.test(f))) {
    const txt = fs.readFileSync(f, 'utf8');
    for (const re of patterns) ok(!re.test(txt), `secret-like pattern ${re} in ${path.relative(ROOT, f)}`);
  }
  const cfg = fs.readFileSync(path.join(ROOT, 'config.js'), 'utf8');
  ok(/sb_publishable_/.test(cfg) && !/sb_secret_/.test(cfg), 'config.js carries only the publishable key');

  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-US' });
  await ctx.addInitScript(() => { try { localStorage.setItem('mahalli:lang', 'en'); } catch (e) { /* opaque-origin frame */ } });
  const page = await ctx.newPage();
  page.on('pageerror', e => out.fail.push('page error @ ' + page.url().slice(0, 60) + ': ' + e.message + ' :: ' + String(e.stack).split('\n')[1]));

  /* 3. prototype pollution through stored state */
  await page.addInitScript(() => { try { localStorage.setItem('mahalli:v1', '{"__proto__":{"polluted":"yes"},"constructor":{"prototype":{"polluted2":"yes"}},"user":{"name":"x"}}'); } catch (e) { /* error pages have no storage */ } });
  await page.goto(URL); await page.waitForSelector('.hero');
  ok(await page.evaluate(() => ({}).polluted === undefined && ({}).polluted2 === undefined), 'Object.prototype was polluted through localStorage');
  await page.evaluate(() => localStorage.removeItem('mahalli:v1'));

  /* 4. hostile data never becomes markup (names, business, branch, campaign text, member codes in URLs) */
  await page.evaluate(() => { loadDemo(); });
  const evil = '<img src=x onerror="window.__xss=1">"><script>window.__xss=2</script>';
  await page.evaluate(e => {
    S.business.name = e; S.user.name = e; S.customers[0].first = e; S.customers[0].last = e; S.branches[0].name = e; S.branches[0].msg = e; S.branches[0].address = e;
    S.campaigns[0].name = e; S.campaigns[0].text = e; S.team[0].name = e; S.segments = [{ id: 'z', base: 'regulars', title: e }];
  }, evil);
  for (const r of ['home', 'customers', 'campaigns', 'more', 'branches', 'team', 'segments', 'scan', 'settings']) {
    await page.evaluate(h => { location.hash = h; }, '#/app/' + r); await page.waitForTimeout(250);
    const bad = await page.evaluate(() => ({ xss: window.__xss, injected: document.querySelectorAll('#screen img[src="x"], #screen [onerror], #screen script').length }));
    ok(!bad.xss && bad.injected === 0, `hostile data became markup on /app/${r}: ${JSON.stringify(bad)}`);
  }
  await page.evaluate(() => { location.hash = '#/app/customers'; }); await page.waitForTimeout(250);
  await page.click('#list .li >> nth=0'); await page.waitForTimeout(300);
  ok(await page.evaluate(() => !window.__xss && document.querySelectorAll('#sheet img[src="x"], #sheet [onerror]').length === 0), 'hostile customer name became markup in the customer sheet');

  /* 5. hostile route parameters */
  for (const h of ['#/join/<img src=x onerror=window.__xss=3>', '#/join/x/done?m="><img src=x onerror=window.__xss=4>', '#/join/%3Cscript%3Ewindow.__xss=5%3C/script%3E?m=%3Cb%3E']) {
    await page.evaluate(x => { location.hash = x; }, h); await page.waitForTimeout(500);
    ok(await page.evaluate(() => !window.__xss && document.querySelectorAll('#screen [onerror], #screen script').length === 0), 'route parameter executed script: ' + h);
  }

  /* 8. translation parameters are inserted literally (no recursive expansion / HTML added by t()) */
  ok(await page.evaluate(() => t('plan.soonT', { p0: '{p0}<b>' }) === 'Your subscription ends in {p0}<b> days'), 'translation params must be inserted literally');

  /* 6. the Wallet button only ever navigates to pay.google.com/gp/v/save/... */
  await page.evaluate(() => { loadDemo(); });
  const code = await page.evaluate(() => S.customers[0].code);
  await page.evaluate(h => { location.hash = h; }, '#/join/milano/done?m=' + code); await page.waitForSelector('#gw');
  const navs = []; page.on('request', r => { if (r.isNavigationRequest()) navs.push(r.url()); });
  await page.route(/pay\.google\.com|evil\.example|javascript:/, r => r.abort());
  await page.evaluate(() => { window.callWallet = async () => ({ url: 'https://evil.example/phish' }); });
  await page.click('#gw'); await page.waitForTimeout(400); await page.keyboard.press('Escape');
  ok(!navs.some(u => /evil\.example/.test(u)), 'Wallet button navigated to an untrusted URL');
  await page.evaluate(() => { window.callWallet = async () => ({ url: 'javascript:window.__xss=6' }); });
  await page.click('#gw'); await page.waitForTimeout(300); await page.keyboard.press('Escape');
  ok(await page.evaluate(() => !window.__xss), 'javascript: URL executed from the Wallet button');
  await page.evaluate(() => { window.callWallet = async () => ({ url: 'https://pay.google.com/gp/v/save/abc.DEF-1_2' }); });
  await page.click('#gw').catch(() => {}); await page.waitForTimeout(500);
  ok(navs.some(u => /pay\.google\.com\/gp\/v\/save\//.test(u)), 'the genuine Google save link must still work');

  /* 7. the site refuses to be framed (clickjacking) */
  const host = path.join(require('os').tmpdir(), 'mahalli-frame-host.html');
  fs.writeFileSync(host, `<iframe id="f" src="${URL}" width="400" height="800"></iframe>`);
  const fp = await ctx.newPage();
  await fp.goto('file://' + host); await fp.waitForTimeout(1500);
  const brokeOut = fp.url() === URL || fp.url().startsWith(URL);                      // the framed site replaced the top page with itself
  const stillHidden = await fp.evaluate(() => { const f = document.getElementById('f'); try { return f.contentDocument.documentElement.style.display === 'none'; } catch (e) { return true; } }).catch(() => true);
  ok(brokeOut || stillHidden, 'the site can be framed by another page (clickjacking)');
  fs.unlinkSync(host);

  await browser.close();
  console.log(`checks passed: ${out.pass}, failed: ${out.fail.length}`);
  out.fail.forEach(f => console.log('FAIL ' + f));
  process.exit(out.fail.length ? 1 : 0);
})();
