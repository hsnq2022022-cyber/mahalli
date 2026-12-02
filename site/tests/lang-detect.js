/* Language detection / selector behaviour. The country lookup providers are mocked (no real network traffic).
   Run:  node site/tests/lang-detect.js                                                                  */
const { chromium } = require('playwright');
const path = require('path');

const URL = 'file://' + path.resolve(__dirname, '../index.html');
const P1 = 'https://api.country.is/**', P2 = 'https://get.geojs.io/**';
const CORS = { 'access-control-allow-origin': '*' };
const out = { pass: 0, fail: [] };
const ok = (c, m) => { if (c) out.pass++; else out.fail.push(m); };

async function scenario(browser, name, { locale = 'en-US', languages, p1, p2, pre, after }) {
  const ctx = await browser.newContext({ locale, viewport: { width: 390, height: 844 } });
  if (languages) await ctx.addInitScript(l => Object.defineProperty(navigator, 'languages', { get: () => l }), languages);
  if (pre) await ctx.addInitScript(pre);
  const hits = { p1: 0, p2: 0 };
  const handler = (key, spec) => async route => {
    hits[key]++;
    if (!spec) return route.abort();
    if (spec === 'hang') return;                                   // never answers
    return route.fulfill({ status: spec.status || 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(spec.body) });
  };
  await ctx.route(P1, handler('p1', p1)); await ctx.route(P2, handler('p2', p2));
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  const t0 = Date.now();
  await page.goto(URL); await page.waitForSelector('.hero', { timeout: 15000 });
  const ms = Date.now() - t0;
  const state = async () => page.evaluate(() => ({ lang: document.documentElement.lang, dir: document.documentElement.dir, h1: document.querySelector('.hero h2').textContent.slice(0, 20) }));
  const res = await after({ page, ctx, hits, state, ms, errs });
  await ctx.close(); return res;
}

const CC = (cc, extra = {}) => ({ body: { ip: '203.0.113.5', country: cc, ...extra } });

