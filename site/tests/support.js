/* Support page checks. Run: node site/tests/support.js
   Serves the site over http under TWO different sub-paths (the old and the current repository name) to prove that
   every link is relative and works under whatever base path GitHub Pages uses. */
const { chromium } = require('playwright');
const http = require('http');
const path = require('path');
const fs = require('fs');

const ROOT = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml' };
const out = { pass: 0, fail: [] };
const ok = (c, m) => { if (c) out.pass++; else out.fail.push(m); };
const BASES = ['/walla-qr/', '/mahalli/'];
const cfg = fs.readFileSync(path.join(ROOT, 'config.js'), 'utf8');
const WA = (cfg.match(/ownerWhatsApp:\s*'(\d+)'/) || [])[1];
const MAIL = (cfg.match(/supportEmail:\s*'([^']+)'/) || [])[1];

(async () => {
  ok(!!WA && !!MAIL, 'config.js must define ownerWhatsApp and supportEmail');
  const srv = http.createServer((rq, rs) => {
    let p = decodeURIComponent(new URL(rq.url, 'http://x').pathname);
    const base = BASES.find(b => p.startsWith(b)); if (!base) { rs.writeHead(404); return rs.end(); }
    p = p.slice(base.length) || 'index.html';
    const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rs.writeHead(404); return rs.end(); }
    rs.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(rs);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const origin = `http://127.0.0.1:${srv.address().port}`;
  const browser = await chromium.launch();

  for (const base of BASES) for (const lang of ['ar', 'en']) {
    const tag = `[${base} ${lang}]`;
    const dir = lang === 'ar' ? 'rtl' : 'ltr';
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: lang === 'ar' ? 'ar-IQ' : 'en-US' });
    await ctx.addInitScript(l => localStorage.setItem('mahalli:lang', l), lang);   // explicit choice, no network detection
    const page = await ctx.newPage();
    page.on('pageerror', e => out.fail.push(`${tag} page error: ${e.message}`));
    const warn = []; page.on('console', m => { if (/\[i18n\] missing key/.test(m.text())) warn.push(m.text()); });

    /* 1. public page, no session at all */
    const res = await page.goto(origin + base + 'support.html');
    ok(res.status() === 200, `${tag} support.html status ${res.status()}`);
    await page.waitForSelector('a[data-wa][href]');
    const st = await page.evaluate(() => ({
      lang: document.documentElement.lang, dir: document.documentElement.dir, title: document.title,
      h1: document.querySelector('h1').textContent, h2: [...document.querySelectorAll('h2')].map(h => h.textContent),
      wa: document.querySelector('[data-wa]').getAttribute('href'), mail: document.querySelector('[data-mail]').getAttribute('href'),
      emptyT: [...document.querySelectorAll('[data-t]')].filter(n => !n.textContent.trim()).length,
      hscroll: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      hrefs: [...document.querySelectorAll('a')].map(a => a.getAttribute('href')),
    }));
    ok(st.lang === lang && st.dir === dir, `${tag} lang/dir is ${st.lang}/${st.dir}`);
    ok(st.h1 === (lang === 'ar' ? 'الدعم' : 'Support'), `${tag} h1 "${st.h1}"`);
    ok(st.h2.length === 3, `${tag} expected contact + customer + merchant sections, got ${st.h2.length}`);
    ok(st.title.includes(lang === 'ar' ? 'الدعم' : 'Support'), `${tag} title "${st.title}"`);
    ok(st.wa === `https://wa.me/${WA}`, `${tag} WhatsApp link ${st.wa}`);
    ok(st.mail === `mailto:${MAIL}`, `${tag} mail link ${st.mail}`);
    ok(st.emptyT === 0, `${tag} ${st.emptyT} empty translated nodes`);
    ok(!st.hscroll, `${tag} horizontal overflow`);
    ok(st.hrefs.every(h => !h.startsWith('/') && !/^https?:\/\/(?!wa\.me\/)/.test(h)), `${tag} non-relative link: ${st.hrefs.filter(h => h.startsWith('/'))}`);
    ok(warn.length === 0, `${tag} missing i18n keys: ${warn.join(' | ')}`);
    if (lang === 'en') ok(!/[؀-ۿ]/.test(await page.locator('article').innerText()), `${tag} Arabic text on the English page`);
    else ok(!/Wallet\s+cards|Contact us/.test(await page.locator('article').innerText()), `${tag} English text on the Arabic page`);

    /* 2. the page's own links stay inside the base path */
    await page.click('a.brand'); await page.waitForSelector('.hero');
    ok(page.url().startsWith(origin + base), `${tag} home link left the base path: ${page.url()}`);

    /* 3. More menu (demo account): exactly one Support item, in the existing list, opening support.html */
    await page.waitForSelector('#tryDemo'); await page.click('#tryDemo'); await page.waitForSelector('.kpis');
    await page.evaluate(() => { location.hash = '#/app/more'; }); await page.waitForSelector('#out');
    const more = await page.evaluate(() => ({
      links: [...document.querySelectorAll('#screen a.li[href="support.html"]')].length,
      sameList: (() => { const a = document.querySelector('#screen a.li[href="support.html"]'); return !!a && !!a.parentElement.querySelector('#out') && !!a.parentElement.querySelector('a[href="#/terms"]'); })(),
      tabs: document.querySelectorAll('#tabbar a').length,
      entries: [...document.querySelectorAll('#screen a.li, #screen button.li')].map(e => e.getAttribute('href') || e.id),
      label: document.querySelector('#screen a.li[href="support.html"] b')?.textContent,
    }));
    ok(more.links === 1, `${tag} Support entries in More: ${more.links}`);
    ok(more.sameList, `${tag} Support is not in the same list as Terms / Sign out`);
    ok(more.tabs === 5, `${tag} tab bar changed: ${more.tabs} items`);
    ok(more.label === (lang === 'ar' ? 'الدعم' : 'Support'), `${tag} More label "${more.label}"`);
    for (const need of ['#/privacy', '#/terms', 'out', 'qr']) ok(more.entries.includes(need), `${tag} existing More entry missing: ${need}`);
    await page.click('#screen a.li[href="support.html"]'); await page.waitForSelector('a[data-wa][href]');
    ok(page.url() === origin + base + 'support.html', `${tag} More opened ${page.url()}`);
    await ctx.close();
  }
  await browser.close(); srv.close();
  console.log(`support: ${out.pass} passed, ${out.fail.length} failed`);
  out.fail.forEach(f => console.log('FAIL ' + f));
  process.exit(out.fail.length ? 1 : 0);
})();
