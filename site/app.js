/* ============================================================
   محلي — MAHLI · Merchant web app + customer join page
   Single-file SPA, hash routing, localStorage persistence.
   NOTE: data is stored locally in the browser until the
   Supabase backend is connected.
   ============================================================ */
'use strict';

/* ---------- config ---------- */
const CONFIG = {
  appName: tl('CONFIG.1'),
  supportEmail: (window.MAHALLI_CONFIG&&window.MAHALLI_CONFIG.supportEmail)||'support@your-domain.com',   // set in config.js
  ownerWhatsApp: (window.MAHALLI_CONFIG&&window.MAHALLI_CONFIG.ownerWhatsApp)||'964783759775',   // the platform owner's WhatsApp (trial requests and renewals, paid outside the app)
  scheduledCampaigns: true,   // needs pg_cron + the vault secret from supabase/scheduled-campaigns-setup.sql (done in production)
};

/* ---------- icons ---------- */
const ICONS = {
  home:'<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  users:'<circle cx="9" cy="8" r="3.6"/><path d="M2.5 20.5c0-3.6 2.9-6.5 6.5-6.5s6.5 2.9 6.5 6.5"/><path d="M15.5 4.4a3.6 3.6 0 0 1 0 7.2M21.5 20.5c0-2.9-1.8-5.4-4.4-6.2"/>',
  scan:'<path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16"/><path d="M4 12h16"/>',
  megaphone:'<path d="M3 10.5v3a1 1 0 0 0 1 1h2.5L13 19V5L6.5 9.5H4a1 1 0 0 0-1 1z"/><path d="M16.5 8.5a4.5 4.5 0 0 1 0 7M19 6a8 8 0 0 1 0 12"/>',
  grid:'<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  x:'<path d="M18 6 6 18M6 6l12 12"/>',
  back:'<path d="m9 6 6 6-6 6"/>',
  chev:'<path d="m15 6-6 6 6 6"/>',
  check:'<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  store:'<path d="M3.5 9 5 4h14l1.5 5M4 9v11h16V9M3.5 9h17M9.5 20v-5.5h5V20"/>',
  pin:'<path d="M12 21s-7-6.1-7-11a7 7 0 0 1 14 0c0 4.9-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  palette:'<path d="M12 3a9 9 0 1 0 0 18c1.2 0 1.8-.8 1.8-1.7 0-1.2-1-1.6-1-2.6 0-1 .8-1.7 1.8-1.7H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10.5" cy="7" r="1.2"/><circle cx="15" cy="7.5" r="1.2"/>',
  gift:'<rect x="3" y="8" width="18" height="4.5" rx="1"/><path d="M5 12.5V21h14v-8.5M12 8v13M12 8c-1-3-3.5-4.5-5-3.3C5.6 5.9 8 8 12 8zm0 0c1-3 3.5-4.5 5-3.3C18.4 5.9 16 8 12 8z"/>',
  sliders:'<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
  wallet:'<rect x="3" y="6" width="18" height="14" rx="3"/><path d="M3 10h18M16 15h2"/>',
  bell:'<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
  send:'<path d="M21 3 3 10.5l7 2.5 2.5 7z"/><path d="m10 13 4.5-4.5"/>',
  chart:'<path d="M4 20V11M10 20V4M16 20v-6M21 20H3"/>',
  logout:'<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10"/>',
  share:'<circle cx="18" cy="5.5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="18.5" r="2.5"/><path d="m8.2 10.8 7.6-4.1M8.2 13.2l7.6 4.1"/>',
  copy:'<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/>',
  qr:'<rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1.2"/><rect x="14" y="3.5" width="6.5" height="6.5" rx="1.2"/><rect x="3.5" y="14" width="6.5" height="6.5" rx="1.2"/><path d="M14 14h3v3h-3zM20.5 14v.01M14 20.5h.01M17 20.5h3.5V17"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
  globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/>',
  coin:'<circle cx="12" cy="12" r="9"/><path d="M14.6 9.4c-.5-.9-1.5-1.4-2.6-1.4-1.4 0-2.5.8-2.5 2s1.1 1.6 2.5 2 2.5.8 2.5 2-1.1 2-2.5 2c-1.1 0-2.1-.5-2.6-1.4M12 6.5V8M12 16v1.5"/>',
  shield:'<path d="M12 3 4.5 6v6c0 4.4 3.2 8.2 7.5 9 4.3-.8 7.5-4.6 7.5-9V6z"/><path d="m9 12 2 2 4-4"/>',
  edit:'<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  trash:'<path d="M4 7h16M9 7V4.5h6V7M6 7l1 13h10l1-13"/>',
  sparkle:'<path d="M12 3c.6 4.2 2.8 6.4 7 7-4.2.6-6.4 2.8-7 7-.6-4.2-2.8-6.4-7-7 4.2-.6 6.4-2.8 7-7z"/>',
  userplus:'<circle cx="9" cy="8" r="3.6"/><path d="M2.5 20.5c0-3.6 2.9-6.5 6.5-6.5s6.5 2.9 6.5 6.5M19 8v6M16 11h6"/>',
  phone:'<path d="M5 3.5h3.5l1.5 4.5-2.2 1.4a11 11 0 0 0 6.8 6.8L16 14l4.5 1.5V19a1.5 1.5 0 0 1-1.6 1.5C10.8 20 4 13.2 3.5 5.1A1.5 1.5 0 0 1 5 3.5z"/>',
  link:'<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/>',
  camera:'<path d="M4 8h3l2-2.5h6L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  doc:'<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
  eye:'<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  undo:'<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  redo:'<path d="m15 14 5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>',
  search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/>',
  team:'<circle cx="12" cy="8" r="3.5"/><path d="M5 20.5c0-3.9 3.1-7 7-7s7 3.1 7 7"/><path d="M4.5 10.5a2.5 2.5 0 1 1 1.5-4.6M19.5 10.5a2.5 2.5 0 1 0-1.5-4.6"/>',
};
const icon = (n, cls='') => `<svg class="${cls}${(n==='back'||n==='chev')?' rtl-flip':''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]||''}</svg>`;

/* ---------- reference data ---------- */
const BUSINESS_TYPES = [
  {id:'cafe',label:tl('BUSINESS_TYPES.1'),e:'☕'},{id:'restaurant',label:tl('BUSINESS_TYPES.2'),e:'🍽️'},{id:'bakery',label:tl('BUSINESS_TYPES.3'),e:'🥐'},
  {id:'beauty',label:tl('BUSINESS_TYPES.4'),e:'🌸'},{id:'barber',label:tl('BUSINESS_TYPES.5'),e:'✂️'},{id:'spa',label:tl('BUSINESS_TYPES.6'),e:'✨'},
  {id:'gym',label:tl('BUSINESS_TYPES.7'),e:'dumbbell'},{id:'store',label:tl('BUSINESS_TYPES.8'),e:'🛍️'},{id:'clinic',label:tl('BUSINESS_TYPES.9'),e:'🩺'},
  {id:'carwash',label:tl('BUSINESS_TYPES.10'),e:'🚗'},{id:'services',label:tl('BUSINESS_TYPES.11'),e:'🔧'},{id:'other',label:tl('BUSINESS_TYPES.12'),e:'⭐'},
];
// card icons are emoji, except tokens drawn as inline SVG (old gym cards stored the weight-lifter emoji)
const ICON_TOKENS={dumbbell:'<svg class="ico-e" viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true"><rect x="1" y="9" width="2.6" height="6" rx="1"/><rect x="4.2" y="6.2" width="3.2" height="11.6" rx="1.3"/><rect x="7" y="10.7" width="10" height="2.6" rx="1.1"/><rect x="16.6" y="6.2" width="3.2" height="11.6" rx="1.3"/><rect x="20.4" y="9" width="2.6" height="6" rx="1"/></svg>'};
const emojiHTML=e=>{ const k=(e==='🏋️'||e==='🏋')?'dumbbell':e; return ICON_TOKENS[k]||esc(k||'⭐'); };
const EMOJIS = ['☕','🧋','🍔','🍕','🌯','🍰','🥐','🍩','🍦','🌸','✂️','💈','💅','✨','dumbbell','🛍️','🩺','🚗','🔧','⭐','💎','🎁','❤️','🌿'];
const COUNTRIES = [
  ['IQ','+964','IQD','Asia/Baghdad'],['SA','+966','SAR','Asia/Riyadh'],['AE','+971','AED','Asia/Dubai'],
  ['KW','+965','KWD','Asia/Kuwait'],['QA','+974','QAR','Asia/Qatar'],['BH','+973','BHD','Asia/Bahrain'],
  ['OM','+968','OMR','Asia/Muscat'],['JO','+962','JOD','Asia/Amman'],['LB','+961','LBP','Asia/Beirut'],
  ['SY','+963','SYP','Asia/Damascus'],['PS','+970','ILS','Asia/Hebron'],['EG','+20','EGP','Africa/Cairo'],
  ['LY','+218','LYD','Africa/Tripoli'],['TN','+216','TND','Africa/Tunis'],['DZ','+213','DZD','Africa/Algiers'],
  ['MA','+212','MAD','Africa/Casablanca'],['SD','+249','SDG','Africa/Khartoum'],['YE','+967','YER','Asia/Aden'],
  ['TR','+90','TRY','Europe/Istanbul'],['GB','+44','GBP','Europe/London'],['US','+1','USD','America/New_York'],
  ['CA','+1','CAD','America/Toronto'],['DE','+49','EUR','Europe/Berlin'],['FR','+33','EUR','Europe/Paris'],
  ['NL','+31','EUR','Europe/Amsterdam'],['BE','+32','EUR','Europe/Brussels'],['SE','+46','SEK','Europe/Stockholm'],
  ['NO','+47','NOK','Europe/Oslo'],['DK','+45','DKK','Europe/Copenhagen'],['AT','+43','EUR','Europe/Vienna'],
  ['CH','+41','CHF','Europe/Zurich'],['IT','+39','EUR','Europe/Rome'],['ES','+34','EUR','Europe/Madrid'],
  ['AU','+61','AUD','Australia/Sydney'],['NZ','+64','NZD','Pacific/Auckland'],['MY','+60','MYR','Asia/Kuala_Lumpur'],
].map(([code,dial,cur,tz])=>({code,dial,cur,tz,get name(){ return regionName(code); },flag:String.fromCodePoint(...[...code].map(c=>127397+c.charCodeAt()))}));
const country = c => COUNTRIES.find(x=>x.code===c) || COUNTRIES[0];
const CURRENCIES = [...new Set(COUNTRIES.map(c=>c.cur))];
const TIMEZONES = [...new Set(COUNTRIES.map(c=>c.tz))];
const PALETTES = [
  {bg:'#0F52BA',fg:'#EEF5FB',accent:'#A6C5D7'},{bg:'#6B3F26',fg:'#FFF6EC',accent:'#F2C894'},
  {bg:'#F3EEE6',fg:'#2B2118',accent:'#C98B4F'},{bg:'#111827',fg:'#F9FAFB',accent:'#F5C451'},
  {bg:'#0E5E4E',fg:'#ECFDF5',accent:'#7EE2B8'},{bg:'#7A2E5C',fg:'#FDF2F8',accent:'#F6A8D0'},
  {bg:'#1E1B4B',fg:'#EEF2FF',accent:'#A5B4FC'},{bg:'#B4532A',fg:'#FFF7ED',accent:'#FFD8A8'},
];
const SHAPES = [
  {id:'stamps',label:tl('SHAPES.1')},{id:'balance',label:tl('SHAPES.2')},
  {id:'progress',label:tl('SHAPES.3')},{id:'number',label:tl('SHAPES.4')},
];
const SEGMENT_TEMPLATES = [
  {id:'regulars',title:tl('SEGMENT_TEMPLATES.1'),desc:tl('SEGMENT_TEMPLATES.2'),test:c=>visitsWithin(c,30)>=3},
  {id:'recent',title:tl('SEGMENT_TEMPLATES.3'),desc:tl('SEGMENT_TEMPLATES.4'),test:c=>daysSince(c.lastVisit)<=30},
  {id:'near',title:tl('SEGMENT_TEMPLATES.5'),desc:tl('SEGMENT_TEMPLATES.6'),test:c=>{const l=S.program.required-c.balance;return l>0&&l<=2}},
  {id:'unclaimed',title:tl('SEGMENT_TEMPLATES.7'),desc:tl('SEGMENT_TEMPLATES.8'),test:c=>c.rewards>0},
  {id:'top',title:tl('SEGMENT_TEMPLATES.9'),desc:tl('SEGMENT_TEMPLATES.10'),test:c=>c.earned>=20},
  {id:'new',title:tl('SEGMENT_TEMPLATES.11'),desc:tl('SEGMENT_TEMPLATES.12'),test:c=>daysSince(c.joined)<=30},
  {id:'drifting',title:tl('SEGMENT_TEMPLATES.13'),desc:tl('SEGMENT_TEMPLATES.14'),test:c=>daysSince(c.lastVisit)>30&&daysSince(c.joined)>90},
  {id:'lost',title:tl('SEGMENT_TEMPLATES.15'),desc:tl('SEGMENT_TEMPLATES.16'),test:c=>daysSince(c.lastVisit)>90},
  {id:'birthday',title:tl('SEGMENT_TEMPLATES.17'),desc:tl('SEGMENT_TEMPLATES.18'),test:c=>c.birthday&&new Date(c.birthday).getMonth()===new Date().getMonth()},
];
const segTitle = sg => { const tp=SEGMENT_TEMPLATES.find(x=>x.id===sg.base); return tp?String(tp.title):sg.title; };

/* ---------- state ---------- */
const STORE_KEY = 'mahalli:v1';
const freshState = () => ({
  user:null, role:'owner',
  cloud:false,
  onboarded:false,
  business:{name:'',type:null,country:'IQ',currency:'IQD',timezone:'Asia/Baghdad',defaultLang:'ar',langs:['ar','en'],slug:''},
  program:{type:'stamps',required:8,rewardType:'free_item',rewardValue:'',rewardName:t('freshState.1'),pointsPerUnit:1,
           stampsExpire:'never',stampsExpireDays:180,rewardValidity:'limited',rewardDays:30,status:'draft'},
  design:{shape:'stamps',bg:'#0F52BA',fg:'#EEF5FB',accent:'#A6C5D7',emoji:'☕',logo:null,published:false},
  branches:[],customers:[],team:[],campaigns:[],segments:[],events:[],
});
let S = load();
function load(){ try{ const raw=localStorage.getItem(STORE_KEY); if(raw) return deepMerge(freshState(),JSON.parse(raw)); }catch(e){} return freshState(); }
function save(){ if(S.cloud){ queueSync(); return; } try{ localStorage.setItem(STORE_KEY,JSON.stringify(S)); }catch(e){ toast(t('save.1')); } }
function deepMerge(a,b){ for(const k in b){ if(k==='__proto__'||k==='constructor'||k==='prototype') continue; if(b[k]&&typeof b[k]==='object'&&!Array.isArray(b[k])&&a[k]&&typeof a[k]==='object') a[k]=deepMerge(a[k],b[k]); else a[k]=b[k]; } return a; }

/* ---------- helpers ---------- */
const $ = (s,r=document)=>r.querySelector(s);
const $$ = (s,r=document)=>[...r.querySelectorAll(s)];
const esc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=Math.random()*16|0;return (c==='x'?r:(r&3|8)).toString(16);}));
const DAY = 864e5;
const daysSince = tt => tt? Math.floor((Date.now()-tt)/DAY) : Infinity;
const visitsWithin = (c,d) => S.events.filter(e=>e.cid===c.id&&e.kind==='earn'&&daysSince(e.at)<=d).length;
const initials = c => ((c.first||'')[0]||'')+((c.last||'')[0]||'');
const fullName = c => [c.first,c.last].filter(Boolean).join(' ');
const shortName = c => c.first+(c.last?' '+c.last[0]+'.':'');
const memberCode = () => 'M-'+Math.random().toString(36).slice(2,6).toUpperCase()+Math.random().toString(36).slice(2,6).toUpperCase();
const fmt = n => numberFormatter().format(n);
const relTime = tt => { const d=daysSince(tt); if(d===0) return t('relTime.1'); if(d===1) return t('relTime.2'); if(d<30) return `${t('relTime.3',{p0:fmt(d)})}`; if(d<365) return `${t('relTime.4',{p0:fmt(Math.floor(d/30))})}`; return t('relTime.5'); };
const typeOf = id => BUSINESS_TYPES.find(tt=>tt.id===id);
const bizInitial = () => (S.business.name||t('bizInitial.1')).trim()[0];
const joinURL = () => `${location.origin}${location.pathname}#/join/${S.business.slug||'demo'}`;
const counterOf = (v,max)=>`<span class="counter">${(v||'').length}/${max}</span>`;
const unitLabel = () => S.program.type==='points'?t('unitLabel.1'):t('unitLabel.2');
const rewardTextFor = (p,cur) => {
  if(p.rewardType==='percent') return p.rewardName||`${t('rewardTextFor.1')} ${p.rewardValue||0}%`;
  if(p.rewardType==='fixed') return p.rewardName||`${t('rewardTextFor.1')} ${p.rewardValue||0} ${cur}`;
  return p.rewardName||t('rewardTextFor.2');
};
const rewardText = () => rewardTextFor(S.program,S.business.currency);

function qrSVG(text){
  try{ const q=qrcode(0,'M'); q.addData(text); q.make(); return q.createSvgTag({cellSize:4,margin:0,scalable:true}); }
  catch(e){ return ''; }
}

/* ---------- UI primitives ---------- */
let toastTimer;
function toast(msg){ const tt=$('#toast'); tt.textContent=msg; tt.classList.add('show'); clearTimeout(toastTimer); toastTimer=setTimeout(()=>tt.classList.remove('show'),2200); }

function openSheet(title, body, footer='', onMount){
  const layer=$('#sheetLayer'), sh=$('#sheet');
  sh.innerHTML = `<div class="grab"></div><div class="sheet-h"><h2>${title}</h2><button class="icon-btn" data-close-sheet aria-label="${t('openSheet.1')}">${icon('x')}</button></div>
    <div class="sheet-b">${body}</div>${footer?`<div class="sheet-f">${footer}</div>`:''}`;
  layer.hidden=false; sh.scrollTop=0;
  onMount && onMount(sh);
}
function closeSheet(){ $('#sheetLayer').hidden=true; $('#sheet').innerHTML=''; stopCamera(); }
document.addEventListener('click',e=>{ if(e.target.closest('[data-close-sheet]')) closeSheet(); });
document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&!$('#sheetLayer').hidden) closeSheet(); });

const langToggleHTML = () => { const o=LANG==='ar'?'en':'ar'; return `<button type="button" class="langtog" data-lang="${o}" lang="${o}" aria-label="${t('lang.label')}: ${t('lang.'+o)}">${t('lang.short.'+o)}</button>`; };
function topbar(title,{back,sub,actions='',lang=false}={}){
  return `<header class="topbar">
    ${back?`<a class="icon-btn" href="${back}" aria-label="${t('topbar.1')}">${icon('back')}</a>`:''}
    <h1>${title}${sub?`<span class="sub">${sub}</span>`:''}</h1>${actions}${lang?langToggleHTML():''}</header>`;
}
const brandHTML = (small=true)=>`<div class="brand"><img class="logo-full" src="assets/logo-full.png" alt="${t('brandHTML.2')} MAHLI"></div>`;

function bindCounters(root){
  $$('[data-max]',root).forEach(inp=>{
    const c=inp.closest('.field')?.querySelector('.counter'); const max=+inp.dataset.max;
    const upd=()=>{ if(c) c.textContent=`${inp.value.length}/${max}`; };
    inp.addEventListener('input',upd); upd();
  });
}
function seg(name,options,value){
  return `<div class="seg" data-seg="${name}">${options.map(([v,l])=>`<button type="button" data-v="${v}" class="${v===value?'on':''}">${l}</button>`).join('')}</div>`;
}
function bindSeg(root,name,cb){
  const el=$(`[data-seg="${name}"]`,root); if(!el) return;
  el.addEventListener('click',e=>{ const b=e.target.closest('button'); if(!b) return; $$('button',el).forEach(x=>x.classList.toggle('on',x===b)); cb(b.dataset.v); });
}
function countrySelect(name,value,{dial=false}={}){
  return `<select class="select ${dial?'ltr':''}" name="${name}">${COUNTRIES.map(c=>`<option value="${c.code}" ${c.code===value?'selected':''}>${dial?`${c.flag} ${c.dial}`:`${c.flag} ${c.name}`}</option>`).join('')}</select>`;
}


/* ============================================================
   Supabase cloud layer
   - Auth: email + password
   - Config rows (business/program/design) and collections are diff-synced
   - Balances change ONLY through server RPCs (earn / redeem / add_customer)
   ============================================================ */
const CAME_WITH_CODE=/[?&]code=/.test(location.search);
const SB = (()=>{ const c=window.MAHALLI_CONFIG; if(!c||!window.supabase) return null;
  try{ return window.supabase.createClient(c.supabaseUrl,c.supabaseKey,{auth:{flowType:'pkce',persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}}); }catch(e){ console.error(e); return null; } })();
const isCloud = () => !!(SB && S.cloud);

const ERR_MAP = [
  [/invalid login credentials/i,tl('ERR_MAP.1')],
  [/email not confirmed/i,tl('ERR_MAP.2')],
  [/already registered|already been registered/i,tl('ERR_MAP.3')],
  [/password should be|weak password|at least \d+ char/i,tl('ERR_MAP.4')],
  [/rate limit|rate_limited|too many/i,tl('ERR_MAP.5')],
  [/program is not active/i,tl('ERR_MAP.6')],
  [/no reward available/i,tl('ERR_MAP.7')],
  [/program not found/i,tl('ERR_MAP.8')],
  [/not allowed/i,tl('ERR_MAP.9')],
  [/name required/i,tl('ERR_MAP.10')],
  [/not saved/i,tl('ERR_MAP.11')],
  [/weak password/i,tl('ERR_MAP.12')],
  [/added_by_merchant/i,tl('ERR_MAP.13')],
  [/too many joins/i,tl('ERR_MAP.14')],
  [/wrong_password/i,tl('ERR_MAP.15')],
  [/locked/i,tl('ERR_MAP.16')],
  [/phone_check|phone ~/i,tl('ERR_MAP.17')],
  [/duplicate key|23505/i,tl('ERR_MAP.18')],
  [/invalid_invite/i,tl('ERR_MAP.20')],
  [/team_limit/i,tl('ERR_MAP.21')],
  [/plan_inactive/i,tl('ERR_MAP.plan')],
  [/shop_inactive/i,tl('ERR_MAP.shop')],
  [/duplicate_scan/i,tl('ERR_MAP.dup')],
  [/invalid amount/i,tl('ERR_MAP.amount')],
  [/failed to fetch|networkerror|load failed|network request|request_timeout/i,tl('ERR_MAP.19')],
];
const errMsg = e => { const m=String((e&&(e.message||e.error_description||e.details))||e||''); const hit=ERR_MAP.find(([r])=>r.test(m)||r.test(e?.code||'')); return hit?hit[1]:t('errMsg.1'); };

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹';
const normPhone = v => String(v||'').replace(/[٠-٩۰-۹]/g,d=>String(AR_DIGITS.indexOf(d)%10)).replace(/\D/g,'').replace(/^0+/,'');
const validPhone = p => p.length>=6 && p.length<=15;
const safeHttps = u => { try{ const x=new URL(String(u||'')); return x.protocol==='https:'?x.href:''; }catch(e){ return ''; } };
const LOGO_PREFIX = ((window.MAHALLI_CONFIG&&window.MAHALLI_CONFIG.supabaseUrl)||'') + '/storage/v1/object/public/logos/';
const safeLogo = u => { const h=safeHttps(u); return h && h.startsWith(LOGO_PREFIX) ? h : ''; };   // only our own storage bucket
const safeColor = (c,f) => /^#[0-9a-f]{6}$/i.test(String(c||''))?c:f;
const ms = tt => tt ? +new Date(tt) : null;
const mapCustomer = r => ({id:r.id,code:r.code,first:r.first_name,last:r.last_name,phone:r.phone,cc:r.phone_cc,email:r.email,birthday:r.birthday||'',gender:r.gender||'',
  balance:r.balance,earned:r.earned,rewards:r.rewards,redeemed:r.redeemed,joined:ms(r.joined_at),lastVisit:ms(r.last_visit),source:r.source});
const mapEvent = r => ({id:r.id,cid:r.customer_id,kind:r.kind,amount:r.amount,at:ms(r.created_at)});

const bizRow = () => { const b=S.business; return {name:b.name,type:b.type,country:b.country,currency:b.currency,timezone:b.timezone,default_lang:b.defaultLang,langs:b.langs,onboarded:!!S.onboarded}; };
const progRow = () => { const p=S.program; return {type:p.type,required:p.required,reward_type:p.rewardType,reward_value:String(p.rewardValue??''),reward_name:p.rewardName||'',
  points_per_unit:p.pointsPerUnit,stamps_expire:p.stampsExpire,stamps_expire_days:p.stampsExpireDays,reward_validity:p.rewardValidity,reward_days:p.rewardDays,status:p.status}; };
const designRow = () => { const d=S.design; return {shape:d.shape,bg:d.bg,fg:d.fg,accent:d.accent,emoji:d.emoji,logo_url:(d.logo&&/^https?:/.test(d.logo))?d.logo:null,published:!!d.published}; };

const COLS = {
  branches:{table:'branches',
    to:b=>({id:b.id,name:b.name,msg:b.msg||'',address:b.address||'',maps_url:b.maps||'',phone:b.phone||'',phone_cc:b.cc||'IQ',active:!!b.active,nearby:!!b.nearby,lat:b.lat??null,lng:b.lng??null}),
    from:r=>({id:r.id,name:r.name,msg:r.msg,address:r.address,maps:r.maps_url,phone:r.phone,cc:r.phone_cc,active:r.active,nearby:r.nearby,lat:r.lat,lng:r.lng})},
  team:{table:'team_members',
    to:tt=>({id:tt.id,name:tt.name,phone:tt.phone||'',phone_cc:tt.cc||'IQ',role:tt.role,branch_id:tt.branch||null,active:!!tt.active}),
    from:r=>({id:r.id,name:r.name,phone:r.phone,cc:r.phone_cc,role:r.role,branch:r.branch_id||'',active:r.active,code:r.invite_code||'',linked:!!r.user_id})},
  segments:{table:'segments',to:x=>({id:x.id,base:x.base,title:x.title}),from:r=>({id:r.id,base:r.base,title:r.title})},
  campaigns:{table:'campaigns',
    to:c=>({id:c.id,name:c.name||'',text:c.text,audience:c.audience||'all',recipients:c.count||0,delivered:c.delivered||0,failed:c.failed||0,scheduled_at:c.scheduled?new Date(c.scheduled).toISOString():null,status:c.status||'sent',customer_ids:c.ids||[]}),
    from:r=>({id:r.id,name:r.name,text:r.text,audience:r.audience,count:r.recipients,delivered:r.delivered,failed:r.failed,at:ms(r.created_at),scheduled:ms(r.scheduled_at),status:r.status,ids:r.customer_ids||[]})},
};

