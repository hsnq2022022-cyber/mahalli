/* Bilingual end-to-end check (demo account, no network needed).
   Run:  node site/tests/i18n-e2e.js           (needs the `playwright` package and its Chromium)
   Env:  SHOTS=/some/dir   save a screenshot of every screen in both languages
         VIEWPORT=390x844  (default mobile)  or  1100x900 for desktop                              */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const URL = 'file://' + path.resolve(__dirname, '../index.html');
const SHOTS = process.env.SHOTS;
const [VW, VH] = (process.env.VIEWPORT || '390x844').split('x').map(Number);
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

const AR_LETTERS = /[ء-غف-ي]/;
const NATIVE_LANG_NAMES = /العربية|عربي/g;                       // a language is always written in its own script
// Latin words that are legitimately part of an Arabic screen (brands, codes, technical identifiers)
const LATIN_OK = new Set(['MAHALLI', 'MAHLI', 'milano' /* demo shop code */, 'Google', 'Wallet', 'QR', 'WhatsApp', 'Chrome', 'JPG', 'PNG', 'English', 'RRGGBB', 'Add', 'to', 'M', 'IQD', 'SAR', 'AED',
  'KWD', 'QAR', 'BHD', 'OMR', 'JOD', 'LBP', 'SYP', 'ILS', 'EGP', 'LYD', 'TND', 'DZD', 'MAD', 'SDG', 'YER', 'TRY', 'GBP', 'USD', 'CAD', 'EUR', 'SEK', 'NOK', 'DKK',
  'CHF', 'AUD', 'NZD', 'MYR', 'you', 'example', 'com', 'goo', 'gl', 'maps', 'google', 'https', 'Asia', 'Europe', 'Africa', 'America', 'Australia', 'Pacific',
  'Baghdad', 'Riyadh', 'Dubai', 'Kuwait', 'Qatar', 'Bahrain', 'Muscat', 'Amman', 'Beirut', 'Damascus', 'Hebron', 'Cairo', 'Tripoli', 'Tunis', 'Algiers',
  'Casablanca', 'Khartoum', 'Aden', 'Istanbul', 'London', 'New', 'York', 'Toronto', 'Berlin', 'Paris', 'Amsterdam', 'Brussels', 'Stockholm', 'Oslo',
  'Copenhagen', 'hsnq', 'gmail', 'api', 'country', 'is', 'get', 'geojs', 'io', 'Vienna', 'Zurich', 'Rome', 'Madrid', 'Sydney', 'Auckland', 'Kuala', 'Lumpur', 'demo', 'mahalli', 'app']);

const results = { pass: 0, fail: [] };
const ok = (cond, msg) => { if (cond) results.pass++; else results.fail.push(msg); return cond; };

async function visibleText(page) {
  return page.evaluate(() => {
    const root = document.querySelector('#device');
    const parts = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement; if (!el || el.closest('script,style,[hidden]')) continue;
      const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      parts.push(n.nodeValue);
    }
    root.querySelectorAll('[placeholder],[aria-label],[title],[alt]').forEach(e => ['placeholder', 'aria-label', 'title', 'alt'].forEach(a => { const v = e.getAttribute(a); if (v) parts.push(v); }));
    root.querySelectorAll('select option').forEach(o => parts.push(o.textContent));
    return parts.join('\n');
  });
}

async function overflowReport(page) {
  return page.evaluate(() => {
    const dev = document.querySelector('#device').getBoundingClientRect();
    const bad = [];
    document.querySelectorAll('#device *').forEach(el => {
      if (el.closest('.chips,.palettes,.tabbar,.toast,.scanner,.sheet-backdrop,svg,.phone-mock,.stage')) return;
      const r = el.getBoundingClientRect(); if (!r.width || !r.height) return;
      const cs = getComputedStyle(el); if (cs.position === 'fixed') return;
      if (r.left < dev.left - 1 || r.right > dev.right + 1) bad.push((el.className || el.tagName).toString().slice(0, 40) + ' ' + Math.round(r.left - dev.left) + '..' + Math.round(r.right - dev.left));
    });
    const scr = document.querySelector('#screen');
    return { hscroll: scr.scrollWidth > scr.clientWidth + 1, bad: [...new Set(bad)].slice(0, 6) };
  });
}