(async () => {
  const browser = await chromium.launch();

  // 1) country decides the first language, even against the browser language
  await scenario(browser, 'IQ + english browser', { locale: 'en-US', p1: CC('IQ'), after: async ({ state }) => { const s = await state(); ok(s.lang === 'ar' && s.dir === 'rtl', 'Iraq visitor with English browser should start Arabic: ' + JSON.stringify(s)); } });
  await scenario(browser, 'US + arabic browser', { locale: 'ar-IQ', languages: ['ar-IQ'], p1: CC('US'), after: async ({ state }) => { const s = await state(); ok(s.lang === 'en' && s.dir === 'ltr', 'US visitor should start English: ' + JSON.stringify(s)); } });

  // 2) every Arabic-speaking country -> ar, a sample of others -> en
  for (const cc of ['DZ','BH','KM','DJ','EG','IQ','JO','KW','LB','LY','MR','MA','OM','PS','QA','SA','SO','SD','SY','TN','AE','YE'])
    await scenario(browser, 'arab ' + cc, { p1: CC(cc), after: async ({ state }) => ok((await state()).lang === 'ar', `${cc} should be Arabic`) });
  for (const cc of ['IR','TR','PK','IL','US','GB','DE','FR','IN','CN'])
    await scenario(browser, 'other ' + cc, { p1: CC(cc), after: async ({ state }) => ok((await state()).lang === 'en', `${cc} should be English`) });

  // 3) first provider down -> second provider is used
  await scenario(browser, 'p1 down, p2 SA', { p1: null, p2: CC('SA'), after: async ({ state, hits }) => { ok((await state()).lang === 'ar' && hits.p2 >= 1, 'second provider should be used'); } });
  await scenario(browser, 'p2 array format', { p1: { status: 500, body: {} }, p2: { body: [{ country: 'KW', name: 'Kuwait' }] }, after: async ({ state }) => ok((await state()).lang === 'ar', 'geojs array response should be understood') });

  // 4) both providers unavailable -> browser language -> English
  await scenario(browser, 'both fail, ar browser', { locale: 'ar-SA', languages: ['ar-SA', 'en'], p1: null, p2: null, after: async ({ state }) => ok((await state()).lang === 'ar', 'fallback to Arabic browser language') });
  await scenario(browser, 'both fail, fr browser', { locale: 'fr-FR', languages: ['fr-FR'], p1: null, p2: null, after: async ({ state }) => ok((await state()).lang === 'en', 'fallback to English for a non-Arabic browser') });
  await scenario(browser, 'both fail, no languages', { locale: 'en-US', languages: [], p1: null, p2: null, after: async ({ state }) => ok((await state()).lang === 'en', 'default to English when nothing can be determined') });
  await scenario(browser, 'garbage answers', { p1: CC('XXXX'), p2: { body: { country: 123 } }, locale: 'ar-EG', languages: ['ar-EG'], after: async ({ state }) => ok((await state()).lang === 'ar', 'invalid country codes are ignored (browser fallback)') });

  // 5) slow providers never block the site for long
  await scenario(browser, 'both hang', { locale: 'ar-IQ', languages: ['ar-IQ'], p1: 'hang', p2: 'hang', after: async ({ state, ms }) => { ok(ms < 4500, `page must render within 4.5 s when providers hang (took ${ms} ms)`); ok((await state()).lang === 'ar', 'hang -> browser fallback'); } });

  // 6) an explicit choice always wins and is persisted; no lookups afterwards
  await scenario(browser, 'explicit en beats IQ, survives reload', { p1: CC('IQ'), after: async ({ page, hits, state }) => {
    ok((await state()).lang === 'ar', 'starts Arabic for IQ');
    await page.evaluate(() => { window.__marker = 'same-page'; });
    await page.click('.hero ~ * [data-lang=en], [data-lang=en]');
    await page.waitForTimeout(250);
    const s = await state(); ok(s.lang === 'en' && s.dir === 'ltr' && /customers|Your/.test(s.h1), 'switched to English immediately: ' + JSON.stringify(s));
    ok(await page.evaluate(() => window.__marker) === 'same-page', 'language switch must not reload the page');
    const before = hits.p1 + hits.p2;
    await page.reload(); await page.waitForSelector('.hero');
    ok((await state()).lang === 'en', 'explicit English survives reload although the country is Iraq');
    ok(hits.p1 + hits.p2 === before, 'no country lookup once the user has chosen a language');
    ok(await page.evaluate(() => localStorage.getItem('mahalli:lang')) === 'en', 'explicit choice stored');
  } });
  await scenario(browser, 'explicit ar beats US', { p1: CC('US'), pre: () => localStorage.setItem('mahalli:lang', 'ar'), after: async ({ state, hits }) => { ok((await state()).lang === 'ar', 'saved Arabic wins over a US lookup'); ok(hits.p1 + hits.p2 === 0, 'no lookup when a preference exists'); } });
  await scenario(browser, 'automatic result is not an explicit choice', { p1: CC('IQ'), after: async ({ page }) => { ok(await page.evaluate(() => localStorage.getItem('mahalli:lang')) === null, 'auto detection must not write the explicit key'); } });

  // 7) automatic result is cached (country code only), so the next visit does not call a provider again
  await scenario(browser, 'auto cache', { p1: CC('IQ'), after: async ({ page, hits, state }) => {
    const first = hits.p1 + hits.p2; ok(first === 1, 'one lookup on the very first visit, got ' + first);
    await page.reload(); await page.waitForSelector('.hero');
    ok(hits.p1 + hits.p2 === first, 'cached suggestion reused on the next visit');
    const stored = await page.evaluate(() => JSON.stringify(Object.fromEntries(Object.entries(localStorage))));
    ok(!/203\.0\.113\.5/.test(stored), 'the visitor IP address must never be stored');
    ok((await state()).lang === 'ar', 'cached language applied');
  } });

  // 8) switching language keeps the page and typed values
  await scenario(browser, 'switch keeps state', { p1: CC('IQ'), after: async ({ page }) => {
    await page.goto(URL + '#/auth'); await page.waitForSelector('#authForm');
    await page.fill('#a_email', 'me@example.com'); await page.fill('#a_biz', 'Milano');
    await page.click('.topbar [data-lang=en]'); await page.waitForTimeout(300);
    ok(await page.inputValue('#a_email') === 'me@example.com' && await page.inputValue('#a_biz') === 'Milano', 'typed values are preserved when the language changes');
    ok(await page.evaluate(() => location.hash) === '#/auth', 'still on the same page');
    ok(await page.evaluate(() => document.querySelector('#authT').textContent) === 'Create your account', 'screen text is English');
  } });

  await browser.close();
  console.log(`checks passed: ${out.pass}, failed: ${out.fail.length}`);
  out.fail.forEach(f => console.log('FAIL ' + f));
  process.exit(out.fail.length ? 1 : 0);
})();