let synced = {}, syncTimer = null, syncing = false, syncAgain = false, lastLoad = 0, lastAuthUser = null;
const SINGLES = {
  biz:   {table:'businesses',   key:'id',          row:()=>bizRow(),    stamp:false},
  prog:  {table:'programs',     key:'business_id', row:()=>progRow(),   stamp:true},
  design:{table:'card_designs', key:'business_id', row:()=>designRow(), stamp:true},
};
const pick = (o,keys) => Object.fromEntries(keys.map(k=>[k,o[k]]));
function queueSync(){ if(!isCloud()||!isOwner()) return; clearTimeout(syncTimer); syncTimer=setTimeout(syncNow,500); }
// Only the fields that changed locally are written, so a stale tab can never overwrite fields it did not touch.
async function syncNow(){
  clearTimeout(syncTimer);
  if(!isCloud()||!S.business.id||!isOwner()) return;
  if(syncing){ syncAgain=true; return; }
  syncing=true;
  try{
    const bid=S.business.id;
    for(const [k,cfg] of Object.entries(SINGLES)){
      const row=cfg.row(), prev=synced[k]||{}, patch={};
      for(const f of Object.keys(row)) if(JSON.stringify(row[f])!==JSON.stringify(prev[f])) patch[f]=row[f];
      if(!Object.keys(patch).length) continue;
      if(cfg.stamp) patch.updated_at=new Date().toISOString();
      const {data,error}=await SB.from(cfg.table).update(patch).eq(cfg.key,bid).select(cfg.key);
      if(error) throw error;
      if(!data||!data.length) throw new Error('not saved');   // RLS can silently filter an update to zero rows
      synced[k]=row;
    }
    for(const [name,m] of Object.entries(COLS)){
      const rows=new Map(S[name].map(x=>[x.id,m.to(x)]));
      const cur=new Map([...rows].map(([id,r])=>[id,JSON.stringify(r)]));
      const prev=synced[name]||new Map();
      const up=[...cur].filter(([id,j])=>prev.get(id)!==j).map(([id])=>({...rows.get(id),business_id:bid}));
      if(up.length){ const {error}=await SB.from(m.table).upsert(up); if(error) throw error; }
      const del=[...prev.keys()].filter(id=>!cur.has(id));
      if(del.length){ const {error}=await SB.from(m.table).delete().in('id',del); if(error) throw error; }
      synced[name]=cur;
    }
  }catch(e){ console.error(e); toast(t('syncNow.1')+errMsg(e)); }
  finally{ syncing=false; if(syncAgain){ syncAgain=false; queueSync(); } }
}
// leaving the tab: flush; coming back after a while: flush then re-read the server so a stale tab never shows or pushes old data
document.addEventListener('visibilitychange',async()=>{
  if(!isCloud()) return;
  if(document.hidden){ syncNow(); return; }
  if(lastAuthUser && Date.now()-lastLoad>20000 && $('#sheetLayer').hidden){
    try{ await syncNow(); await loadCloud(lastAuthUser); render(); }catch(e){ console.error(e); }
  }
});

const slugify = n => (n||'').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,28);
async function createBusiness(user){
  const m=user.user_metadata||{}, c=country(m.country||'IQ'), name=String(m.biz||t('createBusiness.1')).slice(0,60), base=slugify(name);
  for(let i=0;i<6;i++){
    const slug=(i===0&&base.length>=3)?base:(base||'m')+'-'+Math.random().toString(36).slice(2,7);
    const {data,error}=await SB.from('businesses').insert({owner_id:user.id,name,slug,country:c.code,currency:c.cur,timezone:c.tz}).select().single();
    if(!error) return data;
    if(error.code!=='23505') throw error;
  }
  throw new Error('slug');
}

// PostgREST returns at most 1000 rows per request: read the first page with the total count, then the rest in parallel batches
async function fetchAll(make,max=100000,page=1000){
  const f=await make({count:'exact'}).range(0,page-1); if(f.error) return f;
  const total=Math.min(f.count??f.data.length,max); let rows=f.data; const starts=[];
  for(let st=page;st<total;st+=page) starts.push(st);
  for(let i=0;i<starts.length;i+=6){
    const rs=await Promise.all(starts.slice(i,i+6).map(st=>make({}).range(st,Math.min(st+page,total)-1)));
    for(const r of rs){ if(r.error) return r; rows=rows.concat(r.data); }
  }
  return {data:rows,error:null};
}
/* ---------- Live sync (Supabase Realtime) ----------
   New QR sign-ups, stamps and redemptions made on any device show up on every open screen of the shop.
   RLS (is_member) decides what each subscriber receives. */
let rtChannel=null, rtTimer=null;
function stopRealtime(){ if(rtChannel&&SB){ try{ SB.removeChannel(rtChannel); }catch(e){ /* already closed */ } } rtChannel=null; }
function startRealtime(bid){
  stopRealtime(); if(!SB||typeof SB.channel!=='function'||!window.WebSocket) return;
  const changed=()=>{ clearTimeout(rtTimer); rtTimer=setTimeout(()=>window.dispatchEvent(new Event('mahalli:data')),150); };
  const f='business_id=eq.'+bid;
  const upsert=r=>{ const c=S.customers.find(x=>x.id===r.id); if(c){ Object.assign(c,mapCustomer(r)); return false; } S.customers.unshift(mapCustomer(r)); return true; };
  rtChannel=SB.channel('biz-'+bid)
    .on('postgres_changes',{event:'INSERT',schema:'public',table:'customers',filter:f},({new:r})=>{
      if(upsert(r)&&r.source==='qr') toast(t('rt.joined',{p0:shortName(mapCustomer(r))})); changed(); })
    .on('postgres_changes',{event:'UPDATE',schema:'public',table:'customers',filter:f},({new:r})=>{ upsert(r); changed(); })
    .on('postgres_changes',{event:'DELETE',schema:'public',table:'customers'},({old:r})=>{
      if(r&&r.id&&S.customers.some(c=>c.id===r.id)){ S.customers=S.customers.filter(c=>c.id!==r.id); changed(); } })
    .on('postgres_changes',{event:'INSERT',schema:'public',table:'events',filter:f},({new:r})=>{
      if(!['join','earn','redeem'].includes(r.kind)||!r.customer_id) return;
      if(S.events.some(e=>e.id===r.id)) return;
      const at=ms(r.created_at), mine=S.events.find(e=>e.local&&e.cid===r.customer_id&&e.kind===r.kind&&Math.abs(e.at-at)<120000);
      if(mine){ mine.id=r.id; mine.at=at; delete mine.local; } else S.events.push(mapEvent(r));
      changed(); })
    .subscribe();
}
// refresh what is on screen, but never while a sheet (a cashier action) is open
window.addEventListener('mahalli:data',()=>{
  const layer=$('#sheetLayer'); if(layer&&!layer.hidden) return;
  const {key}=parse();
  if(key==='app/customers'&&current&&typeof current.refresh==='function') current.refresh();
  else if(key==='app/home') render();
});
async function loadCloud(user){
  S=freshState(); S.cloud=true;
  const meta=user.user_metadata||{};
  S.user={id:user.id,name:meta.name||'',email:user.email};
  let {data:biz,error}=await SB.from('businesses').select('*').eq('owner_id',user.id).limit(1).maybeSingle();
  if(error) throw error;
  let staff=null;
  if(!biz){
    // a team member (cashier/manager) has their own account linked to the owner's business by an invite code
    const findStaff=async()=>{ const {data,error:e}=await SB.from('team_members').select('business_id,role,active').eq('user_id',user.id).maybeSingle(); if(e) throw e; return data; };
    staff=await findStaff();
    const inv=localStorage.getItem('mahalli:invite');
    if(!staff&&inv){ const {error:ce}=await SB.rpc('claim_team_invite',{p_code:inv}); if(ce) throw ce; localStorage.removeItem('mahalli:invite'); staff=await findStaff(); }
    if(!staff&&meta.team) throw new Error('invalid_invite');
    if(staff){
      if(!staff.active) throw new Error('not allowed');
      const r=await SB.from('businesses').select('*').eq('id',staff.business_id).maybeSingle(); if(r.error) throw r.error; biz=r.data;
      if(!biz) throw new Error('not allowed');
      S.role=staff.role;
    }else biz=await createBusiness(user);
  }
  const bid=biz.id;
  await SB.rpc('expire_business',{p_business:bid});   // apply stamp/reward expiry before reading balances (errors ignored: older servers)
  const q=(tt)=>SB.from(tt).select('*').eq('business_id',bid);
  const [prog,des,br,tm,cu,ev,ca,sg]=await Promise.all([
    q('programs').maybeSingle(), q('card_designs').maybeSingle(), q('branches').order('created_at'), q('team_members').order('created_at'),
    fetchAll(o=>SB.from('customers').select('*',o).eq('business_id',bid).order('joined_at',{ascending:false}).order('id')),
    fetchAll(o=>SB.from('events').select('*',o).eq('business_id',bid).in('kind',['join','earn','redeem']).not('customer_id','is',null).order('created_at',{ascending:false}).order('id'),10000),
    q('campaigns').order('created_at'), q('segments').order('created_at')]);
  for(const r of [prog,des,br,tm,cu,ev,ca,sg]) if(r.error) throw r.error;
  Object.assign(S.business,{id:biz.id,name:biz.name,slug:biz.slug,type:biz.type,country:biz.country,currency:biz.currency,timezone:biz.timezone,defaultLang:biz.default_lang,langs:biz.langs});
  S.onboarded=!!biz.onboarded||!!staff;
  S.business.plan={status:biz.plan_status||'pending',until:biz.plan_until?ms(biz.plan_until):null};
  S.isAdmin=false; if(!staff){ const {data:adm}=await SB.rpc('is_platform_admin'); S.isAdmin=adm===true; }
  const p=prog.data, d=des.data;
  Object.assign(S.program,{type:p.type,required:p.required,rewardType:p.reward_type,rewardValue:p.reward_value,rewardName:p.reward_name||S.program.rewardName,pointsPerUnit:p.points_per_unit,
    stampsExpire:p.stamps_expire,stampsExpireDays:p.stamps_expire_days,rewardValidity:p.reward_validity,rewardDays:p.reward_days,status:p.status});
  Object.assign(S.design,{shape:d.shape,bg:d.bg,fg:d.fg,accent:d.accent,emoji:d.emoji,logo:d.logo_url||null,published:d.published});
  for(const [name,res] of [['branches',br],['team',tm],['segments',sg],['campaigns',ca]]) S[name]=res.data.map(COLS[name].from);
  S.customers=cu.data.map(mapCustomer); S.events=ev.data.map(mapEvent).reverse();
  // anyone who already has real data must never be sent back through onboarding (a business type alone is only step 1 of 3)
  if(!S.onboarded && (S.program.status==='active' || S.branches.length || S.customers.length)) S.onboarded=true;
  synced={
    biz:pick(biz,['name','type','country','currency','timezone','default_lang','langs','onboarded']),
    prog:pick(p,['type','required','reward_type','reward_value','reward_name','points_per_unit','stamps_expire','stamps_expire_days','reward_validity','reward_days','status']),
    design:pick(d,['shape','bg','fg','accent','emoji','logo_url','published']),
  };
  for(const [name,m] of Object.entries(COLS)) synced[name]=new Map(S[name].map(x=>[x.id,JSON.stringify(m.to(x))]));
  lastLoad=Date.now(); lastAuthUser=user;
  startRealtime(bid);
  queueSync();   // pushes only what differs from the server (defaults filled in, inferred onboarding)
}

/* ---------- Google Wallet bridge (Edge Function "wallet") ---------- */
// Customer-page requests must always end: after this long the promise rejects (the request itself may still finish on the
// server, which is safe: sign-up/login are idempotent per phone number and save-link only reads).
const REQUEST_TIMEOUT_MS = 20000, WALLET_TIMEOUT_MS = 20000;
const withTimeout = (promise, ms) => new Promise((resolve, reject) => {
  const h = setTimeout(() => reject(new Error('request_timeout')), ms);
  Promise.resolve(promise).then(v => { clearTimeout(h); resolve(v); }, e => { clearTimeout(h); reject(e); });
});
let walletOff = false;
async function callWallet(action,payload={}){
  if(!SB) return {error:'offline'};
  try{
    const {data,error}=await withTimeout(SB.functions.invoke('wallet',{body:{action,...payload}}),WALLET_TIMEOUT_MS);
    if(error){ try{ return await error.context.json(); }catch(e){ return {error:'failed'}; } }
    return data||{};
  }catch(e){ return {error:e&&e.message==='request_timeout'?'timeout':'failed'}; }
}
function walletClassSync(){   // owner action: push design / program changes to the Wallet class
  if(!isCloud()||walletOff) return;
  syncNow().then(()=>callWallet('sync-class',{business_id:S.business.id})).then(r=>{ if(r&&r.error==='wallet_not_configured') walletOff=true; });
}
function walletPush(c){   // fire-and-forget: refresh the member's pass after a balance change
  if(!isCloud()||walletOff) return;
  callWallet('update',{customer_id:c.id}).then(r=>{ if(r.error==='wallet_not_configured') walletOff=true; });
}

/* ---------- public (anonymous) reads for the customer page ---------- */
const pubFromRpc = j => j && j.program && ({b:{name:j.name,slug:j.slug,country:j.country,currency:j.currency,defaultLang:j.default_lang,langs:Array.isArray(j.langs)?j.langs:null},
  d:{shape:j.design.shape,bg:safeColor(j.design.bg,'#0F52BA'),fg:safeColor(j.design.fg,'#EEF5FB'),accent:safeColor(j.design.accent,'#A6C5D7'),emoji:j.design.emoji,logo:safeLogo(j.design.logo_url)},
  p:{type:j.program.type,required:j.program.required,rewardType:j.program.reward_type,rewardValue:j.program.reward_value,rewardName:j.program.reward_name}});
// customer pages follow the shop's language settings: only the offered languages, starting with the shop's default
// unless the visitor explicitly chose an offered one. Returns the offered list (the switcher is hidden when there is one).
function applyShopLang(b){
  const offered=(Array.isArray(b.langs)&&b.langs.length?b.langs:LANGS).filter(l=>LANGS.includes(l));
  if(!offered.length) return LANGS;
  const ex=storedExplicit();
  const want=ex&&offered.includes(ex)?ex:offered.includes(b.defaultLang)?b.defaultLang:offered.includes(LANG)?LANG:offered[0];
  if(want!==LANG){ LANG=want; applyDocLang(); }
  return offered;
}
async function fetchPublic(slug){
  if(!S.cloud && S.user && S.business.slug===slug) return {b:S.business,d:S.design,p:S.program};   // local demo account
  if(!SB) return null;
  const {data,error}=await SB.rpc('public_program',{p_slug:slug}); if(error) throw error;
  return pubFromRpc(data);
}
async function fetchCard(code){
  const local=!S.cloud && S.customers.find(c=>c.code===code);
  if(local) return {first:local.first,last:local.last,code:local.code,balance:local.balance,rewards:local.rewards,pub:{b:S.business,d:S.design,p:S.program}};
  if(!SB) return null;
  const {data,error}=await SB.rpc('member_card',{p_code:code}); if(error) throw error;
  if(!data) return null;
  if(data.error) throw new Error(data.error);   // e.g. rate_limited: the card exists, it just could not be read now
  return {first:data.first,last:data.last,code:data.code,balance:data.balance,rewards:data.rewards,pub:pubFromRpc(data.business)};
}

/* ---------- loyalty pass renderer ---------- */
function passHTML({d=S.design,p=S.program,b=S.business,name=t('passHTML.1'),count,code='M-01A0051C',mini=false,qr=!mini,shape,popIndex=-1}={}){
  const req=Math.max(1,+p.required||1);
  if(count==null) count=Math.max(0,req-3);
  const left=Math.max(0,req-count);
  const isPoints=p.type==='points';
  shape = shape||d.shape;
  d={...d,bg:safeColor(d.bg,'#0F52BA'),fg:safeColor(d.fg,'#EEF5FB'),accent:safeColor(d.accent,'#A6C5D7'),emoji:emojiHTML(d.emoji)};
  const logoUrl = d.logo && (/^data:image\/(png|jpeg|webp);base64,/.test(d.logo) ? d.logo : safeLogo(d.logo));
  const logo = logoUrl?`<img src="${esc(logoUrl)}" alt="">`:esc((b.name||t('passHTML.2')).trim()[0]);
  // stamps look hand-pressed: each filled one gets its own small, deterministic tilt
  const stampsGrid = (n,cols)=>{
    let s=''; for(let i=0;i<n;i++){ const f=i<count, last=i===n-1, goal=last&&!f, rot=((i*37+11)%15)-7;
      s+=`<div class="stamp ${f?'f':''} ${goal?'g':''} ${last&&f?'gf':''} ${i===popIndex?'pop':''}" style="--r:${rot}deg">${goal?'<span class="gi">🎁</span>':(f?`<span class="si">${last?'🎁':d.emoji}</span>`:`<span class="ei">${d.emoji}</span>`)}</div>`; }
    return `<div class="stamps" style="--cols:${cols}">${s}</div>`;
  };
  let body;
  if(isPoints||shape==='number'){
    body=`<div class="pass-big"><b>${fmt(count)}</b><span>${isPoints?t('passHTML.3'):t('passHTML.4')+fmt(req)+' '+unitLabel()}</span></div>${isPoints?`<div class="pass-bar"><i style="width:${Math.min(100,count/req*100)}%"></i></div>`:''}`;
  }else if(shape==='progress'){
    body=`<div class="pass-big"><b>${fmt(count)}</b><span>${t('passHTML.4')} ${fmt(req)}</span></div><div class="pass-bar"><i style="width:${Math.min(100,count/req*100)}%"></i></div>`;
  }else if(shape==='balance'){
    const n=Math.min(req,4);
    const shown=Math.min(count,n);
    body=`<div class="pass-mix"><div class="pass-big"><b>${fmt(count)}</b></div>${(()=>{let s='';for(let i=0;i<n;i++)s+=`<div class="stamp ${i<shown?'f':''}">${i<shown?d.emoji:''}</div>`;return `<div class="stamps" style="--cols:${n}">${s}</div>`})()}</div>`;
  }else{
    body=stampsGrid(Math.min(req,20), req<=4?req:req<=8?4:5);
  }
  const full=!isPoints&&shape!=='number'&&shape!=='progress'&&count>=req;
  if(full&&!mini) body+=`<div class="pass-ready"><span>🎉 ${t('passHTML.ready')}</span></div>`;
  return `<div class="pass ${mini?'mini':''} ${full?'full':''}" style="--bg:${d.bg};--fg:${d.fg};--ac:${d.accent}">
    <div class="pass-top"><div class="pass-logo">${logo}</div>
      <div class="pass-name">${esc(b.name||t('passHTML.5'))}<small>${isPoints?t('passHTML.6'):t('passHTML.7')}</small></div>
      <div class="pass-count"><small>${isPoints?t('passHTML.8'):t('passHTML.9')}</small><b>${fmt(count)}/${fmt(req)}</b></div></div>
    <div class="pass-body">${body}</div>
    ${mini?'':`<div class="pass-meta"><div><small>${t('passHTML.12')}</small><b>${left?`${fmt(left)} ${t('passHTML.10')}`:t('passHTML.11')}</b></div><div style="text-align:end"><small>${t('passHTML.13')}</small><b>${esc(name)}</b></div></div>`}
    ${qr?`<div class="pass-qr">${qrSVG(code)}<span>${esc(code)}</span></div>`:''}
  </div>`;
}

/* ---------- domain actions ---------- */
async function addCustomer(data){
  if(isCloud()){
    const {data:r,error}=await SB.rpc('add_customer',{p_business:S.business.id,p_first:data.first.trim(),p_last:(data.last||'').trim(),p_phone:data.phone,
      p_cc:data.cc,p_email:data.email||'',p_birthday:data.birthday||null,p_gender:data.gender||null});
    if(error) throw error;
    const c=mapCustomer(r);
    if(!S.customers.some(x=>x.id===c.id)){ S.customers.unshift(c); S.events.push({id:uid(),cid:c.id,kind:'join',at:c.joined,local:true}); }
    return S.customers.find(x=>x.id===c.id);
  }
  const c={id:uid(),code:memberCode(),first:data.first.trim(),last:(data.last||'').trim(),phone:data.phone||'',cc:data.cc||S.business.country,
    email:data.email||'',birthday:data.birthday||'',gender:data.gender||'',balance:0,earned:0,rewards:0,redeemed:0,joined:Date.now(),lastVisit:null,source:data.source||'manual'};
  S.customers.unshift(c); S.events.push({id:uid(),cid:c.id,kind:'join',at:Date.now()}); save(); return c;
}
/* ---------- Operation identity for earn / redeem ----------
   Every logical operation gets its own request id (never derived from customer/amount).
   * Pressing again inside the same operation after a network failure is a RETRY: same id (the server applies it once).
   * Any NEW operation first settles earlier unresolved operations of that customer on the server (resolve_request,
     same row lock as earn/redeem): 'applied' -> reported to the cashier, not repeated and not claimed as the new one;
     'cancelled' -> the server tombstoned that id, so it can never apply later; the new operation gets a fresh id.
   Unresolved operations are kept in sessionStorage, so a reload or a closed sheet cannot silently drop them. */
const OPS_KEY='mahalli:ops';
const opsLoad=()=>{ try{ const v=JSON.parse(sessionStorage.getItem(OPS_KEY)||'[]'); return Array.isArray(v)?v:[]; }catch(e){ return []; } };
const opsSave=list=>{ try{ sessionStorage.setItem(OPS_KEY,JSON.stringify(list)); }catch(e){ /* storage unavailable */ } };
const opKeep=op=>opsSave([...opsLoad().filter(o=>o.id!==op.id),op]);
const opDrop=id=>opsSave(opsLoad().filter(o=>o.id!==id));
const isNetErr=e=>/failed to fetch|networkerror|load failed|network request|timeout|fetch failed/i.test(String((e&&(e.message||e.details))||e||''));
// false = do not start a new operation now (a previous one was applied, or its state is unknown)
async function settlePrevious(c,kind){
  for(const op of opsLoad().filter(o=>o.cid===c.id&&o.kind===kind)){
    let res;
    try{ const {data,error}=await SB.rpc('resolve_request',{p_customer:c.id,p_request_id:op.id}); if(error) throw error; res=data; }
    catch(e){ toast(t('op.unknown')); return false; }
    opDrop(op.id);
    if(res&&res.customer) Object.assign(c,mapCustomer(res.customer));
    if(res&&res.status==='applied'){ toast(t(kind==='redeem'?'op.prevRedeem':'op.prevEarn')); return false; }
  }
  return true;
}
// ctx = one serve sheet. ctx.op is the operation that may be retried; ctx.inflight blocks double submission.
async function runOp(ctx,kind,c,amount,send){
  if(!isCloud()) return {ok:true,out:await send(null)};
  if(ctx.inflight) return ctx.inflight;
  const work=(async()=>{
    const retry=!!(ctx.op&&ctx.op.kind===kind&&ctx.op.amount===amount&&ctx.op.cid===c.id);
    if(!retry){
      ctx.op=null;
      if(!(await settlePrevious(c,kind))) return {stopped:true};
      ctx.op={id:uid(),kind,cid:c.id,amount,at:Date.now()};
    }
    const op=ctx.op;
    try{ const out=await send(op.id); opDrop(op.id); ctx.op=null; return {ok:true,out}; }
    catch(e){ if(isNetErr(e)) opKeep(op); else { opDrop(op.id); ctx.op=null; } throw e; }
  })();
  ctx.inflight=work;
  try{ return await work; } finally{ ctx.inflight=null; }
}
async function earn(c,amount=1,requestId=null){
  if(isCloud()){
    const before=c.rewards;
    let r, error;
    try{ ({data:r,error}=await SB.rpc('earn',{p_customer:c.id,p_amount:amount,p_request_id:requestId})); }catch(e){ error=e; }
    if(error) throw error;
    Object.assign(c,mapCustomer(r)); S.events.push({id:uid(),cid:c.id,kind:'earn',amount,at:Date.now(),local:true});
    walletPush(c);
    return Math.max(0,c.rewards-before);
  }
  const p=S.program; let newRewards=0;
  c.balance+=amount; c.earned+=amount; c.lastVisit=Date.now();
  while(c.balance>=p.required){ c.balance-=p.required; c.rewards++; newRewards++; }
  S.events.push({id:uid(),cid:c.id,kind:'earn',amount,at:Date.now()}); save();
  return newRewards;
}
async function redeem(c,requestId=null){
  if(isCloud()){
    let r, error;
    try{ ({data:r,error}=await SB.rpc('redeem',{p_customer:c.id,p_request_id:requestId})); }catch(e){ error=e; }
    if(error) throw error;
    Object.assign(c,mapCustomer(r)); S.events.push({id:uid(),cid:c.id,kind:'redeem',at:Date.now(),local:true}); walletPush(c); return true;
  }
  if(c.rewards<1) return false;
  c.rewards--; c.redeemed++; S.events.push({id:uid(),cid:c.id,kind:'redeem',at:Date.now()}); save(); return true;
}
function setupSteps(){
  return [
    {k:'program',t:t('setupSteps.1'),d:t('setupSteps.2'),done:S.onboarded,href:'#/app/program'},
    {k:'design',t:t('setupSteps.3'),d:t('setupSteps.4'),done:S.design.published,href:'#/app/designer'},
    {k:'branch',t:t('setupSteps.5'),d:t('setupSteps.6'),done:S.branches.length>0,href:'#/app/branches'},
    {k:'launch',t:t('setupSteps.7'),d:t('setupSteps.8'),done:S.program.status==='active',href:'#/app/program'},
    {k:'customer',t:t('setupSteps.9'),d:t('setupSteps.10'),done:S.customers.length>0,href:'#/app/customers'},
  ];
}

