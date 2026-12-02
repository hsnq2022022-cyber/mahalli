/* MAHALLI language layer: exactly two languages (ar, en).
   - t(key, params)  translate; tl(key) lazy variant for module-level constants
   - first visit: country-level IP lookup (privacy-minimal) -> browser language -> English
   - an explicit choice (the selector) is stored and always wins afterwards */
'use strict';
const LANGS = ['ar', 'en'];
const LANG_KEY = 'mahalli:lang';          // set ONLY when the user picks a language
const AUTO_KEY = 'mahalli:lang:auto';     // cached automatic suggestion {lang, cc, at}  (country code only, never an IP)
const AUTO_TTL = 7 * 864e5;
const ARAB_COUNTRIES = new Set(['DZ','BH','KM','DJ','EG','IQ','JO','KW','LB','LY','MR','MA','OM','PS','QA','SA','SO','SD','SY','TN','AE','YE']);
const GEO_PROVIDERS = [   // country only; the response is read for its country code and discarded
  { url: 'https://api.country.is/', pick: j => j && j.country },
  { url: 'https://get.geojs.io/v1/ip/country.json', pick: j => { j = Array.isArray(j) ? j[0] : j; return j && (j.country || j.country_code); } },
];
const GEO_TIMEOUT = 1200;                 // per provider (ms)
let LANG = 'ar';
const MSG = () => window.MAHALLI_MSG || {};

function t(key, params) {
  const m = MSG(); let s = (m[LANG] && m[LANG][key]);
  if (s === undefined) { s = (m.en && m.en[key]); if (typeof console !== 'undefined') console.warn('[i18n] missing key for', LANG, key); }
  if (s === undefined) return key;
  return params ? s.replace(/\{(p\d+)\}/g, (_, k) => (params[k] === undefined || params[k] === null ? '' : params[k])) : s;
}
// for constants evaluated at load time: resolves on every use, so switching language updates them too
const tl = key => new Proxy({ key }, {
  get(o, p) {
    if (p === 'toString' || p === 'valueOf' || p === 'toJSON' || p === Symbol.toPrimitive) return () => t(o.key);
    const s = t(o.key), v = s[p]; return typeof v === 'function' ? v.bind(s) : v;
  },
});

const numberFormatters = {};
const numberFormatter = () => numberFormatters[LANG] || (numberFormatters[LANG] = new Intl.NumberFormat(LANG === 'ar' ? 'ar' : 'en'));
const regionNames = {};
function regionName(code) {
  try { const r = regionNames[LANG] || (regionNames[LANG] = new Intl.DisplayNames([LANG], { type: 'region' })); return r.of(code) || code; }
  catch (e) { return code; }
}

const browserLang = () => { const l = (navigator.languages && navigator.languages[0]) || navigator.language || ''; return /^ar\b/i.test(l) ? 'ar' : 'en'; };
const storedExplicit = () => { try { const v = localStorage.getItem(LANG_KEY); return LANGS.includes(v) ? v : null; } catch (e) { return null; } };
const storedAuto = () => { try { const j = JSON.parse(localStorage.getItem(AUTO_KEY) || 'null'); return j && LANGS.includes(j.lang) && Date.now() - j.at < AUTO_TTL ? j : null; } catch (e) { return null; } };

async function geoCountry() {
  for (const p of GEO_PROVIDERS) {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), GEO_TIMEOUT);
    try {
      const r = await fetch(p.url, { signal: ctl.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (!r.ok) continue;
      const cc = String(p.pick(await r.json()) || '').toUpperCase();
      if (/^[A-Z]{2}$/.test(cc)) return cc;
    } catch (e) { /* blocked, offline or too slow: try the next provider */ }
    finally { clearTimeout(timer); }
  }
  return null;
}

// Decides the language for this visit. Never overrides an explicit choice.
async function detectLang() {
  const explicit = storedExplicit(); if (explicit) return explicit;
  const cached = storedAuto(); if (cached) return cached.lang;
  const cc = await geoCountry();
  const lang = cc ? (ARAB_COUNTRIES.has(cc) ? 'ar' : 'en') : browserLang();
  try { localStorage.setItem(AUTO_KEY, JSON.stringify({ lang, cc: cc || null, at: Date.now() })); } catch (e) { /* storage unavailable */ }
  return lang;
}

function applyDocLang() {
  const h = document.documentElement; h.lang = LANG; h.dir = LANG === 'ar' ? 'rtl' : 'ltr';
  document.title = t('meta.title');
  const d = document.querySelector('meta[name=description]'); if (d) d.content = t('meta.desc');
  for (const [sel, key] of [['meta[property="og:title"]', 'meta.title'], ['meta[property="og:description"]', 'meta.desc']]) { const m = document.querySelector(sel); if (m) m.content = t(key); }
}
async function initLang() { LANG = await detectLang(); applyDocLang(); return LANG; }

// explicit user choice: persisted, applied immediately, then the app re-renders in place (no page reload)
function setLang(l) {
  if (!LANGS.includes(l) || l === LANG) return;
  try { localStorage.setItem(LANG_KEY, l); } catch (e) { /* storage unavailable: still switch for this visit */ }
  LANG = l; applyDocLang();
  if (typeof window.onLangChange === 'function') window.onLangChange(l);
}

const langSwitchHTML = () => `<div class="langsw" role="group" aria-label="${t('lang.label')}">${LANGS.map(l =>
  `<button type="button" data-lang="${l}" lang="${l}" class="${l === LANG ? 'on' : ''}" aria-pressed="${l === LANG}">${t('lang.' + l)}</button>`).join('')}</div>`;
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-lang]'); if (b) { e.preventDefault(); setLang(b.dataset.lang); } });