async function run(lang) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, locale: lang === 'ar' ? 'ar-IQ' : 'en-US' });
  await ctx.addInitScript(l => localStorage.setItem('mahalli:lang', l), lang);
  // Hermetic: nothing may reach the real Supabase project (a slow answer made 'unknown-program' time out in CI,
  // and every run was sending real requests to production). An unknown shop -> public_program returns null.
  await ctx.route(/^https:\/\/[a-z0-9]+\.supabase\.co\//, r => {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS' };
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    const wallet = r.request().url().includes('/functions/v1/wallet');
    return r.fulfill({ status: wallet ? 404 : 200, contentType: 'application/json', headers: cors, body: wallet ? '{"error":"not_found"}' : 'null' });
  });
  const page = await ctx.newPage();
  const warnings = [];
  page.on('pageerror', e => results.fail.push(`[${lang}] page error: ${e.message}`));
  page.on('console', m => { const x = m.text(); if (/\[i18n\] missing key/.test(x)) warnings.push(x); });

  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  const latinSeen = new Map();
  const check = async (name) => {
    await page.waitForTimeout(350);
    const text = await visibleText(page);
    const html = await page.evaluate(() => [document.documentElement.lang, document.documentElement.dir]);
    ok(html[0] === lang && html[1] === dir, `[${lang}] ${name}: html lang/dir is ${html}`);
    if (lang === 'en') {
      const rest = text.replace(NATIVE_LANG_NAMES, '');
      const m = rest.match(new RegExp('.{0,30}' + AR_LETTERS.source + '+.{0,20}', 'u'));
      ok(!m, `[en] ${name}: Arabic text on an English screen -> "${m && m[0].replace(/\n/g, ' ')}"`);
    } else {
      for (const w of text.match(/[A-Za-z]{2,}/g) || []) if (!LATIN_OK.has(w) && !/^[A-Z]{2,}$/.test(w)) latinSeen.set(w, (latinSeen.get(w) || new Set()).add(name));   // ALL-CAPS tokens are member codes / input masks
    }
    const o = await overflowReport(page);
    ok(!o.hscroll && o.bad.length === 0, `[${lang}] ${name}: horizontal overflow ${JSON.stringify(o)}`);
    if (SHOTS) await page.locator('#device').screenshot({ path: path.join(SHOTS, `${lang}-${name.replace(/[^\w]+/g, '_')}.png`) });
  };
  const go = async (hash) => { await page.evaluate(h => { location.hash = h; }, hash); await page.waitForTimeout(250); };
  const step = async (name, fn) => { try { await fn(); await check(name); } catch (e) { results.fail.push(`[${lang}] ${name}: ${e.message.split('\n')[0]}`); } };
  const closeSheet = async () => { await page.keyboard.press('Escape'); await page.waitForTimeout(150); };

  await page.goto(URL); await page.waitForSelector('.hero');
  await step('landing', async () => {});
  await step('landing-points', async () => { await page.click('[data-seg=demoMode] button >> nth=1'); });
  await step('auth-signup', async () => { await go('#/auth'); await page.waitForSelector('#authForm'); });
  await step('auth-signin', async () => { await page.click('[data-seg=authMode] button >> nth=1'); });
  await step('privacy', async () => { await go('#/privacy'); });
  await step('terms', async () => { await go('#/terms'); });
  await step('demo-home', async () => { await go('#/'); await page.waitForSelector('#tryDemo'); await page.click('#tryDemo'); await page.waitForSelector('.kpis'); });
  await step('join-qr-sheet', async () => { await page.click('#shareJoin'); await page.waitForSelector('.sheet'); });
  await closeSheet();
  for (const n of [1, 2, 3]) await step('onboard-' + n, async () => { await go('#/onboard/' + n); });
  await step('customers', async () => { await go('#/app/customers'); await page.waitForSelector('#list .li'); });
  await step('customers-search-empty', async () => { await page.fill('#q', 'zzzz'); });
  await page.fill('#q', '');
  await step('add-customer-sheet', async () => { await page.click('#addBtn'); await page.waitForSelector('#cf'); });
  await step('add-customer-invalid-toast', async () => { await page.fill('[name=first]', 'A'); await page.fill('[name=phone]', '12'); await page.click('#save'); });
  await closeSheet();
  await step('customer-sheet', async () => { await page.click('#list .li >> nth=0'); await page.waitForSelector('.sheet');
    // only "Send card" and "Serve customer" remain; both fit on one row with nothing clipped at this width
    const f = await page.evaluate(() => { const ft = document.querySelector('.sheet .sheet-f'); const bs = [...ft.querySelectorAll('.btn')];
      return { ids: bs.map(b => b.id).join(','), row: ft.scrollWidth <= ft.clientWidth + 1, clipped: bs.filter(b => b.scrollWidth > b.clientWidth + 1).map(b => b.id),
        oneLine: new Set(bs.map(b => Math.round(b.getBoundingClientRect().top))).size === 1 }; });
    ok(f.ids === 'stamp,send' && f.row && f.clipped.length === 0 && f.oneLine, `[${lang}] customer-sheet actions ${JSON.stringify(f)}`); });
  await step('serve-customer-sheet', async () => { await page.click('#stamp'); await page.waitForSelector('#go'); });
  await step('serve-customer-confirm', async () => { await page.click('#go'); });
  await closeSheet();
  await step('scan', async () => { await go('#/app/scan'); });
  await step('scan-not-found', async () => { await page.fill('#code', 'M-NOPE'); await page.click('#find'); });
  await step('campaigns', async () => { await go('#/app/campaigns'); await page.waitForSelector('#sendC'); });
  await step('campaign-picker', async () => { await page.selectOption('#aud', 'custom'); await page.waitForSelector('#pl'); });
  await closeSheet();
  await step('campaign-sent', async () => { await page.selectOption('#aud', 'all'); await page.fill('#ctext', lang === 'ar' ? 'مرحبا' : 'Hello'); await page.click('#sendC'); });
  await step('segments', async () => { await go('#/app/segments'); await page.click('[data-t] >> nth=0'); });
  await step('more', async () => { await go('#/app/more'); });
  await step('signout-sheet', async () => { await page.click('#out'); await page.waitForSelector('#yes'); });
  await closeSheet();
  await step('program', async () => { await go('#/app/program'); });
  await step('program-points', async () => { await page.evaluate(() => { S.program.status = 'draft'; render(); }); await page.click('[data-seg=ptype] button >> nth=1'); });
  await step('designer-shape', async () => { await go('#/app/designer'); });
  for (const [i, n] of [[1, 'colors'], [2, 'icon'], [3, 'brand']]) await step('designer-' + n, async () => { await page.click(`[data-seg=tab] button >> nth=${i}`); });
  await step('branches', async () => { await go('#/app/branches'); await page.waitForSelector('#list'); });
  await step('branch-sheet', async () => { await page.click('#add'); await page.waitForSelector('#bf'); });
  await closeSheet();
  await step('team', async () => { await go('#/app/team'); });
  await step('team-sheet', async () => { await page.click('#add'); await page.waitForSelector('#tf'); });
  await step('reports', async () => { await go('#/app/reports'); await page.click('[data-seg=rdays] [data-v="7"]'); await page.click('[data-seg=rdays] [data-v="90"]'); });
  await closeSheet();
  await step('settings', async () => { await go('#/app/settings'); });
  await step('subscription', async () => { await go('#/app/subscription'); });
  await step('join-page', async () => { await go('#/join/milano?new=1'); await page.waitForSelector('#jf'); });
  await step('join-login-tab', async () => { await page.click('[data-seg=jmode] button >> nth=1'); });
  await step('join-card', async () => {
    const code = await page.evaluate(() => S.customers[0].code);
    await go('#/join/milano/done?m=' + code); await page.waitForSelector('#gw');
  });
  await step('wallet-sheet', async () => { await page.click('#gw'); await page.waitForSelector('.sheet'); });
  await closeSheet();
  await step('unknown-program', async () => { await go('#/join/does-not-exist'); await page.waitForSelector('.empty'); });

  // the demo content must follow the language and describe the same entities
  const demo = await page.evaluate(() => ({ biz: S.business.name, cust: S.customers[0].first + ' ' + S.customers[0].last }));
  ok(lang === 'ar' ? demo.biz === 'قهوة ميلانو' : demo.biz === 'Milano Coffee', `[${lang}] demo business name is "${demo.biz}"`);

  ok(warnings.length === 0, `[${lang}] missing translation keys: ${warnings.slice(0, 5).join(' | ')}`);
  if (lang === 'ar' && latinSeen.size) results.fail.push('[ar] Latin words on Arabic screens (review): ' + [...latinSeen].map(([w, s]) => `${w}@${[...s][0]}`).join(', '));
  await browser.close();
}

(async () => {
  for (const lang of ['ar', 'en']) await run(lang);
  console.log(`checks passed: ${results.pass}, failed: ${results.fail.length}`);
  results.fail.forEach(f => console.log('FAIL ' + f));
  process.exit(results.fail.length ? 1 : 0);
})();