function loadDemo(){
  const D=DEMO[LANG]; S=freshState(); S.demo=true;
  S.user={name:D.user,email:'demo@mahalli.app'};
  S.onboarded=true;
  Object.assign(S.business,{name:D.biz,type:'cafe',slug:'milano'});
  Object.assign(S.program,{required:8,rewardType:'free_item',rewardName:D.reward,status:'active'});
  Object.assign(S.design,{shape:'stamps',bg:'#6B3F26',fg:'#FFF6EC',accent:'#F2C894',emoji:'☕',published:true});
  S.branches=[{id:uid('b'),name:D.branch.name,msg:D.branch.msg,address:D.branch.address,maps:'',phone:'',cc:'IQ',active:true,nearby:true}];
  S.team=[{id:uid('t'),name:D.team,phone:'7701234567',cc:'IQ',role:'cashier',branch:S.branches[0].id,active:true}];
  const names=D.customers;
  const now=Date.now();
  names.forEach(([f,l],i)=>{
    const joined=now-(5+i*11)*DAY;
    const c={id:uid('c'),demoIdx:i,code:memberCode(),first:f,last:l,phone:'770'+(1000000+i*7919),cc:'IQ',email:'',birthday:'',gender:i%2?'m':'f',
      balance:0,earned:0,rewards:0,redeemed:0,joined,lastVisit:null,source:i%3?'qr':'manual'};
    S.customers.push(c); S.events.push({id:uid('e'),cid:c.id,kind:'join',at:joined});
    const visits= i===13?1 : 2+((i*5)%9);
    const span = i>11 ? 0.3 : 1;
    for(let v=0;v<visits;v++){
      const at=joined+Math.floor((now-joined)*span*((v+1)/(visits+.5)));
      c.balance++; c.earned++; c.lastVisit=at;
      if(c.balance>=S.program.required){ c.balance-=S.program.required; c.rewards++; }
      S.events.push({id:uid('e'),cid:c.id,kind:'earn',amount:1,at});
    }
    if(c.rewards&&i%2){ c.rewards--; c.redeemed++; S.events.push({id:uid('e'),cid:c.id,kind:'redeem',at:c.lastVisit}); }
  });
  for(let k=0;k<9;k++){ const c=S.customers[k%6]; const at=now-((k%7))*DAY-3600e3*(k+1); c.balance=Math.min(c.balance+1,S.program.required-1); c.earned++; c.lastVisit=Math.max(c.lastVisit||0,at); S.events.push({id:uid('e'),cid:c.id,kind:'earn',amount:1,at}); }
  S.campaigns=[{id:uid('m'),name:D.campaign.name,text:D.campaign.text,audience:'all',count:14,at:now-6*DAY,scheduled:null}];
  save();
}
// demo content follows the language the visitor switches to (only entities created by loadDemo are touched)
function relocalizeDemo(){
  if(!S.demo||S.cloud) return;
  const D=DEMO[LANG];
  S.user.name=D.user; S.business.name=D.biz; S.program.rewardName=D.reward;
  if(S.branches[0]) Object.assign(S.branches[0],{name:D.branch.name,msg:D.branch.msg,address:D.branch.address});
  if(S.team[0]) S.team[0].name=D.team;
  S.customers.forEach(c=>{ if(c.demoIdx!=null&&D.customers[c.demoIdx]){ c.first=D.customers[c.demoIdx][0]; c.last=D.customers[c.demoIdx][1]; } });
  if(S.campaigns[0]&&S.campaigns[0].name!==undefined&&S.campaigns[0].count===14&&!S.campaigns[0].scheduled) Object.assign(S.campaigns[0],{name:D.campaign.name,text:D.campaign.text});
  save();
}

/* ============================================================
   Views
   ============================================================ */
const routes = {};
function route(path,fn){ routes[path]=fn; }

/* ---------- Landing ---------- */
route('',()=>{
  if(isStandalone()&&!S.user){ const last=localStorage.getItem(LAST_CARD_KEY); if(last&&localStorage.getItem(memberKey(last))) return redirect(`#/join/${last}/done`); }   // opened from the home screen
  const demoMode = {v:'stamps'};
  const html = `<div class="view">
    <header class="topbar">${brandHTML()}<span style="flex:1"></span>${langSwitchHTML()}
      <a class="btn btn-ghost btn-sm" href="${S.user?'#/app/home':'#/auth'}">${S.user?t('r_landing.1'):t('r_landing.2')}</a></header>
    <section class="hero">
      <span class="pill solid" style="align-self:flex-start">${icon('wallet')} ${t('r_landing.8')} Google Wallet</span>
      <h2 class="h-xl">${t('r_landing.9')}<br>${t('r_landing.10')}</h2>
      <p>${t('r_landing.11')}</p>
      <div class="cta">
        <a class="btn btn-primary btn-block" href="${S.user?'#/app/home':'#/auth'}">${S.user?t('r_landing.3'):t('r_landing.4')}</a>
        <button class="btn btn-line btn-block" id="tryDemo">${icon('eye')} ${t('r_landing.12')}</button>
      </div>
    </section>
    <div class="body" style="padding-top:22px">
      <div class="demo stack">
        ${seg('demoMode',[['stamps',t('r_landing.5')],['points',t('r_landing.6')]],'stamps')}
        <div class="lock">
          <div class="time" id="lockTime">9:41</div><div class="date">${t('r_landing.13')}</div>
          <div class="notif" id="demoNotif"><div class="ap" style="background:#6B3F26">${t('r_landing.14')}</div><div class="nt"><b>${t('r_landing.15')} <em>${t('r_landing.16')}</em></b>${t('r_landing.17')}</div></div>
          <div style="margin-top:14px" id="demoPass"></div>
        </div>
      </div>

      <div class="section-t"><h3>${t('r_landing.18')}</h3></div>
      <div class="how">
        <div class="it"><div><b>${t('r_landing.19')}</b><span>${t('r_landing.20')}</span></div></div>
        <div class="it"><div><b>${t('r_landing.21')}</b><span>${t('r_landing.22')} Google Wallet.</span></div></div>
        <div class="it"><div><b>${t('r_landing.23')}</b><span>${t('r_landing.24')}</span></div></div>
      </div>

      <div class="section-t"><h3>${t('r_landing.25')}</h3></div>
      <div class="feat">
        <div>${icon('palette')}<b>${t('r_landing.26')}</b><span>4 ${t('r_landing.27')}</span></div>
        <div>${icon('pin')}<b>${t('r_landing.28')}</b><span>${t('r_landing.29')}</span></div>
        <div>${icon('megaphone')}<b>${t('r_landing.30')}</b><span>${t('r_landing.31')}</span></div>
        <div>${icon('target')}<b>${t('r_landing.32')}</b><span>${t('r_landing.33')}</span></div>
        <div>${icon('team')}<b>${t('r_landing.34')}</b><span>${t('r_landing.35')}</span></div>
        <div>${icon('globe')}<b>${t('r_landing.36')}</b><span>${t('r_landing.37')}</span></div>
      </div>

      <div class="card" style="text-align:center;display:flex;flex-direction:column;gap:12px;align-items:center">
        <span class="eyebrow">${t('r_landing.38')}</span>
        <h3 class="h-lg">${t('plan.landingT')}</h3>
        <p class="small muted">${t('plan.landingS')}</p>
        <a class="btn btn-primary btn-block" href="${S.user?'#/app/home':'#/auth'}">${S.user?t('r_landing.3'):t('r_landing.7')}</a>
        <a class="btn btn-ghost btn-block" href="${waLink(t('plan.waLanding'))}" target="_blank" rel="noopener">${icon('send')} ${t('plan.requestTrial')}</a>
      </div>
    </div>
    <footer class="footer"><a href="privacy.html">${t('r_landing.40')}</a><a href="terms.html">${t('r_landing.41')}</a><a href="mailto:${CONFIG.supportEmail}">${t('r_landing.42')}</a><span>© ${new Date().getFullYear()} ${t('r_landing.43')}</span></footer>
  </div>`;
  return {html, mount(root){
    const demoDesign={shape:'stamps',bg:'#6B3F26',fg:'#FFF6EC',accent:'#F2C894',emoji:'☕',logo:null};
    const demoBiz={name:t('r_landing.15')};
    const draw=()=>{
      const pts=demoMode.v==='points';
      $('#demoPass',root).innerHTML=passHTML({d:demoDesign,b:demoBiz,p:{type:demoMode.v,required:pts?500:8},count:pts?380:6,qr:false});
      $('#demoNotif',root).querySelector('.nt').innerHTML = `<b>${t('r_landing.15')} <em>${t('r_landing.16')}</em></b>${pts?t('r_landing.44'):t('r_landing.45')}`;
      const n=$('#demoNotif',root); n.style.animation='none'; n.offsetHeight; n.style.animation='';
    };
    bindSeg(root,'demoMode',v=>{demoMode.v=v;draw();});
    draw();
    const tt=new Date(); $('#lockTime',root).textContent=`${tt.getHours()%12||12}:${String(tt.getMinutes()).padStart(2,'0')}`;
    $('#tryDemo',root).onclick=()=>{ loadDemo(); toast(t('r_landing.46')); go('#/app/home'); };
  }};
});

/* ---------- Auth (sign-up / sign-in) ---------- */
route('auth',()=>{
  if(S.cloud&&S.user) return redirect('#/app/home');
  let mode=uiState.authMode;
  const form=()=>`<form id="authForm" class="stack" autocomplete="on">
      ${mode!=='in'?`<div class="field"><label for="a_name">${t('r_auth.1')}</label><input class="input" id="a_name" name="name" required maxlength="40" autocomplete="name" placeholder="${t('r_auth.2')}"></div>`:''}
      ${mode==='up'?`<div class="field"><label for="a_biz">${t('r_auth.3')}</label><input class="input" id="a_biz" name="biz" required maxlength="40" placeholder="${t('r_auth.4')}"></div>`:''}
      ${mode==='team'?`<div class="field"><label for="a_code">${t('r_auth.code')}</label><input class="input ltr" style="text-align:left;text-transform:uppercase" id="a_code" name="code" required maxlength="16" autocomplete="off" spellcheck="false"><span class="hint">${t('r_auth.codeh')}</span></div>`:''}
      <div class="field"><label for="a_email">${t('r_auth.13')}</label><input class="input ltr" style="text-align:left" id="a_email" name="email" type="email" required autocomplete="email" placeholder="you@example.com"></div>
      <div class="field"><label for="a_pw">${t('r_auth.14')}</label><input class="input ltr" style="text-align:left" id="a_pw" name="password" type="password" required minlength="8" autocomplete="${mode!=='in'?'new-password':'current-password'}" ><span class="hint">8 ${t('r_auth.15')}</span></div>
      ${mode==='up'?`<div class="field"><label>${t('r_auth.5')}</label>${countrySelect('country','IQ')}<span class="hint">${t('r_auth.6')}</span></div>
      `:''}
      ${mode!=='in'?`<label class="check-row"><input type="checkbox" required> <span>${t('r_auth.7')} <a class="link" href="#/terms">${t('r_auth.8')}</a> ${t('r_auth.9')}<a class="link" href="#/privacy">${t('r_auth.10')}</a>.</span></label>`:''}
      <button class="btn btn-primary btn-block" type="submit">${mode==='up'?t('r_auth.11'):mode==='team'?t('r_auth.teamBtn'):t('r_auth.12')}</button>
      ${mode==='in'?`<button type="button" class="btn btn-ghost btn-block" id="forgot">${t('r_auth.forgot')}</button>`:''}
    </form>`;
  return {html:`<div class="view">
    ${topbar('',{back:'#/',lang:true})}
    <div class="body">
      ${brandHTML()}
      <div><h2 class="h-lg" id="authT"></h2><p class="muted small" id="authS"></p></div>
      ${seg('authMode',[['up',t('r_auth.16')],['team',t('r_auth.team')],['in',t('r_auth.17')]],'up')}
      <div id="formHost"></div>
      <div id="authMsg"></div>
    </div></div>`,
  mount(root){
    const draw=()=>{
      $('#authT',root).textContent=mode==='up'?t('r_auth.18'):mode==='team'?t('r_auth.teamT'):t('r_auth.19');
      $('#authS',root).textContent=mode==='up'?t('r_auth.20'):mode==='team'?t('r_auth.teamS'):t('r_auth.21');
      $('#formHost',root).innerHTML=form(); $('#authMsg',root).innerHTML=''; wire();
    };
    const wire=()=>{ $('#authForm',root).onsubmit=submit; if($('#forgot',root)) $('#forgot',root).onclick=forgotSheet; };
    const forgotSheet=()=>openSheet(t('r_auth.forgot'),`<form id="ff" class="stack"><p class="small muted">${t('r_auth.forgotT')}</p>
        <div class="field"><label>${t('r_auth.13')}</label><input class="input ltr" style="text-align:left" name="email" type="email" required autocomplete="email"></div>
        <button class="btn btn-primary btn-block" type="submit">${t('r_auth.forgotSend')}</button></form>`,'',
      sh=>{ const em=$('#authForm [name=email]',root); if(em&&em.value) $('#ff [name=email]',sh).value=em.value;
        $('#ff',sh).onsubmit=async e=>{ e.preventDefault(); const email=new FormData(e.target).get('email').trim(); if(!SB) return;
          try{ localStorage.setItem('mahalli:recovery',String(Date.now()));
            const {error}=await SB.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname}); if(error) throw error;
            closeSheet(); toast(t('r_auth.forgotSent')); }catch(err){ toast(errMsg(err)); } }; });
    const submit=async e=>{
      e.preventDefault();
      if(!SB){ toast(t('r_auth.22')); return; }
      const f=new FormData(e.target), btn=$('button[type=submit]',e.target); btn.disabled=true;
      const email=f.get('email').trim(), password=f.get('password');
      const personName=mode==='in'?'':String(f.get('name')||'').trim(), shopName=mode==='up'?String(f.get('biz')||'').trim():'';
      try{
        // `required` accepts spaces only: refuse a blank owner/shop name before anything is sent or created
        if(mode!=='in'&&!personName||mode==='up'&&!shopName) throw new Error('name required');
        if(mode==='team'){
          // team member: own account + one-time invite code from the owner; loadCloud() claims the code
          localStorage.setItem('mahalli:invite',String(f.get('code')).trim().toUpperCase());
          let {data,error}=await SB.auth.signUp({email,password,options:{emailRedirectTo:location.origin+location.pathname,data:{name:personName,team:true}}});
          if(error) throw error;
          if(data.user&&data.user.identities&&data.user.identities.length===0){   // account exists: sign in instead
            ({data,error}=await SB.auth.signInWithPassword({email,password})); if(error) throw error;
          }
          if(data.session){ try{ await loadCloud(data.user); }catch(err){ dropInvite(); try{ await SB.auth.signOut(); }catch(_){} throw err; } return go('#/app/customers'); }
          $('#formHost',root).innerHTML=''; $('#authMsg',root).innerHTML=`<div class="card stack center"><div class="success-ic">${icon('check')}</div><h3 class="h-md">${t('r_auth.23')}</h3>
            <p class="small muted">${t('r_auth.24')} <b class="ltr">${esc(email)}</b>. ${t('r_auth.25')}</p>
            <button class="btn btn-ghost btn-block" id="toSignIn">${t('r_auth.26')}</button></div>`;
          $('#toSignIn',root).onclick=()=>{ mode='in'; $$('[data-seg=authMode] button',root).forEach(b=>b.classList.toggle('on',b.dataset.v==='in')); draw(); };
        }else if(mode==='up'){
          const c=country(f.get('country'));
          const {data,error}=await SB.auth.signUp({email,password,options:{emailRedirectTo:location.origin+location.pathname,
            data:{name:personName,biz:shopName,country:c.code}}});
          if(error) throw error;
          if(data.user&&data.user.identities&&data.user.identities.length===0) throw new Error('already registered');
          if(data.session){ await loadCloud(data.user); return go('#/onboard/1'); }
          $('#formHost',root).innerHTML=''; $('#authMsg',root).innerHTML=`<div class="card stack center"><div class="success-ic">${icon('check')}</div><h3 class="h-md">${t('r_auth.23')}</h3>
            <p class="small muted">${t('r_auth.24')} <b class="ltr">${esc(email)}</b>. ${t('r_auth.25')}</p>
            <button class="btn btn-ghost btn-block" id="toSignIn">${t('r_auth.26')}</button></div>`;
          $('#toSignIn',root).onclick=()=>{ mode='in'; $$('[data-seg=authMode] button',root).forEach(b=>b.classList.toggle('on',b.dataset.v==='in')); draw(); };
        }else{
          const {data,error}=await SB.auth.signInWithPassword({email,password});
          if(error) throw error;
          await loadCloud(data.user); go(!isOwner()?'#/app/customers':S.onboarded?'#/app/home':'#/onboard/1');
        }
      }catch(err){ btn.disabled=false; toast(errMsg(err)); }
    };
    bindSeg(root,'authMode',v=>{ mode=uiState.authMode=v; draw(); });
    draw();
  }};
});

/* ---------- Onboarding ---------- */
const obHeader=(n,back)=>`<header class="topbar"><a class="icon-btn" href="${back}" aria-label="${t('obHeader.1')}">${icon('back')}</a>
  <div class="ob-progress">${[1,2,3].map(i=>`<i class="${i<=n?'on':''}"></i>`).join('')}</div><span class="tiny muted">${n}/3</span>${langToggleHTML()}</header>`;

route('onboard/1',()=>{
  if(!S.user) return redirect('#/auth');
  return {html:`<div class="view">${obHeader(1,'#/auth')}
    <div class="body with-bar">
      <div><h2 class="h-lg">${t('r_onboard_1.1')}</h2><p class="muted small">${t('r_onboard_1.2')}</p></div>
      <div class="type-grid">${BUSINESS_TYPES.map(tt=>`<button class="type-tile ${S.business.type===tt.id?'on':''}" data-t="${tt.id}"><span class="e">${emojiHTML(tt.e)}</span>${tt.label}</button>`).join('')}</div>
    </div>
    <div class="actionbar"><button class="btn btn-primary" id="next" ${S.business.type?'':'disabled'}>${t('r_onboard_1.3')}</button></div></div>`,
  mount(root){
    $('.type-grid',root).onclick=e=>{ const b=e.target.closest('.type-tile'); if(!b) return;
      $$('.type-tile',root).forEach(x=>x.classList.toggle('on',x===b)); S.business.type=b.dataset.t;
      const tt=typeOf(b.dataset.t); if(tt && tt.id!=='other') S.design.emoji=tt.e; save(); $('#next',root).disabled=false; };
    $('#next',root).onclick=()=>go('#/onboard/2');
  }};
});

route('onboard/2',()=>{
  if(!S.user) return redirect('#/auth');
  const opt=(id,tt,d,ex)=>`<button class="choice ${S.program.type===id?'on':''}" data-t="${id}"><span class="check">${icon('check')}</span>
    <span class="t">${tt}</span><span class="d">${d}</span><span class="pill" style="align-self:flex-start;margin-top:4px">${ex}</span></button>`;
  return {html:`<div class="view">${obHeader(2,'#/onboard/1')}
    <div class="body with-bar">
      <div><h2 class="h-lg">${t('r_onboard_2.7')}</h2><p class="muted small">${t('r_onboard_2.8')}</p></div>
      <div class="stack">
        ${opt('stamps',t('r_onboard_2.1'),t('r_onboard_2.2'),t('r_onboard_2.3'))}
        ${opt('points',t('r_onboard_2.4'),t('r_onboard_2.5'),t('r_onboard_2.6'))}
      </div>
      <div id="obPrev"></div>
    </div>
    <div class="actionbar"><a class="btn btn-ghost" href="#/onboard/1">${t('r_onboard_2.9')}</a><button class="btn btn-primary" id="next">${t('r_onboard_2.10')}</button></div></div>`,
  mount(root){
    const draw=()=>$('#obPrev',root).innerHTML=passHTML({qr:false,count:S.program.type==='points'?60:5,p:{...S.program,required:S.program.type==='points'?100:8}});
    $('.stack',root).onclick=e=>{ const b=e.target.closest('.choice'); if(!b) return; $$('.choice',root).forEach(x=>x.classList.toggle('on',x===b));
      S.program.type=b.dataset.t; S.program.required=S.program.type==='points'?100:8; save(); draw(); };
    draw();
    $('#next',root).onclick=()=>go('#/onboard/3');
  }};
});

route('onboard/3',()=>{
  if(!S.user) return redirect('#/auth');
  return {html:`<div class="view">${obHeader(3,'#/onboard/2')}
    <div class="body with-bar">
      <div><h2 class="h-lg">${t('r_onboard_3.2')}</h2><p class="muted small">${t('r_onboard_3.3')}</p></div>
      <div id="prev"></div>
      <div class="field"><span class="label">${t('r_onboard_3.4')}</span><div class="palettes">${PALETTES.map((p,i)=>`<button data-i="${i}" class="${p.bg===S.design.bg?'on':''}" aria-label="${t('r_onboard_3.1')} ${i+1}"><i style="background:${p.bg}"></i><i style="background:${p.accent}"></i><i style="background:${p.fg}"></i></button>`).join('')}</div></div>
    </div>
    <div class="actionbar"><button class="btn btn-ghost" id="later">${t('r_onboard_3.5')}</button><button class="btn btn-primary" id="done">${t('r_onboard_3.6')}</button></div></div>`,
  mount(root){
    const draw=()=>$('#prev',root).innerHTML=passHTML({name:shortName({first:S.user.name,last:''})});
    $('.palettes',root).onclick=e=>{ const b=e.target.closest('button'); if(!b) return; $$('.palettes button',root).forEach(x=>x.classList.toggle('on',x===b));
      Object.assign(S.design,PALETTES[+b.dataset.i]); save(); draw(); };
    draw();
    const finish=()=>{ S.onboarded=true; save(); toast(t('r_onboard_3.7')); go('#/app/home'); };
    $('#done',root).onclick=finish; $('#later',root).onclick=finish;
  }};
});

/* ---------- App: Home ---------- */
route('app/home',()=>{
  const steps=setupSteps(), done=steps.filter(s=>s.done).length;
  const week=[...Array(7)].map((_,i)=>{ const d=new Date(); d.setHours(0,0,0,0); d.setDate(d.getDate()-(6-i)); return d; });
  const counts=week.map(d=>S.events.filter(e=>e.kind==='earn'&&e.at>=+d&&e.at<+d+DAY).length);
  const max=Math.max(1,...counts);
  const dayNames=[t('r_app_home.1'),t('r_app_home.2'),t('r_app_home.3'),t('r_app_home.4'),t('r_app_home.5'),t('r_app_home.6'),t('r_app_home.7')];
  const earn7=counts.reduce((a,b)=>a+b,0);
  const returning=S.customers.filter(c=>c.earned>1).length;
  const near=S.customers.filter(SEGMENT_TEMPLATES[2].test);
  const drifting=S.customers.filter(c=>daysSince(c.lastVisit)>21);
  const pl=planState();
  return {html:`<div class="view">
    <header class="topbar"><img class="logo-full" style="height:52px" src="assets/logo-full.png" alt="${t('brandHTML.2')}">
      <h1>${t('r_app_home.17')} ${esc(S.user?.name||'')}<span class="sub">${esc(S.business.name)} · ${S.program.status==='active'?t('r_app_home.9'):t('r_app_home.10')}</span></h1>
      <a class="icon-btn" href="#/join/${esc(S.business.slug)}" aria-label="${t('r_app_home.18')}">${icon('eye')}</a>${langToggleHTML()}</header>
    <div class="body with-tabs">
      ${done<steps.length?`<div class="card">
        <div class="card-h"><div><h3 class="h-md">${t('r_app_home.12')}</h3><span class="small muted">${fmt(done)} ${t('r_app_home.13',{p0:fmt(steps.length)})}</span></div><span class="pill">${Math.round(done/steps.length*100)}%</span></div>
        <div class="progress"><i style="width:${done/steps.length*100}%"></i></div>
        <div class="steps" style="margin-top:6px">${steps.map((s,i)=>`<a class="step ${s.done?'done':''}" href="${s.href}"><span class="n">${s.done?icon('check'):i+1}</span><span class="tx"><b>${s.t}</b>${s.done?'':`<span>${s.d}</span>`}</span>${s.done?'':`<span class="btn btn-ghost btn-sm">${t('r_app_home.11')}</span>`}</a>`).join('')}</div>
      </div>`:''}

      ${!pl.ok?`<div class="promo"><div style="flex:1"><b>${pl.status==='pending'?t('plan.pendingT'):t('plan.expiredT')}</b><span>${pl.status==='pending'?t('plan.pendingS'):t('plan.expiredS')}</span></div><a class="btn btn-sm" href="#/app/subscription">${t('r_app_home.21')}</a></div>`
        :pl.soon?`<div class="promo"><div style="flex:1"><b>${t('plan.soonT',{p0:fmt(Math.max(0,pl.days))})}</b><span>${t('plan.soonS')}</span></div><a class="btn btn-sm" href="#/app/subscription">${t('r_app_home.21')}</a></div>`:''}

      <div class="kpis">
        <div class="kpi"><span class="l">${icon('users')} ${t('r_app_home.22')}</span><div class="v">${fmt(S.customers.length)}</div></div>
        <div class="kpi"><span class="l">${icon('sparkle')} ${S.program.type==='points'?t('r_app_home.14'):t('r_app_home.15')} ${t('r_app_home.23')}</span><div class="v">${fmt(earn7)}</div></div>
        <div class="kpi"><span class="l">${icon('gift')} ${t('r_app_home.24')}</span><div class="v">${fmt(S.customers.reduce((a,c)=>a+c.redeemed,0))}</div></div>
        <div class="kpi"><span class="l">${icon('chart')} ${t('r_app_home.25')}</span><div class="v">${S.customers.length?Math.round(returning/S.customers.length*100):0}%</div></div>
      </div>

      <div class="card">
        <div class="card-h"><h3 class="h-md">${t('r_app_home.26')}</h3><span class="pill">${fmt(earn7)}</span></div>
        <div class="bars">${counts.map((c,i)=>`<div class="bar ${i===6?'today':''}"><i style="height:${c/max*100}%"></i><span>${i===6?t('r_app_home.16'):dayNames[week[i].getDay()]}</span></div>`).join('')}</div>
      </div>

      <div class="section-t"><h3>${t('r_app_home.27')}</h3><a class="small muted" href="#/app/segments">${t('r_app_home.28')}</a></div>
      <div class="list">
        <a class="li" href="#/app/customers?f=near"><span class="ic">${icon('gift')}</span><span class="tx"><b>${fmt(near.length)} ${t('r_app_home.29')}</b><span>${t('r_app_home.30')}</span></span>${icon('chev','chev')}</a>
        <a class="li" href="#/app/customers?f=drifting"><span class="ic">${icon('clock')}</span><span class="tx"><b>${fmt(drifting.length)} ${t('r_app_home.31')}</b><span>${t('r_app_home.32')}</span></span>${icon('chev','chev')}</a>
        <button class="li" id="shareJoin"><span class="ic">${icon('qr')}</span><span class="tx"><b>${t('r_app_home.33')}</b><span>${t('r_app_home.34')}</span></span>${icon('chev','chev')}</button>
      </div>
    </div></div>`,
  mount(root){ $('#shareJoin',root).onclick=showJoinQR; }};
});

function showJoinQR(){
  const url=joinURL();
  openSheet(t('showJoinQR.1'),`
    ${S.program.status!=='active'?`<div class="promo" style="background:var(--warn);color:#3a2a00"><div style="flex:1"><b>${t('qr.draftT')}</b><span>${t('qr.draftS')}</span></div><a class="btn btn-sm" href="#/app/program" data-close-sheet>${t('qr.activate')}</a></div>`:''}
    <p class="small muted">${t('showJoinQR.2')}</p>
    <div class="card" style="background:#fff;color:#0b1b3a;display:flex;flex-direction:column;align-items:center;gap:10px;padding:22px">
      <b style="font-size:17px">${esc(S.business.name)}</b>
      <div style="width:200px">${qrSVG(url)}</div>
      <span style="font-size:13px">${t('showJoinQR.3')}</span>
    </div>
    <div class="field"><label>${t('showJoinQR.4')}</label><input class="input ltr" style="text-align:left;font-size:13px" readonly value="${esc(url)}"></div>`,
    `<button class="btn btn-ghost" id="cp">${icon('copy')} ${t('showJoinQR.6')}</button><a class="btn btn-primary" href="https://wa.me/?text=${encodeURIComponent(t('showJoinQR.5')+S.business.name+': '+url)}" target="_blank" rel="noopener">${icon('share')} ${t('showJoinQR.7')}</a>`,
    sh=>{ $('#cp',sh).onclick=()=>{ navigator.clipboard?.writeText(url).then(()=>toast(t('showJoinQR.8')),()=>toast(t('showJoinQR.9'))); }; });
}

/* ---------- App: Customers ---------- */
route('app/customers',(q)=>{
  const filters=[['all',t('r_app_customers.1'),()=>true],['near',t('r_app_customers.2'),SEGMENT_TEMPLATES[2].test],['reward',t('r_app_customers.3'),SEGMENT_TEMPLATES[3].test],['drifting',t('r_app_customers.4'),c=>daysSince(c.lastVisit)>21],['new',t('r_app_customers.5'),SEGMENT_TEMPLATES[5].test]];
  let f=q.get('f')||'all', term='', shown=100;
  return {html:`<div class="view">
    ${topbar(t('r_app_customers.6'),{sub:`${fmt(S.customers.length)} ${t('r_app_customers.7')}`,actions:`<button class="icon-btn" id="qrBtn" aria-label="${t('r_app_customers.8')}">${icon('qr')}</button>${isOwner()?`<button class="icon-btn" id="expBtn" aria-label="${t('r_app_customers.exp')}">${icon('send')}</button>`:''}<button class="icon-btn" id="addBtn" aria-label="${t('r_app_customers.9')}">${icon('userplus')}</button>`})}
    <div class="body with-tabs">
      <div class="search">${icon('search')}<input class="input" id="q" placeholder="${t('r_app_customers.10')}"></div>
      <div class="chips" id="chips"></div>
      <div id="list"></div>
    </div></div>`,
  mount(root){
    const draw=()=>{
      const fn=filters.find(x=>x[0]===f)[2];
      $('#chips',root).innerHTML=filters.map(([k,l,tt])=>`<button class="chip ${k===f?'on':''}" data-f="${k}">${l}<em>${fmt(S.customers.filter(tt).length)}</em></button>`).join('');
      const all=S.customers.filter(fn).filter(c=>!term||(fullName(c)+c.phone+c.code).toLowerCase().includes(term)), items=all.slice(0,shown);
      $('#list',root).innerHTML = items.length? `<div class="list">${items.map(c=>`<button class="li" data-c="${c.id}"><span class="avatar">${esc(initials(c))}</span>
        <span class="tx"><b>${esc(fullName(c))}</b><span>${c.rewards?t('r_app_customers.11'):''}${fmt(c.balance)}/${fmt(S.program.required)} ${unitLabel()} · ${c.lastVisit?relTime(c.lastVisit):t('r_app_customers.12')}</span></span>
        <span style="width:44px"><span class="progress" style="display:block;height:6px"><i style="width:${c.balance/S.program.required*100}%"></i></span></span></button>`).join('')}</div>${all.length>shown?`<button class="btn btn-ghost btn-block" id="moreC" style="margin-top:8px">${t('r_app_customers.more')} (${fmt(all.length-shown)})</button>`:''}`
        : `<div class="empty"><div class="ic">${icon('users')}</div><b>${S.customers.length?t('r_app_customers.13'):t('r_app_customers.14')}</b><span>${S.customers.length?t('r_app_customers.15'):t('r_app_customers.16')}</span>${S.customers.length?'':`<button class="btn btn-primary btn-sm" style="margin-top:8px" id="emptyAdd">${icon('plus')} ${t('r_app_customers.9')}</button>`}</div>`;
      $('#emptyAdd',root)&&($('#emptyAdd',root).onclick=addCustomerSheet);
    };
    this.refresh=draw;
    $('#chips',root).onclick=e=>{const b=e.target.closest('.chip'); if(b){f=b.dataset.f;shown=100;draw();}};
    $('#q',root).oninput=e=>{term=e.target.value.trim().toLowerCase();shown=100;draw();};
    $('#list',root).onclick=e=>{ if(e.target.closest('#moreC')){ shown+=100; draw(); return; } const b=e.target.closest('[data-c]'); if(b) customerSheet(S.customers.find(c=>c.id===b.dataset.c), draw);};
    $('#addBtn',root).onclick=()=>addCustomerSheet(draw);
    if($('#expBtn',root)) $('#expBtn',root).onclick=exportCustomersCSV;
    $('#qrBtn',root).onclick=showJoinQR;
    draw();
  }};
});

function addCustomerSheet(after){
  openSheet(t('addCustomerSheet.1'),`
    <form id="cf" class="stack">
      <div class="grid-2"><div class="field"><label>${t('addCustomerSheet.4')}</label><input class="input" name="first" required maxlength="30"></div>
      <div class="field"><label>${t('addCustomerSheet.5')}</label><input class="input" name="last" maxlength="30"></div></div>
      <div class="field"><label>${t('addCustomerSheet.6')}</label><div class="phone-row">${countrySelect('cc',S.business.country,{dial:true})}<input class="input" name="phone" type="tel" inputmode="tel" required placeholder="7XX XXX XXXX"></div></div>
      <div class="field"><label>${t('addCustomerSheet.7')} <span class="muted">${t('addCustomerSheet.8')}</span></label><input class="input ltr" style="text-align:left" name="email" type="email"><span class="hint">${t('addCustomerSheet.9')}</span></div>
      <div class="field"><label>${t('addCustomerSheet.10')} <span class="muted">${t('addCustomerSheet.8')}</span></label><input class="input" name="birthday" type="date"></div>
      <div class="field"><span class="label">${t('addCustomerSheet.11')} <span class="muted">${t('addCustomerSheet.8')}</span></span>${seg('gender',[['m',t('addCustomerSheet.2')],['f',t('addCustomerSheet.3')]],'')}</div>
    </form>`,
    `<button class="btn btn-ghost" data-close-sheet>${t('addCustomerSheet.12')}</button><button class="btn btn-primary" id="save">${t('addCustomerSheet.1')}</button>`,
    sh=>{
      let gender=''; bindSeg(sh,'gender',v=>gender=v);
      $('#save',sh).onclick=async()=>{
        const form=$('#cf',sh); if(!form.reportValidity()) return;
        const fd=new FormData(form), btn=$('#save',sh), phone=normPhone(fd.get('phone')), cc=fd.get('cc');
        if(!validPhone(phone)) return toast(t('addCustomerSheet.13'));
        const dup=S.customers.find(x=>x.cc===cc&&x.phone===phone);
        if(dup){ closeSheet(); toast(t('addCustomerSheet.14')); return customerSheet(dup,after); }
        btn.disabled=true;
        try{
          const c=await addCustomer({first:fd.get('first'),last:fd.get('last'),phone,cc,email:fd.get('email'),gender});
          closeSheet(); toast(t('addCustomerSheet.15')); after&&after(); sendCardSheet(c);
        }catch(e){ btn.disabled=false; toast(errMsg(e)); }
      };
    });
}
function sendCardSheet(c){
  const url=joinURL()+'?m='+c.code;
  const cc=country(c.cc);
  const wa=`https://wa.me/${(cc.dial+c.phone).replace(/\D/g,'')}?text=${encodeURIComponent(`${t('sendCardSheet.1',{p0:c.first,p1:S.business.name})} ${url}`)}`;
  openSheet(t('sendCardSheet.2'),`${passHTML({name:shortName(c),count:c.balance,code:c.code})}
    <p class="small muted center">${t('sendCardSheet.3',{p0:esc(c.first)})} Google Wallet.</p>`,
    `<button class="btn btn-ghost" id="cp">${icon('copy')} ${t('sendCardSheet.4')}</button><a class="btn btn-primary" href="${wa}" target="_blank" rel="noopener">${icon('send')} ${t('sendCardSheet.5')}</a>`,
    sh=>{ $('#cp',sh).onclick=()=>navigator.clipboard?.writeText(url).then(()=>toast(t('sendCardSheet.6')),()=>{}); });
}
function customerSheet(c,after){
  if(!c) return;
  const hist=S.events.filter(e=>e.cid===c.id).sort((a,b)=>b.at-a.at).slice(0,6);
  const label={join:t('customerSheet.1'),earn:`+${S.program.type==='points'?t('customerSheet.2'):t('customerSheet.3')}`,redeem:t('customerSheet.4')};
  openSheet(esc(fullName(c)),`
    ${passHTML({name:shortName(c),count:c.balance,code:c.code})}
    <div class="stats3">
      <div class="kpi"><span class="l" style="justify-content:center">${t('customerSheet.7')}</span><div class="v">${fmt(S.events.filter(e=>e.cid===c.id&&e.kind==='earn').length)}</div></div>
      <div class="kpi"><span class="l" style="justify-content:center">${t('customerSheet.8')}</span><div class="v">${fmt(c.rewards)}</div></div>
      <div class="kpi"><span class="l" style="justify-content:center">${t('customerSheet.9')}</span><div class="v">${fmt(c.redeemed)}</div></div>
    </div>
    <div class="list">
      <div class="li"><span class="ic">${icon('phone')}</span><span class="tx"><b class="ltr align-s">${country(c.cc).dial} ${esc(c.phone)}</b><span>${t('customerSheet.10')} ${relTime(c.joined)} · ${c.source==='qr'?t('customerSheet.5'):t('customerSheet.6')}</span></span></div>
      ${hist.map(e=>`<div class="li"><span class="ic">${icon(e.kind==='redeem'?'gift':e.kind==='join'?'userplus':'sparkle')}</span><span class="tx"><b>${label[e.kind]}${e.kind==='earn'&&e.amount>1?' '+fmt(e.amount):''}</b><span>${relTime(e.at)}</span></span></div>`).join('')}
    </div>`,
    `<button class="btn btn-primary cs-act" id="stamp">${icon('scan')} ${t('customerSheet.12')}</button><button class="btn btn-ghost cs-act" id="send">${icon('send')} ${t('customerSheet.11')}</button>`,
    sh=>{ $('#send',sh).onclick=()=>sendCardSheet(c); $('#stamp',sh).onclick=()=>serveCustomer(c,after); });
}
// editCustomerSheet / resetPasswordSheet / deleteCustomerSheet are kept (and their RPCs unchanged) but have no button
// in the customer details sheet any more (owner decision, Dec 2026).
/* eslint-disable no-unused-vars */
function editCustomerSheet(c,after){
  openSheet(t('customerSheet.edit'),`<form id="ef" class="stack"><div class="grid-2">
      <div class="field"><label>${t('r_join.17')}</label><input class="input" name="first" required maxlength="30" value="${esc(c.first)}"></div>
      <div class="field"><label>${t('r_join.18')}</label><input class="input" name="last" maxlength="30" value="${esc(c.last)}"></div></div>
    <button class="btn btn-primary btn-block" type="submit">${t('customerSheet.save')}</button></form>`,'',
    sh=>{ $('#ef',sh).onsubmit=async e=>{ e.preventDefault(); const fd=new FormData(e.target), first=fd.get('first').trim(), last=(fd.get('last')||'').trim();
      if(!first) return;
      try{
        if(isCloud()){ const {error}=await SB.rpc('update_customer',{p_customer:c.id,p_first:first,p_last:last,p_birthday:c.birthday||null}); if(error) throw error; }
        c.first=first; c.last=last; if(!isCloud()) save();
        closeSheet(); toast(t('customerSheet.saved')); if(after) after();
      }catch(err){ toast(errMsg(err)); } }; });
}
function resetPasswordSheet(c){
  openSheet(t('customerSheet.pw'),`<div class="empty" style="padding:8px"><div class="ic">${icon('shield')}</div><b>${esc(fullName(c))}</b><span>${t('customerSheet.pwq')}</span></div>`,
    `<button class="btn btn-ghost" data-close-sheet>${t('customerSheet.cancel')}</button><button class="btn btn-primary" id="yes">${t('customerSheet.pw')}</button>`,
    sh=>{ $('#yes',sh).onclick=async()=>{ try{
      const {data,error}=await SB.rpc('reset_member_password',{p_customer:c.id}); if(error) throw error;
      closeSheet();
      openSheet(t('customerSheet.pw'),`<p class="small muted">${t('customerSheet.pwNote')}</p><div class="card center"><b class="ltr" style="font-size:22px;letter-spacing:2px">${esc(String(data))}</b></div>`,
        `<button class="btn btn-primary" data-close-sheet>${t('r_app_team.done')}</button>`);
    }catch(err){ toast(errMsg(err)); } }; });
}
function deleteCustomerSheet(c,after){
  openSheet(t('customerSheet.del'),`<div class="empty" style="padding:8px"><div class="ic">${icon('trash')}</div><b>${esc(fullName(c))}</b><span>${t('customerSheet.delq')}</span></div>`,
    `<button class="btn btn-ghost" data-close-sheet>${t('customerSheet.cancel')}</button><button class="btn btn-primary" id="yes">${t('customerSheet.del')}</button>`,
    sh=>{ $('#yes',sh).onclick=async()=>{ try{
      if(isCloud()){ const {error}=await SB.rpc('delete_customer',{p_customer:c.id}); if(error) throw error; }
      S.customers=S.customers.filter(x=>x.id!==c.id); S.events=S.events.filter(e=>e.cid!==c.id); if(!isCloud()) save();
      closeSheet(); toast(t('customerSheet.deleted')); if(after) after();
    }catch(err){ toast(errMsg(err)); } }; });
}
/* eslint-enable no-unused-vars */
function exportCustomersCSV(){
  const cell=v=>{ let x=String(v??''); if(/^[=+\-@\t\r]/.test(x)) x="'"+x; return '"'+x.replace(/"/g,'""')+'"'; };   // quotes + spreadsheet-formula guard
  const rows=[['first_name','last_name','phone','country','balance','rewards','redeemed','joined','last_visit']].concat(S.customers.map(c=>[c.first,c.last,(country(c.cc).dial||'')+c.phone,c.cc,c.balance,c.rewards,c.redeemed,new Date(c.joined).toISOString(),c.lastVisit?new Date(c.lastVisit).toISOString():'']));
  const blob=new Blob(['\ufeff'+rows.map(r=>r.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='customers.csv'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}

/* ---------- App: Scan (cashier tool) ---------- */
let camStream=null, camTimer=null;
function stopCamera(){ if(camTimer){cancelAnimationFrame(camTimer);camTimer=null;} if(camStream){camStream.getTracks().forEach(tt=>tt.stop());camStream=null;} }

route('app/scan',()=>({html:`<div class="view">
    ${topbar(t('r_app_scan.1'),{sub:t('r_app_scan.2')})}
    <div class="body with-tabs">
      <div class="scanner" id="scanner"><div class="frame"></div><div class="msg">${icon('camera')}<div>${t('r_app_scan.4')}</div></div></div>
      <button class="btn btn-primary btn-block" id="cam">${icon('camera')} ${t('r_app_scan.5')}</button>
      <div class="divider"></div>
      <div class="field"><label>${t('r_app_scan.6')}</label>
        <div class="row"><input class="input ltr" id="code" style="text-align:left" placeholder="M-XXXXXXXX"><button class="btn btn-ghost" id="find" style="min-height:48px">${t('r_app_scan.7')}</button></div></div>
      ${S.customers.length?`<div class="section-t"><h3>${t('r_app_scan.3')}</h3></div>
      <div class="list">${[...S.customers].sort((a,b)=>(b.lastVisit||b.joined)-(a.lastVisit||a.joined)).slice(0,4).map(c=>`<button class="li" data-c="${c.id}"><span class="avatar">${esc(initials(c))}</span><span class="tx"><b>${esc(fullName(c))}</b><span class="ltr align-s">${c.code}</span></span>${icon('chev','chev')}</button>`).join('')}</div>`:''}
    </div></div>`,
  mount(root){
    const find=v=>{ v=(v||'').trim().toUpperCase().replace(/\s/g,''); const m=v.match(/M-[A-Z0-9]{8,32}/); const key=m?m[0]:v;
      return S.customers.find(c=>c.code===key || (key.length>5 && (country(c.cc).dial+c.phone).replace(/\D/g,'').endsWith(key.replace(/\D/g,'')))); };
    const open=v=>{ const c=find(v); if(c){ stopCamera(); serveCustomer(c); } else toast(t('r_app_scan.8')); };
    $('#find',root).onclick=()=>open($('#code',root).value);
    $('#code',root).onkeydown=e=>{ if(e.key==='Enter') open(e.target.value); };
    root.addEventListener('click',e=>{ const b=e.target.closest('[data-c]'); if(b) serveCustomer(S.customers.find(c=>c.id===b.dataset.c)); });
    $('#cam',root).onclick=async()=>{
      const box=$('#scanner',root);
      if(!('BarcodeDetector' in window) || !navigator.mediaDevices?.getUserMedia){
        box.querySelector('.msg').innerHTML=`${icon('camera')}<div>${t('r_app_scan.9')}</div>`; return; }
      try{
        camStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}});
        box.querySelector('.msg')?.remove();
        const v=document.createElement('video'); v.playsInline=true; v.muted=true; v.srcObject=camStream; box.prepend(v); await v.play();
        box.insertAdjacentHTML('beforeend','<div class="laser"></div>');
        const det=new BarcodeDetector({formats:['qr_code']});
        const tick=async()=>{ if(!camStream) return; try{ const r=await det.detect(v); if(r[0]){ open(r[0].rawValue); return; } }catch(e){} camTimer=requestAnimationFrame(tick); };
        tick();
      }catch(e){ toast(t('r_app_scan.10')); }
    };
  }, unmount:stopCamera}));

function serveCustomer(c,after){
  if(!c) return;
  const p=S.program, pts=p.type==='points';
  const render=(pop=-1)=>`${passHTML({name:shortName(c),count:c.balance,code:c.code,qr:false,popIndex:pop})}
    ${c.rewards?`<div class="promo"><span style="font-size:28px">🎁</span><div style="flex:1"><b>${fmt(c.rewards)} ${t('serveCustomer.1')}</b><span>${esc(rewardText())}</span></div><button class="btn btn-sm" id="redeem">${t('serveCustomer.2')}</button></div>`:''}
    ${pts?`<div class="field"><label>${t('serveCustomer.3')} (${S.business.currency})</label><input class="input ltr" id="amt" type="number" min="0" inputmode="decimal" style="text-align:left" placeholder="0"><span class="hint">${t('serveCustomer.4',{p0:fmt(p.pointsPerUnit),p1:S.business.currency})}</span></div>`
         :''}`;   // stamps: no quantity control. One successful scan is exactly one stamp (the server enforces it too)
  openSheet(esc(fullName(c)),`<div id="srv">${render()}</div>`,
    `<button class="btn btn-ghost" data-close-sheet>${t('serveCustomer.8')}</button><button class="btn btn-primary" id="go">${icon('check')} ${pts?t('serveCustomer.6'):t('serveCustomer.7')}</button>`,
    sh=>{
      const ctx={op:null,inflight:null}; let stamped=false;   // stamped: this scan has already produced its stamp
      const opErr=e=>toast(isNetErr(e)?t('op.retry'):errMsg(e));
      const wire=()=>{
        $('#redeem',sh)&&($('#redeem',sh).onclick=async()=>{ let res; try{ res=await runOp(ctx,'redeem',c,1,id=>redeem(c,id)); }catch(e){ return opErr(e); }
          if(res.stopped){ $('#srv',sh).innerHTML=render(); wire(); after&&after(); return; } toast(t('serveCustomer.9')); $('#srv',sh).innerHTML=render(); wire(); after&&after(); });
      };
      wire();
      $('#go',sh).onclick=async()=>{
        if(p.status!=='active'){ toast(t('serveCustomer.10')); return; }
        if(stamped) return;   // a stamp is awarded once per scan: to stamp again, scan again
        let amount=1;
        if(pts){ const v=+($('#amt',sh).value||0); amount=Math.floor(v/(p.pointsPerUnit||1)); if(amount<1){ toast(t('serveCustomer.11')); return; } }
        const before=c.balance; let got;
        const goBtn=$('#go',sh); goBtn.disabled=true;
        let res;
        try{ res=await runOp(ctx,'earn',c,amount,id=>earn(c,amount,id)); }catch(e){ goBtn.disabled=false; return opErr(e); }
        goBtn.disabled=false;
        if(res.stopped){ $('#srv',sh).innerHTML=render(); wire(); after&&after(); return; }
        got=res.out;
        if(!pts){ stamped=true; goBtn.disabled=true; }   // confirmed by the server: the button stays off until the next scan
        $('#srv',sh).innerHTML=render(got?-1:Math.min(before+amount-1,p.required-1)); wire();
        // shown only now, after the backend has confirmed the transaction
        toast(pts?(got?`${t('serveCustomer.15',{p0:got>1?fmt(got)+t('serveCustomer.12'):t('serveCustomer.13')})} 🎉`:`${t('serveCustomer.14')} ${fmt(amount)} ${unitLabel()}`)
                 :`${t('serveCustomer.stampOk')}${got?` ${t('serveCustomer.15',{p0:got>1?fmt(got)+t('serveCustomer.12'):t('serveCustomer.13')})} 🎉`:''}`);
        after&&after();
      };
    });
}

/* ---------- App: Campaigns ---------- */
route('app/campaigns',()=>{
  const audiences=[{id:'all',title:t('r_app_campaigns.1'),test:()=>true},{id:'custom',title:t('r_app_campaigns.2'),test:()=>false},...SEGMENT_TEMPLATES.map(tt=>({id:tt.id,title:tt.title,test:tt.test})),...S.segments.map(s=>({id:s.id,title:segTitle(s),test:SEGMENT_TEMPLATES.find(tt=>tt.id===s.base)?.test||(()=>true)}))];
  const st={aud:'all',when:'now',ids:new Set()};
  return {html:`<div class="view">
    ${topbar(t('r_app_campaigns.3'),{sub:t('r_app_campaigns.4')})}
    <div class="body with-tabs">
      <div class="card stack">
        <div class="field"><label>${t('r_app_campaigns.9')}</label><select class="select" id="aud">${audiences.map(a=>`<option value="${a.id}">${esc(a.title)}</option>`).join('')}</select>
          <span class="hint" id="audCount"></span></div>
        <div class="field"><label>${t('r_app_campaigns.10')}</label><input class="input" id="cname" maxlength="40" placeholder="${t('r_app_campaigns.11')}"><span class="hint">${t('r_app_campaigns.12')}</span></div>
        <div class="field"><div class="row-between"><label>${t('r_app_campaigns.13')}</label>${counterOf('',180)}</div><textarea class="textarea" id="ctext" data-max="180" maxlength="180" placeholder="${t('r_app_campaigns.14')} ☕"></textarea><span class="hint">${t('r_app_campaigns.15')}</span></div>
        ${S.cloud&&!CONFIG.scheduledCampaigns?`<p class="tiny muted">${t('r_app_campaigns.5')}</p>`
      :`<div class="field"><span class="label">${t('r_app_campaigns.8')}</span>${seg('when',[['now',t('r_app_campaigns.6')],['later',t('r_app_campaigns.7')]],'now')}<input class="input" type="datetime-local" id="whenAt" hidden></div>`}
      </div>
      <div class="section-t"><h3>${t('r_app_campaigns.16')}</h3></div>
      <div class="phone-mock"><div class="time">9:41</div><div class="date">${t('r_app_campaigns.17')}</div>
        <div class="notif"><div class="ap" style="background:${S.design.bg};color:${S.design.fg}">${esc(bizInitial())}</div><div class="nt"><b>${esc(S.business.name)} <em>${t('r_app_campaigns.18')}</em></b><span id="pv">${t('r_app_campaigns.19')}</span></div></div></div>
      <button class="btn btn-primary btn-block" id="sendC" disabled>${icon('send')} ${t('r_app_campaigns.20')}</button>
      <button class="btn btn-ghost btn-block" id="waC" disabled>${icon('send')} ${t('wa.send')}</button>
      <div class="section-t"><h3>${t('r_app_campaigns.21')}</h3></div>
      <div id="hist"></div>
    </div></div>`,
  mount(root){
    bindCounters(root);
    const recips=()=>st.aud==='custom'?S.customers.filter(c=>st.ids.has(c.id)):S.customers.filter(audiences.find(x=>x.id===st.aud).test);
    const cnt=()=>{ const n=recips().length; $('#audCount',root).textContent=st.aud==='custom'?`${fmt(n)} ${t('r_app_campaigns.22')}`:`${fmt(n)} ${t('r_app_campaigns.23')}`; return n; };
    const pick=()=>openSheet(t('r_app_campaigns.24'),`<div class="search"><input class="input" id="pq" placeholder="${t('r_app_campaigns.25')}"></div>
      <div class="row between"><span class="small muted" id="pc"></span><button class="btn btn-ghost btn-sm" id="pall">${t('r_app_campaigns.26')}</button></div><div class="list" id="pl"></div>`,
      `<button class="btn btn-primary" id="pok">${t('r_app_campaigns.27')}</button>`,sh=>{
        let term='';
        const draw=()=>{ const items=S.customers.filter(c=>!term||(fullName(c)+c.phone).toLowerCase().includes(term));
          $('#pl',sh).innerHTML=items.map(c=>`<label class="li"><input type="checkbox" data-id="${c.id}" ${st.ids.has(c.id)?'checked':''} style="width:20px;height:20px;accent-color:var(--ice-hi)"><span class="tx"><b>${esc(fullName(c))}</b><span class="ltr align-s">${country(c.cc).dial} ${esc(c.phone)}</span></span></label>`).join('')||t('r_app_campaigns.28');
          $('#pc',sh).textContent=`${fmt(st.ids.size)} ${t('r_app_campaigns.29')}`; };
        $('#pq',sh).oninput=e=>{term=e.target.value.trim().toLowerCase();draw();};
        $('#pl',sh).onchange=e=>{ const i=e.target.dataset.id; if(!i) return; e.target.checked?st.ids.add(i):st.ids.delete(i); $('#pc',sh).textContent=`${fmt(st.ids.size)} ${t('r_app_campaigns.29')}`; };
        $('#pall',sh).onclick=()=>{ S.customers.forEach(c=>st.ids.add(c.id)); draw(); };
        $('#pok',sh).onclick=()=>{ closeSheet(); cnt(); valid(); };
        draw(); });
    const valid=()=>{ $('#sendC',root).disabled=!$('#ctext',root).value.trim() || (st.when==='later'&&!$('#whenAt',root).value) || (st.aud==='custom'&&!st.ids.size);
      $('#waC',root).disabled=!$('#ctext',root).value.trim() || (st.aud==='custom'&&!st.ids.size); };
    // WhatsApp channel: works today for every customer with a phone number (one tap each, no paid API)
    $('#waC',root).onclick=()=>{ const text=$('#ctext',root).value.trim(); if(!text) return; const list=recips().filter(c=>c.phone);
      if(!list.length) return toast(t('r_app_campaigns.35'));
      const msg=`${S.business.name}: ${text}`, done=new Set();
      openSheet(t('wa.send'),`<p class="small muted">${t('wa.help',{p0:fmt(list.length)})}</p><div class="list" id="waList">${list.slice(0,300).map(c=>{
          const num=(country(c.cc).dial+c.phone).replace(/\D/g,'');
          return `<a class="li" data-w="${esc(c.id)}" href="https://wa.me/${num}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener"><span class="avatar">${esc(initials(c))}</span><span class="tx"><b>${esc(fullName(c))}</b><span class="ltr align-s">${esc(country(c.cc).dial)} ${esc(c.phone)}</span></span><span class="pill" data-st>${t('wa.open')}</span></a>`; }).join('')}</div>`,
        `<span class="tiny muted" id="waDone">0 / ${fmt(Math.min(list.length,300))}</span>`,
        sh=>{ $('#waList',sh).addEventListener('click',e=>{ const a=e.target.closest('[data-w]'); if(!a) return; done.add(a.dataset.w);
          const pill=$('[data-st]',a); pill.textContent=t('wa.sent'); pill.classList.add('ok'); $('#waDone',sh).textContent=`${fmt(done.size)} / ${fmt(Math.min(list.length,300))}`; }); }); };
    const hist=()=>{ $('#hist',root).innerHTML=S.campaigns.length?`<div class="list">${[...S.campaigns].reverse().map(c=>`<div class="li"><span class="ic">${icon(c.scheduled?'clock':'send')}</span><span class="tx"><b>${esc(c.name||t('r_app_campaigns.30'))}</b><span>${esc(c.text)}</span></span><span class="pill ${c.scheduled&&c.status!=='sent'?'warn':'ok'}">${c.status==='failed'?t('r_app_campaigns.failed'):c.scheduled&&c.status!=='sent'?t('r_app_campaigns.31'):fmt(c.count)+t('r_app_campaigns.32')}</span>${c.status==='scheduled'?`<button class="icon-btn" data-cx="${c.id}" aria-label="${t('r_app_campaigns.cancel')}">${icon('trash')}</button>`:''}</div>`).join('')}</div>`
      :`<div class="empty"><div class="ic">${icon('send')}</div><b>${t('r_app_campaigns.33')}</b><span>${t('r_app_campaigns.34')}</span></div>`; };
    $('#aud',root).onchange=e=>{st.aud=e.target.value; cnt(); valid(); if(st.aud==='custom') pick();};
    $('#ctext',root).oninput=e=>{ $('#pv',root).textContent=e.target.value||t('r_app_campaigns.19'); valid(); };
    $('#hist',root).onclick=e=>{ const b=e.target.closest('[data-cx]'); if(!b) return; S.campaigns=S.campaigns.filter(x=>x.id!==b.dataset.cx); save(); hist(); };
    bindSeg(root,'when',v=>{st.when=v;$('#whenAt',root).hidden=v!=='later';valid();});
    const whenAt=$('#whenAt',root); if(whenAt) whenAt.oninput=valid;
    $('#sendC',root).onclick=async()=>{
      const list=recips(), n=list.length, text=$('#ctext',root).value.trim(), name=$('#cname',root).value.trim();
      const btn=$('#sendC',root); let rec={id:uid(),name,text,audience:st.aud,count:n,at:Date.now(),scheduled:null};
      if(isCloud()){
        if(!n) return toast(t('r_app_campaigns.35'));
        if(CONFIG.scheduledCampaigns&&st.when==='later'){   // real scheduling: stored with a fixed audience, sent by the server when due
          const at=+new Date($('#whenAt',root).value);
          if(!(at>Date.now()+5*60000)) return toast(t('r_app_campaigns.sched5'));
          rec={...rec,scheduled:at,status:'scheduled',ids:list.map(c=>c.id)};
          S.campaigns.push(rec); save(); toast(t('r_app_campaigns.41'));
          $('#ctext',root).value=''; $('#cname',root).value=''; $('#pv',root).textContent=t('r_app_campaigns.19'); bindCounters(root); valid(); hist(); return;
        }
        btn.disabled=true;
        const r=await callWallet('message',{customer_ids:list.map(c=>c.id),header:S.business.name,body:text});
        if(r.error==='wallet_not_configured'){ btn.disabled=false; return toast(t('r_app_campaigns.36')); }
        if(r.error==='plan_inactive'){ btn.disabled=false; return toast(t('ERR_MAP.plan')); }
        if(r.error){ btn.disabled=false; return toast(t('r_app_campaigns.37')); }
        rec={...rec,count:r.sent,delivered:r.sent,failed:r.failed};
        toast(`${t('r_app_campaigns.38',{p0:fmt(r.sent)})}`+(r.not_in_wallet?` · ${fmt(r.not_in_wallet)} ${t('r_app_campaigns.39')}`:'')+(r.failed?` · ${fmt(r.failed)} ${t('r_app_campaigns.40')}`:''));
      }else{
        rec.scheduled=st.when==='later'?+new Date($('#whenAt',root).value):null;
        toast(rec.scheduled?t('r_app_campaigns.41'):`${t('r_app_campaigns.42',{p0:fmt(n)})}`);
      }
      S.campaigns.push(rec); save();
      $('#ctext',root).value=''; $('#cname',root).value=''; $('#pv',root).textContent=t('r_app_campaigns.19'); bindCounters(root); valid(); hist();
    };
    cnt(); hist();
  }};
});

/* ---------- App: Segments ---------- */
/* ---------- Reports (owner + manager): server-side aggregates, single-series charts ---------- */
// column chart: thin columns (<=24px), 4px rounded caps, 2px gaps, hairline grid, hover/tap tooltip, LTR time axis
function columnChart(values,labels,tips,{height=150,ticks=[0,Math.floor((values.length-1)/2),values.length-1]}={}){
  const n=values.length, max=Math.max(1,...values), step=niceStep(max), top=Math.ceil(max/step)*step;
  const W=320, H=height, padL=28, padB=18, padT=8, cw=(W-padL)/n, bw=Math.max(2,Math.min(24,cw-2));
  const y=v=>padT+(H-padT-padB)*(1-v/top), grid=[0,top/2,top];
  const bars=values.map((v,i)=>{ const x=padL+i*cw+(cw-bw)/2, yy=y(v), h=Math.max(0,H-padB-yy), r=Math.min(4,h,bw/2);
    return `<path class="col" d="M${x},${H-padB}V${yy+r}q0,-${r} ${r},-${r}h${bw-2*r}q${r},0 ${r},${r}V${H-padB}Z"><title>${esc(tips[i])}</title></path>`; }).join('');
  return `<div class="rchart" dir="ltr" data-tips='${esc(JSON.stringify(tips))}' data-n="${n}" data-pad="${padL}" data-w="${W}">
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(tips.join(' · '))}">
      ${grid.map(g=>`<line class="grid" x1="${padL}" x2="${W}" y1="${y(g)}" y2="${y(g)}"/><text class="ax" x="${padL-4}" y="${y(g)+3}" text-anchor="end">${fmt(g)}</text>`).join('')}
      ${bars}
      ${ticks.filter((v,i,a)=>a.indexOf(v)===i&&v>=0&&v<n).map(i=>`<text class="ax" x="${padL+i*cw+cw/2}" y="${H-4}" text-anchor="${i===0?'start':i===n-1?'end':'middle'}">${esc(labels[i])}</text>`).join('')}
    </svg><div class="rtip" hidden></div></div>`;
}
function niceStep(max){ const raw=max/2, mag=Math.pow(10,Math.floor(Math.log10(raw||1))); return [1,2,2.5,5,10].map(m=>m*mag).find(s=>s>=raw)||mag*10; }
function wireCharts(root){
  root.querySelectorAll('.rchart').forEach(el=>{
    const tips=JSON.parse(el.dataset.tips), n=+el.dataset.n, pad=+el.dataset.pad, W=+el.dataset.w, tip=$('.rtip',el), cols=el.querySelectorAll('.col');
    const show=ev=>{ const r=el.getBoundingClientRect(), x=(ev.clientX-r.left)/r.width*W; const i=Math.max(0,Math.min(n-1,Math.floor((x-pad)/((W-pad)/n))));
      cols.forEach((c,k)=>c.classList.toggle('on',k===i)); tip.hidden=false; tip.textContent=tips[i];
      const left=Math.max(0,Math.min(r.width-tip.offsetWidth,ev.clientX-r.left-tip.offsetWidth/2)); tip.style.left=left+'px'; };
    const hide=()=>{ tip.hidden=true; cols.forEach(c=>c.classList.remove('on')); };
    el.addEventListener('pointermove',show); el.addEventListener('pointerdown',show); el.addEventListener('pointerleave',hide);
  });
}
route('app/reports',()=>{
  let days=30, data=null;
  return {html:`<div class="view">
    ${topbar(t('r_app_report.title'),{back:'#/app/more'})}
    <div class="body">
      ${seg('rdays',[['7',t('r_app_report.days',{p0:7})],['30',t('r_app_report.days',{p0:30})],['90',t('r_app_report.days',{p0:90})]],'30')}
      <div id="rep"></div>
    </div></div>`,
  mount(root){
    const load=async()=>{
      $('#rep',root).innerHTML=`<p class="small muted center">${t('r_app_report.loading')}</p>`;
      try{
        if(isCloud()){ const {data:r,error}=await SB.rpc('business_report',{p_business:S.business.id,p_days:days}); if(error) throw error; data=r; }
        else data=localReport(days);
        draw();
      }catch(err){ $('#rep',root).innerHTML=`<div class="empty"><b>${esc(errMsg(err))}</b></div>`; }
    };
    const delta=(cur,prev)=>{ if(prev===undefined||prev===null) return '';
      if(!prev) return cur?`<span class="delta up">▲ ${t('r_app_report.new')}</span>`:`<span class="delta">— ${t('r_app_report.same')}</span>`;
      const pc=Math.round((cur-prev)/prev*100);
      return pc===0?`<span class="delta">— ${t('r_app_report.same')}</span>`:`<span class="delta ${pc>0?'up':'down'}">${pc>0?'▲':'▼'} ${fmt(Math.abs(pc))}% <em>${t('r_app_report.vsPrev')}</em></span>`; };
    const dfmt=(iso,o)=>new Date(iso+'T12:00:00').toLocaleDateString(LANG,o);
    const draw=()=>{
      const T=data.totals, P=data.prev||{}, rate=T.active?Math.round(T.returning/T.active*100):0;
      let pts=data.daily.map(x=>({d:x.d,v:x.earn}));
      let tips=pts.map(x=>`${dfmt(x.d,{weekday:'short',day:'numeric',month:'short'})}: ${fmt(x.v)} ${t('r_app_report.visitsU')}`), labels=pts.map(x=>dfmt(x.d,{day:'numeric',month:'short'}));
      if(pts.length>31){ const w=[]; for(let i=0;i<pts.length;i+=7){ const c=pts.slice(i,i+7); w.push({d:c[0].d,e:c[c.length-1].d,v:c.reduce((a,x)=>a+x.v,0)}); }
        tips=w.map(x=>`${dfmt(x.d,{day:'numeric',month:'short'})} – ${dfmt(x.e,{day:'numeric',month:'short'})}: ${fmt(x.v)} ${t('r_app_report.visitsU')}`); labels=w.map(x=>dfmt(x.d,{day:'numeric',month:'short'})); pts=w; }
      const hrs=data.hours||[], wd=data.weekdays||[];
      const peakH=hrs.length?hrs.indexOf(Math.max(...hrs)):-1, peakD=wd.length?wd.indexOf(Math.max(...wd)):-1;
      const dayName=i=>new Date(Date.UTC(2023,0,1+i)).toLocaleDateString(LANG,{weekday:'long',timeZone:'UTC'});
      const hourName=h=>new Date(Date.UTC(2023,0,1,h)).toLocaleTimeString(LANG,{hour:'numeric',timeZone:'UTC'});
      const rank=(arr,name,sub)=>{ if(!arr.length||!arr.some(x=>x.visits)) return `<p class="small muted">${t('r_app_report.none')}</p>`; const mx=Math.max(1,...arr.map(x=>x.visits));
        return `<div class="rank">${arr.map(x=>`<div class="rrow"><div class="rtop"><b>${esc(name(x))}</b><span class="num">${fmt(x.visits)}</span></div>
          <div class="rbar"><i style="inline-size:${Math.max(2,x.visits/mx*100)}%"></i></div><span class="tiny muted">${sub(x)}</span></div>`).join('')}</div>`; };
      const roleName=r=>r==='owner'?t('r_app_report.owner'):r==='manager'?t('r_app_team.5'):t('r_app_team.4');
      const kpi=(ic,label,v,d)=>`<div class="kpi rk"><span class="l">${icon(ic)} ${label}</span><div class="v">${v}</div>${d||''}</div>`;
      $('#rep',root).innerHTML=`
        <div class="rkpis">
          ${kpi('sparkle',t('r_app_report.visits'),fmt(T.visits),delta(T.visits,P.visits))}
          ${kpi('users',t('r_app_report.active'),fmt(T.active),delta(T.active,P.active))}
          ${kpi('userplus',t('r_app_report.joined'),fmt(T.joined),delta(T.joined,P.joined))}
          ${kpi('gift',t('r_app_report.redeem'),fmt(T.redeem),delta(T.redeem,P.redeem))}
          ${kpi('chart',t('r_app_report.returning'),fmt(rate)+'%',`<span class="delta"><em>${t('r_app_report.returningS',{p0:fmt(T.returning||0)})}</em></span>`)}
          ${T.rewards===null||T.rewards===undefined?'':kpi('gift',t('r_app_report.rewards'),fmt(T.rewards),`<span class="delta"><em>${t('r_app_report.rewardsS')}</em></span>`)}
        </div>
        <div class="card"><div class="card-h"><div><h3 class="h-md">${t('r_app_report.daily')}</h3><span class="tiny muted">${t('r_app_report.dailyS')}</span></div></div>
          ${columnChart(pts.map(x=>x.v),labels,tips)}
          <details class="rtable"><summary class="tiny">${t('r_app_report.table')}</summary>
            <table><thead><tr><th>${t('r_app_report.date')}</th><th>${t('r_app_report.visits')}</th><th>${t('r_app_report.redeem')}</th><th>${t('r_app_report.joined')}</th></tr></thead>
            <tbody>${data.daily.slice().reverse().map(x=>`<tr><td>${dfmt(x.d,{day:'numeric',month:'short'})}</td><td>${fmt(x.earn)}</td><td>${fmt(x.redeem)}</td><td>${fmt(x.joined)}</td></tr>`).join('')}</tbody></table></details>
        </div>
        ${hrs.length?`<div class="card"><div class="card-h"><div><h3 class="h-md">${t('r_app_report.hours')}</h3><span class="tiny muted">${peakH>=0&&hrs[peakH]?t('r_app_report.peak',{p0:hourName(peakH)}):t('r_app_report.none')}</span></div></div>
          ${columnChart(hrs,hrs.map((v,h)=>hourName(h)),hrs.map((v,h)=>`${hourName(h)}: ${fmt(v)} ${t('r_app_report.visitsU')}`),{height:110,ticks:[0,6,12,18,23]})}</div>`:''}
        ${wd.length?`<div class="card"><div class="card-h"><div><h3 class="h-md">${t('r_app_report.weekdays')}</h3><span class="tiny muted">${peakD>=0&&wd[peakD]?t('r_app_report.peakDay',{p0:dayName(peakD)}):t('r_app_report.none')}</span></div></div>
          ${rank(wd.map((v,i)=>({n:dayName(i),visits:v})),x=>x.n,()=> '')}</div>`:''}
        ${isCloud()?`<div class="card"><div class="card-h"><h3 class="h-md">${t('r_app_report.top')}</h3></div>${rank(data.top||[],x=>x.name,x=>`${fmt(x.redeem)} ${t('r_app_report.redeem')}`)}</div>
          <div class="card"><div class="card-h"><h3 class="h-md">${t('r_app_report.branches')}</h3></div>${rank(data.branches,x=>x.name,x=>`${fmt(x.redeem)} ${t('r_app_report.redeem')}`)}</div>
          <div class="card"><div class="card-h"><h3 class="h-md">${t('r_app_report.staff')}</h3></div>${rank(data.staff,x=>x.name==='owner'?t('r_app_report.owner'):x.name,x=>`${roleName(x.role)} · ${fmt(x.redeem)} ${t('r_app_report.redeem')}`)}</div>`:''}
        <p class="tiny muted center">${t('r_app_report.tz',{p0:esc(data.tz||S.business.timezone||'')})}</p>`;
      wireCharts($('#rep',root));
    };
    bindSeg(root,'rdays',v=>{ days=Number(v); load(); });
    load();
  }};
});
// demo account: the same shape computed from the local events
function localReport(days){
  const day=864e5, since=new Date(); since.setHours(0,0,0,0); since.setDate(since.getDate()-days+1);
  const s0=since.getTime(), p0=s0-days*day, inR=(e,a,b)=>e.at>=a&&e.at<b;
  const cur=S.events.filter(e=>e.at>=s0), old=S.events.filter(e=>inR(e,p0,s0)), earn=cur.filter(e=>e.kind==='earn');
  const agg=a=>({visits:a.filter(e=>e.kind==='earn').length,redeem:a.filter(e=>e.kind==='redeem').length,joined:a.filter(e=>e.kind==='join').length,active:new Set(a.filter(e=>e.kind==='earn').map(e=>e.cid)).size});
  const per={}; earn.forEach(e=>per[e.cid]=(per[e.cid]||0)+1);
  const daily=[]; for(let i=0;i<days;i++){ const d0=new Date(since); d0.setDate(d0.getDate()+i); const a=d0.getTime(), list=cur.filter(e=>inR(e,a,a+day));
    daily.push({d:`${d0.getFullYear()}-${String(d0.getMonth()+1).padStart(2,'0')}-${String(d0.getDate()).padStart(2,'0')}`,earn:list.filter(e=>e.kind==='earn').length,redeem:list.filter(e=>e.kind==='redeem').length,joined:list.filter(e=>e.kind==='join').length}); }
  const hours=Array(24).fill(0), weekdays=Array(7).fill(0); earn.forEach(e=>{ const d=new Date(e.at); hours[d.getHours()]++; weekdays[d.getDay()]++; });
  return {days,tz:S.business.timezone,totals:{...agg(cur),returning:Object.values(per).filter(n=>n>=2).length,rewards:null},prev:agg(old),daily,hours,weekdays,top:[],branches:[],staff:[]};
}

route('app/segments',()=>({html:`<div class="view">
    ${topbar(t('r_app_segments.1'),{back:'#/app/more',sub:t('r_app_segments.2')})}
    <div class="body">
      <div id="saved"></div>
      <div class="section-t"><h3>${t('r_app_segments.4')}</h3></div>
      <div class="list">${SEGMENT_TEMPLATES.map(tt=>`<div class="li"><span class="ic">${icon('target')}</span><span class="tx"><b>${tt.title} <span class="pill" style="display:inline-flex;margin-inline-start:4px">${fmt(S.customers.filter(tt.test).length)}</span></b><span>${tt.desc}</span></span><button class="btn btn-ghost btn-sm" data-t="${tt.id}">${icon('plus')} ${t('r_app_segments.3')}</button></div>`).join('')}</div>
    </div></div>`,
  mount(root){
    const draw=()=>{ $('#saved',root).innerHTML=S.segments.length?`<div class="section-t"><h3>${t('r_app_segments.7')}</h3></div><div class="list" style="margin-top:12px">${S.segments.map(s=>{const tt=SEGMENT_TEMPLATES.find(x=>x.id===s.base);return `<div class="li"><span class="ic">${icon('users')}</span><span class="tx"><b>${esc(segTitle(s))}</b><span>${fmt(S.customers.filter(tt.test).length)} ${t('r_app_segments.5')} · ${tt.desc}</span></span><button class="icon-btn" data-del="${s.id}" aria-label="${t('r_app_segments.6')}">${icon('trash')}</button></div>`}).join('')}</div>`
      :`<div class="empty"><div class="ic">${icon('target')}</div><b>${t('r_app_segments.8')}</b><span>${t('r_app_segments.9')}</span></div>`; };
    root.addEventListener('click',e=>{
      const a=e.target.closest('[data-t]'), d=e.target.closest('[data-del]');
      if(a){ const tt=SEGMENT_TEMPLATES.find(x=>x.id===a.dataset.t); if(S.segments.some(s=>s.base===tt.id)) return toast(t('r_app_segments.10')); S.segments.push({id:uid('s'),base:tt.id,title:tt.title}); save(); draw(); toast(t('r_app_segments.11')); }
      if(d){ S.segments=S.segments.filter(s=>s.id!==d.dataset.del); save(); draw(); }
    });
    draw();
  }}));

/* ---------- App: More ---------- */
route('app/more',()=>({html:`<div class="view">
    ${topbar(t('r_app_more.1'))}
    <div class="body with-tabs">
      <div class="card flat row between"><span class="label">${t('lang.label')}</span>${langSwitchHTML()}</div>
      <div class="card flat row"><div class="pass-logo" style="background:${S.design.bg};color:${S.design.fg};width:46px;height:46px">${(S.design.logo&&(safeLogo(S.design.logo)||/^data:image\//.test(S.design.logo)))?`<img src="${esc(S.design.logo)}" alt="">`:esc(bizInitial())}</div>
        <div style="flex:1"><b style="color:var(--ice-hi)">${esc(S.business.name)}</b><div class="small muted">${esc(typeOf(S.business.type)?.label||'')} · ${esc(S.user?.email||'')}</div></div>
        <span class="pill ${S.program.status==='active'?'ok':'warn'}"><span class="dot"></span>${S.program.status==='active'?t('r_app_more.2'):t('r_app_more.3')}</span></div>
      ${isOwner()?`      <div class="section-t"><h3>${t('r_app_more.20')}</h3></div>
      <div class="list">
        ${[['app/program','gift',t('r_app_more.4'),t('r_app_more.5')],['app/designer','palette',t('r_app_more.6'),t('r_app_more.7')],['app/branches','pin',t('r_app_more.8'),`${fmt(S.branches.length)} ${t('r_app_more.9')}`],['app/team','team',t('r_app_more.10'),`${fmt(S.team.length)} ${t('r_app_more.11')}`],['app/segments','target',t('r_app_more.12'),`${fmt(S.segments.length)} ${t('r_app_more.13')}`],['app/reports','chart',t('r_app_more.rep'),t('r_app_more.repd')],['app/settings','sliders',t('r_app_more.14'),t('r_app_more.15')],['app/subscription','wallet',t('r_app_more.16'),t('r_app_more.17')]]
          .map(([h,i,tt,s])=>`<a class="li" href="#/${h}"><span class="ic">${icon(i)}</span><span class="tx"><b>${tt}</b><span>${s}</span></span>${icon('chev','chev')}</a>`).join('')}
      </div>`:''}
      ${S.isAdmin?`<div class="list"><a class="li" href="#/app/admin"><span class="ic">${icon('shield')}</span><span class="tx"><b>${t('admin.title')}</b><span>${t('admin.desc')}</span></span>${icon('chev','chev')}</a></div>`:''}
      ${S.role==='manager'?`<div class="list"><a class="li" href="#/app/reports"><span class="ic">${icon('chart')}</span><span class="tx"><b>${t('r_app_more.rep')}</b><span>${t('r_app_more.repd')}</span></span>${icon('chev','chev')}</a></div>`:''}
      <div class="section-t"><h3>${t('r_app_more.21')}</h3></div>
      <div class="list">
        <a class="li" href="#/join/${esc(S.business.slug)}"><span class="ic">${icon('eye')}</span><span class="tx"><b>${t('r_app_more.22')}</b><span>${t('r_app_more.23')}</span></span>${icon('chev','chev')}</a>
        <button class="li" id="qr"><span class="ic">${icon('qr')}</span><span class="tx"><b>${t('r_app_more.24')}</b><span>${t('r_app_more.25')}</span></span>${icon('chev','chev')}</button>
      </div>
      <div class="list">
        <a class="li" href="#/privacy"><span class="ic">${icon('shield')}</span><span class="tx"><b>${t('r_app_more.26')}</b></span>${icon('chev','chev')}</a>
        <a class="li" href="#/terms"><span class="ic">${icon('doc')}</span><span class="tx"><b>${t('r_app_more.27')}</b></span>${icon('chev','chev')}</a>
        <a class="li" href="support.html"><span class="ic">${icon('phone')}</span><span class="tx"><b>${t('r_app_more.support')}</b></span>${icon('chev','chev')}</a>
        <button class="li" id="out"><span class="ic">${icon('logout')}</span><span class="tx"><b>${t('r_app_more.28')}</b><span>${S.cloud?t('r_app_more.18'):t('r_app_more.19')}</span></span></button>
      </div>
    </div></div>`,
  mount(root){
    $('#qr',root).onclick=showJoinQR;
    $('#out',root).onclick=()=>openSheet(t('r_app_more.29'),`<p class="muted">${S.cloud?t('r_app_more.30'):t('r_app_more.31')}</p>`,
      t('r_app_more.32'),
      sh=>{ $('#yes',sh).onclick=async()=>{ if(S.cloud){ await syncNow(); stopRealtime(); try{ await SB.auth.signOut(); }catch(e){} } clearDeviceData(); S=freshState(); closeSheet(); go('#/'); }; });
  }}));

/* ---------- App: Program ---------- */
route('app/program',()=>{
  const p=S.program, locked=p.status==='active';
  const rt=(id,tt,ex)=>`<button type="button" class="choice ${p.rewardType===id?'on':''}" data-rt="${id}"><span class="check">${icon('check')}</span><span class="t">${tt}</span><span class="d">${ex}</span></button>`;
  return {html:`<div class="view">
    ${topbar(t('r_app_program.1'),{back:'#/app/more',actions:`<span class="pill ${locked?'ok':'warn'}"><span class="dot"></span>${locked?t('r_app_program.2'):t('r_app_program.3')}</span>`})}
    <div class="body with-bar">
      ${passHTML({qr:false,mini:false})}
      <a class="li card flat" href="#/app/designer" style="border-radius:var(--r-md)"><span class="ic">${icon('palette')}</span><span class="tx"><b>${t('r_app_program.22')}</b><span>${t('r_app_program.23')}</span></span>${icon('chev','chev')}</a>

      <div class="card stack">
        <div><span class="eyebrow">01</span><h3 class="h-md">${t('r_app_program.24')}</h3><p class="small muted">${t('r_app_program.25')}</p></div>
        <div ${locked?'style="opacity:.55;pointer-events:none"':''}>${seg('ptype',[['stamps',t('r_app_program.4')],['points',t('r_app_program.5')]],p.type)}</div>
      </div>

      <div class="card stack">
        <div><span class="eyebrow">02</span><h3 class="h-md">${t('r_app_program.26')}</h3></div>
        <div class="field"><span class="label" id="reqLabel">${p.type==='points'?t('r_app_program.6'):t('r_app_program.7')}</span>
          <div class="stepper"><button type="button" id="dec">−</button><output id="req">${p.required}</output><button type="button" id="inc">+</button></div></div>
        <div class="field" id="ppu" ${p.type==='points'?'':'hidden'}><label>${t('r_app_program.27',{p0:S.business.currency})}</label><input class="input ltr" style="text-align:left" type="number" min="1" id="ppuIn" value="${p.pointsPerUnit}"></div>
        <span class="label">${t('r_app_program.28')}</span>
        <div class="stack-sm" id="rts">${rt('free_item',t('r_app_program.8'),t('r_app_program.9'))}${rt('percent',t('r_app_program.10'),t('r_app_program.11'))}${rt('fixed',t('r_app_program.12'),`${t('r_app_program.13')} 5,000 ${S.business.currency}`)}</div>
        <div class="field" id="rv" ${p.rewardType==='free_item'?'hidden':''}><label id="rvl">${p.rewardType==='percent'?t('r_app_program.14'):t('r_app_program.15')+S.business.currency+')'}</label><input class="input ltr" style="text-align:left" type="number" min="1" id="rvIn" value="${esc(p.rewardValue)}"></div>
        <div class="field"><div class="row-between"><label>${t('r_app_program.29')}</label>${counterOf(p.rewardName,32)}</div><input class="input" id="rname" data-max="32" maxlength="32" value="${esc(p.rewardName)}"><span class="hint">${t('r_app_program.30')}</span></div>
        <p class="small" id="rvPrev" style="color:var(--ok);margin-top:-4px"></p>
      </div>

      <div class="card stack">
        <div><span class="eyebrow">03</span><h3 class="h-md">${t('r_app_program.31')}</h3></div>
        <div class="field"><span class="label">${t('r_app_program.32')}</span><span class="hint">${t('r_app_program.33')}</span>
          ${seg('exp',[['never',t('r_app_program.16')],['days',t('r_app_program.17')]],p.stampsExpire)}
          <div class="row" id="expD" ${p.stampsExpire==='days'?'':'hidden'}><input class="input ltr" style="text-align:left;width:110px" type="number" min="1" id="expIn" value="${p.stampsExpireDays}"><span class="muted">${t('r_app_program.34')}</span></div></div>
        <div class="field"><span class="label">${t('r_app_program.35')}</span>
          ${seg('val',[['always',t('r_app_program.18')],['limited',t('r_app_program.19')]],p.rewardValidity)}
          <div class="row" id="valD" ${p.rewardValidity==='limited'?'':'hidden'}><input class="input ltr" style="text-align:left;width:110px" type="number" min="1" id="valIn" value="${p.rewardDays}"><span class="muted">${t('r_app_program.36')}</span></div></div>
      </div>
    </div>
    <div class="actionbar"><button class="btn btn-ghost" id="draft">${t('r_app_program.37')}</button><button class="btn btn-primary" id="act">${locked?t('r_app_program.20'):t('r_app_program.21')}</button></div></div>`,
  mount(root){
    bindCounters(root);
    const refreshPass=()=>{ const el=$('.pass',root); el.outerHTML=passHTML({qr:false}); };
    bindSeg(root,'ptype',v=>{ p.type=v; p.required=v==='points'?100:8; $('#req',root).textContent=p.required; $('#ppu',root).hidden=v!=='points'; $('#reqLabel',root).textContent=v==='points'?t('r_app_program.6'):t('r_app_program.7'); refreshPass(); });
    const step=d=>{ const inc=p.type==='points'?10:1; p.required=Math.max(1,Math.min(p.type==='points'?10000:20,p.required+d*inc)); $('#req',root).textContent=p.required; refreshPass(); };
    $('#inc',root).onclick=()=>step(1); $('#dec',root).onclick=()=>step(-1);
    $('#rts',root).onclick=e=>{ const b=e.target.closest('[data-rt]'); if(!b) return; $$('[data-rt]',root).forEach(x=>x.classList.toggle('on',x===b)); p.rewardType=b.dataset.rt;
      $('#rv',root).hidden=p.rewardType==='free_item'; $('#rvl',root).textContent=p.rewardType==='percent'?t('r_app_program.14'):t('r_app_program.15')+S.business.currency+')'; };
    // the reward name follows the type and value until the owner types a name of their own
    const autoName=()=>p.rewardType==='percent'&&p.rewardValue?`${t('r_app_program.38')} ${p.rewardValue}%`:p.rewardType==='fixed'&&p.rewardValue?`${t('r_app_program.38')} ${fmt(Number(p.rewardValue)||0)} ${S.business.currency}`:'';
    let manualName=!!p.rewardName&&p.rewardName!==autoName()&&!/^(مشروب مجاني|Free drink|صنف مجاني|Free item)$/.test(p.rewardName);
    const refreshReward=()=>{ const n=autoName(); if(!manualName&&n){ $('#rname',root).value=n; p.rewardName=n; bindCounters(root); }
      const pv=$('#rvPrev',root); if(pv) pv.textContent=`${t('reward.preview')} ${rewardTextFor(p,S.business.currency)}`; };
    $('#rvIn',root).addEventListener('input',()=>setTimeout(refreshReward));
    $('#rname',root).addEventListener('input',()=>{ manualName=!!$('#rname',root).value.trim(); setTimeout(refreshReward); });
    $('#rts',root).addEventListener('click',()=>setTimeout(refreshReward));
    setTimeout(refreshReward);
    $('#rvIn',root).oninput=e=>{ p.rewardValue=e.target.value; if(p.rewardType==='percent'&&e.target.value){ $('#rname',root).value=`${t('r_app_program.38')} ${e.target.value}%`; p.rewardName=$('#rname',root).value; bindCounters(root);} };
    $('#rname',root).oninput=e=>p.rewardName=e.target.value;
    $('#ppuIn',root).oninput=e=>p.pointsPerUnit=Math.max(1,+e.target.value||1);
    bindSeg(root,'exp',v=>{p.stampsExpire=v;$('#expD',root).hidden=v!=='days';});
    bindSeg(root,'val',v=>{p.rewardValidity=v;$('#valD',root).hidden=v!=='limited';});
    $('#expIn',root).oninput=e=>{ const v=Math.floor(+e.target.value); if(v>=1&&v<=3650) p.stampsExpireDays=v; };   // an empty box keeps the last valid value
    $('#valIn',root).oninput=e=>p.rewardDays=+e.target.value;
    $('#draft',root).onclick=()=>{ save(); toast(t('r_app_program.39')); };
    $('#act',root).onclick=()=>{ if(!p.rewardName.trim()) return toast(t('r_app_program.40')); p.status='active'; save(); walletClassSync(); toast(t('r_app_program.41')); go('#/app/home'); };
  }};
});

/* ---------- App: Card designer ---------- */
route('app/designer',()=>{
  const d=S.design; const hist=[JSON.stringify(d)]; let hi=0; let tab='shape';
  return {html:`<div class="view">
    ${topbar(t('r_app_designer.1'),{back:'#/app/more',actions:`<button class="icon-btn" id="undo" aria-label="${t('r_app_designer.2')}">${icon('undo')}</button><button class="icon-btn" id="redo" aria-label="${t('r_app_designer.3')}">${icon('redo')}</button>`})}
    <div class="body with-bar" style="padding-top:0">
      <div class="preview-dock"><div id="pv"></div></div>
      ${seg('tab',[['shape',t('r_app_designer.4')],['colors',t('r_app_designer.5')],['icon',t('r_app_designer.6')],['brand',t('r_app_designer.7')]],'shape')}
      <div id="panel"></div>
      <div class="promo"><span style="font-size:24px">🎨</span><div style="flex:1"><b>${t('r_app_designer.9')}</b><span>${t('r_app_designer.10')}</span></div><a class="btn btn-sm" href="mailto:${CONFIG.supportEmail}?subject=${encodeURIComponent(t('r_app_designer.8'))}">${t('r_app_designer.11')}</a></div>
    </div>
    <div class="actionbar"><button class="btn btn-ghost" id="draft">${t('r_app_designer.12')}</button><button class="btn btn-primary" id="pub">${icon('check')} ${t('r_app_designer.13')}</button></div></div>`,
  mount(root){
    const pv=()=>$('#pv',root).innerHTML=passHTML({qr:false});
    const commit=()=>{ const s=JSON.stringify(d); if(s!==hist[hi]){ hist.splice(hi+1); hist.push(s); hi=hist.length-1; } d.published=false; save(); pv(); };
    const panels={
      shape:()=>`<div class="shape-grid">${SHAPES.map(s=>`<button class="choice ${d.shape===s.id?'on':''}" data-shape="${s.id}"><span class="t" style="font-size:13px">${s.label}</span>${passHTML({qr:false,mini:true,shape:s.id,p:{...S.program,type:'stamps',required:8},count:4})}</button>`).join('')}</div>
        ${S.program.type==='points'?t('r_app_designer.14'):''}`,
      colors:()=>`<div class="field"><span class="label">${t('r_app_designer.21')}</span><div class="palettes">${PALETTES.map((p,i)=>`<button data-pal="${i}" class="${p.bg===d.bg&&p.fg===d.fg?'on':''}"><i style="background:${p.bg}"></i><i style="background:${p.accent}"></i><i style="background:${p.fg}"></i></button>`).join('')}</div></div>
        ${[['bg',t('r_app_designer.15'),t('r_app_designer.16')],['fg',t('r_app_designer.17'),t('r_app_designer.18')],['accent',t('r_app_designer.19'),t('r_app_designer.20')]].map(([k,tt,s])=>`<div class="color-row"><label class="swatch" style="background:${d[k]}"><input type="color" data-c="${k}" value="${d[k]}"></label><span class="tx"><b>${tt}</b><span>${s}</span></span><input class="input hex ltr" data-hex="${k}" value="${d[k].toUpperCase()}" maxlength="7"></div>`).join('')}
        <p class="tiny muted">${contrastNote(d.bg,d.fg)}</p>`,
      icon:()=>`<div class="emoji-grid">${EMOJIS.map(e=>`<button data-e="${esc(e)}" class="${d.emoji===e?'on':''}">${emojiHTML(e)}</button>`).join('')}</div>
        <div class="field"><label>${t('r_app_designer.22')}</label><input class="input" id="customE" maxlength="4" placeholder="🙂" style="font-size:22px;width:90px;text-align:center"></div>`,
      brand:()=>`<label class="upload"><input type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" id="logo"><span class="ic" style="width:46px;height:46px;border-radius:14px;background:var(--glass-2);display:grid;place-items:center;overflow:hidden">${(d.logo&&(safeLogo(d.logo)||/^data:image\//.test(d.logo)))?`<img src="${esc(d.logo)}" alt="" style="width:100%;height:100%;object-fit:cover">`:icon("plus")}</span>
          <span class="tx"><b style="color:var(--ice-hi);display:block">${t('r_app_designer.24')}</b><span class="small muted">PNG ${t('r_app_designer.25')}</span></span></label>
        ${d.logo?`<button class="btn btn-ghost btn-sm" id="rmLogo">${icon('trash')} ${t('r_app_designer.23')}</button>`:''}
        <div class="field"><label>${t('r_app_designer.26')}</label><input class="input" id="bname" maxlength="30" value="${esc(S.business.name)}"></div>`,
    };
    const drawPanel=()=>{ $('#panel',root).innerHTML=panels[tab](); wirePanel(); };
    const wirePanel=()=>{
      const P=$('#panel',root);
      P.onclick=e=>{
        const s=e.target.closest('[data-shape]'), pal=e.target.closest('[data-pal]'), em=e.target.closest('[data-e]');
        if(s){ d.shape=s.dataset.shape; commit(); drawPanel(); }
        if(pal){ Object.assign(d,PALETTES[+pal.dataset.pal]); commit(); drawPanel(); }
        if(em){ d.emoji=em.dataset.e; commit(); drawPanel(); }
        if(e.target.closest('#rmLogo')){ d.logo=null; commit(); drawPanel(); }
      };
      $$('[data-c]',P).forEach(i=>i.oninput=e=>{ d[i.dataset.c]=e.target.value; i.parentElement.style.background=e.target.value; $(`[data-hex="${i.dataset.c}"]`,P).value=e.target.value.toUpperCase(); pv(); });
      $$('[data-c]',P).forEach(i=>i.onchange=()=>{ commit(); drawPanel(); });
      $$('[data-hex]',P).forEach(i=>i.onchange=e=>{ const v=e.target.value.trim(); if(/^#[0-9a-f]{6}$/i.test(v)){ d[i.dataset.hex]=v; commit(); drawPanel(); } else { toast(t('r_app_designer.27')); e.target.value=d[i.dataset.hex]; } });
      $('#customE',P)&&($('#customE',P).oninput=e=>{ const v=e.target.value.trim(); if(v){ d.emoji=[...v][0]; commit(); } });
      $('#bname',P)&&($('#bname',P).oninput=e=>{ S.business.name=e.target.value; save(); pv(); });
      // cloud: 660x660 with a 15% transparent margin, so Google Wallet's round logo frame never cuts it (the bucket
      // takes at most 1 MB: a larger PNG is sent as JPEG on the card colour). Demo: 256 px, kept in localStorage.
      $('#logo',P)&&($('#logo',P).onchange=e=>{ const f=e.target.files[0]; if(!f) return; (isCloud()?resizeImage(f,660,0.15,{maxBytes:950000,fill:d.bg}):resizeImage(f,256)).then(async url=>{
        if(isCloud()){ const blob=dataUrlToBlob(url), jpg=blob.type==='image/jpeg'; const path=`${S.business.id}/logo-${Date.now()}.${jpg?'jpg':'png'}`;
          const {error}=await SB.storage.from('logos').upload(path,blob,{contentType:blob.type,upsert:false}); if(error) throw error;
          url=SB.storage.from('logos').getPublicUrl(path).data.publicUrl; }
        d.logo=url; commit(); drawPanel(); }).catch(e=>toast(errMsg(e))); });
    };
    bindSeg(root,'tab',v=>{tab=v;drawPanel();});
    const restore=()=>{ Object.assign(d,JSON.parse(hist[hi])); save(); pv(); drawPanel(); };
    $('#undo',root).onclick=()=>{ if(hi>0){hi--;restore();} };
    $('#redo',root).onclick=()=>{ if(hi<hist.length-1){hi++;restore();} };
    $('#draft',root).onclick=()=>{ save(); toast(t('r_app_designer.28')); };
    $('#pub',root).onclick=()=>{ d.published=true; save(); walletClassSync(); toast(t('r_app_designer.29')); };
    pv(); drawPanel();
  }};
});
function dataUrlToBlob(u){ const [h,b]=u.split(','); const bin=atob(b); const a=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) a[i]=bin.charCodeAt(i); return new Blob([a],{type:(h.match(/:(.*?);/)||[])[1]||'image/png'}); }   // no fetch(data:) — CSP connect-src blocks it
// square centre crop to size x size; pad = transparent margin on each side (fraction of size); maxBytes: if the PNG is
// larger, a JPEG on `fill` is returned instead (JPEG has no transparency)
function resizeImage(file,size,pad=0,{maxBytes=0,fill='#ffffff'}={}){
  return new Promise((res,rej)=>{ const r=new FileReader(); r.onload=()=>{ const img=new Image(); img.onload=()=>{ const c=document.createElement('canvas'); c.width=c.height=size;
    const s=Math.min(img.width,img.height), m=Math.round(size*pad), inner=size-2*m, draw=g=>g.drawImage(img,(img.width-s)/2,(img.height-s)/2,s,s,m,m,inner,inner);
    draw(c.getContext('2d')); let url=c.toDataURL('image/png');
    if(maxBytes && url.length*0.75>maxBytes){ const g=c.getContext('2d'); g.clearRect(0,0,size,size); g.fillStyle=fill; g.fillRect(0,0,size,size); draw(g); url=c.toDataURL('image/jpeg',0.9); }
    res(url); }; img.onerror=rej; img.src=r.result; }; r.onerror=rej; r.readAsDataURL(file); });
}
function contrastNote(a,b){
  const L=h=>{ const c=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=.03928?v/12.92:((v+.055)/1.055)**2.4); return .2126*c[0]+.7152*c[1]+.0722*c[2]; };
  try{ const r=(Math.max(L(a),L(b))+.05)/(Math.min(L(a),L(b))+.05); return r>=4.5?`✓ ${t('contrastNote.1',{p0:r.toFixed(1)})}`:`⚠︎ ${t('contrastNote.2',{p0:r.toFixed(1)})}`; }catch(e){ return ''; }
}

/* ---------- App: Branches ---------- */
route('app/branches',()=>({html:`<div class="view">
    ${topbar(t('r_app_branches.1'),{back:'#/app/more',actions:`<button class="btn btn-primary btn-sm" id="add">${icon('plus')} ${t('r_app_branches.2')}</button>`})}
    <div class="body"><div class="stats3" id="stats"></div><div id="list" class="stack"></div></div></div>`,
  mount(root){
    const draw=()=>{
      const act=S.branches.filter(b=>b.active).length;
      $('#stats',root).innerHTML=`<div class="kpi"><span class="l" style="justify-content:center">${icon('store')} ${t('r_app_branches.1')}</span><div class="v">${fmt(S.branches.length)}</div></div>
        <div class="kpi"><span class="l" style="justify-content:center">${icon('check')} ${t('r_app_branches.3')}</span><div class="v">${fmt(act)}</div></div>
        <div class="kpi"><span class="l" style="justify-content:center">${icon('bell')} ${t('r_app_branches.4')}</span><div class="v">${fmt(S.branches.filter(b=>b.active&&b.nearby).length)}</div></div>`;
      $('#list',root).innerHTML=S.branches.length?S.branches.map(b=>`<div class="card stack">
          <div class="row between"><div><b style="color:var(--ice-hi);font-size:16px">${esc(b.name)}</b><div class="small muted">${esc(b.address||t('r_app_branches.5'))}</div></div><span class="pill ${b.active?'ok':''}"><span class="dot"></span>${b.active?t('r_app_branches.6'):t('r_app_branches.7')}</span></div>
          ${b.msg?`<div class="notif" style="animation:none"><div class="ap" style="background:${S.design.bg};color:${S.design.fg}">📍</div><div class="nt"><b>${t('r_app_branches.8')} <em>${esc(S.business.name)}</em></b>${esc(b.msg)}</div></div>`:''}
          <div class="row between"><div><b style="color:var(--ice-hi);font-size:14px">${t('r_app_branches.13')}</b><div class="tiny muted">${b.lat==null?t('r_app_branches.9'):''}${t('r_app_branches.14')} Google.</div></div><button class="switch ${b.nearby?'on':''}" data-nb="${b.id}" aria-label="${t('r_app_branches.15')}"></button></div>
          <div class="row"><button class="btn btn-ghost btn-sm" data-edit="${b.id}">${icon('edit')} ${t('r_app_branches.16')}</button><button class="btn btn-ghost btn-sm" data-tog="${b.id}">${b.active?t('r_app_branches.10'):t('r_app_branches.11')}</button>${safeHttps(b.maps)?`<a class="btn btn-ghost btn-sm" href="${esc(safeHttps(b.maps))}" target="_blank" rel="noopener">${icon('pin')} ${t('r_app_branches.12')}</a>`:''}</div>
        </div>`).join('')
        :`<div class="empty"><div class="ic">${icon('store')}</div><b>${t('r_app_branches.17')}</b><span>${t('r_app_branches.18')}</span><button class="btn btn-primary btn-sm" style="margin-top:8px" id="add2">${icon('plus')} ${t('r_app_branches.19')}</button></div>`;
      $('#add2',root)&&($('#add2',root).onclick=()=>branchSheet(null,draw));
    };
    root.addEventListener('click',e=>{
      const nb=e.target.closest('[data-nb]'), ed=e.target.closest('[data-edit]'), tg=e.target.closest('[data-tog]');
      const find=id=>S.branches.find(b=>b.id===id);
      if(nb){ const b=find(nb.dataset.nb); b.nearby=!b.nearby; save(); draw(); }
      if(ed) branchSheet(find(ed.dataset.edit),draw);
      if(tg){ const b=find(tg.dataset.tog); b.active=!b.active; save(); draw(); }
    });
    $('#add',root).onclick=()=>branchSheet(null,draw);
    draw();
  }}));
function branchSheet(b,after){
  const isNew=!b; b=b||{name:'',msg:'',address:'',maps:'',phone:'',cc:S.business.country,active:true,nearby:false,lat:null,lng:null};
  openSheet(isNew?t('branchSheet.1'):t('branchSheet.2'),`
    <form id="bf" class="stack">
      <div class="field"><div class="row-between"><label>${t('branchSheet.4')}</label>${counterOf(b.name,60)}</div><input class="input" name="name" required data-max="60" maxlength="60" value="${esc(b.name)}" placeholder="${t('branchSheet.5')}"></div>
      <div class="field"><div class="row-between"><label>${t('branchSheet.6')}</label>${counterOf(b.msg,60)}</div><input class="input" name="msg" data-max="60" maxlength="60" value="${esc(b.msg)}" placeholder="${t('branchSheet.7')} 10% 🎁"><span class="hint">${t('branchSheet.8')}</span></div>
      <div class="field"><span class="label">${t('branchSheet.9')}</span><div class="notif" style="animation:none;border-radius:16px"><div class="ap" style="background:${S.design.bg};color:${S.design.fg}">${esc(bizInitial())}</div><div class="nt"><b>${esc(S.business.name)} <em>${t('branchSheet.10')}</em></b><span id="mpv">${esc(b.msg||t('branchSheet.3'))}</span></div></div></div>
      <div class="field"><label>${t('branchSheet.11')}</label><input class="input" name="address" value="${esc(b.address)}" placeholder="${t('branchSheet.12')}"></div>
      <div class="field"><label>${t('branchSheet.13')} <span class="muted">${t('branchSheet.14')}</span></label><input class="input ltr" style="text-align:left" name="maps" type="url" value="${esc(b.maps)}" placeholder="https://maps.google.com/..."><span class="hint">${t('branchSheet.15')}</span></div>
      <div class="field"><span class="label">${t('branchSheet.16')} <span class="muted">${t('branchSheet.17')}</span></span>
        <div class="grid-2"><input class="input ltr" style="text-align:left" name="lat" inputmode="decimal" placeholder="${t('branchSheet.18')} 33.3152" value="${b.lat??''}"><input class="input ltr" style="text-align:left" name="lng" inputmode="decimal" placeholder="${t('branchSheet.19')} 44.3661" value="${b.lng??''}"></div>
        <button type="button" class="btn btn-ghost btn-sm" id="here" style="align-self:flex-start">${icon('pin')} ${t('branchSheet.20')}</button></div>
      <div class="field"><label>${t('branchSheet.21')} <span class="muted">${t('branchSheet.14')}</span></label><div class="phone-row">${countrySelect('cc',b.cc,{dial:true})}<input class="input" name="phone" type="tel" inputmode="tel" value="${esc(b.phone)}"></div></div>
    </form>`,
    `<button class="btn btn-ghost" data-close-sheet>${t('branchSheet.22')}</button><button class="btn btn-primary" id="save">${t('branchSheet.23')}</button>`,
    sh=>{
      bindCounters(sh);
      $('[name=msg]',sh).oninput=e=>$('#mpv',sh).textContent=e.target.value||t('branchSheet.3');
      const setLL=(la,ln)=>{ $('[name=lat]',sh).value=la.toFixed(6); $('[name=lng]',sh).value=ln.toFixed(6); };
      $('[name=maps]',sh).oninput=e=>{ const u=e.target.value, m=u.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/)||u.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/)||u.match(/[?&](?:q|ll|query)=(-?\d+\.\d+),(-?\d+\.\d+)/); if(m) setLL(+m[1],+m[2]); };
      $('#here',sh).onclick=()=>{ if(!navigator.geolocation) return toast(t('branchSheet.24'));
        navigator.geolocation.getCurrentPosition(p=>{ setLL(p.coords.latitude,p.coords.longitude); toast(t('branchSheet.25')); },()=>toast(t('branchSheet.26')),{enableHighAccuracy:true,timeout:10000}); };
      $('#save',sh).onclick=()=>{ const f=$('#bf',sh); if(!f.reportValidity()) return; const fd=Object.fromEntries(new FormData(f));
        const la=fd.lat===''?null:Number(fd.lat), ln=fd.lng===''?null:Number(fd.lng);
        if((la!==null&&!(la>=-90&&la<=90))||(ln!==null&&!(ln>=-180&&ln<=180))||((la===null)!==(ln===null))) return toast(t('branchSheet.27'));
        Object.assign(b,fd,{lat:la,lng:ln}); if(isNew){ b.id=uid(); b.nearby=la!==null; S.branches.push(b); } save(); closeSheet(); toast(t('branchSheet.28')); after&&after(); };
    });
}

/* ---------- App: Team ---------- */
route('app/team',()=>({html:`<div class="view">
    ${topbar(t('r_app_team.1'),{back:'#/app/more',actions:`<button class="btn btn-primary btn-sm" id="add">${icon('plus')} ${t('r_app_team.2')}</button>`})}
    <div class="body"><p class="small muted">${t('r_app_team.3')}</p><div id="list"></div></div></div>`,
  mount(root){
    const roles={cashier:t('r_app_team.4'),manager:t('r_app_team.5')};
    const draw=()=>{ $('#list',root).innerHTML=S.team.length?`<div class="list">${S.team.map(tt=>`<div class="li"><span class="avatar">${esc(tt.name[0]||'?')}</span><span class="tx"><b>${esc(tt.name)}</b><span>${roles[tt.role]} · ${esc(S.branches.find(b=>b.id===tt.branch)?.name||t('r_app_team.6'))}${isCloud()?` · ${tt.linked?t('r_app_team.linked'):`${t('r_app_team.code')}: <b class="ltr">${esc(tt.code)}</b>`}`:''}</span></span><button class="btn btn-ghost btn-sm" data-t="${tt.id}">${tt.active?t('r_app_team.7'):t('r_app_team.8')}</button><button class="icon-btn" data-rm="${tt.id}" aria-label="${t('r_app_team.remove')}">${icon('trash')}</button></div>`).join('')}</div>`
      :`<div class="empty"><div class="ic">${icon('team')}</div><b>${t('r_app_team.9')}</b><span>${t('r_app_team.10')}</span></div>`; };
    root.addEventListener('click',e=>{ const rm=e.target.closest('[data-rm]'); if(rm){ S.team=S.team.filter(x=>x.id!==rm.dataset.rm); save(); draw(); return; } const b=e.target.closest('[data-t]'); if(b){ const tt=S.team.find(x=>x.id===b.dataset.t); tt.active=!tt.active; save(); draw(); toast(tt.active?t('r_app_team.11'):t('r_app_team.12')); } });
    $('#add',root).onclick=()=>{ if(S.team.length>=4) return toast(t('r_app_team.limit')); openSheet(t('r_app_team.13'),`<form id="tf" class="stack">
        <div class="field"><label>${t('r_app_team.14')}</label><input class="input" name="name" required maxlength="40"></div>
        <div class="field"><label>${t('r_app_team.15')}</label><div class="phone-row">${countrySelect('cc',S.business.country,{dial:true})}<input class="input" name="phone" type="tel" required inputmode="tel"></div><span class="hint">${t('r_app_team.16')}</span></div>
        <div class="field"><span class="label">${t('r_app_team.17')}</span>${seg('role',[['cashier',t('r_app_team.4')],['manager',t('r_app_team.5')]],'cashier')}</div>
        <div class="field"><label>${t('r_app_team.18')}</label><select class="select" name="branch"><option value="">${t('r_app_team.6')}</option>${S.branches.map(b=>`<option value="${b.id}">${esc(b.name)}</option>`).join('')}</select></div></form>`,
      `<button class="btn btn-ghost" data-close-sheet>${t('r_app_team.19')}</button><button class="btn btn-primary" id="save">${t('r_app_team.20')}</button>`,
      sh=>{ let role='cashier'; bindSeg(sh,'role',v=>role=v);
        $('#save',sh).onclick=async()=>{ const f=$('#tf',sh); if(!f.reportValidity()) return; const fd=Object.fromEntries(new FormData(f));
          const m={id:uid('t'),...fd,role,active:true,code:'',linked:false}; S.team.push(m); save();
          if(isCloud()){   // the server creates the one-time invite code; read it back and show it
            try{ await syncNow(); const {data,error}=await SB.from('team_members').select('*').eq('business_id',S.business.id).order('created_at'); if(error) throw error;
              S.team=data.map(COLS.team.from); closeSheet(); draw(); const row=S.team.find(x=>x.id===m.id);
              if(row&&row.code) openSheet(t('r_app_team.inv'),`<p class="small muted">${t('r_app_team.invh')}</p><div class="card center"><b class="ltr" style="font-size:22px;letter-spacing:2px">${esc(row.code)}</b></div>`,`<button class="btn btn-primary" data-close-sheet>${t('r_app_team.done')}</button>`);
            }catch(err){ S.team=S.team.filter(x=>x.id!==m.id); draw(); toast(errMsg(err)); }
          }else{ closeSheet(); draw(); toast(t('r_app_team.21')); } }; }); };
    draw();
  }}));

/* ---------- App: Settings ---------- */
route('app/settings',()=>{
  const b=S.business;
  return {html:`<div class="view">
    ${topbar(t('r_app_settings.1'),{back:'#/app/more'})}
    <div class="body with-bar">
      <div class="list">
        <div class="li"><span class="ic">${icon('globe')}</span><span class="tx"><b>${t('r_app_settings.3')}</b><span id="s1">${b.defaultLang==='ar'?t('r_app_settings.2'):'English'}</span></span></div>
        <div class="li"><span class="ic">${icon('clock')}</span><span class="tx"><b>${t('r_app_settings.4')}</b><span class="ltr align-s" id="s2">${b.timezone}</span></span></div>
        <div class="li"><span class="ic">${icon('coin')}</span><span class="tx"><b>${t('r_app_settings.5')}</b><span id="s3">${b.currency}</span></span></div>
      </div>
      <div class="card stack">
        <div><h3 class="h-md">${t('r_app_settings.6')}</h3><p class="small muted">${t('r_app_settings.7')}</p></div>
        <div class="field"><span class="label">${t('r_app_settings.8')}</span>${seg('lang',[['ar',t('r_app_settings.2')],['en','English']],b.defaultLang)}<span class="hint">${t('r_app_settings.9')}</span></div>
        <div class="field"><span class="label">${t('r_app_settings.10')}</span>
          <div class="row between"><span>${t('r_app_settings.2')}</span><button class="switch ${b.langs.includes('ar')?'on':''}" data-l="ar" aria-label="${t('r_app_settings.2')}"></button></div>
          <div class="row between"><span>English</span><button class="switch ${b.langs.includes('en')?'on':''}" data-l="en" aria-label="English"></button></div>
          <span class="hint">${t('r_app_settings.11')}</span></div>
      </div>
      <div class="card stack">
        <div><h3 class="h-md">${t('r_app_settings.12')}</h3><p class="small muted">${t('r_app_settings.13')}</p></div>
        <div class="field"><label>${t('r_app_settings.14')}</label>${countrySelect('country',b.country)}</div>
        <div class="field"><label>${t('r_app_settings.15')}</label><select class="select ltr" id="tz">${TIMEZONES.map(tt=>`<option ${tt===b.timezone?'selected':''}>${tt}</option>`).join('')}</select><span class="hint">${t('r_app_settings.16')}</span></div>
        <div class="field"><label>${t('r_app_settings.17')}</label><select class="select ltr" id="cur">${CURRENCIES.map(c=>`<option ${c===b.currency?'selected':''}>${c}</option>`).join('')}</select></div>
      </div>
    </div>
    <div class="actionbar"><span class="small muted" id="st" style="align-self:center;flex:1">${t('r_app_settings.18')}</span><button class="btn btn-primary" id="save" disabled>${t('r_app_settings.19')}</button></div></div>`,
  mount(root){
    const draft=JSON.parse(JSON.stringify(b));
    const dirty=()=>{ const d=JSON.stringify(draft)!==JSON.stringify(b); $('#save',root).disabled=!d; $('#st',root).textContent=d?t('r_app_settings.20'):t('r_app_settings.18'); };
    bindSeg(root,'lang',v=>{ draft.defaultLang=v; if(!draft.langs.includes(v)) draft.langs.push(v); $$('[data-l]',root).forEach(s=>s.classList.toggle('on',draft.langs.includes(s.dataset.l))); dirty(); });
    root.addEventListener('click',e=>{ const s=e.target.closest('[data-l]'); if(!s) return; const l=s.dataset.l; if(l===draft.defaultLang) return toast(t('r_app_settings.21'));
      draft.langs=draft.langs.includes(l)?draft.langs.filter(x=>x!==l):[...draft.langs,l]; s.classList.toggle('on'); dirty(); });
    $('[name=country]',root).onchange=e=>{ const c=country(e.target.value); draft.country=c.code; draft.currency=c.cur; draft.timezone=c.tz; $('#tz',root).value=c.tz; $('#cur',root).value=c.cur; dirty(); };
    $('#tz',root).onchange=e=>{draft.timezone=e.target.value;dirty();};
    $('#cur',root).onchange=e=>{draft.currency=e.target.value;dirty();};
    $('#save',root).onclick=()=>{ Object.assign(b,draft); save(); toast(t('r_app_settings.22')); go('#/app/settings'); };
  }};
});

/* ---------- App: Subscription (paid outside the app, activated by the platform owner) ---------- */
route('app/subscription',()=>{
  const pl=planState(), date=ts=>new Date(ts).toLocaleDateString(LANG,{year:'numeric',month:'long',day:'numeric'});
  const label={pending:t('plan.st.pending'),trial:t('plan.st.trial'),active:t('plan.st.active'),suspended:t('plan.st.suspended')}[pl.status]||pl.status;
  return {html:`<div class="view">
    ${topbar(t('r_app_subscription.1'),{back:'#/app/more'})}
    <div class="body">
      <div class="card stack" style="text-align:center;align-items:center">
        <span class="pill ${pl.ok?'ok':'warn'}"><span class="dot"></span>${pl.ok?label:(pl.status==='pending'?label:t('plan.st.expired'))}</span>
        <h3 class="h-lg">${pl.status==='pending'?t('plan.pendingT'):pl.ok?(pl.until?t('plan.until',{p0:date(pl.until)}):t('plan.noEnd')):t('plan.expiredT')}</h3>
        <p class="small muted">${pl.status==='pending'?t('plan.howTrial'):t('plan.howPay')}</p>
        <a class="btn btn-primary btn-block" href="${planWa(pl.status==='pending'?'trial':'renew')}" target="_blank" rel="noopener">${icon('send')} ${pl.status==='pending'?t('plan.requestTrial'):t('plan.renew')}</a>
        <span class="tiny muted">${t('plan.code')} <b class="ltr">${esc(S.business.slug||'')}</b></span>
      </div>
      <div class="list">${[t('r_app_subscription.2'),t('r_app_subscription.3'),t('r_app_subscription.4'),t('r_app_subscription.5'),t('r_app_subscription.6')].map(tt=>`<div class="li"><span class="ic">${icon('check')}</span><span class="tx"><b>${tt}</b></span></div>`).join('')}</div>
    </div></div>`};
});

/* ---------- Platform admin: activate shops after payment ---------- */
route('app/admin',()=>{
  let rows=[], term='';
  return {html:`<div class="view">
    ${topbar(t('admin.title'),{back:'#/app/more'})}
    <div class="body">
      <div class="search">${icon('search')}<input class="input" id="q" placeholder="${t('admin.search')}"></div>
      <div id="list"></div>
    </div></div>`,
  mount(root){
    const date=v=>v?new Date(v).toLocaleDateString(LANG,{year:'numeric',month:'short',day:'numeric'}):'—';
    const draw=()=>{
      const items=rows.filter(r=>!term||(r.name+' '+r.slug+' '+(r.owner_email||'')).toLowerCase().includes(term));
      $('#list',root).innerHTML=items.length?`<div class="stack">${items.map(r=>`<div class="card stack" data-b="${esc(r.id)}">
          <div class="row between"><div><b>${esc(r.name)}</b><div class="tiny muted ltr">${esc(r.slug)} · ${esc(r.owner_email||'')}</div></div>
            <span class="pill ${r.plan_status==='active'||r.plan_status==='trial'?'ok':'warn'}">${esc(t('plan.st.'+r.plan_status))}</span></div>
          <span class="small muted">${t('admin.until')}: ${date(r.plan_until)} · ${fmt(r.customers)} ${t('admin.customers')}${r.plan_note?` · ${esc(r.plan_note)}`:''}</span>
          <div class="row" style="flex-wrap:wrap;gap:6px">
            <button class="btn btn-ghost btn-sm" data-act="trial" data-d="14">${t('admin.trial14')}</button>
            <button class="btn btn-ghost btn-sm" data-act="active" data-d="30">${t('admin.month')}</button>
            <button class="btn btn-ghost btn-sm" data-act="active" data-d="365">${t('admin.year')}</button>
            <button class="btn btn-ghost btn-sm" data-act="suspended">${t('admin.suspend')}</button>
          </div></div>`).join('')}</div>`:`<div class="empty"><b>${t('admin.none')}</b></div>`;
    };
    const load=async()=>{ try{ const {data,error}=await SB.rpc('admin_businesses'); if(error) throw error; rows=data||[]; draw(); }catch(err){ $('#list',root).innerHTML=`<div class="empty"><b>${esc(errMsg(err))}</b></div>`; } };
    $('#q',root).oninput=e=>{ term=e.target.value.trim().toLowerCase(); draw(); };
    $('#list',root).onclick=async e=>{
      const btn=e.target.closest('[data-act]'); if(!btn) return; const bid=btn.closest('[data-b]').dataset.b;
      const note=btn.dataset.act==='suspended'?null:(prompt(t('admin.note'))||null);
      btn.disabled=true;
      try{
        const {data,error}=await SB.rpc('admin_set_plan',{p_business:bid,p_status:btn.dataset.act,p_days:btn.dataset.d?Number(btn.dataset.d):null,p_note:note}); if(error) throw error;
        if(bid===S.business.id) S.business.plan={status:data.plan_status,until:data.plan_until?ms(data.plan_until):null};
        toast(t('admin.done')); await load();
      }catch(err){ btn.disabled=false; toast(errMsg(err)); }
    };
    if(!isCloud()){ $('#list',root).innerHTML=`<div class="empty"><b>${t('admin.cloudOnly')}</b></div>`; return; }
    load();
  }};
});

/* ---------- Public: Customer join page ---------- */
const loadingView = () => `<div class="view"><div class="body" style="justify-content:center;align-items:center"><img class="logo-full" style="height:140px" src="assets/logo-full.png" alt=""></div></div>`;
const unavailableView = (msg,href='#/',label=t('unavailableView.1')) => // href null: no button (customer pages)
  `<div class="view"><div class="body" style="justify-content:center"><div class="empty"><div class="ic">${icon('store')}</div><b>${msg}</b><span>${t('unavailableView.2')}</span>${href===null?'':`<a class="btn btn-primary btn-sm" href="${href}">${label}</a>`}</div></div></div>`;
const memberKey = slug => 'mahalli:m:'+slug;
const LAST_CARD_KEY = 'mahalli:m:#last';   // slug of the card opened last on this device ('#' never occurs in a slug); cleared with the other mahalli:m: keys
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const isStandalone = () => matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const CARD_REFRESH_MS = 30000, CARD_REFRESH_FOR_MS = 600000;   // the open card re-reads its balance every 30 s for 10 minutes, and whenever the page becomes visible again
let justJoined = '';   // slug whose card was created or opened by the form a moment ago (welcome header)
// The customer's reward, from the shop's real program settings: name, progress and what is left (the server turns every
// full set into a ready reward, so the balance is always below the requirement).
function rewardInfo(p,card,cur){
  const req=Math.max(1,+p.required||1), have=Math.max(0,Math.min(+card.balance||0,req));
  return {name:rewardTextFor(p,cur), req, have, left:Math.max(0,req-have), pct:Math.round(have/req*100), points:p.type==='points', ready:+card.rewards||0};
}
function rewardBoxHTML(p,card,cur){
  const r=rewardInfo(p,card,cur);
  return `<div class="reward-box" id="rwd"><span class="rb-ic">🎁</span><div class="rb-tx"><small>${t('r_join_done.rewardLabel')}</small><b>${esc(r.name)}</b>
    <span>${t(r.points?'r_join_done.rewardProgressPts':'r_join_done.rewardProgress',{p0:fmt(r.have),p1:fmt(r.req),p2:fmt(r.left)})}</span>
    <div class="rb-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${r.req}" aria-valuenow="${r.have}"><i style="width:${r.pct}%"></i></div></div></div>`;
}

/* ---------- the card as an image ----------
   One PNG of the whole card (logo, shop, customer, stamps, reward, QR), drawn on a canvas at 1080 px wide.
   Canvas instead of a DOM snapshot: no extra library, no foreignObject (Safari taints the canvas), same result on every browser.
   The QR is drawn module by module on whole pixels, so it stays sharp. Text uses the site's own font, loaded before drawing. */
const IMG_FONT='"IBM Plex Sans Arabic", system-ui, sans-serif', IMG_EMOJI='"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
const hexRgb=h=>{ const n=parseInt(String(h).slice(1),16); return [n>>16&255,n>>8&255,n&255]; };
const mixRgb=(a,b,w)=>{ const x=hexRgb(a), y=hexRgb(b); return `rgb(${x.map((v,i)=>Math.round(v*w+y[i]*(1-w))).join(',')})`; };   // w of a, the rest of b
const rgba=(h,a)=>`rgba(${hexRgb(h).join(',')},${a})`;
function loadLogo(src){   // a logo that cannot be read without tainting the canvas falls back to the initial
  return new Promise(res=>{ if(!src) return res(null); const im=new Image(); im.crossOrigin='anonymous';
    const tm=setTimeout(()=>res(null),5000); im.onload=()=>{ clearTimeout(tm); res(im); }; im.onerror=()=>{ clearTimeout(tm); res(null); }; im.src=src; });
}
async function cardImageFile({b,d,p,card}){
  const bg=safeColor(d.bg,'#0F52BA'), fg=safeColor(d.fg,'#EEF5FB'), ac=safeColor(d.accent,'#A6C5D7');
  const rtl=document.documentElement.dir==='rtl', r=rewardInfo(p,card,b.currency), shape=d.shape||'stamps';
  const custName=shortName({first:card.first,last:card.last}), shop=b.name||t('passHTML.5');
  const isStamps=!r.points&&shape!=='number'&&shape!=='progress'&&shape!=='balance';
  const sample=`${shop}${custName}${r.name}${t('r_join_done.rewardLabel')}${t('r_join_done.qrHint')}0123456789/ ·`;
  try{ await Promise.all(['400','500','600','700'].map(w=>document.fonts.load(`${w} 40px "IBM Plex Sans Arabic"`,sample))); await document.fonts.ready; }catch(_){}
  const logoSrc=d.logo&&(/^data:image\/(png|jpeg|webp);base64,/.test(d.logo)?d.logo:safeLogo(d.logo));
  const logo=await loadLogo(logoSrc);

  // ---- layout, in units of a 1080 px wide card; the PNG is drawn K times larger ----
  // Reward and QR sit side by side: chat apps shrink a photo to about 1280 px on its long side, so a less tall image keeps more detail.
  const W=1080, K=1.25, M=48, CX=M, CW=W-2*M, P=56, IW=CW-2*P;
  const n=Math.min(r.req,20), cols=r.req<=4?r.req:r.req<=8?4:5, rows=Math.ceil(n/cols), gap=30;
  const dia=Math.min(150,Math.floor((IW-gap*(cols-1))/cols));
  let y=M+P; const L={};
  L.top=y; y+=124+44;                                   // logo row
  L.body=y; y+=isStamps?rows*dia+(rows-1)*gap:190;      // stamps grid, or big number + bar
  y+=44; L.meta=y; y+=108;                              // dashed line + next reward / customer
  const qrSide=400, botH=qrSide+64; y+=28; L.bot=y; y+=botH;   // reward panel | QR panel
  y+=34; L.hint=y; y+=12+P;                             // hint, end of card
  const CH=y-M; L.foot=y+34; const H=y+150;

  const cv=document.createElement('canvas'); cv.width=Math.round(W*K); cv.height=Math.round(H*K); const g=cv.getContext('2d'); g.setTransform(K,0,0,K,0,0);
  const font=(w,s)=>`${w} ${s}px ${IMG_FONT}`;
  const rr=(x,yy,w,h,rad)=>{ g.beginPath(); if(g.roundRect) g.roundRect(x,yy,w,h,rad); else g.rect(x,yy,w,h); };
  const fit=(str,max)=>{ str=String(str); if(g.measureText(str).width<=max) return str; while(str.length>1&&g.measureText(str+'…').width>max) str=str.slice(0,-1); return str+'…'; };
  // start = the reading side (right in Arabic), end = the other side
  const sx=(x,w=0)=>rtl?CX+CW-(x-CX)-w:x;
  const text=(str,x,yy,{w=500,s=36,color=fg,alpha=1,align='start',max=IW,dir=rtl?'rtl':'ltr',shrink=false}={})=>{
    g.save(); g.font=font(w,s); if(shrink) while(s>20&&g.measureText(String(str)).width>max){ s-=2; g.font=font(w,s); }   /* numbers get smaller, never cut */ g.fillStyle=color; g.globalAlpha=alpha; g.direction=dir; g.textBaseline='alphabetic';
    g.textAlign=align==='center'?'center':((align==='start')!==rtl?'left':'right'); g.fillText(fit(str,max),x,yy); g.restore(); };
  const startX=rtl?CX+CW-P:CX+P, endX=rtl?CX+P:CX+CW-P;
  const emoji=(e,x,yy,s,alpha=1)=>{ g.save(); g.globalAlpha=alpha; g.fillStyle='#000000'; g.font=`${s}px ${IMG_EMOJI}`; g.textAlign='center'; g.textBaseline='middle'; g.direction='ltr'; g.fillText(e,x,yy); g.restore(); };
  const tick=(x,yy,s)=>{ g.save(); g.strokeStyle=bg; g.lineWidth=s*.16; g.lineCap='round'; g.lineJoin='round'; g.beginPath(); g.moveTo(x-s*.26,yy); g.lineTo(x-s*.06,yy+s*.2); g.lineTo(x+s*.28,yy-s*.2); g.stroke(); g.restore(); };
  const bar=(x,yy,w,h,pct,track,fill)=>{ g.fillStyle=track; rr(x,yy,w,h,h/2); g.fill(); if(pct>0){ g.fillStyle=fill; const fw=Math.max(h,w*pct/100); rr(rtl?x+w-fw:x,yy,fw,h,h/2); g.fill(); } };

  // ---- page and card ----
  const page=g.createLinearGradient(0,0,0,H); page.addColorStop(0,mixRgb(bg,'#000000',.72)); page.addColorStop(1,mixRgb(bg,'#000000',.52)); g.fillStyle=page; g.fillRect(0,0,W,H);
  g.save(); g.shadowColor='rgba(0,0,0,.45)'; g.shadowBlur=60; g.shadowOffsetY=26; g.fillStyle=bg; rr(CX,M,CW,CH,66); g.fill(); g.restore();
  g.save(); rr(CX,M,CW,CH,66); g.clip();
  const lg=g.createLinearGradient(CX,M,CX+CW*.55,M+CH); lg.addColorStop(0,mixRgb(bg,'#ffffff',.86)); lg.addColorStop(.45,bg); lg.addColorStop(1,mixRgb(bg,'#000000',.82)); g.fillStyle=lg; g.fillRect(CX,M,CW,CH);
  g.strokeStyle=rgba(fg,.035); g.lineWidth=4; for(let k=-CH;k<CW;k+=27){ g.beginPath(); g.moveTo(CX+k,M); g.lineTo(CX+k+CH,M+CH); g.stroke(); }
  const hl=g.createRadialGradient(CX+CW,M,0,CX+CW,M,CW*.9); hl.addColorStop(0,'rgba(255,255,255,.16)'); hl.addColorStop(1,'rgba(255,255,255,0)'); g.fillStyle=hl; g.fillRect(CX,M,CW,CH);
  g.restore();
  g.strokeStyle=rgba(fg,.12); g.lineWidth=3; rr(CX+1.5,M+1.5,CW-3,CH-3,65); g.stroke();

  // ---- top row: logo, shop name, count ----
  const lx=sx(CX+P,124), ly=L.top;
  g.save(); g.fillStyle=ac; rr(lx,ly,124,124,34); g.fill(); g.clip();
  if(logo){ const sc=Math.max(124/logo.width,124/logo.height), w=logo.width*sc, h=logo.height*sc; g.drawImage(logo,lx+(124-w)/2,ly+(124-h)/2,w,h); }
  else text(shop.trim()[0]||'M',lx+62,ly+82,{w:700,s:58,color:bg,align:'center',max:110});
  g.restore();
  const nameX=rtl?lx-30:lx+124+30, countW=260;
  text(shop,nameX,ly+56,{w:700,s:44,max:IW-124-30-countW-20});
  text(r.points?t('passHTML.6'):t('passHTML.7'),nameX,ly+104,{w:500,s:30,alpha:.72,max:IW-124-30-countW-20});
  text(r.points?t('passHTML.8'):t('passHTML.9'),endX,ly+38,{w:500,s:28,alpha:.72,align:'end',max:countW});
  text(`${fmt(r.have)}/${fmt(r.req)}`,endX,ly+104,{w:700,s:62,align:'end',max:countW,dir:'ltr',shrink:true});

  // ---- body ----
  if(isStamps){
    const rowW=cols*dia+(cols-1)*gap, x0=CX+(CW-rowW)/2;
    for(let i=0;i<n;i++){
      const row=Math.floor(i/cols), col=i%cols, cx=(rtl?x0+rowW-dia/2-col*(dia+gap):x0+dia/2+col*(dia+gap)), cy=L.body+dia/2+row*(dia+gap);
      const f=i<r.have, last=i===n-1, rad=dia/2, rot=((((i*37+11)%15)-7)*Math.PI/180);
      g.save(); g.translate(cx,cy);
      if(f){
        g.rotate(rot);
        g.save(); g.shadowColor='rgba(0,0,0,.4)'; g.shadowBlur=18; g.shadowOffsetY=8;
        const sg=g.createRadialGradient(-rad*.32,-rad*.44,0,0,0,rad);
        if(last){ sg.addColorStop(0,'#fff6d6'); sg.addColorStop(.55,'#f5c451'); sg.addColorStop(1,'#c98a12'); }
        else{ sg.addColorStop(0,mixRgb(ac,'#ffffff',.65)); sg.addColorStop(.52,ac); sg.addColorStop(1,mixRgb(ac,'#000000',.78)); }
        g.fillStyle=sg; g.beginPath(); g.arc(0,0,rad,0,Math.PI*2); g.fill(); g.restore();
        g.setLineDash([9,7]); g.lineWidth=4; g.strokeStyle=last?'rgba(120,70,0,.45)':rgba(bg,.42); g.beginPath(); g.arc(0,0,rad*.78,0,Math.PI*2); g.stroke(); g.setLineDash([]);
        emoji(last?'🎁':(d.emoji||'☕'),0,4,dia*.36);
        g.rotate(-rot);
        const bx=(rtl?-1:1)*rad*.74, by=-rad*.74, br=dia*.15;   // the tick badge, at the top end corner
        g.save(); g.shadowColor='rgba(0,0,0,.35)'; g.shadowBlur=8; g.fillStyle=fg; g.beginPath(); g.arc(bx,by,br,0,Math.PI*2); g.fill(); g.restore();
        tick(bx,by,br*1.6);
      }else if(last){
        g.fillStyle=rgba(ac,.16); g.beginPath(); g.arc(0,0,rad,0,Math.PI*2); g.fill();
        g.save(); g.shadowColor=ac; g.shadowBlur=26; g.lineWidth=6; g.strokeStyle=ac; g.beginPath(); g.arc(0,0,rad-3,0,Math.PI*2); g.stroke(); g.restore();
        emoji('🎁',0,4,dia*.38);
      }else{
        g.fillStyle='rgba(0,0,0,.18)'; g.beginPath(); g.arc(0,0,rad,0,Math.PI*2); g.fill();
        g.strokeStyle='rgba(0,0,0,.18)'; g.lineWidth=4; g.beginPath(); g.arc(0,1,rad-2,Math.PI*1.1,Math.PI*1.9); g.stroke();
        emoji(d.emoji||'☕',0,4,dia*.32,.26);
      }
      g.restore();
    }
  }else{
    text(fmt(r.have),startX,L.body+120,{w:700,s:140,dir:'ltr',max:IW*.55,shrink:true});
    text(r.points?t('passHTML.3'):`${t('passHTML.4')} ${fmt(r.req)}`,endX,L.body+112,{w:500,s:32,alpha:.75,align:'end',max:IW*.4});
    bar(CX+P,L.body+156,IW,26,r.pct,rgba(fg,.18),ac);
  }

  // ---- dashed line, next reward / customer ----
  g.save(); g.setLineDash([14,10]); g.lineWidth=4; g.strokeStyle=rgba(fg,.26); g.beginPath(); g.moveTo(CX+P-8,L.meta); g.lineTo(CX+CW-P+8,L.meta); g.stroke(); g.restore();
  text(t('passHTML.12'),startX,L.meta+46,{w:500,s:28,alpha:.72,max:IW/2-20});
  text(`${fmt(r.left)} ${t('passHTML.10')}`,startX,L.meta+92,{w:700,s:38,max:IW/2-20,shrink:true});
  text(t('passHTML.13'),endX,L.meta+46,{w:500,s:28,alpha:.72,align:'end',max:IW/2-20});
  text(custName,endX,L.meta+92,{w:700,s:38,align:'end',max:IW/2-20});

  // ---- reward panel (reading side) | QR panel (other side) ----
  const rw=IW-qrSide-32, rx=rtl?CX+CW-P-rw:CX+P, qx=rtl?CX+P:CX+CW-P-qrSide, pad=32, inS=rtl?rx+rw-pad:rx+pad, inW=rw-2*pad;
  g.fillStyle=rgba(fg,.1); rr(rx,L.bot,rw,botH,36); g.fill(); g.strokeStyle=rgba(fg,.14); g.lineWidth=3; rr(rx,L.bot,rw,botH,36); g.stroke();
  const icx=rtl?inS-46:inS+46, icy=L.bot+pad+46;
  g.fillStyle=rgba(ac,.28); g.beginPath(); g.arc(icx,icy,46,0,Math.PI*2); g.fill(); emoji('🎁',icx,icy+3,46);
  text(t('r_join_done.rewardLabel'),rtl?icx-46-20:icx+46+20,icy+11,{w:500,s:30,alpha:.78,max:inW-112});
  g.font=font(700,40); const words=String(r.name).split(/\s+/), lines=[]; let cur='';   // the reward name wraps on up to 3 lines
  for(const wd of words){ const tryL=cur?cur+' '+wd:wd; if(!cur||g.measureText(tryL).width<=inW) cur=tryL; else{ lines.push(cur); cur=wd; } } if(cur) lines.push(cur);
  if(lines.length>3){ lines[2]=lines.slice(2).join(' '); lines.length=3; }
  let ty=L.bot+pad+92+52; lines.forEach(ln=>{ text(ln,inS,ty,{w:700,s:40,max:inW}); ty+=50; });
  ty+=-2; text(t(r.points?'r_join_done.rewardProgressPts':'r_join_done.rewardProgress',{p0:fmt(r.have),p1:fmt(r.req),p2:fmt(r.left)}),inS,ty,{w:500,s:28,alpha:.88,max:inW,shrink:true});
  bar(rtl?inS-inW:inS,ty+22,inW,14,r.pct,rgba(fg,.2),ac);
  if(r.ready){ const pill=t('r_join_done.5',{p0:fmt(r.ready)}); g.font=font(700,28); const pw=Math.min(inW,g.measureText(pill).width+48), py=ty+60;
    const pg=g.createLinearGradient(0,py,0,py+44); pg.addColorStop(0,'#ffe08a'); pg.addColorStop(1,'#f5c451'); g.fillStyle=pg; rr(rtl?inS-pw:inS,py,pw,44,22); g.fill();
    text(pill,rtl?inS-24:inS+24,py+31,{w:700,s:28,color:'#4a2a00',max:pw-48,shrink:true}); }

  // ---- QR (the existing card code, nothing new), drawn on whole device pixels so it stays sharp ----
  g.fillStyle='#ffffff'; rr(qx,L.bot,qrSide,botH,36); g.fill();
  const q=qrcode(0,'M'); q.addData(card.code); q.make(); const nm=q.getModuleCount();
  g.save(); g.setTransform(1,0,0,1,0,0);
  const cell=Math.floor((qrSide-48)*K/nm), qs=cell*nm, ox=Math.round(qx*K+(qrSide*K-qs)/2), oy=Math.round(L.bot*K+24*K);
  g.fillStyle='#000000'; for(let rI=0;rI<nm;rI++) for(let cI=0;cI<nm;cI++) if(q.isDark(rI,cI)) g.fillRect(ox+cI*cell,oy+rI*cell,cell,cell);
  g.restore();
  g.save(); g.font='600 22px ui-monospace, Menlo, monospace'; g.fillStyle='#0b1b3a'; g.textAlign='center'; g.direction='ltr'; g.fillText(fit(card.code,qrSide-24),qx+qrSide/2,L.bot+botH-24); g.restore();
  text(t('r_join_done.qrHint'),CX+CW/2,L.hint+12,{w:600,s:34,align:'center'});

  // ---- under the card ----
  text(t('r_join_done.imgAsOf',{p0:new Date().toLocaleDateString(LANG==='ar'?'ar-IQ':'en-GB')}),W/2,L.foot+30,{w:400,s:28,alpha:.7,align:'center',max:W-2*M});
  text('MAHLI · محلي',W/2,L.foot+80,{w:700,s:30,alpha:.75,align:'center',max:W-2*M});

  const blob=await new Promise(res=>cv.toBlob(res,'image/png'));
  if(!blob) throw new Error('failed');
  return new File([blob],`mahalli-${String(b.slug||'card').replace(/[^\w-]/g,'')}.png`,{type:'image/png'});
}
// Android and computers: a direct download (Android saves it in Downloads and the gallery shows it).
// iPhone / iPad: the share sheet, where "Save Image" puts it in Photos (a download there would only reach the Files app).
async function saveImageFile(file){
  if(isIOS()&&navigator.canShare&&navigator.share&&navigator.canShare({files:[file]})){
    try{ await navigator.share({files:[file]}); return 'shared'; }catch(e){ if(e&&e.name==='AbortError') return 'cancelled'; }
  }
  const u=URL.createObjectURL(file), a=document.createElement('a'); a.href=u; a.download=file.name; document.body.append(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(u),60000);
  return 'downloaded';
}

const WALLET_URL_RE=/^https:\/\/pay\.google\.com\/gp\/v\/save\/[\w.-]+$/;   // never navigate anywhere else
route('join',(q,slug)=>({html:loadingView(),async mount(root){
  try{
    if(!q.get('new')){ const m=q.get('m'); if(m||localStorage.getItem(memberKey(slug))) return go(`#/join/${slug}/done${m?'?m='+encodeURIComponent(m):''}`); }
    const pub=await fetchPublic(slug);
    if(!root.isConnected) return;
    if(!pub){ const mine=S.cloud&&S.business.slug===slug; root.innerHTML=mine?unavailableView(t('r_join.1'),'#/app/program',t('qr.activate')):unavailableView(t('r_join.2'),null); return; }
    const {b,d,p}=pub;
    const offered=applyShopLang(b);
    document.title=`${t('r_join.3')} ${b.name}`;
    root.innerHTML=`<div class="view" style="background:linear-gradient(180deg, ${d.bg} 0, ${d.bg} 210px, var(--sapphire) 210px)">
      <div class="body" style="padding-top:28px">
        <div class="join-lang">${offered.length>1?langSwitchHTML():''}</div>
        <div class="join-hero" style="color:${d.fg}">
          <div class="logo" style="background:${d.accent};color:${d.bg}">${(d.logo&&safeLogo(d.logo))?`<img src="${esc(safeLogo(d.logo))}" alt="">`:esc((b.name||t('r_join.4')).trim()[0])}</div>
          <h2 class="h-lg" style="color:${d.fg}">${t('r_join.3')} ${esc(b.name)}</h2>
          <p class="small" style="opacity:.85">${p.type==='points'?`${t('r_join.5',{p0:fmt(p.required)})}`:`${t('r_join.6',{p0:fmt(p.required)})}`} ${t('r_join.9')} ${esc(rewardTextFor(p,b.currency))} 🎁</p>
        </div>
        <div class="card stack" style="margin-top:6px">
          ${seg('jmode',[['new',t('r_join.7')],['login',t('r_join.8')]],'new')}
          <div id="jfHost"></div>
        </div>
        <p class="tiny muted center">${t('r_join.12')}</p>
      </div></div>`;
    const local=!S.cloud && S.user && S.business.slug===slug;
    const phoneField=`<div class="field"><label>${t('r_join.13')}</label><div class="phone-row">${countrySelect('cc',b.country,{dial:true})}<input class="input" name="phone" type="tel" inputmode="tel" required autocomplete="tel-national"></div></div>`;
    const pwField=(m)=>`<div class="field"><label>${t('r_join.15')}</label><input class="input ltr" style="text-align:left" name="password" type="password" required minlength="8" autocomplete="${m==='new'?'new-password':'current-password'}" ><span class="hint">8 ${t('r_join.16')}${m==='new'?' · '+t('r_join.14'):''}</span></div>`;
    const formHTML=m=>m==='new'?`<form id="jf" class="stack">
        <div class="grid-2"><div class="field"><label>${t('r_join.17')}</label><input class="input" name="first" required maxlength="30" autocomplete="given-name"></div>
        <div class="field"><label>${t('r_join.18')}</label><input class="input" name="last" maxlength="30" autocomplete="family-name"></div></div>
        ${phoneField}${pwField('new')}
        <label class="check-row"><input type="checkbox" required><span>${t('r_join.21')} <a class="link" href="#/privacy">${t('r_join.22')}</a> ${t('r_join.23')}</span></label>
        <button class="btn btn-primary btn-block" type="submit">${t('r_join.24')}</button></form>`
      :`<form id="jf" class="stack">${phoneField}${pwField('login')}<button class="btn btn-primary btn-block" type="submit">${t('r_join.25')}</button></form>`;
    let mode=uiState.joinMode;
    const draw=()=>{ $('#jfHost',root).innerHTML=formHTML(mode); $('#jf',root).onsubmit=submit; };
    const submit=async e=>{ e.preventDefault(); const fd=new FormData(e.target), btn=$('button[type=submit]',e.target); if(btn.disabled) return; btn.disabled=true;   // one request at a time
      const phone=normPhone(fd.get('phone')), pw=fd.get('password');
      if(!validPhone(phone)){ btn.disabled=false; return toast(t('r_join.26')); }
      try{
        let code;
        if(local){
          const dup=S.customers.find(c=>c.phone===phone&&c.cc===fd.get('cc'));
          if(mode==='login'&&!dup) throw new Error('wrong_password');
          code=(dup||await addCustomer({first:fd.get('first'),last:fd.get('last'),phone,cc:fd.get('cc'),birthday:fd.get('birthday'),source:'qr'})).code;
        }else{
          const {data,error}=await withTimeout(mode==='new'
            ? SB.rpc('join_program',{p_slug:slug,p_first:fd.get('first').trim(),p_last:fd.get('last').trim(),p_phone:phone,p_cc:fd.get('cc'),p_birthday:null,p_password:pw})
            : SB.rpc('member_login',{p_slug:slug,p_cc:fd.get('cc'),p_phone:phone,p_password:pw}),REQUEST_TIMEOUT_MS);
          if(error) throw error;
          if(!data) throw new Error('failed');
          if(data.error) throw new Error(data.error);
          code=data.code;
        }
        // every customer lands on the card page; Android (and desktop) can add the card to Google Wallet from there
        localStorage.setItem(memberKey(slug),code); justJoined=slug;
        go(`#/join/${slug}/done`);
      }catch(err){ btn.disabled=false; toast(errMsg(err)); } };
    bindSeg(root,'jmode',v=>{ mode=uiState.joinMode=v; draw(); });
    draw();
  }catch(err){ console.error(err); if(root.isConnected) root.innerHTML=unavailableView(errMsg(err)); }
}}));

route('join/done',(q,slug)=>{ let timer=0, onVis=null; return {html:loadingView(),
  unmount(){ clearInterval(timer); if(onVis) document.removeEventListener('visibilitychange',onVis); },
  async mount(root){
  try{
    // the code comes from a card link sent by the shop (?m=) or from this device, where it was saved after sign-up / login
    const fromLink=(q.get('m')||'').toUpperCase();
    const code=fromLink||(localStorage.getItem(memberKey(slug))||'').toUpperCase();
    const card=code?await fetchCard(code):null;
    if(!root.isConnected) return;
    if(!card||!card.pub){ if(!fromLink) localStorage.removeItem(memberKey(slug)); root.innerHTML=unavailableView(t('r_join_done.1'),`#/join/${slug}?new=1`,t('r_join_done.2')); return; }
    const {b,d,p}=card.pub;
    const offered=applyShopLang(b);
    if(b.slug!==slug){ if(!fromLink) localStorage.removeItem(memberKey(slug)); root.innerHTML=unavailableView(t('r_join_done.3'),`#/join/${slug}?new=1`,t('r_join_done.2')); return; }
    localStorage.setItem(memberKey(slug),card.code); localStorage.setItem(LAST_CARD_KEY,slug);
    if(fromLink) history.replaceState(null,'',location.pathname+location.search+`#/join/${slug}/done`);   // the code does not stay in the address bar or the history
    const welcome=justJoined===slug; justJoined='';
    const ios=isIOS();
    document.title=`${t('r_join_done.4')} ${b.name}`;
    // the QR holds the card code, as on the Google Wallet pass: the cashier scans it and adds the stamp (or finds the customer by phone)
    const cardHTML=(pop=-1)=>`${passHTML({d,p,b,name:shortName({first:card.first,last:card.last}),count:card.balance,code:card.code,qr:true,popIndex:pop})}
      ${rewardBoxHTML(p,card,b.currency)}
      ${card.rewards?`<div class="promo"><span style="font-size:28px">🎁</span><div style="flex:1"><b>${t('r_join_done.5',{p0:fmt(card.rewards)})}</b><span>${esc(rewardTextFor(p,b.currency))} — ${t('r_join_done.6')}</span></div></div>`:''}`;
    root.innerHTML=`<div class="view"><div class="body" style="padding-top:28px">
        <div class="join-lang join-lang-flow">${offered.length>1?langSwitchHTML():''}</div>
        ${welcome?`<div class="center stack" style="align-items:center"><div class="success-ic">${icon('check')}</div>
          <h2 class="h-lg">${t('r_join_done.7',{p0:esc(card.first)})}</h2></div>`
          :`<h2 class="h-lg center">${t('r_join_done.hi',{p0:esc(card.first)})}</h2>`}
        <div class="stack" id="mcard">${cardHTML()}</div>
        <p class="small muted center">${t('r_join_done.8')}</p>
        <button class="btn btn-ghost btn-block" id="dl">${icon('doc')} ${t('r_join_done.dl')}</button>
        ${ios
          ? (isStandalone()?'':`<div class="promo" id="a2hs"><span class="a2hs-ic">${icon('share')}</span><div style="flex:1"><b>${t('r_join_done.iosTitle')}</b><span>${t('r_join_done.iosSteps')}</span></div></div>`)
          : `<button class="gw-btn" id="gw" aria-label="Add to Google Wallet">${icon('wallet')}Add to Google Wallet</button>
        <p class="tiny muted center">${t('r_join_done.9')}</p>`}
        <button class="btn btn-ghost btn-sm" id="forget" style="align-self:center">${t('r_join_done.forget')}</button>
      </div></div>`;
    $('#forget',root).onclick=()=>openSheet(t('r_join_done.forgetTitle'),`<p class="small muted">${t('r_join_done.forgetBody')}</p>`,
      `<button class="btn btn-ghost" data-close-sheet>${t('customerSheet.cancel')}</button><button class="btn btn-primary" id="yes">${t('r_join_done.forgetYes')}</button>`,
      sh=>{ $('#yes',sh).onclick=()=>{ localStorage.removeItem(memberKey(slug)); if(localStorage.getItem(LAST_CARD_KEY)===slug) localStorage.removeItem(LAST_CARD_KEY); closeSheet(); go(`#/join/${slug}?new=1`); }; });
    // the image is prepared ahead, so the tap opens the share sheet at once (iOS refuses a share that comes too long after the tap)
    let img=null; const prepImg=()=>{ img=cardImageFile({b,d,p,card}); img.catch(()=>{}); }; prepImg();
    $('#dl',root).onclick=async()=>{ const btn=$('#dl',root); btn.disabled=true;
      try{ if(await saveImageFile(await img)==='downloaded') toast(t('r_join_done.dlDone')); }catch(e){ console.error(e); toast(t('r_join_done.dlFail')); prepImg(); }
      finally{ btn.disabled=false; } };
    if(!ios){
      // use the official button artwork when it has been added at assets/google-wallet-button.svg
      const art=new Image(); art.onload=()=>{ const g=$('#gw',root); if(g){ g.classList.add('gw-official'); g.innerHTML='<img src="assets/google-wallet-button.svg" alt="Add to Google Wallet">'; } }; art.src='assets/google-wallet-button.svg';
      $('#gw',root).onclick=async()=>{
        const btn=$('#gw',root); btn.disabled=true;
        const r=await callWallet('save-link',{code:card.code});
        btn.disabled=false;
        if(r.url&&WALLET_URL_RE.test(r.url)){ location.href=r.url; return; }   // never navigate anywhere else
        if(r.error==='wallet_not_configured'||r.error==='offline'||!r.error||(!S.cloud&&S.user)){
          openSheet('Google Wallet',`<div class="empty" style="padding:8px"><div class="ic">${icon('wallet')}</div><b>${t('r_join_done.10')}</b>
            <span>${t('r_join_done.11')}</span></div>`,
            `<button class="btn btn-primary" data-close-sheet>${t('r_join_done.12')}</button>`);
        }else toast(t('r_join_done.13'));
      };
    }
    // keep the balance in step with the shop: a stamp given at the counter shows up here without reloading
    const started=Date.now(); let busy=false;
    const refresh=async()=>{
      if(busy||!root.isConnected||document.visibilityState!=='visible') return;
      busy=true;
      try{
        const nc=await fetchCard(card.code);
        if(!root.isConnected||!nc||!nc.pub) return;
        if(nc.balance!==card.balance||nc.rewards!==card.rewards){
          const pop=nc.balance>card.balance?nc.balance-1:-1;
          card.balance=nc.balance; card.rewards=nc.rewards; $('#mcard',root).innerHTML=cardHTML(pop); prepImg();
        }
      }catch(_){ /* keep what is shown; the next refresh tries again */ }
      finally{ busy=false; }
    };
    timer=setInterval(()=>{ if(Date.now()-started>CARD_REFRESH_FOR_MS){ clearInterval(timer); return; } refresh(); },CARD_REFRESH_MS);
    onVis=()=>refresh(); document.addEventListener('visibilitychange',onVis);
  }catch(err){ console.error(err); if(root.isConnected) root.innerHTML=unavailableView(errMsg(err)); }
}}; });

/* ---------- Legal ---------- */
const legalPage=(title,sections)=>({html:`<div class="view">${topbar(title,{back:S.user?'#/app/more':'#/',lang:true})}
  <div class="body"><article class="prose"><p class="small muted">${t('legalPage.1')} ${new Date().toLocaleDateString(LANG,{year:'numeric',month:'long',day:'numeric'})}</p>${sections}</article></div></div>`});
route('privacy',()=>legalPage(t('r_privacy.1'),`
  <p>${t('r_privacy.2')}</p>
  <h2>${t('r_privacy.3')}</h2>
  <ul><li><b>${t('r_privacy.4')}</b> ${t('r_privacy.5')}</li>
  <li><b>${t('r_privacy.6')}</b> ${t('r_privacy.7')}</li>
  <li><b>${t('r_privacy.8')}</b> ${t('r_privacy.9')}</li></ul>
  <h2>${t('r_privacy.10')}</h2>
  <ul><li>${t('r_privacy.11')} Google Wallet.</li><li>${t('r_privacy.12')}</li>
  <li>${t('r_privacy.13')}</li><li>${t('r_privacy.14')}</li></ul>
  <h2>Google Wallet</h2>
  <p>${t('r_privacy.15')} Google.</p>
  <h2>${t('r_privacy.25')}</h2><p>${t('r_privacy.24')}</p>
  <h2>${t('r_privacy.16')}</h2>
  <p>${t('r_privacy.17')} Google Wallet).</p>
  <h2>${t('r_privacy.18')}</h2>
  <p>${t('r_privacy.19')}</p>
  <h2>${t('r_privacy.20')}</h2><p>${t('r_privacy.21')}</p>
  <h2>${t('r_privacy.22')}</h2><p>${t('r_privacy.23')} <a class="link ltr" href="mailto:${CONFIG.supportEmail}">${CONFIG.supportEmail}</a></p>`));
route('terms',()=>legalPage(t('r_terms.1'),`
  <p>${t('r_terms.2')}</p>
  <h2>${t('r_terms.3')}</h2><p>${t('r_terms.4')} Google Wallet.</p>
  <h2>${t('r_terms.5')}</h2><ul><li>${t('r_terms.6')}</li><li>${t('r_terms.7')}</li><li>${t('r_terms.8')}</li></ul>
  <h2>${t('r_terms.9')}</h2><p>${t('r_terms.10')}</p>
  <h2>${t('r_terms.11')}</h2><p>${t('r_terms.12')}</p>
  <h2>${t('r_terms.13')}</h2><p>${t('r_terms.14')}</p>
  <h2>${t('r_terms.15')}</h2><p><a class="link ltr" href="mailto:${CONFIG.supportEmail}">${CONFIG.supportEmail}</a></p>`));

/* ============================================================
   Router
   ============================================================ */
const dropInvite=()=>localStorage.setItem('mahalli:invite','');   // consumed or invalid: never retried on the next login
const waLink = text => `https://wa.me/${CONFIG.ownerWhatsApp}?text=${encodeURIComponent(text)}`;
// account state set by the platform owner (admin page). Demo/local accounts are never limited.
function planState(){
  const p=S.business.plan; if(!S.cloud||!p) return {ok:true,status:'active',until:null,days:null,soon:false};
  const now=Date.now(), until=p.until||null, grace=3*864e5;
  const ok=(p.status==='trial'||p.status==='active')&&(!until||until+grace>now);
  const days=until?Math.ceil((until-now)/864e5):null;
  return {ok,status:p.status,until,days,soon:ok&&days!==null&&days<=5};
}
const planWa = kind => waLink(t(kind==='trial'?'plan.waTrial':'plan.waRenew',{p0:S.business.name||'',p1:S.business.slug||''}));
const isOwner=()=>!S.role||S.role==='owner';
const STAFF_ROUTES=['app/customers','app/scan','app/more'];
const staffMay=key=>STAFF_ROUTES.includes(key)||(S.role==='manager'&&key==='app/reports');
const TABS=[['app/home','home',tl('TABS.1')],['app/customers','users',tl('TABS.2')],['app/scan','scan',''],['app/campaigns','megaphone',tl('TABS.3')],['app/more','grid',tl('TABS.4')]];
let current=null;
function go(h){ if(location.hash===h) render(); else location.hash=h; }
function redirect(h){ setTimeout(()=>go(h)); return {html:'<div class="view"></div>'}; }
function parse(){
  const raw=location.hash.replace(/^#\/?/,''); const [path,qs]=raw.split('?'); const q=new URLSearchParams(qs||'');
  const parts=path.split('/').filter(Boolean);
  if(parts[0]==='join'){ const slug=parts[1]; const key=parts[2]==='done'?'join/done':'join'; return {key,q,slug}; }
  return {key:parts.join('/'),q};
}
function render(){
  closeSheet();
  current?.unmount?.();
  const {key,q,slug}=parse();
  if(key.startsWith('onboard/')&&S.user&&(S.onboarded||(S.cloud&&!isOwner()))) return go(isOwner()?'#/app/home':'#/app/customers');   // finished owners and team members never re-run the setup steps
  if(key.startsWith('app/')&&!S.user){ return go('#/auth'); }
  if(key.startsWith('app/')&&!S.onboarded){ return go('#/onboard/1'); }
  if(key.startsWith('app/')&&S.cloud&&!isOwner()&&!staffMay(key)) return go('#/app/customers');
  const fn=routes[key]||routes[''];
  const v=fn(q,slug);
  current=v;
  const scr=$('#screen'); const host=document.createElement('div'); host.className='host'; host.innerHTML=v.html;
  scr.replaceChildren(host); scr.scrollTop=0;
  v.mount&&v.mount(host);
  const tb=$('#tabbar'); const tabs=isOwner()?TABS:TABS.filter(tt=>STAFF_ROUTES.includes(tt[0])); const isApp=key.startsWith('app/')&&tabs.some(tt=>tt[0]===key);
  tb.hidden=!isApp;
  if(isApp) tb.innerHTML=tabs.map(([k,i,l])=>l?`<a class="tab ${k===key?'on':''}" href="#/${k}">${icon(i)}<span>${l}</span></a>`:`<a class="tab-scan" href="#/${k}" aria-label="${t('render.1')}">${icon(i)}</a>`).join('');
  document.title = key.startsWith('join') && S.business.name ? `${t('render.2')} ${S.business.name}` : t('render.3');
}
window.addEventListener('hashchange',render);

function clearDeviceData(){ localStorage.removeItem(STORE_KEY); Object.keys(localStorage).filter(k=>k.startsWith('mahalli:m:')).forEach(k=>localStorage.removeItem(k)); }
const uiState = { authMode:'up', joinMode:'new' };
const fatalView = msg => `<div class="view"><div class="body" style="justify-content:center"><div class="empty"><div class="ic">${icon('shield')}</div><b>${t('fatalView.1')}</b><span>${esc(msg)}</span>
  <button class="btn btn-primary btn-sm" id="retry" style="margin-top:8px">${t('fatalView.2')}</button><button class="btn btn-ghost btn-sm" id="fatalOut">${t('fatalView.3')}</button></div></div></div>`;
// re-render the current screen in the new language without reloading; typed values and scroll position are kept
window.onLangChange = () => {
  const scr=$('#screen'), top=scr.scrollTop, vals={};
  $$('input,textarea,select',scr).forEach(el=>{ const k=el.id||el.name; if(k&&!vals[k]) vals[k]=el.type==='checkbox'?{c:el.checked}:{v:el.value}; });
  relocalizeDemo(); render();
  $$('input,textarea,select',scr).forEach(el=>{ const k=el.id||el.name, v=k&&vals[k]; if(!v) return; if('c' in v) el.checked=v.c; else if(el.type!=='file') el.value=v.v; });
  scr.scrollTop=top;
};
async function boot(){
  await initLang();
  $('#screen').replaceChildren(Object.assign(document.createElement('div'),{className:'host',innerHTML:loadingView()}));
  if(SB){
    try{
      const {data}=await SB.auth.getSession();
      if(data.session) await loadCloud(data.session.user);
    }catch(e){
      console.error(e); S=freshState();
      const host=document.createElement('div'); host.className='host'; host.innerHTML=fatalView(errMsg(e)); $('#screen').replaceChildren(host);
      $('#retry',host).onclick=()=>boot();
      $('#fatalOut',host).onclick=async()=>{ try{ await SB.auth.signOut(); }catch(_){} clearDeviceData(); S=freshState(); go('#/'); render(); };
      return;
    }
    SB.auth.onAuthStateChange(ev=>{ if(ev==='SIGNED_OUT'&&S.cloud){ stopRealtime(); S=freshState(); toast(t('boot.1')); go('#/auth'); } });
  }
  render();
  // arrived through the password-reset email in the browser that asked for it (valid for one hour)
  const askedAt=Number(localStorage.getItem('mahalli:recovery')||0);
  if(CAME_WITH_CODE&&askedAt&&Date.now()-askedAt<3600000&&S.cloud&&S.user) newPasswordSheet();
}
function newPasswordSheet(){
  openSheet(t('r_auth.newpw'),`<form id="npf" class="stack"><div class="field"><label>${t('r_auth.14')}</label>
      <input class="input ltr" style="text-align:left" name="password" type="password" required minlength="8" autocomplete="new-password"><span class="hint">${t('r_auth.6b')}</span></div>
    <button class="btn btn-primary btn-block" type="submit">${t('r_auth.newpwSave')}</button></form>`,'',
    sh=>{ $('#npf',sh).onsubmit=async e=>{ e.preventDefault(); const pw=new FormData(e.target).get('password');
      try{ const {error}=await SB.auth.updateUser({password:pw}); if(error) throw error;
        localStorage.setItem('mahalli:recovery',''); closeSheet(); toast(t('r_auth.newpwDone')); }catch(err){ toast(errMsg(err)); } }; });
}
boot();
