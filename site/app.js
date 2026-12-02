/* ============================================================
   محلي — MAHALLI · Merchant web app + customer join page
   Single-file SPA, hash routing, localStorage persistence.
   NOTE: data is stored locally in the browser until the
   Supabase backend is connected.
   ============================================================ */
'use strict';

/* ---------- config ---------- */
const CONFIG = {
  appName: 'محلي',
  supportEmail: (window.MAHALLI_CONFIG&&window.MAHALLI_CONFIG.supportEmail)||'support@your-domain.com',   // set in config.js
  freeCustomers: 25,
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
const icon = (n, cls='') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]||''}</svg>`;

/* ---------- reference data ---------- */
const BUSINESS_TYPES = [
  {id:'cafe',label:'مقهى',e:'☕'},{id:'restaurant',label:'مطعم',e:'🍽️'},{id:'bakery',label:'مخبز وحلويات',e:'🥐'},
  {id:'beauty',label:'صالون تجميل',e:'🌸'},{id:'barber',label:'حلاق',e:'✂️'},{id:'spa',label:'سبا وعناية',e:'✨'},
  {id:'gym',label:'نادي رياضي',e:'🏋️'},{id:'store',label:'متجر',e:'🛍️'},{id:'clinic',label:'عيادة',e:'🩺'},
  {id:'carwash',label:'غسيل سيارات',e:'🚗'},{id:'services',label:'خدمات',e:'🔧'},{id:'other',label:'شيء آخر',e:'⭐'},
];
const EMOJIS = ['☕','🧋','🍔','🍕','🌯','🍰','🥐','🍩','🍦','🌸','✂️','💈','💅','✨','🏋️','🛍️','🩺','🚗','🔧','⭐','💎','🎁','❤️','🌿'];
const COUNTRIES = [
  ['IQ','العراق','+964','IQD','Asia/Baghdad'],['SA','السعودية','+966','SAR','Asia/Riyadh'],['AE','الإمارات','+971','AED','Asia/Dubai'],
  ['KW','الكويت','+965','KWD','Asia/Kuwait'],['QA','قطر','+974','QAR','Asia/Qatar'],['BH','البحرين','+973','BHD','Asia/Bahrain'],
  ['OM','عُمان','+968','OMR','Asia/Muscat'],['JO','الأردن','+962','JOD','Asia/Amman'],['LB','لبنان','+961','LBP','Asia/Beirut'],
  ['SY','سوريا','+963','SYP','Asia/Damascus'],['PS','فلسطين','+970','ILS','Asia/Hebron'],['EG','مصر','+20','EGP','Africa/Cairo'],
  ['LY','ليبيا','+218','LYD','Africa/Tripoli'],['TN','تونس','+216','TND','Africa/Tunis'],['DZ','الجزائر','+213','DZD','Africa/Algiers'],
  ['MA','المغرب','+212','MAD','Africa/Casablanca'],['SD','السودان','+249','SDG','Africa/Khartoum'],['YE','اليمن','+967','YER','Asia/Aden'],
  ['TR','تركيا','+90','TRY','Europe/Istanbul'],['GB','بريطانيا','+44','GBP','Europe/London'],['US','أمريكا','+1','USD','America/New_York'],
  ['CA','كندا','+1','CAD','America/Toronto'],['DE','ألمانيا','+49','EUR','Europe/Berlin'],['FR','فرنسا','+33','EUR','Europe/Paris'],
  ['NL','هولندا','+31','EUR','Europe/Amsterdam'],['BE','بلجيكا','+32','EUR','Europe/Brussels'],['SE','السويد','+46','SEK','Europe/Stockholm'],
  ['NO','النرويج','+47','NOK','Europe/Oslo'],['DK','الدنمارك','+45','DKK','Europe/Copenhagen'],['AT','النمسا','+43','EUR','Europe/Vienna'],
  ['CH','سويسرا','+41','CHF','Europe/Zurich'],['IT','إيطاليا','+39','EUR','Europe/Rome'],['ES','إسبانيا','+34','EUR','Europe/Madrid'],
  ['AU','أستراليا','+61','AUD','Australia/Sydney'],['NZ','نيوزيلندا','+64','NZD','Pacific/Auckland'],['MY','ماليزيا','+60','MYR','Asia/Kuala_Lumpur'],
].map(([code,name,dial,cur,tz])=>({code,name,dial,cur,tz,flag:String.fromCodePoint(...[...code].map(c=>127397+c.charCodeAt()))}));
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
  {id:'stamps',label:'أختام فقط'},{id:'balance',label:'الرصيد والأختام'},
  {id:'progress',label:'شريط تقدم'},{id:'number',label:'رقم كبير'},
];
const SEGMENT_TEMPLATES = [
  {id:'regulars',title:'الزبائن الدائمون',desc:'3 زيارات أو أكثر خلال 30 يوماً.',test:c=>visitsWithin(c,30)>=3},
  {id:'recent',title:'نشطون مؤخراً',desc:'زار خلال آخر 30 يوماً.',test:c=>daysSince(c.lastVisit)<=30},
  {id:'near',title:'قريبون من مكافأة',desc:'يفصله ختمان أو أقل عن المكافأة.',test:c=>{const l=S.program.required-c.balance;return l>0&&l<=2}},
  {id:'unclaimed',title:'مكافأة لم تُستلم',desc:'لديه مكافأة جاهزة لم يستلمها.',test:c=>c.rewards>0},
  {id:'top',title:'أفضل العملاء',desc:'كسب 20 أو أكثر إجمالاً.',test:c=>c.earned>=20},
  {id:'new',title:'منضمّون جدد',desc:'انضم خلال آخر 30 يوماً.',test:c=>daysSince(c.joined)<=30},
  {id:'drifting',title:'بدأوا يبتعدون',desc:'لم يزر منذ 30 يوماً وانضم قبل أكثر من 90 يوماً.',test:c=>daysSince(c.lastVisit)>30&&daysSince(c.joined)>90},
  {id:'lost',title:'انقطعوا',desc:'لم يزر منذ 90 يوماً.',test:c=>daysSince(c.lastVisit)>90},
  {id:'birthday',title:'عيد ميلادهم هذا الشهر',desc:'تاريخ ميلاده في الشهر الحالي.',test:c=>c.birthday&&new Date(c.birthday).getMonth()===new Date().getMonth()},
];

/* ---------- state ---------- */
const STORE_KEY = 'mahalli:v1';
const freshState = () => ({
  user:null,
  cloud:false,
  onboarded:false,
  business:{name:'',type:null,country:'IQ',currency:'IQD',timezone:'Asia/Baghdad',defaultLang:'ar',langs:['ar','en'],slug:''},
  program:{type:'stamps',required:8,rewardType:'free_item',rewardValue:'',rewardName:'مشروب مجاني',pointsPerUnit:1,
           stampsExpire:'never',stampsExpireDays:180,rewardValidity:'limited',rewardDays:30,status:'draft'},
  design:{shape:'stamps',bg:'#0F52BA',fg:'#EEF5FB',accent:'#A6C5D7',emoji:'☕',logo:null,published:false},
  branches:[],customers:[],team:[],campaigns:[],segments:[],events:[],
});
let S = load();
function load(){ try{ const raw=localStorage.getItem(STORE_KEY); if(raw) return deepMerge(freshState(),JSON.parse(raw)); }catch(e){} return freshState(); }
function save(){ if(S.cloud){ queueSync(); return; } try{ localStorage.setItem(STORE_KEY,JSON.stringify(S)); }catch(e){ toast('تعذّر الحفظ: المساحة ممتلئة'); } }
function deepMerge(a,b){ for(const k in b){ if(k==='__proto__'||k==='constructor'||k==='prototype') continue; if(b[k]&&typeof b[k]==='object'&&!Array.isArray(b[k])&&a[k]&&typeof a[k]==='object') a[k]=deepMerge(a[k],b[k]); else a[k]=b[k]; } return a; }

/* ---------- helpers ---------- */
const $ = (s,r=document)=>r.querySelector(s);
const $$ = (s,r=document)=>[...r.querySelectorAll(s)];
const esc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=Math.random()*16|0;return (c==='x'?r:(r&3|8)).toString(16);}));
const DAY = 864e5;
const daysSince = t => t? Math.floor((Date.now()-t)/DAY) : Infinity;
const visitsWithin = (c,d) => S.events.filter(e=>e.cid===c.id&&e.kind==='earn'&&daysSince(e.at)<=d).length;
const initials = c => ((c.first||'')[0]||'')+((c.last||'')[0]||'');
const fullName = c => [c.first,c.last].filter(Boolean).join(' ');
const shortName = c => c.first+(c.last?' '+c.last[0]+'.':'');
const memberCode = () => 'M-'+Math.random().toString(36).slice(2,6).toUpperCase()+Math.random().toString(36).slice(2,6).toUpperCase();
const fmt = n => new Intl.NumberFormat('ar').format(n);
const relTime = t => { const d=daysSince(t); if(d===0) return 'اليوم'; if(d===1) return 'أمس'; if(d<30) return `قبل ${fmt(d)} يوم`; if(d<365) return `قبل ${fmt(Math.floor(d/30))} شهر`; return 'منذ زمن'; };
const typeOf = id => BUSINESS_TYPES.find(t=>t.id===id);
const bizInitial = () => (S.business.name||'م').trim()[0];
const joinURL = () => `${location.origin}${location.pathname}#/join/${S.business.slug||'demo'}`;
const counterOf = (v,max)=>`<span class="counter">${(v||'').length}/${max}</span>`;
const unitLabel = () => S.program.type==='points'?'نقطة':'ختم';
const rewardTextFor = (p,cur) => {
  if(p.rewardType==='percent') return p.rewardName||`خصم ${p.rewardValue||0}%`;
  if(p.rewardType==='fixed') return p.rewardName||`خصم ${p.rewardValue||0} ${cur}`;
  return p.rewardName||'صنف مجاني';
};
const rewardText = () => rewardTextFor(S.program,S.business.currency);

function qrSVG(text){
  try{ const q=qrcode(0,'M'); q.addData(text); q.make(); return q.createSvgTag({cellSize:4,margin:0,scalable:true}); }
  catch(e){ return ''; }
}

/* ---------- UI primitives ---------- */
let toastTimer;
function toast(msg){ const t=$('#toast'); t.textContent=msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer=setTimeout(()=>t.classList.remove('show'),2200); }

function openSheet(title, body, footer='', onMount){
  const layer=$('#sheetLayer'), sh=$('#sheet');
  sh.innerHTML = `<div class="grab"></div><div class="sheet-h"><h2>${title}</h2><button class="icon-btn" data-close-sheet aria-label="إغلاق">${icon('x')}</button></div>
    <div class="sheet-b">${body}</div>${footer?`<div class="sheet-f">${footer}</div>`:''}`;
  layer.hidden=false; sh.scrollTop=0;
  onMount && onMount(sh);
}
function closeSheet(){ $('#sheetLayer').hidden=true; $('#sheet').innerHTML=''; stopCamera(); }
document.addEventListener('click',e=>{ if(e.target.closest('[data-close-sheet]')) closeSheet(); });
document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&!$('#sheetLayer').hidden) closeSheet(); });

function topbar(title,{back,sub,actions=''}={}){
  return `<header class="topbar">
    ${back?`<a class="icon-btn" href="${back}" aria-label="رجوع">${icon('back')}</a>`:''}
    <h1>${title}${sub?`<span class="sub">${sub}</span>`:''}</h1>${actions}</header>`;
}
const brandHTML = (small=true)=>`<div class="brand"><div class="mark">م</div><div><b>محلي</b>${small?'<small>MAHALLI</small>':''}</div></div>`;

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
const SB = (()=>{ const c=window.MAHALLI_CONFIG; if(!c||!window.supabase) return null;
  try{ return window.supabase.createClient(c.supabaseUrl,c.supabaseKey,{auth:{flowType:'pkce',persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}}); }catch(e){ console.error(e); return null; } })();
const isCloud = () => !!(SB && S.cloud);

const ERR_MAP = [
  [/invalid login credentials/i,'البريد أو كلمة المرور غير صحيحة'],
  [/email not confirmed/i,'أكّد بريدك الإلكتروني أولاً من الرسالة التي أرسلناها لك'],
  [/already registered|already been registered/i,'هذا البريد مسجّل مسبقاً، سجّل دخولك'],
  [/password should be|weak password|at least \d+ char/i,'كلمة المرور ضعيفة: 8 أحرف على الأقل'],
  [/rate limit|too many/i,'محاولات كثيرة، انتظر قليلاً ثم حاول'],
  [/program is not active/i,'فعّل البرنامج أولاً من صفحة البرنامج'],
  [/no reward available/i,'لا توجد مكافأة جاهزة لهذا العميل'],
  [/program not found/i,'هذا البرنامج غير متاح'],
  [/not allowed/i,'ليست لديك صلاحية لهذا الإجراء'],
  [/name required/i,'الاسم مطلوب'],
  [/not saved/i,'لم يُحفظ التغيير: تحقق من صلاحيات حسابك وأعد المحاولة'],
  [/weak password/i,'كلمة المرور قصيرة: 8 أحرف على الأقل'],
  [/added_by_merchant/i,'هذا الرقم أضافه المحل لك. اطلب من المحل رابط بطاقتك.'],
  [/too many joins/i,'كثرة طلبات التسجيل الآن، حاول بعد قليل'],
  [/wrong_password/i,'رقم الجوال أو كلمة المرور غير صحيحة'],
  [/locked/i,'محاولات كثيرة خاطئة. حاول بعد 15 دقيقة'],
  [/phone_check|phone ~/i,'رقم الجوال غير صحيح'],
  [/duplicate key|23505/i,'هذه القيمة مستخدمة مسبقاً'],
  [/failed to fetch|networkerror|load failed|network request/i,'تعذّر الاتصال بالخادم، تحقق من الإنترنت'],
];
const errMsg = e => { const m=String((e&&(e.message||e.error_description||e.details))||e||''); const hit=ERR_MAP.find(([r])=>r.test(m)||r.test(e?.code||'')); return hit?hit[1]:'حدث خطأ غير متوقع، حاول مرة أخرى'; };

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹';
const normPhone = v => String(v||'').replace(/[٠-٩۰-۹]/g,d=>String(AR_DIGITS.indexOf(d)%10)).replace(/\D/g,'').replace(/^0+/,'');
const validPhone = p => p.length>=6 && p.length<=15;
const safeHttps = u => { try{ const x=new URL(String(u||'')); return x.protocol==='https:'?x.href:''; }catch(e){ return ''; } };
const LOGO_PREFIX = ((window.MAHALLI_CONFIG&&window.MAHALLI_CONFIG.supabaseUrl)||'') + '/storage/v1/object/public/logos/';
const safeLogo = u => { const h=safeHttps(u); return h && h.startsWith(LOGO_PREFIX) ? h : ''; };   // only our own storage bucket
const safeColor = (c,f) => /^#[0-9a-f]{6}$/i.test(String(c||''))?c:f;
const ms = t => t ? +new Date(t) : null;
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
    to:t=>({id:t.id,name:t.name,phone:t.phone||'',phone_cc:t.cc||'IQ',role:t.role,branch_id:t.branch||null,active:!!t.active}),
    from:r=>({id:r.id,name:r.name,phone:r.phone,cc:r.phone_cc,role:r.role,branch:r.branch_id||'',active:r.active})},
  segments:{table:'segments',to:x=>({id:x.id,base:x.base,title:x.title}),from:r=>({id:r.id,base:r.base,title:r.title})},
  campaigns:{table:'campaigns',
    to:c=>({id:c.id,name:c.name||'',text:c.text,audience:c.audience||'all',recipients:c.count||0,delivered:c.delivered||0,failed:c.failed||0,scheduled_at:c.scheduled?new Date(c.scheduled).toISOString():null}),
    from:r=>({id:r.id,name:r.name,text:r.text,audience:r.audience,count:r.recipients,delivered:r.delivered,failed:r.failed,at:ms(r.created_at),scheduled:ms(r.scheduled_at)})},
};

let synced = {}, syncTimer = null, syncing = false, syncAgain = false, lastLoad = 0, lastAuthUser = null;
const SINGLES = {
  biz:   {table:'businesses',   key:'id',          row:()=>bizRow(),    stamp:false},
  prog:  {table:'programs',     key:'business_id', row:()=>progRow(),   stamp:true},
  design:{table:'card_designs', key:'business_id', row:()=>designRow(), stamp:true},
};
const pick = (o,keys) => Object.fromEntries(keys.map(k=>[k,o[k]]));
function queueSync(){ if(!isCloud()) return; clearTimeout(syncTimer); syncTimer=setTimeout(syncNow,500); }
// Only the fields that changed locally are written, so a stale tab can never overwrite fields it did not touch.
async function syncNow(){
  clearTimeout(syncTimer);
  if(!isCloud()||!S.business.id) return;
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
  }catch(e){ console.error(e); toast('تعذّر حفظ التغييرات: '+errMsg(e)); }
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
  const m=user.user_metadata||{}, c=country(m.country||'IQ'), name=String(m.biz||'نشاطي').slice(0,60), base=slugify(name);
  for(let i=0;i<6;i++){
    const slug=(i===0&&base.length>=3)?base:(base||'m')+'-'+Math.random().toString(36).slice(2,7);
    const {data,error}=await SB.from('businesses').insert({owner_id:user.id,name,slug,country:c.code,currency:c.cur,timezone:c.tz}).select().single();
    if(!error) return data;
    if(error.code!=='23505') throw error;
  }
  throw new Error('slug');
}

async function loadCloud(user){
  S=freshState(); S.cloud=true;
  const meta=user.user_metadata||{};
  S.user={id:user.id,name:meta.name||'',email:user.email};
  let {data:biz,error}=await SB.from('businesses').select('*').eq('owner_id',user.id).limit(1).maybeSingle();
  if(error) throw error;
  if(!biz) biz=await createBusiness(user);
  const bid=biz.id;
  const q=(t)=>SB.from(t).select('*').eq('business_id',bid);
  const [prog,des,br,tm,cu,ev,ca,sg]=await Promise.all([
    q('programs').maybeSingle(), q('card_designs').maybeSingle(), q('branches').order('created_at'), q('team_members').order('created_at'),
    q('customers').order('joined_at',{ascending:false}).limit(2000), q('events').order('created_at',{ascending:false}).limit(5000),
    q('campaigns').order('created_at'), q('segments').order('created_at')]);
  for(const r of [prog,des,br,tm,cu,ev,ca,sg]) if(r.error) throw r.error;
  Object.assign(S.business,{id:biz.id,name:biz.name,slug:biz.slug,type:biz.type,country:biz.country,currency:biz.currency,timezone:biz.timezone,defaultLang:biz.default_lang,langs:biz.langs});
  S.onboarded=!!biz.onboarded;
  const p=prog.data, d=des.data;
  Object.assign(S.program,{type:p.type,required:p.required,rewardType:p.reward_type,rewardValue:p.reward_value,rewardName:p.reward_name||S.program.rewardName,pointsPerUnit:p.points_per_unit,
    stampsExpire:p.stamps_expire,stampsExpireDays:p.stamps_expire_days,rewardValidity:p.reward_validity,rewardDays:p.reward_days,status:p.status});
  Object.assign(S.design,{shape:d.shape,bg:d.bg,fg:d.fg,accent:d.accent,emoji:d.emoji,logo:d.logo_url||null,published:d.published});
  for(const [name,res] of [['branches',br],['team',tm],['segments',sg],['campaigns',ca]]) S[name]=res.data.map(COLS[name].from);
  S.customers=cu.data.map(mapCustomer); S.events=ev.data.map(mapEvent).reverse();
  // anyone who already has real data must never be sent back through onboarding
  if(!S.onboarded && (S.business.type || S.program.status==='active' || S.branches.length || S.customers.length)) S.onboarded=true;
  synced={
    biz:pick(biz,['name','type','country','currency','timezone','default_lang','langs','onboarded']),
    prog:pick(p,['type','required','reward_type','reward_value','reward_name','points_per_unit','stamps_expire','stamps_expire_days','reward_validity','reward_days','status']),
    design:pick(d,['shape','bg','fg','accent','emoji','logo_url','published']),
  };
  for(const [name,m] of Object.entries(COLS)) synced[name]=new Map(S[name].map(x=>[x.id,JSON.stringify(m.to(x))]));
  lastLoad=Date.now(); lastAuthUser=user;
  queueSync();   // pushes only what differs from the server (defaults filled in, inferred onboarding)
}

/* ---------- Google Wallet bridge (Edge Function "wallet") ---------- */
let walletOff = false;
const siteBase = () => (location.origin+location.pathname).replace(/[^/]*$/,'').replace(/\/+$/,'');
async function callWallet(action,payload={}){
  if(!SB) return {error:'offline'};
  try{
    const {data,error}=await SB.functions.invoke('wallet',{body:{action,...payload}});
    if(error){ try{ return await error.context.json(); }catch(e){ return {error:'failed'}; } }
    return data||{};
  }catch(e){ return {error:'failed'}; }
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
const pubFromRpc = j => j && j.program && ({b:{name:j.name,slug:j.slug,country:j.country,currency:j.currency},
  d:{shape:j.design.shape,bg:safeColor(j.design.bg,'#0F52BA'),fg:safeColor(j.design.fg,'#EEF5FB'),accent:safeColor(j.design.accent,'#A6C5D7'),emoji:j.design.emoji,logo:safeLogo(j.design.logo_url)},
  p:{type:j.program.type,required:j.program.required,rewardType:j.program.reward_type,rewardValue:j.program.reward_value,rewardName:j.program.reward_name}});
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
  return {first:data.first,last:data.last,code:data.code,balance:data.balance,rewards:data.rewards,pub:pubFromRpc(data.business)};
}

/* ---------- loyalty pass renderer ---------- */
function passHTML({d=S.design,p=S.program,b=S.business,name='عبدالله ع.',count,code='M-01A0051C',mini=false,qr=!mini,shape,popIndex=-1}={}){
  const req=Math.max(1,+p.required||1);
  if(count==null) count=Math.max(0,req-3);
  const left=Math.max(0,req-count);
  const isPoints=p.type==='points';
  shape = shape||d.shape;
  d={...d,bg:safeColor(d.bg,'#0F52BA'),fg:safeColor(d.fg,'#EEF5FB'),accent:safeColor(d.accent,'#A6C5D7'),emoji:esc(d.emoji||'⭐')};
  const logoUrl = d.logo && (/^data:image\/(png|jpeg|webp);base64,/.test(d.logo) ? d.logo : safeLogo(d.logo));
  const logo = logoUrl?`<img src="${esc(logoUrl)}" alt="">`:esc((b.name||'م').trim()[0]);
  const stampsGrid = (n,cols)=>{
    let s=''; for(let i=0;i<n;i++){ const f=i<count, last=i===n-1&&!f;
      s+=`<div class="stamp ${f?'f':''} ${last?'g':''} ${i===popIndex?'pop':''}">${last?'🎁':(f?d.emoji:'<span style="opacity:.35">'+d.emoji+'</span>')}</div>`; }
    return `<div class="stamps" style="--cols:${cols}">${s}</div>`;
  };
  let body;
  if(isPoints||shape==='number'){
    body=`<div class="pass-big"><b>${fmt(count)}</b><span>${isPoints?'نقطة':'من '+fmt(req)+' '+unitLabel()}</span></div>${isPoints?`<div class="pass-bar"><i style="width:${Math.min(100,count/req*100)}%"></i></div>`:''}`;
  }else if(shape==='progress'){
    body=`<div class="pass-big"><b>${fmt(count)}</b><span>من ${fmt(req)}</span></div><div class="pass-bar"><i style="width:${Math.min(100,count/req*100)}%"></i></div>`;
  }else if(shape==='balance'){
    const n=Math.min(req,4);
    const shown=Math.min(count,n);
    body=`<div class="pass-mix"><div class="pass-big"><b>${fmt(count)}</b></div>${(()=>{let s='';for(let i=0;i<n;i++)s+=`<div class="stamp ${i<shown?'f':''}">${i<shown?d.emoji:''}</div>`;return `<div class="stamps" style="--cols:${n}">${s}</div>`})()}</div>`;
  }else{
    body=stampsGrid(Math.min(req,20), req<=4?req:req<=8?4:5);
  }
  return `<div class="pass ${mini?'mini':''}" style="--bg:${d.bg};--fg:${d.fg};--ac:${d.accent}">
    <div class="pass-top"><div class="pass-logo">${logo}</div>
      <div class="pass-name">${esc(b.name||'اسم نشاطك')}<small>${isPoints?'بطاقة النقاط':'بطاقة الأختام'}</small></div>
      <div class="pass-count"><small>${isPoints?'النقاط':'الأختام'}</small><b>${fmt(count)}/${fmt(req)}</b></div></div>
    <div class="pass-body">${body}</div>
    ${mini?'':`<div class="pass-meta"><div><small>المكافأة القادمة</small><b>${left?`${fmt(left)} متبقية`:'جاهزة 🎉'}</b></div><div style="text-align:left"><small>العميل</small><b>${esc(name)}</b></div></div>`}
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
    if(!S.customers.some(x=>x.id===c.id)){ S.customers.unshift(c); S.events.push({id:uid(),cid:c.id,kind:'join',at:c.joined}); }
    return S.customers.find(x=>x.id===c.id);
  }
  const c={id:uid(),code:memberCode(),first:data.first.trim(),last:(data.last||'').trim(),phone:data.phone||'',cc:data.cc||S.business.country,
    email:data.email||'',birthday:data.birthday||'',gender:data.gender||'',balance:0,earned:0,rewards:0,redeemed:0,joined:Date.now(),lastVisit:null,source:data.source||'manual'};
  S.customers.unshift(c); S.events.push({id:uid(),cid:c.id,kind:'join',at:Date.now()}); save(); return c;
}
async function earn(c,amount=1){
  if(isCloud()){
    const before=c.rewards;
    const {data:r,error}=await SB.rpc('earn',{p_customer:c.id,p_amount:amount}); if(error) throw error;
    Object.assign(c,mapCustomer(r)); S.events.push({id:uid(),cid:c.id,kind:'earn',amount,at:Date.now()});
    walletPush(c);
    return Math.max(0,c.rewards-before);
  }
  const p=S.program; let newRewards=0;
  c.balance+=amount; c.earned+=amount; c.lastVisit=Date.now();
  while(c.balance>=p.required){ c.balance-=p.required; c.rewards++; newRewards++; }
  S.events.push({id:uid(),cid:c.id,kind:'earn',amount,at:Date.now()}); save();
  return newRewards;
}
async function redeem(c){
  if(isCloud()){
    const {data:r,error}=await SB.rpc('redeem',{p_customer:c.id}); if(error) throw error;
    Object.assign(c,mapCustomer(r)); S.events.push({id:uid(),cid:c.id,kind:'redeem',at:Date.now()}); walletPush(c); return true;
  }
  if(c.rewards<1) return false;
  c.rewards--; c.redeemed++; S.events.push({id:uid(),cid:c.id,kind:'redeem',at:Date.now()}); save(); return true;
}
function setupSteps(){
  return [
    {k:'program',t:'أعدّ برنامجك',d:'نوع البرنامج والمكافأة والسياسات.',done:S.onboarded,href:'#/app/program'},
    {k:'design',t:'صمّم بطاقتك',d:'الألوان والشعار وشكل الختم.',done:S.design.published,href:'#/app/designer'},
    {k:'branch',t:'أضف فرعاً',d:'المكان الذي يكسب فيه العملاء.',done:S.branches.length>0,href:'#/app/branches'},
    {k:'launch',t:'انطلق',d:'فعّل البرنامج ليستخدمه عملاؤك.',done:S.program.status==='active',href:'#/app/program'},
    {k:'customer',t:'أضف أول عميل',d:'شارك رابط الانضمام أو أضفه يدوياً.',done:S.customers.length>0,href:'#/app/customers'},
  ];
}

function loadDemo(){
  S=freshState();
  S.user={name:'حسين',email:'demo@mahalli.app'};
  S.onboarded=true;
  Object.assign(S.business,{name:'قهوة النخلة',type:'cafe',slug:'nakhla'});
  Object.assign(S.program,{required:8,rewardType:'free_item',rewardName:'مشروب مجاني',status:'active'});
  Object.assign(S.design,{shape:'stamps',bg:'#6B3F26',fg:'#FFF6EC',accent:'#F2C894',emoji:'☕',published:true});
  S.branches=[{id:uid('b'),name:'فرع الكرادة',msg:'قريب منّا؟ مرّ واطلب قهوتك ☕',address:'الكرادة داخل، بغداد',maps:'',phone:'',cc:'IQ',active:true,nearby:true}];
  S.team=[{id:uid('t'),name:'علي كريم',phone:'7701234567',cc:'IQ',role:'cashier',branch:S.branches[0].id,active:true}];
  const names=[['زينب','علي'],['محمد','حسن'],['سارة','أحمد'],['عبدالله','عمر'],['نور','الهدى'],['مصطفى','جاسم'],['مريم','خالد'],['يوسف','كاظم'],['رقية','سلمان'],['حيدر','عباس'],['فاطمة','ناصر'],['علي','رضا'],['هدى','مهدي'],['كرار','حميد']];
  const now=Date.now();
  names.forEach(([f,l],i)=>{
    const joined=now-(5+i*11)*DAY;
    const c={id:uid('c'),code:memberCode(),first:f,last:l,phone:'770'+(1000000+i*7919),cc:'IQ',email:'',birthday:'',gender:i%2?'m':'f',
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
  S.campaigns=[{id:uid('m'),name:'مشروبات الشتاء',text:'رجعت مشروبات الشتاء ☕❄️ مرّنا اليوم وختمك علينا.',audience:'all',count:14,at:now-6*DAY,scheduled:null}];
  save();
}

/* ============================================================
   Views
   ============================================================ */
const routes = {};
function route(path,fn){ routes[path]=fn; }

/* ---------- Landing ---------- */
route('',()=>{
  const demoMode = {v:'stamps'};
  const html = `<div class="view">
    <header class="topbar">${brandHTML()}<span style="flex:1"></span>
      <a class="btn btn-ghost btn-sm" href="${S.user?'#/app/home':'#/auth'}">${S.user?'لوحتي':'دخول'}</a></header>
    <section class="hero">
      <span class="pill solid" style="align-self:flex-start">${icon('wallet')} أختام أو نقاط · داخل Google Wallet</span>
      <h2 class="h-xl">عميلك يرجع لك.<br>مرّة، ومرّتين، وكل مرّة.</h2>
      <p>بطاقة ولاء حقيقية في محفظة جوال عميلك — بدون أي تطبيق. يمسح الرمز عند الكاشير، يسجّل اسمه، وتصير البطاقة عنده وتتحدّث مع كل زيارة.</p>
      <div class="cta">
        <a class="btn btn-primary btn-block" href="${S.user?'#/app/home':'#/auth'}">${S.user?'افتح لوحتي':'ابدأ برنامجك مجاناً'}</a>
        <button class="btn btn-line btn-block" id="tryDemo">${icon('eye')} شوفه وهو يشتغل</button>
      </div>
    </section>
    <div class="body" style="padding-top:22px">
      <div class="demo stack">
        ${seg('demoMode',[['stamps','أختام'],['points','نقاط']],'stamps')}
        <div class="lock">
          <div class="time" id="lockTime">9:41</div><div class="date">الأحد · بطاقة محلي</div>
          <div class="notif" id="demoNotif"><div class="ap" style="background:#6B3F26">ن</div><div class="nt"><b>قهوة النخلة <em>الآن</em></b>مكافأتك جاهزة! 🎉 استلمها في زيارتك الجاية.</div></div>
          <div style="margin-top:14px" id="demoPass"></div>
        </div>
      </div>

      <div class="section-t"><h3>كيف يشتغل</h3></div>
      <div class="how">
        <div class="it"><div><b>صمّم بطاقتك بدقيقتين</b><span>ألوانك وشعارك وأيقونة الختم، ومعاينة مباشرة.</span></div></div>
        <div class="it"><div><b>العميل يمسح رمز المحل</b><span>صفحة تسجيل سريعة، والبطاقة تنضاف لـ Google Wallet.</span></div></div>
        <div class="it"><div><b>الكاشير يختم من جواله</b><span>يمسح بطاقة العميل، يضيف ختم، والبطاقة تتحدّث فوراً.</span></div></div>
      </div>

      <div class="section-t"><h3>كل اللي تحتاجه</h3></div>
      <div class="feat">
        <div>${icon('palette')}<b>مصمم بطاقات</b><span>4 أشكال، ألوان، إيموجي أو صورتك.</span></div>
        <div>${icon('pin')}<b>إشعار القرب</b><span>البطاقة تظهر لما العميل يقرب من فرعك.</span></div>
        <div>${icon('megaphone')}<b>حملات</b><span>رسالة على شاشة القفل لفئة تختارها.</span></div>
        <div>${icon('target')}<b>فئات ذكية</b><span>الغائبون، القريبون من مكافأة، الدائمون.</span></div>
        <div>${icon('team')}<b>فريقك</b><span>صلاحيات للكاشير لكل فرع.</span></div>
        <div>${icon('globe')}<b>لكل الدول</b><span>عربي وإنجليزي، وعملات ومناطق زمنية متعددة.</span></div>
      </div>

      <div class="card" style="text-align:center;display:flex;flex-direction:column;gap:12px;align-items:center">
        <span class="eyebrow">جاهز؟</span>
        <h3 class="h-lg">أول ${fmt(CONFIG.freeCustomers)} عميل علينا.</h3>
        <a class="btn btn-primary btn-block" href="${S.user?'#/app/home':'#/auth'}">${S.user?'افتح لوحتي':'ابدأ الآن'}</a>
      </div>
    </div>
    <footer class="footer"><a href="privacy.html">سياسة الخصوصية</a><a href="terms.html">الشروط والأحكام</a><a href="mailto:${CONFIG.supportEmail}">تواصل معنا</a><span>© ${new Date().getFullYear()} محلي</span></footer>
  </div>`;
  return {html, mount(root){
    const demoDesign={shape:'stamps',bg:'#6B3F26',fg:'#FFF6EC',accent:'#F2C894',emoji:'☕',logo:null};
    const demoBiz={name:'قهوة النخلة'};
    const draw=()=>{
      const pts=demoMode.v==='points';
      $('#demoPass',root).innerHTML=passHTML({d:demoDesign,b:demoBiz,p:{type:demoMode.v,required:pts?500:8},count:pts?380:6,qr:false});
      $('#demoNotif',root).querySelector('.nt').innerHTML = `<b>قهوة النخلة <em>الآن</em></b>${pts?'كسبت 40 نقطة ✨ باقي لك 120 على مشروبك المجاني.':'ختم جديد ☕ باقي لك ختمتين على مشروبك المجاني.'}`;
      const n=$('#demoNotif',root); n.style.animation='none'; n.offsetHeight; n.style.animation='';
    };
    bindSeg(root,'demoMode',v=>{demoMode.v=v;draw();});
    draw();
    const t=new Date(); $('#lockTime',root).textContent=`${t.getHours()%12||12}:${String(t.getMinutes()).padStart(2,'0')}`;
    $('#tryDemo',root).onclick=()=>{ loadDemo(); toast('تم تحميل حساب تجريبي'); go('#/app/home'); };
  }};
});

/* ---------- Auth (sign-up / sign-in) ---------- */
route('auth',()=>{
  if(S.cloud&&S.user) return redirect('#/app/home');
  let mode='up';
  const form=()=>`<form id="authForm" class="stack" autocomplete="on">
      ${mode==='up'?`<div class="field"><label for="a_name">اسمك</label><input class="input" id="a_name" name="name" required maxlength="40" autocomplete="name" placeholder="مثال: حسين"></div>
      <div class="field"><label for="a_biz">اسم النشاط</label><input class="input" id="a_biz" name="biz" required maxlength="40" placeholder="مثال: قهوة النخلة"></div>`:''}
      <div class="field"><label for="a_email">البريد الإلكتروني</label><input class="input ltr" style="text-align:left" id="a_email" name="email" type="email" required autocomplete="email" placeholder="you@example.com"></div>
      <div class="field"><label for="a_pw">كلمة المرور</label><input class="input ltr" style="text-align:left" id="a_pw" name="password" type="password" required minlength="8" autocomplete="${mode==='up'?'new-password':'current-password'}" placeholder="8 أحرف على الأقل"></div>
      ${mode==='up'?`<div class="field"><label>الدولة</label>${countrySelect('country','IQ')}<span class="hint">نضبط العملة والتوقيت تلقائياً، وتقدر تغيّرها لاحقاً.</span></div>
      <label class="check-row"><input type="checkbox" required> <span>أوافق على <a class="link" href="#/terms">الشروط</a> و<a class="link" href="#/privacy">سياسة الخصوصية</a>.</span></label>`:''}
      <button class="btn btn-primary btn-block" type="submit">${mode==='up'?'إنشاء الحساب':'دخول'}</button>
    </form>`;
  return {html:`<div class="view">
    ${topbar('',{back:'#/'})}
    <div class="body">
      ${brandHTML()}
      <div><h2 class="h-lg" id="authT"></h2><p class="muted small" id="authS"></p></div>
      ${seg('authMode',[['up','حساب جديد'],['in','لدي حساب']],'up')}
      <div id="formHost"></div>
      <div id="authMsg"></div>
    </div></div>`,
  mount(root){
    const draw=()=>{
      $('#authT',root).textContent=mode==='up'?'أنشئ حسابك':'أهلاً بعودتك';
      $('#authS',root).textContent=mode==='up'?'دقيقة وحدة، وبعدها تجهّز بطاقتك.':'سجّل دخولك لمتابعة برنامجك.';
      $('#formHost',root).innerHTML=form(); $('#authMsg',root).innerHTML=''; wire();
    };
    const wire=()=>{ $('#authForm',root).onsubmit=submit; };
    const submit=async e=>{
      e.preventDefault();
      if(!SB){ toast('الخدمة غير متاحة حالياً'); return; }
      const f=new FormData(e.target), btn=$('button[type=submit]',e.target); btn.disabled=true;
      const email=f.get('email').trim(), password=f.get('password');
      try{
        if(mode==='up'){
          const c=country(f.get('country'));
          const {data,error}=await SB.auth.signUp({email,password,options:{emailRedirectTo:location.origin+location.pathname,
            data:{name:f.get('name').trim(),biz:f.get('biz').trim(),country:c.code}}});
          if(error) throw error;
          if(data.user&&data.user.identities&&data.user.identities.length===0) throw new Error('already registered');
          if(data.session){ await loadCloud(data.user); return go('#/onboard/1'); }
          $('#formHost',root).innerHTML=''; $('#authMsg',root).innerHTML=`<div class="card stack center"><div class="success-ic">${icon('check')}</div><h3 class="h-md">تحقّق من بريدك</h3>
            <p class="small muted">أرسلنا رابط تأكيد إلى <b class="ltr">${esc(email)}</b>. افتحه ثم ارجع هنا وسجّل دخولك.</p>
            <button class="btn btn-ghost btn-block" id="toSignIn">لدي حساب، أدخل</button></div>`;
          $('#toSignIn',root).onclick=()=>{ mode='in'; $$('[data-seg=authMode] button',root).forEach(b=>b.classList.toggle('on',b.dataset.v==='in')); draw(); };
        }else{
          const {data,error}=await SB.auth.signInWithPassword({email,password});
          if(error) throw error;
          await loadCloud(data.user); go(S.onboarded?'#/app/home':'#/onboard/1');
        }
      }catch(err){ btn.disabled=false; toast(errMsg(err)); }
    };
    bindSeg(root,'authMode',v=>{ mode=v; draw(); });
    draw();
  }};
});

/* ---------- Onboarding ---------- */
const obHeader=(n,back)=>`<header class="topbar"><a class="icon-btn" href="${back}" aria-label="رجوع">${icon('back')}</a>
  <div class="ob-progress">${[1,2,3].map(i=>`<i class="${i<=n?'on':''}"></i>`).join('')}</div><span class="tiny muted">${n}/3</span></header>`;

route('onboard/1',()=>{
  if(!S.user) return redirect('#/auth');
  return {html:`<div class="view">${obHeader(1,'#/auth')}
    <div class="body with-bar">
      <div><h2 class="h-lg">ما نوع نشاطك؟</h2><p class="muted small">نقترح عليك أشكال بطاقات وأيقونات تناسبه. كل شيء قابل للتغيير لاحقاً.</p></div>
      <div class="type-grid">${BUSINESS_TYPES.map(t=>`<button class="type-tile ${S.business.type===t.id?'on':''}" data-t="${t.id}"><span class="e">${t.e}</span>${t.label}</button>`).join('')}</div>
    </div>
    <div class="actionbar"><button class="btn btn-primary" id="next" ${S.business.type?'':'disabled'}>متابعة</button></div></div>`,
  mount(root){
    $('.type-grid',root).onclick=e=>{ const b=e.target.closest('.type-tile'); if(!b) return;
      $$('.type-tile',root).forEach(x=>x.classList.toggle('on',x===b)); S.business.type=b.dataset.t;
      const t=typeOf(b.dataset.t); if(t && t.id!=='other') S.design.emoji=t.e; save(); $('#next',root).disabled=false; };
    $('#next',root).onclick=()=>go('#/onboard/2');
  }};
});

route('onboard/2',()=>{
  if(!S.user) return redirect('#/auth');
  const opt=(id,t,d,ex)=>`<button class="choice ${S.program.type===id?'on':''}" data-t="${id}"><span class="check">${icon('check')}</span>
    <span class="t">${t}</span><span class="d">${d}</span><span class="pill" style="align-self:flex-start;margin-top:4px">${ex}</span></button>`;
  return {html:`<div class="view">${obHeader(2,'#/onboard/1')}
    <div class="body with-bar">
      <div><h2 class="h-lg">كيف يكسب عملاؤك؟</h2><p class="muted small">هذا يحدد شكل البطاقة. التفاصيل تضبطها لاحقاً من صفحة البرنامج.</p></div>
      <div class="stack">
        ${opt('stamps','أختام','كل زيارة = ختم. تكتمل البطاقة فيحصل على المكافأة. مثالية للزيارات المتكررة.','مثال: 8 أختام = قهوة مجانية')}
        ${opt('points','نقاط','كل مبلغ يصرفه = نقاط تُستبدل بمكافأة. مثالية للمشتريات المتنوعة.','مثال: 1 نقطة لكل 1,000 د.ع')}
      </div>
      <div id="obPrev"></div>
    </div>
    <div class="actionbar"><a class="btn btn-ghost" href="#/onboard/1">رجوع</a><button class="btn btn-primary" id="next">متابعة</button></div></div>`,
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
      <div><h2 class="h-lg">اختر شكل بطاقتك</h2><p class="muted small">هذه البطاقة اللي يحتفظ بها عملاؤك في Google Wallet. اختر بداية، وتعدّلها بعدين.</p></div>
      <div id="prev"></div>
      <div class="field"><span class="label">لوحة الألوان</span><div class="palettes">${PALETTES.map((p,i)=>`<button data-i="${i}" class="${p.bg===S.design.bg?'on':''}" aria-label="لوحة ${i+1}"><i style="background:${p.bg}"></i><i style="background:${p.accent}"></i><i style="background:${p.fg}"></i></button>`).join('')}</div></div>
    </div>
    <div class="actionbar"><button class="btn btn-ghost" id="later">أختار لاحقاً</button><button class="btn btn-primary" id="done">متابعة</button></div></div>`,
  mount(root){
    const draw=()=>$('#prev',root).innerHTML=passHTML({name:shortName({first:S.user.name,last:''})});
    $('.palettes',root).onclick=e=>{ const b=e.target.closest('button'); if(!b) return; $$('.palettes button',root).forEach(x=>x.classList.toggle('on',x===b));
      Object.assign(S.design,PALETTES[+b.dataset.i]); save(); draw(); };
    draw();
    const finish=()=>{ S.onboarded=true; save(); toast('أهلاً بك في محلي 👋'); go('#/app/home'); };
    $('#done',root).onclick=finish; $('#later',root).onclick=finish;
  }};
});

/* ---------- App: Home ---------- */
route('app/home',()=>{
  const steps=setupSteps(), done=steps.filter(s=>s.done).length;
  const week=[...Array(7)].map((_,i)=>{ const d=new Date(); d.setHours(0,0,0,0); d.setDate(d.getDate()-(6-i)); return d; });
  const counts=week.map(d=>S.events.filter(e=>e.kind==='earn'&&e.at>=+d&&e.at<+d+DAY).length);
  const max=Math.max(1,...counts);
  const dayNames=['أحد','إثنين','ثلاثاء','أربعاء','خميس','جمعة','سبت'];
  const earn7=counts.reduce((a,b)=>a+b,0);
  const returning=S.customers.filter(c=>c.earned>1).length;
  const near=S.customers.filter(SEGMENT_TEMPLATES[2].test);
  const drifting=S.customers.filter(c=>daysSince(c.lastVisit)>21);
  const remaining=Math.max(0,CONFIG.freeCustomers-S.customers.length);
  return {html:`<div class="view">
    <header class="topbar"><div class="avatar">${esc((S.user?.name||'م')[0])}</div>
      <h1>أهلاً، ${esc(S.user?.name||'')}<span class="sub">${esc(S.business.name)} · ${S.program.status==='active'?'البرنامج فعّال':'مسودة'}</span></h1>
      <a class="icon-btn" href="#/join/${esc(S.business.slug)}" aria-label="صفحة العميل">${icon('eye')}</a></header>
    <div class="body with-tabs">
      ${done<steps.length?`<div class="card">
        <div class="card-h"><div><h3 class="h-md">أكمل الإعداد</h3><span class="small muted">${fmt(done)} من ${fmt(steps.length)} مكتملة</span></div><span class="pill">${Math.round(done/steps.length*100)}%</span></div>
        <div class="progress"><i style="width:${done/steps.length*100}%"></i></div>
        <div class="steps" style="margin-top:6px">${steps.map((s,i)=>`<a class="step ${s.done?'done':''}" href="${s.href}"><span class="n">${s.done?icon('check'):i+1}</span><span class="tx"><b>${s.t}</b>${s.done?'':`<span>${s.d}</span>`}</span>${s.done?'':`<span class="btn btn-ghost btn-sm">فتح</span>`}</a>`).join('')}</div>
      </div>`:''}

      <div class="promo"><div style="flex:1"><b>باقي لك ${fmt(remaining)} عميل مجاناً</b><span>بعدها اشترك وخلّ عملاءك بلا حد.</span></div><a class="btn btn-sm" href="#/app/subscription">التفاصيل</a></div>

      <div class="kpis">
        <div class="kpi"><span class="l">${icon('users')} العملاء</span><div class="v">${fmt(S.customers.length)}</div></div>
        <div class="kpi"><span class="l">${icon('sparkle')} ${S.program.type==='points'?'نقاط':'أختام'} الأسبوع</span><div class="v">${fmt(earn7)}</div></div>
        <div class="kpi"><span class="l">${icon('gift')} مكافآت مستلمة</span><div class="v">${fmt(S.customers.reduce((a,c)=>a+c.redeemed,0))}</div></div>
        <div class="kpi"><span class="l">${icon('chart')} عملاء عائدون</span><div class="v">${S.customers.length?Math.round(returning/S.customers.length*100):0}%</div></div>
      </div>

      <div class="card">
        <div class="card-h"><h3 class="h-md">الزيارات · آخر 7 أيام</h3><span class="pill">${fmt(earn7)}</span></div>
        <div class="bars">${counts.map((c,i)=>`<div class="bar ${i===6?'today':''}"><i style="height:${c/max*100}%"></i><span>${i===6?'اليوم':dayNames[week[i].getDay()]}</span></div>`).join('')}</div>
      </div>

      <div class="section-t"><h3>يحتاجون انتباهك</h3><a class="small muted" href="#/app/segments">الفئات</a></div>
      <div class="list">
        <a class="li" href="#/app/customers?f=near"><span class="ic">${icon('gift')}</span><span class="tx"><b>${fmt(near.length)} قريبون من مكافأة</b><span>ذكّرهم بحملة صغيرة يرجعون اليوم</span></span>${icon('chev','chev')}</a>
        <a class="li" href="#/app/customers?f=drifting"><span class="ic">${icon('clock')}</span><span class="tx"><b>${fmt(drifting.length)} بدأوا يغيبون</b><span>لم يزوروا منذ 3 أسابيع أو أكثر</span></span>${icon('chev','chev')}</a>
        <button class="li" id="shareJoin"><span class="ic">${icon('qr')}</span><span class="tx"><b>رمز الانضمام</b><span>اطبعه عند الكاشير ليسجّل العملاء بأنفسهم</span></span>${icon('chev','chev')}</button>
      </div>
    </div></div>`,
  mount(root){ $('#shareJoin',root).onclick=showJoinQR; }};
});

function showJoinQR(){
  const url=joinURL();
  openSheet('رمز الانضمام',`
    <p class="small muted">اطبع الرمز وحطّه عند الكاشير أو على الطاولة. العميل يمسحه بكاميرا جواله، يسجّل، وتنضاف البطاقة لمحفظته.</p>
    <div class="card" style="background:#fff;color:#0b1b3a;display:flex;flex-direction:column;align-items:center;gap:10px;padding:22px">
      <b style="font-size:17px">${esc(S.business.name)}</b>
      <div style="width:200px">${qrSVG(url)}</div>
      <span style="font-size:13px">امسح وانضم لبرنامج الولاء</span>
    </div>
    <div class="field"><label>رابط الانضمام</label><input class="input ltr" style="text-align:left;font-size:13px" readonly value="${esc(url)}"></div>`,
    `<button class="btn btn-ghost" id="cp">${icon('copy')} نسخ</button><a class="btn btn-primary" href="https://wa.me/?text=${encodeURIComponent('انضم لبرنامج ولاء '+S.business.name+': '+url)}" target="_blank" rel="noopener">${icon('share')} واتساب</a>`,
    sh=>{ $('#cp',sh).onclick=()=>{ navigator.clipboard?.writeText(url).then(()=>toast('تم النسخ'),()=>toast('انسخ الرابط يدوياً')); }; });
}

/* ---------- App: Customers ---------- */
route('app/customers',(q)=>{
  const filters=[['all','الكل',()=>true],['near','قريبون من مكافأة',SEGMENT_TEMPLATES[2].test],['reward','لديهم مكافأة',SEGMENT_TEMPLATES[3].test],['drifting','غائبون',c=>daysSince(c.lastVisit)>21],['new','جدد',SEGMENT_TEMPLATES[5].test]];
  let f=q.get('f')||'all', term='';
  return {html:`<div class="view">
    ${topbar('العملاء',{sub:`${fmt(S.customers.length)} عضو`,actions:`<button class="icon-btn" id="qrBtn" aria-label="رمز الانضمام">${icon('qr')}</button><button class="icon-btn" id="addBtn" aria-label="إضافة عميل">${icon('userplus')}</button>`})}
    <div class="body with-tabs">
      <div class="search">${icon('search')}<input class="input" id="q" placeholder="ابحث بالاسم أو الرقم أو رمز العضوية"></div>
      <div class="chips" id="chips"></div>
      <div id="list"></div>
    </div></div>`,
  mount(root){
    const draw=()=>{
      const fn=filters.find(x=>x[0]===f)[2];
      $('#chips',root).innerHTML=filters.map(([k,l,t])=>`<button class="chip ${k===f?'on':''}" data-f="${k}">${l}<em>${fmt(S.customers.filter(t).length)}</em></button>`).join('');
      const items=S.customers.filter(fn).filter(c=>!term||(fullName(c)+c.phone+c.code).toLowerCase().includes(term));
      $('#list',root).innerHTML = items.length? `<div class="list">${items.map(c=>`<button class="li" data-c="${c.id}"><span class="avatar">${esc(initials(c))}</span>
        <span class="tx"><b>${esc(fullName(c))}</b><span>${c.rewards?'🎁 مكافأة جاهزة · ':''}${fmt(c.balance)}/${fmt(S.program.required)} ${unitLabel()} · ${c.lastVisit?relTime(c.lastVisit):'لم يزر بعد'}</span></span>
        <span style="width:44px"><span class="progress" style="display:block;height:6px"><i style="width:${c.balance/S.program.required*100}%"></i></span></span></button>`).join('')}</div>`
        : `<div class="empty"><div class="ic">${icon('users')}</div><b>${S.customers.length?'لا نتائج':'لا يوجد عملاء بعد'}</b><span>${S.customers.length?'جرّب فلتر آخر أو كلمة بحث مختلفة.':'شارك رمز الانضمام أو أضف أول عميل يدوياً.'}</span>${S.customers.length?'':`<button class="btn btn-primary btn-sm" style="margin-top:8px" id="emptyAdd">${icon('plus')} إضافة عميل</button>`}</div>`;
      $('#emptyAdd',root)&&($('#emptyAdd',root).onclick=addCustomerSheet);
    };
    $('#chips',root).onclick=e=>{const b=e.target.closest('.chip'); if(b){f=b.dataset.f;draw();}};
    $('#q',root).oninput=e=>{term=e.target.value.trim().toLowerCase();draw();};
    $('#list',root).onclick=e=>{const b=e.target.closest('[data-c]'); if(b) customerSheet(S.customers.find(c=>c.id===b.dataset.c), draw);};
    $('#addBtn',root).onclick=()=>addCustomerSheet(draw);
    $('#qrBtn',root).onclick=showJoinQR;
    draw();
  }};
});

function addCustomerSheet(after){
  openSheet('إضافة عميل',`
    <form id="cf" class="stack">
      <div class="grid-2"><div class="field"><label>الاسم الأول</label><input class="input" name="first" required maxlength="30"></div>
      <div class="field"><label>اسم العائلة</label><input class="input" name="last" maxlength="30"></div></div>
      <div class="field"><label>رقم الجوال</label><div class="phone-row">${countrySelect('cc',S.business.country,{dial:true})}<input class="input" name="phone" type="tel" inputmode="tel" required placeholder="7XX XXX XXXX"></div></div>
      <div class="field"><label>البريد الإلكتروني <span class="muted">(اختياري)</span></label><input class="input ltr" style="text-align:left" name="email" type="email"><span class="hint">مع البريد نرسل له رابط البطاقة، وبدونه ترسله أنت عبر واتساب.</span></div>
      <div class="field"><label>تاريخ الميلاد <span class="muted">(اختياري)</span></label><input class="input" name="birthday" type="date"></div>
      <div class="field"><span class="label">الجنس <span class="muted">(اختياري)</span></span>${seg('gender',[['m','ذكر'],['f','أنثى']],'')}</div>
    </form>`,
    `<button class="btn btn-ghost" data-close-sheet>إلغاء</button><button class="btn btn-primary" id="save">إضافة عميل</button>`,
    sh=>{
      let gender=''; bindSeg(sh,'gender',v=>gender=v);
      $('#save',sh).onclick=async()=>{
        const form=$('#cf',sh); if(!form.reportValidity()) return;
        const fd=new FormData(form), btn=$('#save',sh), phone=normPhone(fd.get('phone')), cc=fd.get('cc');
        if(!validPhone(phone)) return toast('رقم الجوال غير صحيح (من 6 إلى 15 رقماً)');
        const dup=S.customers.find(x=>x.cc===cc&&x.phone===phone);
        if(dup){ closeSheet(); toast('هذا العميل مسجّل مسبقاً'); return customerSheet(dup,after); }
        btn.disabled=true;
        try{
          const c=await addCustomer({first:fd.get('first'),last:fd.get('last'),phone,cc,email:fd.get('email'),birthday:fd.get('birthday'),gender});
          closeSheet(); toast('تمت إضافة العميل'); after&&after(); sendCardSheet(c);
        }catch(e){ btn.disabled=false; toast(errMsg(e)); }
      };
    });
}
function sendCardSheet(c){
  const url=joinURL()+'?m='+c.code;
  const cc=country(c.cc);
  const wa=`https://wa.me/${(cc.dial+c.phone).replace(/\D/g,'')}?text=${encodeURIComponent(`أهلاً ${c.first}! هذي بطاقة ولائك في ${S.business.name} — أضفها لمحفظتك: ${url}`)}`;
  openSheet('أرسل البطاقة للعميل',`${passHTML({name:shortName(c),count:c.balance,code:c.code})}
    <p class="small muted center">أرسل الرابط ليضيف ${esc(c.first)} البطاقة إلى Google Wallet.</p>`,
    `<button class="btn btn-ghost" id="cp">${icon('copy')} نسخ الرابط</button><a class="btn btn-primary" href="${wa}" target="_blank" rel="noopener">${icon('send')} واتساب</a>`,
    sh=>{ $('#cp',sh).onclick=()=>navigator.clipboard?.writeText(url).then(()=>toast('تم النسخ'),()=>{}); });
}
function customerSheet(c,after){
  if(!c) return;
  const hist=S.events.filter(e=>e.cid===c.id).sort((a,b)=>b.at-a.at).slice(0,6);
  const label={join:'انضم للبرنامج',earn:`+${S.program.type==='points'?'نقاط':'ختم'}`,redeem:'استلم مكافأة'};
  openSheet(esc(fullName(c)),`
    ${passHTML({name:shortName(c),count:c.balance,code:c.code})}
    <div class="stats3">
      <div class="kpi"><span class="l" style="justify-content:center">الزيارات</span><div class="v">${fmt(S.events.filter(e=>e.cid===c.id&&e.kind==='earn').length)}</div></div>
      <div class="kpi"><span class="l" style="justify-content:center">مكافآت جاهزة</span><div class="v">${fmt(c.rewards)}</div></div>
      <div class="kpi"><span class="l" style="justify-content:center">مستلمة</span><div class="v">${fmt(c.redeemed)}</div></div>
    </div>
    <div class="list">
      <div class="li"><span class="ic">${icon('phone')}</span><span class="tx"><b class="ltr" style="text-align:right">${country(c.cc).dial} ${esc(c.phone)}</b><span>انضم ${relTime(c.joined)} · ${c.source==='qr'?'عبر رمز الانضمام':'أضيف يدوياً'}</span></span></div>
      ${hist.map(e=>`<div class="li"><span class="ic">${icon(e.kind==='redeem'?'gift':e.kind==='join'?'userplus':'sparkle')}</span><span class="tx"><b>${label[e.kind]}${e.kind==='earn'&&e.amount>1?' '+fmt(e.amount):''}</b><span>${relTime(e.at)}</span></span></div>`).join('')}
    </div>`,
    `<button class="btn btn-ghost" id="send">${icon('send')} إرسال البطاقة</button><button class="btn btn-primary" id="stamp">${icon('scan')} خدمة العميل</button>`,
    sh=>{ $('#send',sh).onclick=()=>sendCardSheet(c); $('#stamp',sh).onclick=()=>serveCustomer(c,after); });
}

/* ---------- App: Scan (cashier tool) ---------- */
let camStream=null, camTimer=null;
function stopCamera(){ if(camTimer){cancelAnimationFrame(camTimer);camTimer=null;} if(camStream){camStream.getTracks().forEach(t=>t.stop());camStream=null;} }

route('app/scan',()=>({html:`<div class="view">
    ${topbar('أداة الكاشير',{sub:'امسح بطاقة العميل من محفظته'})}
    <div class="body with-tabs">
      <div class="scanner" id="scanner"><div class="frame"></div><div class="msg">${icon('camera')}<div>شغّل الكاميرا وامسح رمز QR في بطاقة العميل.</div></div></div>
      <button class="btn btn-primary btn-block" id="cam">${icon('camera')} تشغيل الكاميرا</button>
      <div class="divider"></div>
      <div class="field"><label>أو أدخل رمز العضوية / رقم الجوال</label>
        <div class="row"><input class="input ltr" id="code" style="text-align:left" placeholder="M-XXXXXXXX"><button class="btn btn-ghost" id="find" style="min-height:48px">بحث</button></div></div>
      ${S.customers.length?`<div class="section-t"><h3>آخر العملاء</h3></div>
      <div class="list">${[...S.customers].sort((a,b)=>(b.lastVisit||b.joined)-(a.lastVisit||a.joined)).slice(0,4).map(c=>`<button class="li" data-c="${c.id}"><span class="avatar">${esc(initials(c))}</span><span class="tx"><b>${esc(fullName(c))}</b><span class="ltr" style="text-align:right">${c.code}</span></span>${icon('chev','chev')}</button>`).join('')}</div>`:''}
    </div></div>`,
  mount(root){
    const find=v=>{ v=(v||'').trim().toUpperCase().replace(/\s/g,''); const m=v.match(/M-[A-Z0-9]{8,32}/); const key=m?m[0]:v;
      return S.customers.find(c=>c.code===key || (key.length>5 && (country(c.cc).dial+c.phone).replace(/\D/g,'').endsWith(key.replace(/\D/g,'')))); };
    const open=v=>{ const c=find(v); if(c){ stopCamera(); serveCustomer(c); } else toast('لم نجد عميلاً بهذا الرمز'); };
    $('#find',root).onclick=()=>open($('#code',root).value);
    $('#code',root).onkeydown=e=>{ if(e.key==='Enter') open(e.target.value); };
    root.addEventListener('click',e=>{ const b=e.target.closest('[data-c]'); if(b) serveCustomer(S.customers.find(c=>c.id===b.dataset.c)); });
    $('#cam',root).onclick=async()=>{
      const box=$('#scanner',root);
      if(!('BarcodeDetector' in window) || !navigator.mediaDevices?.getUserMedia){
        box.querySelector('.msg').innerHTML=`${icon('camera')}<div>متصفحك لا يدعم المسح المباشر. استخدم الإدخال اليدوي، أو افتح الصفحة من Chrome على أندرويد.</div>`; return; }
      try{
        camStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}});
        box.querySelector('.msg')?.remove();
        const v=document.createElement('video'); v.playsInline=true; v.muted=true; v.srcObject=camStream; box.prepend(v); await v.play();
        box.insertAdjacentHTML('beforeend','<div class="laser"></div>');
        const det=new BarcodeDetector({formats:['qr_code']});
        const tick=async()=>{ if(!camStream) return; try{ const r=await det.detect(v); if(r[0]){ open(r[0].rawValue); return; } }catch(e){} camTimer=requestAnimationFrame(tick); };
        tick();
      }catch(e){ toast('لم يُسمح باستخدام الكاميرا'); }
    };
  }, unmount:stopCamera}));

function serveCustomer(c,after){
  if(!c) return;
  const p=S.program, pts=p.type==='points';
  const render=(pop=-1)=>`${passHTML({name:shortName(c),count:c.balance,code:c.code,qr:false,popIndex:pop})}
    ${c.rewards?`<div class="promo"><span style="font-size:28px">🎁</span><div style="flex:1"><b>${fmt(c.rewards)} مكافأة جاهزة</b><span>${esc(rewardText())}</span></div><button class="btn btn-sm" id="redeem">استبدال</button></div>`:''}
    ${pts?`<div class="field"><label>مبلغ الفاتورة (${S.business.currency})</label><input class="input ltr" id="amt" type="number" min="0" inputmode="decimal" style="text-align:left" placeholder="0"><span class="hint">كل ${fmt(p.pointsPerUnit)} ${S.business.currency} = 1 نقطة</span></div>`
         :`<div class="field"><span class="label">عدد الأختام</span><div class="stepper"><button type="button" id="dec">−</button><output id="n">1</output><button type="button" id="inc">+</button></div></div>`}`;
  openSheet(esc(fullName(c)),`<div id="srv">${render()}</div>`,
    `<button class="btn btn-ghost" data-close-sheet>إغلاق</button><button class="btn btn-primary" id="go">${icon('check')} ${pts?'إضافة النقاط':'تأكيد الختم'}</button>`,
    sh=>{
      let n=1;
      const wire=()=>{
        $('#inc',sh)&&($('#inc',sh).onclick=()=>{n=Math.min(10,n+1);$('#n',sh).textContent=n;});
        $('#dec',sh)&&($('#dec',sh).onclick=()=>{n=Math.max(1,n-1);$('#n',sh).textContent=n;});
        $('#redeem',sh)&&($('#redeem',sh).onclick=async()=>{ try{ await redeem(c); }catch(e){ return toast(errMsg(e)); } toast('تم استبدال المكافأة 🎉'); $('#srv',sh).innerHTML=render(); wire(); after&&after(); });
      };
      wire();
      $('#go',sh).onclick=async()=>{
        if(p.status!=='active'){ toast('فعّل البرنامج أولاً من صفحة البرنامج'); return; }
        let amount=n;
        if(pts){ const v=+($('#amt',sh).value||0); amount=Math.floor(v/(p.pointsPerUnit||1)); if(amount<1){ toast('أدخل مبلغاً صحيحاً'); return; } }
        const before=c.balance; let got;
        const goBtn=$('#go',sh); goBtn.disabled=true;
        try{ got=await earn(c,amount); }catch(e){ goBtn.disabled=false; return toast(errMsg(e)); }
        goBtn.disabled=false;
        $('#srv',sh).innerHTML=render(got?-1:Math.min(before+amount-1,p.required-1)); wire();
        toast(got?`اكتملت البطاقة! ${got>1?fmt(got)+' مكافآت':'مكافأة'} جاهزة 🎉`:`تمت إضافة ${fmt(amount)} ${unitLabel()}`);
        after&&after();
      };
    });
}

/* ---------- App: Campaigns ---------- */
route('app/campaigns',()=>{
  const audiences=[{id:'all',title:'الجميع',test:()=>true},{id:'custom',title:'عملاء محددون…',test:()=>false},...SEGMENT_TEMPLATES.map(t=>({id:t.id,title:t.title,test:t.test})),...S.segments.map(s=>({id:s.id,title:s.title,test:SEGMENT_TEMPLATES.find(t=>t.id===s.base)?.test||(()=>true)}))];
  const st={aud:'all',when:'now',ids:new Set()};
  return {html:`<div class="view">
    ${topbar('الحملات',{sub:'رسالة تظهر على شاشة قفل عملائك'})}
    <div class="body with-tabs">
      <div class="card stack">
        <div class="field"><label>الفئة المستهدفة</label><select class="select" id="aud">${audiences.map(a=>`<option value="${a.id}">${esc(a.title)}</option>`).join('')}</select>
          <span class="hint" id="audCount"></span></div>
        <div class="field"><label>اسم الحملة</label><input class="input" id="cname" maxlength="40" placeholder="مثال: عروض الجمعة"><span class="hint">لسجلاتك فقط — لا يراه العملاء.</span></div>
        <div class="field"><div class="row-between"><label>نص الحملة</label>${counterOf('',180)}</div><textarea class="textarea" id="ctext" data-max="180" maxlength="180" placeholder="مثال: عرض اليوم: الختم مضاعف على كل المشروبات ☕"></textarea><span class="hint">هذا ما يقرأه عميلك على شاشة القفل.</span></div>
        ${S.cloud?`<p class="tiny muted">الإرسال فوري عبر Google Wallet، ويصل فقط لمن أضاف بطاقته للمحفظة. حد Google: 3 إشعارات لكل بطاقة كل 24 ساعة.</p>`
      :`<div class="field"><span class="label">التوقيت</span>${seg('when',[['now','إرسال الآن'],['later','جدولة']],'now')}<input class="input" type="datetime-local" id="whenAt" hidden></div>`}
      </div>
      <div class="section-t"><h3>كيف سيظهر</h3></div>
      <div class="phone-mock"><div class="time">9:41</div><div class="date">شاشة القفل</div>
        <div class="notif"><div class="ap" style="background:${S.design.bg};color:${S.design.fg}">${esc(bizInitial())}</div><div class="nt"><b>${esc(S.business.name)} <em>الآن</em></b><span id="pv">نص حملتك يظهر هنا.</span></div></div></div>
      <button class="btn btn-primary btn-block" id="sendC" disabled>${icon('send')} إرسال الحملة</button>
      <div class="section-t"><h3>سجل الحملات</h3></div>
      <div id="hist"></div>
    </div></div>`,
  mount(root){
    bindCounters(root);
    const recips=()=>st.aud==='custom'?S.customers.filter(c=>st.ids.has(c.id)):S.customers.filter(audiences.find(x=>x.id===st.aud).test);
    const cnt=()=>{ const n=recips().length; $('#audCount',root).textContent=st.aud==='custom'?`${fmt(n)} عميل محدد`:`${fmt(n)} عميل ضمن هذه الفئة`; return n; };
    const pick=()=>openSheet('اختر العملاء',`<div class="search"><input class="input" id="pq" placeholder="ابحث بالاسم أو الرقم"></div>
      <div class="row between"><span class="small muted" id="pc"></span><button class="btn btn-ghost btn-sm" id="pall">تحديد الكل</button></div><div class="list" id="pl"></div>`,
      `<button class="btn btn-primary" id="pok">تم</button>`,sh=>{
        let term='';
        const draw=()=>{ const items=S.customers.filter(c=>!term||(fullName(c)+c.phone).toLowerCase().includes(term));
          $('#pl',sh).innerHTML=items.map(c=>`<label class="li"><input type="checkbox" data-id="${c.id}" ${st.ids.has(c.id)?'checked':''} style="width:20px;height:20px;accent-color:var(--ice-hi)"><span class="tx"><b>${esc(fullName(c))}</b><span class="ltr" style="text-align:right">${country(c.cc).dial} ${esc(c.phone)}</span></span></label>`).join('')||'<div class="empty"><b>لا نتائج</b></div>';
          $('#pc',sh).textContent=`${fmt(st.ids.size)} محدد`; };
        $('#pq',sh).oninput=e=>{term=e.target.value.trim().toLowerCase();draw();};
        $('#pl',sh).onchange=e=>{ const i=e.target.dataset.id; if(!i) return; e.target.checked?st.ids.add(i):st.ids.delete(i); $('#pc',sh).textContent=`${fmt(st.ids.size)} محدد`; };
        $('#pall',sh).onclick=()=>{ S.customers.forEach(c=>st.ids.add(c.id)); draw(); };
        $('#pok',sh).onclick=()=>{ closeSheet(); cnt(); valid(); };
        draw(); });
    const valid=()=>{ $('#sendC',root).disabled=!$('#ctext',root).value.trim() || (st.when==='later'&&!$('#whenAt',root).value) || (st.aud==='custom'&&!st.ids.size); };
    const hist=()=>{ $('#hist',root).innerHTML=S.campaigns.length?`<div class="list">${[...S.campaigns].reverse().map(c=>`<div class="li"><span class="ic">${icon(c.scheduled?'clock':'send')}</span><span class="tx"><b>${esc(c.name||'حملة')}</b><span>${esc(c.text)}</span></span><span class="pill ${c.scheduled?'warn':'ok'}">${c.scheduled?'مجدولة':fmt(c.count)+' وصلتهم'}</span></div>`).join('')}</div>`
      :`<div class="empty"><div class="ic">${icon('send')}</div><b>لم تُرسل أي حملة بعد</b><span>أول حملة سترسلها ستظهر هنا مع عدد من وصلتهم.</span></div>`; };
    $('#aud',root).onchange=e=>{st.aud=e.target.value; cnt(); valid(); if(st.aud==='custom') pick();};
    $('#ctext',root).oninput=e=>{ $('#pv',root).textContent=e.target.value||'نص حملتك يظهر هنا.'; valid(); };
    bindSeg(root,'when',v=>{st.when=v;$('#whenAt',root).hidden=v!=='later';valid();});
    const whenAt=$('#whenAt',root); if(whenAt) whenAt.oninput=valid;
    $('#sendC',root).onclick=async()=>{
      const list=recips(), n=list.length, text=$('#ctext',root).value.trim(), name=$('#cname',root).value.trim();
      const btn=$('#sendC',root); let rec={id:uid(),name,text,audience:st.aud,count:n,at:Date.now(),scheduled:null};
      if(isCloud()){
        if(!n) return toast('لا يوجد عملاء في هذه الفئة');
        btn.disabled=true;
        const r=await callWallet('message',{customer_ids:list.map(c=>c.id),header:S.business.name,body:text});
        if(r.error==='wallet_not_configured'){ btn.disabled=false; return toast('إرسال الحملات يحتاج تفعيل Google Wallet أولاً'); }
        if(r.error){ btn.disabled=false; return toast('تعذّر إرسال الحملة، حاول لاحقاً'); }
        rec={...rec,count:r.sent,delivered:r.sent,failed:r.failed};
        toast(`وصلت إلى ${fmt(r.sent)} عميل`+(r.not_in_wallet?` · ${fmt(r.not_in_wallet)} لم يضيفوا البطاقة بعد`:'')+(r.failed?` · ${fmt(r.failed)} تعذّر`:''));
      }else{
        rec.scheduled=st.when==='later'?+new Date($('#whenAt',root).value):null;
        toast(rec.scheduled?'تمت جدولة الحملة':`أُرسلت إلى ${fmt(n)} عميل`);
      }
      S.campaigns.push(rec); save();
      $('#ctext',root).value=''; $('#cname',root).value=''; $('#pv',root).textContent='نص حملتك يظهر هنا.'; bindCounters(root); valid(); hist();
    };
    cnt(); hist();
  }};
});

/* ---------- App: Segments ---------- */
route('app/segments',()=>({html:`<div class="view">
    ${topbar('الفئات المستهدفة',{back:'#/app/more',sub:'أنشئ شريحة مرة، واستخدمها في أي حملة'})}
    <div class="body">
      <div id="saved"></div>
      <div class="section-t"><h3>قوالب جاهزة</h3></div>
      <div class="list">${SEGMENT_TEMPLATES.map(t=>`<div class="li"><span class="ic">${icon('target')}</span><span class="tx"><b>${t.title} <span class="pill" style="display:inline-flex;margin-inline-start:4px">${fmt(S.customers.filter(t.test).length)}</span></b><span>${t.desc}</span></span><button class="btn btn-ghost btn-sm" data-t="${t.id}">${icon('plus')} إضافة</button></div>`).join('')}</div>
    </div></div>`,
  mount(root){
    const draw=()=>{ $('#saved',root).innerHTML=S.segments.length?`<div class="section-t"><h3>فئاتك</h3></div><div class="list" style="margin-top:12px">${S.segments.map(s=>{const t=SEGMENT_TEMPLATES.find(x=>x.id===s.base);return `<div class="li"><span class="ic">${icon('users')}</span><span class="tx"><b>${esc(s.title)}</b><span>${fmt(S.customers.filter(t.test).length)} عميل · ${t.desc}</span></span><button class="icon-btn" data-del="${s.id}" aria-label="حذف">${icon('trash')}</button></div>`}).join('')}</div>`
      :`<div class="empty"><div class="ic">${icon('target')}</div><b>لا توجد فئات بعد</b><span>ابدأ من قالب جاهز في الأسفل.</span></div>`; };
    root.addEventListener('click',e=>{
      const a=e.target.closest('[data-t]'), d=e.target.closest('[data-del]');
      if(a){ const t=SEGMENT_TEMPLATES.find(x=>x.id===a.dataset.t); if(S.segments.some(s=>s.base===t.id)) return toast('الفئة مضافة مسبقاً'); S.segments.push({id:uid('s'),base:t.id,title:t.title}); save(); draw(); toast('تمت إضافة الفئة'); }
      if(d){ S.segments=S.segments.filter(s=>s.id!==d.dataset.del); save(); draw(); }
    });
    draw();
  }}));

/* ---------- App: More ---------- */
route('app/more',()=>({html:`<div class="view">
    ${topbar('المزيد')}
    <div class="body with-tabs">
      <div class="card flat row"><div class="pass-logo" style="background:${S.design.bg};color:${S.design.fg};width:46px;height:46px">${(S.design.logo&&(safeLogo(S.design.logo)||/^data:image\//.test(S.design.logo)))?`<img src="${esc(S.design.logo)}" alt="">`:esc(bizInitial())}</div>
        <div style="flex:1"><b style="color:var(--ice-hi)">${esc(S.business.name)}</b><div class="small muted">${esc(typeOf(S.business.type)?.label||'')} · ${esc(S.user?.email||'')}</div></div>
        <span class="pill ${S.program.status==='active'?'ok':'warn'}"><span class="dot"></span>${S.program.status==='active'?'فعّال':'مسودة'}</span></div>
      <div class="section-t"><h3>الإعداد</h3></div>
      <div class="list">
        ${[['app/program','gift','البرنامج','نوع البرنامج والمكافأة والسياسات'],['app/designer','palette','مصمم البطاقة','الألوان والشعار وأيقونة الختم'],['app/branches','pin','الفروع وإشعار القرب',`${fmt(S.branches.length)} فرع`],['app/team','team','الفريق',`${fmt(S.team.length)} موظف`],['app/segments','target','الفئات المستهدفة',`${fmt(S.segments.length)} فئة`],['app/settings','sliders','الإعدادات','اللغة والمنطقة الزمنية والعملة'],['app/subscription','wallet','الاشتراك','الباقة والفوترة']]
          .map(([h,i,t,s])=>`<a class="li" href="#/${h}"><span class="ic">${icon(i)}</span><span class="tx"><b>${t}</b><span>${s}</span></span>${icon('chev','chev')}</a>`).join('')}
      </div>
      <div class="section-t"><h3>صفحة عملائك</h3></div>
      <div class="list">
        <a class="li" href="#/join/${esc(S.business.slug)}"><span class="ic">${icon('eye')}</span><span class="tx"><b>معاينة صفحة الانضمام</b><span>ما يراه العميل بعد مسح الرمز</span></span>${icon('chev','chev')}</a>
        <button class="li" id="qr"><span class="ic">${icon('qr')}</span><span class="tx"><b>رمز الانضمام</b><span>للطباعة أو المشاركة</span></span>${icon('chev','chev')}</button>
      </div>
      <div class="list">
        <a class="li" href="#/privacy"><span class="ic">${icon('shield')}</span><span class="tx"><b>سياسة الخصوصية</b></span>${icon('chev','chev')}</a>
        <a class="li" href="#/terms"><span class="ic">${icon('doc')}</span><span class="tx"><b>الشروط والأحكام</b></span>${icon('chev','chev')}</a>
        <button class="li" id="out"><span class="ic">${icon('logout')}</span><span class="tx"><b>تسجيل الخروج</b><span>${S.cloud?'بياناتك تبقى محفوظة في حسابك':'يمسح بيانات الحساب التجريبي من هذا الجهاز'}</span></span></button>
      </div>
    </div></div>`,
  mount(root){
    $('#qr',root).onclick=showJoinQR;
    $('#out',root).onclick=()=>openSheet('تسجيل الخروج؟',`<p class="muted">${S.cloud?'سيتم تسجيل خروجك، وبياناتك محفوظة في حسابك.':'ستُمسح بيانات الحساب التجريبي من هذا الجهاز.'}</p>`,
      '<button class="btn btn-ghost" data-close-sheet>إلغاء</button><button class="btn btn-primary" id="yes">خروج</button>',
      sh=>{ $('#yes',sh).onclick=async()=>{ if(S.cloud){ await syncNow(); try{ await SB.auth.signOut(); }catch(e){} } clearDeviceData(); S=freshState(); closeSheet(); go('#/'); }; });
  }}));

/* ---------- App: Program ---------- */
route('app/program',()=>{
  const p=S.program, locked=p.status==='active';
  const rt=(id,t,ex)=>`<button type="button" class="choice ${p.rewardType===id?'on':''}" data-rt="${id}"><span class="check">${icon('check')}</span><span class="t">${t}</span><span class="d">${ex}</span></button>`;
  return {html:`<div class="view">
    ${topbar('إعداد البرنامج',{back:'#/app/more',actions:`<span class="pill ${locked?'ok':'warn'}"><span class="dot"></span>${locked?'فعّال':'مسودة'}</span>`})}
    <div class="body with-bar">
      ${passHTML({qr:false,mini:false})}
      <a class="li card flat" href="#/app/designer" style="border-radius:var(--r-md)"><span class="ic">${icon('palette')}</span><span class="tx"><b>صمّم البطاقة</b><span>الألوان والشعار وأيقونة الختم</span></span>${icon('chev','chev')}</a>

      <div class="card stack">
        <div><span class="eyebrow">01</span><h3 class="h-md">نوع البرنامج</h3><p class="small muted">اختر بعناية — لا يمكن تغيير النوع بعد التفعيل.</p></div>
        <div ${locked?'style="opacity:.55;pointer-events:none"':''}>${seg('ptype',[['stamps','أختام'],['points','نقاط']],p.type)}</div>
      </div>

      <div class="card stack">
        <div><span class="eyebrow">02</span><h3 class="h-md">قاعدة الكسب</h3></div>
        <div class="field"><span class="label" id="reqLabel">${p.type==='points'?'النقاط المطلوبة للمكافأة':'الأختام المطلوبة'}</span>
          <div class="stepper"><button type="button" id="dec">−</button><output id="req">${p.required}</output><button type="button" id="inc">+</button></div></div>
        <div class="field" id="ppu" ${p.type==='points'?'':'hidden'}><label>كل كم ${S.business.currency} = نقطة واحدة؟</label><input class="input ltr" style="text-align:left" type="number" min="1" id="ppuIn" value="${p.pointsPerUnit}"></div>
        <span class="label">مكافأة الاكتمال</span>
        <div class="stack-sm" id="rts">${rt('free_item','صنف مجاني','مثل مشروب أو حلاقة مجانية')}${rt('percent','خصم بالنسبة','مثل 20% من الفاتورة')}${rt('fixed','خصم بمبلغ',`مثل 5,000 ${S.business.currency}`)}</div>
        <div class="field" id="rv" ${p.rewardType==='free_item'?'hidden':''}><label id="rvl">${p.rewardType==='percent'?'نسبة الخصم (%)':'مبلغ الخصم ('+S.business.currency+')'}</label><input class="input ltr" style="text-align:left" type="number" min="1" id="rvIn" value="${esc(p.rewardValue)}"></div>
        <div class="field"><div class="row-between"><label>اسم المكافأة</label>${counterOf(p.rewardName,32)}</div><input class="input" id="rname" data-max="32" maxlength="32" value="${esc(p.rewardName)}"><span class="hint">يظهر على البطاقة وفي الإشعار.</span></div>
      </div>

      <div class="card stack">
        <div><span class="eyebrow">03</span><h3 class="h-md">السياسات</h3></div>
        <div class="field"><span class="label">هل تنتهي الأختام التي جمعها العميل؟</span><span class="hint">مثال: لدى العميل 5 من 8 أختام وانقطع فترة.</span>
          ${seg('exp',[['never','لا، تبقى دائماً'],['days','بعد مدة']],p.stampsExpire)}
          <div class="row" id="expD" ${p.stampsExpire==='days'?'':'hidden'}><input class="input ltr" style="text-align:left;width:110px" type="number" min="1" id="expIn" value="${p.stampsExpireDays}"><span class="muted">يوم من آخر زيارة</span></div></div>
        <div class="field"><span class="label">كم يملك العميل من الوقت لاستخدام مكافأته؟</span>
          ${seg('val',[['always','بلا حد'],['limited','لمدة محددة']],p.rewardValidity)}
          <div class="row" id="valD" ${p.rewardValidity==='limited'?'':'hidden'}><input class="input ltr" style="text-align:left;width:110px" type="number" min="1" id="valIn" value="${p.rewardDays}"><span class="muted">يوم</span></div></div>
      </div>
    </div>
    <div class="actionbar"><button class="btn btn-ghost" id="draft">حفظ المسودة</button><button class="btn btn-primary" id="act">${locked?'حفظ التعديلات':'تفعيل البرنامج'}</button></div></div>`,
  mount(root){
    bindCounters(root);
    const refreshPass=()=>{ const el=$('.pass',root); el.outerHTML=passHTML({qr:false}); };
    bindSeg(root,'ptype',v=>{ p.type=v; p.required=v==='points'?100:8; $('#req',root).textContent=p.required; $('#ppu',root).hidden=v!=='points'; $('#reqLabel',root).textContent=v==='points'?'النقاط المطلوبة للمكافأة':'الأختام المطلوبة'; refreshPass(); });
    const step=d=>{ const inc=p.type==='points'?10:1; p.required=Math.max(1,Math.min(p.type==='points'?10000:20,p.required+d*inc)); $('#req',root).textContent=p.required; refreshPass(); };
    $('#inc',root).onclick=()=>step(1); $('#dec',root).onclick=()=>step(-1);
    $('#rts',root).onclick=e=>{ const b=e.target.closest('[data-rt]'); if(!b) return; $$('[data-rt]',root).forEach(x=>x.classList.toggle('on',x===b)); p.rewardType=b.dataset.rt;
      $('#rv',root).hidden=p.rewardType==='free_item'; $('#rvl',root).textContent=p.rewardType==='percent'?'نسبة الخصم (%)':'مبلغ الخصم ('+S.business.currency+')'; };
    $('#rvIn',root).oninput=e=>{ p.rewardValue=e.target.value; if(p.rewardType==='percent'&&e.target.value){ $('#rname',root).value=`خصم ${e.target.value}%`; p.rewardName=$('#rname',root).value; bindCounters(root);} };
    $('#rname',root).oninput=e=>p.rewardName=e.target.value;
    $('#ppuIn',root).oninput=e=>p.pointsPerUnit=Math.max(1,+e.target.value||1);
    bindSeg(root,'exp',v=>{p.stampsExpire=v;$('#expD',root).hidden=v!=='days';});
    bindSeg(root,'val',v=>{p.rewardValidity=v;$('#valD',root).hidden=v!=='limited';});
    $('#expIn',root).oninput=e=>p.stampsExpireDays=+e.target.value;
    $('#valIn',root).oninput=e=>p.rewardDays=+e.target.value;
    $('#draft',root).onclick=()=>{ save(); toast('تم حفظ المسودة'); };
    $('#act',root).onclick=()=>{ if(!p.rewardName.trim()) return toast('اكتب اسم المكافأة'); p.status='active'; save(); walletClassSync(); toast('البرنامج فعّال الآن ✅'); go('#/app/home'); };
  }};
});

/* ---------- App: Card designer ---------- */
route('app/designer',()=>{
  const d=S.design; const hist=[JSON.stringify(d)]; let hi=0; let tab='shape';
  return {html:`<div class="view">
    ${topbar('مصمم البطاقة',{back:'#/app/more',actions:`<button class="icon-btn" id="undo" aria-label="تراجع">${icon('undo')}</button><button class="icon-btn" id="redo" aria-label="إعادة">${icon('redo')}</button>`})}
    <div class="body with-bar" style="padding-top:0">
      <div class="preview-dock"><div id="pv"></div></div>
      ${seg('tab',[['shape','الشكل'],['colors','الألوان'],['icon','الختم'],['brand','الهوية']],'shape')}
      <div id="panel"></div>
      <div class="promo"><span style="font-size:24px">🎨</span><div style="flex:1"><b>خدمة تصميم البطاقة</b><span>خلّ مصممينا يصممون بطاقتك باحتراف.</span></div><a class="btn btn-sm" href="mailto:${CONFIG.supportEmail}?subject=${encodeURIComponent('طلب تصميم بطاقة')}">اطلب</a></div>
    </div>
    <div class="actionbar"><button class="btn btn-ghost" id="draft">حفظ المسودة</button><button class="btn btn-primary" id="pub">${icon('check')} نشر التصميم</button></div></div>`,
  mount(root){
    const pv=()=>$('#pv',root).innerHTML=passHTML({qr:false});
    const commit=()=>{ const s=JSON.stringify(d); if(s!==hist[hi]){ hist.splice(hi+1); hist.push(s); hi=hist.length-1; } d.published=false; save(); pv(); };
    const panels={
      shape:()=>`<div class="shape-grid">${SHAPES.map(s=>`<button class="choice ${d.shape===s.id?'on':''}" data-shape="${s.id}"><span class="t" style="font-size:13px">${s.label}</span>${passHTML({qr:false,mini:true,shape:s.id,p:{...S.program,type:'stamps',required:8},count:4})}</button>`).join('')}</div>
        ${S.program.type==='points'?'<p class="hint small muted">برنامج النقاط يعرض الرصيد كرقم كبير مع شريط تقدم.</p>':''}`,
      colors:()=>`<div class="field"><span class="label">لوحات جاهزة</span><div class="palettes">${PALETTES.map((p,i)=>`<button data-pal="${i}" class="${p.bg===d.bg&&p.fg===d.fg?'on':''}"><i style="background:${p.bg}"></i><i style="background:${p.accent}"></i><i style="background:${p.fg}"></i></button>`).join('')}</div></div>
        ${[['bg','الخلفية','لون البطاقة الأساسي'],['fg','النص','لون الكتابة على البطاقة'],['accent','اللون البارز','الأختام المكتملة والشريط']].map(([k,t,s])=>`<div class="color-row"><label class="swatch" style="background:${d[k]}"><input type="color" data-c="${k}" value="${d[k]}"></label><span class="tx"><b>${t}</b><span>${s}</span></span><input class="input hex ltr" data-hex="${k}" value="${d[k].toUpperCase()}" maxlength="7"></div>`).join('')}
        <p class="tiny muted">${contrastNote(d.bg,d.fg)}</p>`,
      icon:()=>`<div class="emoji-grid">${EMOJIS.map(e=>`<button data-e="${e}" class="${d.emoji===e?'on':''}">${e}</button>`).join('')}</div>
        <div class="field"><label>أو اكتب أي إيموجي</label><input class="input" id="customE" maxlength="4" placeholder="🙂" style="font-size:22px;width:90px;text-align:center"></div>`,
      brand:()=>`<label class="upload"><input type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" id="logo"><span class="ic" style="width:46px;height:46px;border-radius:14px;background:var(--glass-2);display:grid;place-items:center;overflow:hidden">${(d.logo&&(safeLogo(d.logo)||/^data:image\//.test(d.logo)))?`<img src="${esc(d.logo)}" alt="" style="width:100%;height:100%;object-fit:cover">`:icon("plus")}</span>
          <span class="tx"><b style="color:var(--ice-hi);display:block">الشعار</b><span class="small muted">PNG أو JPG مربع، 512×512 مثالي</span></span></label>
        ${d.logo?`<button class="btn btn-ghost btn-sm" id="rmLogo">${icon('trash')} إزالة الشعار</button>`:''}
        <div class="field"><label>اسم النشاط على البطاقة</label><input class="input" id="bname" maxlength="30" value="${esc(S.business.name)}"></div>`,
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
      $$('[data-hex]',P).forEach(i=>i.onchange=e=>{ const v=e.target.value.trim(); if(/^#[0-9a-f]{6}$/i.test(v)){ d[i.dataset.hex]=v; commit(); drawPanel(); } else { toast('صيغة اللون: ‎#RRGGBB'); e.target.value=d[i.dataset.hex]; } });
      $('#customE',P)&&($('#customE',P).oninput=e=>{ const v=e.target.value.trim(); if(v){ d.emoji=[...v][0]; commit(); } });
      $('#bname',P)&&($('#bname',P).oninput=e=>{ S.business.name=e.target.value; save(); pv(); });
      $('#logo',P)&&($('#logo',P).onchange=e=>{ const f=e.target.files[0]; if(!f) return; resizeImage(f,256).then(async url=>{
        if(isCloud()){ const blob=await (await fetch(url)).blob(); const path=`${S.business.id}/logo-${Date.now()}.png`;
          const {error}=await SB.storage.from('logos').upload(path,blob,{contentType:'image/png',upsert:true}); if(error) throw error;
          url=SB.storage.from('logos').getPublicUrl(path).data.publicUrl; }
        d.logo=url; commit(); drawPanel(); }).catch(e=>toast(errMsg(e))); });
    };
    bindSeg(root,'tab',v=>{tab=v;drawPanel();});
    const restore=()=>{ Object.assign(d,JSON.parse(hist[hi])); save(); pv(); drawPanel(); };
    $('#undo',root).onclick=()=>{ if(hi>0){hi--;restore();} };
    $('#redo',root).onclick=()=>{ if(hi<hist.length-1){hi++;restore();} };
    $('#draft',root).onclick=()=>{ save(); toast('تم حفظ المسودة'); };
    $('#pub',root).onclick=()=>{ d.published=true; save(); walletClassSync(); toast('تم نشر التصميم ✅'); };
    pv(); drawPanel();
  }};
});
function resizeImage(file,size){
  return new Promise((res,rej)=>{ const r=new FileReader(); r.onload=()=>{ const img=new Image(); img.onload=()=>{ const c=document.createElement('canvas'); c.width=c.height=size;
    const s=Math.min(img.width,img.height); c.getContext('2d').drawImage(img,(img.width-s)/2,(img.height-s)/2,s,s,0,0,size,size); res(c.toDataURL('image/png')); }; img.onerror=rej; img.src=r.result; }; r.onerror=rej; r.readAsDataURL(file); });
}
function contrastNote(a,b){
  const L=h=>{ const c=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=.03928?v/12.92:((v+.055)/1.055)**2.4); return .2126*c[0]+.7152*c[1]+.0722*c[2]; };
  try{ const r=(Math.max(L(a),L(b))+.05)/(Math.min(L(a),L(b))+.05); return r>=4.5?`✓ التباين ممتاز (${r.toFixed(1)}:1) — النص واضح.`:`⚠︎ التباين ضعيف (${r.toFixed(1)}:1) — قد يصعب قراءة النص.`; }catch(e){ return ''; }
}

/* ---------- App: Branches ---------- */
route('app/branches',()=>({html:`<div class="view">
    ${topbar('الفروع',{back:'#/app/more',actions:`<button class="btn btn-primary btn-sm" id="add">${icon('plus')} فرع</button>`})}
    <div class="body"><div class="stats3" id="stats"></div><div id="list" class="stack"></div></div></div>`,
  mount(root){
    const draw=()=>{
      const act=S.branches.filter(b=>b.active).length;
      $('#stats',root).innerHTML=`<div class="kpi"><span class="l" style="justify-content:center">${icon('store')} الفروع</span><div class="v">${fmt(S.branches.length)}</div></div>
        <div class="kpi"><span class="l" style="justify-content:center">${icon('check')} نشطة</span><div class="v">${fmt(act)}</div></div>
        <div class="kpi"><span class="l" style="justify-content:center">${icon('bell')} إشعار قرب</span><div class="v">${fmt(S.branches.filter(b=>b.active&&b.nearby).length)}</div></div>`;
      $('#list',root).innerHTML=S.branches.length?S.branches.map(b=>`<div class="card stack">
          <div class="row between"><div><b style="color:var(--ice-hi);font-size:16px">${esc(b.name)}</b><div class="small muted">${esc(b.address||'بدون عنوان')}</div></div><span class="pill ${b.active?'ok':''}"><span class="dot"></span>${b.active?'نشط':'معطّل'}</span></div>
          ${b.msg?`<div class="notif" style="animation:none"><div class="ap" style="background:${S.design.bg};color:${S.design.fg}">📍</div><div class="nt"><b>إشعار القرب <em>${esc(S.business.name)}</em></b>${esc(b.msg)}</div></div>`:''}
          <div class="row between"><div><b style="color:var(--ice-hi);font-size:14px">تذكير العملاء القريبين</b><div class="tiny muted">${b.lat==null?'أضف إحداثيات الفرع لتفعيله. ':''}تظهر بطاقتهم على شاشة القفل عند اقترابهم؛ المسافة تحددها Google.</div></div><button class="switch ${b.nearby?'on':''}" data-nb="${b.id}" aria-label="تذكير القرب"></button></div>
          <div class="row"><button class="btn btn-ghost btn-sm" data-edit="${b.id}">${icon('edit')} تعديل</button><button class="btn btn-ghost btn-sm" data-tog="${b.id}">${b.active?'تعطيل':'تفعيل'}</button>${safeHttps(b.maps)?`<a class="btn btn-ghost btn-sm" href="${esc(safeHttps(b.maps))}" target="_blank" rel="noopener">${icon('pin')} الخريطة</a>`:''}</div>
        </div>`).join('')
        :`<div class="empty"><div class="ic">${icon('store')}</div><b>لا توجد فروع بعد</b><span>أضف الفرع اللي يكسب فيه العملاء أختامهم.</span><button class="btn btn-primary btn-sm" style="margin-top:8px" id="add2">${icon('plus')} إضافة فرع</button></div>`;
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
  openSheet(isNew?'فرع جديد':'تعديل الفرع',`
    <form id="bf" class="stack">
      <div class="field"><div class="row-between"><label>اسم الفرع</label>${counterOf(b.name,60)}</div><input class="input" name="name" required data-max="60" maxlength="60" value="${esc(b.name)}" placeholder="مثال: فرع المنصور"></div>
      <div class="field"><div class="row-between"><label>رسالة عند المرور بالفرع</label>${counterOf(b.msg,60)}</div><input class="input" name="msg" data-max="60" maxlength="60" value="${esc(b.msg)}" placeholder="مثال: قريب منّا؟ مرّنا ولك خصم 10% 🎁"><span class="hint">للمعاينة فقط: في Google Wallet تعرض Google إشعار القرب بنصها الخاص، ولا يمكن تخصيص النص.</span></div>
      <div class="field"><span class="label">هكذا يراها عميلك</span><div class="notif" style="animation:none;border-radius:16px"><div class="ap" style="background:${S.design.bg};color:${S.design.fg}">${esc(bizInitial())}</div><div class="nt"><b>${esc(S.business.name)} <em>الآن</em></b><span id="mpv">${esc(b.msg||'رسالتك هنا')}</span></div></div></div>
      <div class="field"><label>العنوان</label><input class="input" name="address" value="${esc(b.address)}" placeholder="المنطقة، الشارع، أقرب نقطة دالة"></div>
      <div class="field"><label>رابط الموقع في خرائط جوجل <span class="muted">(اختياري)</span></label><input class="input ltr" style="text-align:left" name="maps" type="url" value="${esc(b.maps)}" placeholder="https://maps.google.com/..."><span class="hint">الصق رابطاً كاملاً وسنقرأ الإحداثيات منه. الروابط المختصرة (goo.gl) لا تُقرأ.</span></div>
      <div class="field"><span class="label">إحداثيات الفرع <span class="muted">(مطلوبة لإشعار القرب)</span></span>
        <div class="grid-2"><input class="input ltr" style="text-align:left" name="lat" inputmode="decimal" placeholder="خط العرض 33.3152" value="${b.lat??''}"><input class="input ltr" style="text-align:left" name="lng" inputmode="decimal" placeholder="خط الطول 44.3661" value="${b.lng??''}"></div>
        <button type="button" class="btn btn-ghost btn-sm" id="here" style="align-self:flex-start">${icon('pin')} استخدم موقعي الحالي</button></div>
      <div class="field"><label>هاتف الفرع <span class="muted">(اختياري)</span></label><div class="phone-row">${countrySelect('cc',b.cc,{dial:true})}<input class="input" name="phone" type="tel" inputmode="tel" value="${esc(b.phone)}"></div></div>
    </form>`,
    `<button class="btn btn-ghost" data-close-sheet>إلغاء</button><button class="btn btn-primary" id="save">حفظ الفرع</button>`,
    sh=>{
      bindCounters(sh);
      $('[name=msg]',sh).oninput=e=>$('#mpv',sh).textContent=e.target.value||'رسالتك هنا';
      const setLL=(la,ln)=>{ $('[name=lat]',sh).value=la.toFixed(6); $('[name=lng]',sh).value=ln.toFixed(6); };
      $('[name=maps]',sh).oninput=e=>{ const u=e.target.value, m=u.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/)||u.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/)||u.match(/[?&](?:q|ll|query)=(-?\d+\.\d+),(-?\d+\.\d+)/); if(m) setLL(+m[1],+m[2]); };
      $('#here',sh).onclick=()=>{ if(!navigator.geolocation) return toast('المتصفح لا يدعم تحديد الموقع');
        navigator.geolocation.getCurrentPosition(p=>{ setLL(p.coords.latitude,p.coords.longitude); toast('تم تحديد موقعك'); },()=>toast('لم يُسمح بتحديد الموقع'),{enableHighAccuracy:true,timeout:10000}); };
      $('#save',sh).onclick=()=>{ const f=$('#bf',sh); if(!f.reportValidity()) return; const fd=Object.fromEntries(new FormData(f));
        const la=fd.lat===''?null:Number(fd.lat), ln=fd.lng===''?null:Number(fd.lng);
        if((la!==null&&!(la>=-90&&la<=90))||(ln!==null&&!(ln>=-180&&ln<=180))||((la===null)!==(ln===null))) return toast('الإحداثيات غير صحيحة');
        Object.assign(b,fd,{lat:la,lng:ln}); if(isNew){ b.id=uid(); b.nearby=la!==null; S.branches.push(b); } save(); closeSheet(); toast('تم حفظ الفرع'); after&&after(); };
    });
}

/* ---------- App: Team ---------- */
route('app/team',()=>({html:`<div class="view">
    ${topbar('فريق العمل',{back:'#/app/more',actions:`<button class="btn btn-primary btn-sm" id="add">${icon('plus')} موظف</button>`})}
    <div class="body"><p class="small muted">أضف الموظفين اللي يخدمون عملاءك، حدّد صلاحياتهم، وأوقف الوصول فور مغادرة أي موظف.</p><div id="list"></div></div></div>`,
  mount(root){
    const roles={cashier:'كاشير',manager:'مدير فرع'};
    const draw=()=>{ $('#list',root).innerHTML=S.team.length?`<div class="list">${S.team.map(t=>`<div class="li"><span class="avatar">${esc(t.name[0]||'?')}</span><span class="tx"><b>${esc(t.name)}</b><span>${roles[t.role]} · ${esc(S.branches.find(b=>b.id===t.branch)?.name||'كل الفروع')}</span></span><button class="btn btn-ghost btn-sm" data-t="${t.id}">${t.active?'إيقاف':'تفعيل'}</button></div>`).join('')}</div>`
      :`<div class="empty"><div class="ic">${icon('team')}</div><b>لا يوجد أعضاء في الفريق بعد</b><span>أضف موظف كاشير ليخدم العملاء عند نقطة البيع.</span></div>`; };
    root.addEventListener('click',e=>{ const b=e.target.closest('[data-t]'); if(b){ const t=S.team.find(x=>x.id===b.dataset.t); t.active=!t.active; save(); draw(); toast(t.active?'تم تفعيل الوصول':'تم إيقاف الوصول'); } });
    $('#add',root).onclick=()=>openSheet('إضافة موظف',`<form id="tf" class="stack">
        <div class="field"><label>الاسم</label><input class="input" name="name" required maxlength="40"></div>
        <div class="field"><label>رقم الجوال</label><div class="phone-row">${countrySelect('cc',S.business.country,{dial:true})}<input class="input" name="phone" type="tel" required inputmode="tel"></div><span class="hint">نرسل له رابط الدخول لأداة الكاشير.</span></div>
        <div class="field"><span class="label">الصلاحية</span>${seg('role',[['cashier','كاشير'],['manager','مدير فرع']],'cashier')}</div>
        <div class="field"><label>الفرع</label><select class="select" name="branch"><option value="">كل الفروع</option>${S.branches.map(b=>`<option value="${b.id}">${esc(b.name)}</option>`).join('')}</select></div></form>`,
      `<button class="btn btn-ghost" data-close-sheet>إلغاء</button><button class="btn btn-primary" id="save">إضافة</button>`,
      sh=>{ let role='cashier'; bindSeg(sh,'role',v=>role=v);
        $('#save',sh).onclick=()=>{ const f=$('#tf',sh); if(!f.reportValidity()) return; const fd=Object.fromEntries(new FormData(f));
          S.team.push({id:uid('t'),...fd,role,active:true}); save(); closeSheet(); draw(); toast('تمت إضافة الموظف'); }; });
    draw();
  }}));

/* ---------- App: Settings ---------- */
route('app/settings',()=>{
  const b=S.business;
  return {html:`<div class="view">
    ${topbar('إعدادات برنامجك',{back:'#/app/more'})}
    <div class="body with-bar">
      <div class="list">
        <div class="li"><span class="ic">${icon('globe')}</span><span class="tx"><b>ينضم العملاء باللغة</b><span id="s1">${b.defaultLang==='ar'?'العربية':'English'}</span></span></div>
        <div class="li"><span class="ic">${icon('clock')}</span><span class="tx"><b>تُحسب الأيام بتوقيت</b><span class="ltr" style="text-align:right" id="s2">${b.timezone}</span></span></div>
        <div class="li"><span class="ic">${icon('coin')}</span><span class="tx"><b>الأسعار بعملة</b><span id="s3">${b.currency}</span></span></div>
      </div>
      <div class="card stack">
        <div><h3 class="h-md">اللغة</h3><p class="small muted">كيف يقرأ فريقك وعملاؤك البرنامج.</p></div>
        <div class="field"><span class="label">اللغة الافتراضية</span>${seg('lang',[['ar','العربية'],['en','English']],b.defaultLang)}<span class="hint">يبدأ الموظفون والعملاء الجدد بها، ويمكن لأي منهم تغييرها.</span></div>
        <div class="field"><span class="label">اللغات المتاحة للعملاء</span>
          <div class="row between"><span>العربية</span><button class="switch ${b.langs.includes('ar')?'on':''}" data-l="ar" aria-label="العربية"></button></div>
          <div class="row between"><span>English</span><button class="switch ${b.langs.includes('en')?'on':''}" data-l="en" aria-label="English"></button></div>
          <span class="hint">اللغة الافتراضية مفعّلة دائماً.</span></div>
      </div>
      <div class="card stack">
        <div><h3 class="h-md">المنطقة والتوقيت</h3><p class="small muted">أين ومتى يعمل برنامجك.</p></div>
        <div class="field"><label>الدولة</label>${countrySelect('country',b.country)}</div>
        <div class="field"><label>المنطقة الزمنية</label><select class="select ltr" id="tz">${TIMEZONES.map(t=>`<option ${t===b.timezone?'selected':''}>${t}</option>`).join('')}</select><span class="hint">تُحسب الأيام والتقارير وتواريخ الانتهاء بهذا التوقيت.</span></div>
        <div class="field"><label>العملة</label><select class="select ltr" id="cur">${CURRENCIES.map(c=>`<option ${c===b.currency?'selected':''}>${c}</option>`).join('')}</select></div>
      </div>
    </div>
    <div class="actionbar"><span class="small muted" id="st" style="align-self:center;flex:1">كل شيء محفوظ</span><button class="btn btn-primary" id="save" disabled>حفظ التغييرات</button></div></div>`,
  mount(root){
    const draft=JSON.parse(JSON.stringify(b));
    const dirty=()=>{ const d=JSON.stringify(draft)!==JSON.stringify(b); $('#save',root).disabled=!d; $('#st',root).textContent=d?'تغييرات غير محفوظة':'كل شيء محفوظ'; };
    bindSeg(root,'lang',v=>{ draft.defaultLang=v; if(!draft.langs.includes(v)) draft.langs.push(v); $$('[data-l]',root).forEach(s=>s.classList.toggle('on',draft.langs.includes(s.dataset.l))); dirty(); });
    root.addEventListener('click',e=>{ const s=e.target.closest('[data-l]'); if(!s) return; const l=s.dataset.l; if(l===draft.defaultLang) return toast('اللغة الافتراضية مفعّلة دائماً');
      draft.langs=draft.langs.includes(l)?draft.langs.filter(x=>x!==l):[...draft.langs,l]; s.classList.toggle('on'); dirty(); });
    $('[name=country]',root).onchange=e=>{ const c=country(e.target.value); draft.country=c.code; draft.currency=c.cur; draft.timezone=c.tz; $('#tz',root).value=c.tz; $('#cur',root).value=c.cur; dirty(); };
    $('#tz',root).onchange=e=>{draft.timezone=e.target.value;dirty();};
    $('#cur',root).onchange=e=>{draft.currency=e.target.value;dirty();};
    $('#save',root).onclick=()=>{ Object.assign(b,draft); save(); toast('تم الحفظ'); go('#/app/settings'); };
  }};
});

/* ---------- App: Subscription (payments deferred) ---------- */
route('app/subscription',()=>({html:`<div class="view">
    ${topbar('الاشتراك',{back:'#/app/more'})}
    <div class="body">
      <div class="card stack" style="text-align:center;align-items:center">
        <span class="pill solid">الباقة الشاملة</span>
        <h3 class="h-lg">كل شي في باقة وحدة</h3>
        <p class="small muted">الاشتراكات المدفوعة تُفعَّل قريباً. حالياً أول ${fmt(CONFIG.freeCustomers)} عميل مجاناً.</p>
        <div class="progress" style="width:100%"><i style="width:${Math.min(100,S.customers.length/CONFIG.freeCustomers*100)}%"></i></div>
        <span class="small">${fmt(S.customers.length)} من ${fmt(CONFIG.freeCustomers)} عميل</span>
      </div>
      <div class="list">${['عملاء بلا حد','بطاقة أختام أو نقاط في Google Wallet','أداة الكاشير لكل الفروع','الحملات والفئات المستهدفة','إشعار القرب لكل فرع'].map(t=>`<div class="li"><span class="ic">${icon('check')}</span><span class="tx"><b>${t}</b></span></div>`).join('')}</div>
    </div></div>`}));

/* ---------- Public: Customer join page ---------- */
const loadingView = `<div class="view"><div class="body" style="justify-content:center;align-items:center"><div class="mark" style="width:56px;height:56px;font-size:30px;border-radius:18px">م</div></div></div>`;
const unavailableView = (msg,href='#/',label='الصفحة الرئيسية') => `<div class="view"><div class="body" style="justify-content:center"><div class="empty"><div class="ic">${icon('store')}</div><b>${msg}</b><span>تأكد من الرابط أو اسأل المحل عن رمز الانضمام.</span><a class="btn btn-primary btn-sm" href="${href}">${label}</a></div></div></div>`;
const memberKey = slug => 'mahalli:m:'+slug;

route('join',(q,slug)=>({html:loadingView,async mount(root){
  try{
    if(!q.get('new')){ const code=q.get('m')||localStorage.getItem(memberKey(slug)); if(code) return go(`#/join/${slug}/done?m=${encodeURIComponent(code)}`); }
    const pub=await fetchPublic(slug);
    if(!root.isConnected) return;
    if(!pub){ root.innerHTML=unavailableView(S.cloud&&S.business.slug===slug?'فعّل البرنامج أولاً ليظهر هذا الرابط لعملائك':'هذا البرنامج غير متاح'); return; }
    const {b,d,p}=pub;
    document.title=`انضم لبرنامج ${b.name}`;
    root.innerHTML=`<div class="view" style="background:linear-gradient(180deg, ${d.bg} 0, ${d.bg} 210px, var(--sapphire) 210px)">
      <div class="body" style="padding-top:28px">
        <div class="join-hero" style="color:${d.fg}">
          <div class="logo" style="background:${d.accent};color:${d.bg}">${(d.logo&&safeLogo(d.logo))?`<img src="${esc(safeLogo(d.logo))}" alt="">`:esc((b.name||'م').trim()[0])}</div>
          <h2 class="h-lg" style="color:${d.fg}">انضم لبرنامج ${esc(b.name)}</h2>
          <p class="small" style="opacity:.85">${p.type==='points'?`اجمع ${fmt(p.required)} نقطة`:`اجمع ${fmt(p.required)} أختام`} واحصل على ${esc(rewardTextFor(p,b.currency))} 🎁</p>
        </div>
        <div class="card stack" style="margin-top:6px">
          ${seg('jmode',[['new','حساب جديد'],['login','لدي بطاقة']],'new')}
          <div id="jfHost"></div>
        </div>
        <p class="tiny muted center">مدعوم من <a href="#/" class="link">محلي</a> · بدون تطبيق، البطاقة تُحفظ في Google Wallet</p>
      </div></div>`;
    const local=!S.cloud && S.user && S.business.slug===slug;
    const phoneField=`<div class="field"><label>رقم الجوال</label><div class="phone-row">${countrySelect('cc',b.country,{dial:true})}<input class="input" name="phone" type="tel" inputmode="tel" required autocomplete="tel-national"></div></div>`;
    const pwField=(m)=>`<div class="field"><label>كلمة المرور</label><input class="input ltr" style="text-align:left" name="password" type="password" required minlength="8" autocomplete="${m==='new'?'new-password':'current-password'}" placeholder="8 أحرف على الأقل"><span class="hint">${m==='new'?'تستخدمها لفتح بطاقتك من أي جهاز.':''}</span></div>`;
    const formHTML=m=>m==='new'?`<form id="jf" class="stack">
        <div class="grid-2"><div class="field"><label>الاسم الأول</label><input class="input" name="first" required maxlength="30" autocomplete="given-name"></div>
        <div class="field"><label>اسم العائلة</label><input class="input" name="last" maxlength="30" autocomplete="family-name"></div></div>
        ${phoneField}${pwField('new')}
        <div class="field"><label>تاريخ الميلاد <span class="muted">(اختياري — لهدية عيد ميلادك)</span></label><input class="input" name="birthday" type="date"></div>
        <label class="check-row"><input type="checkbox" required><span>أوافق على <a class="link" href="#/privacy">سياسة الخصوصية</a> وعلى استلام إشعارات البرنامج على بطاقتي.</span></label>
        <button class="btn btn-primary btn-block" type="submit">احصل على بطاقتي</button></form>`
      :`<form id="jf" class="stack">${phoneField}${pwField('login')}<button class="btn btn-primary btn-block" type="submit">فتح بطاقتي</button></form>`;
    let mode='new';
    const draw=()=>{ $('#jfHost',root).innerHTML=formHTML(mode); $('#jf',root).onsubmit=submit; };
    const submit=async e=>{ e.preventDefault(); const fd=new FormData(e.target), btn=$('button[type=submit]',e.target); btn.disabled=true;
      const phone=normPhone(fd.get('phone')), pw=fd.get('password');
      if(!validPhone(phone)){ btn.disabled=false; return toast('رقم الجوال غير صحيح (من 6 إلى 15 رقماً)'); }
      try{
        let code;
        if(local){
          const dup=S.customers.find(c=>c.phone===phone&&c.cc===fd.get('cc'));
          if(mode==='login'&&!dup) throw new Error('wrong_password');
          code=(dup||await addCustomer({first:fd.get('first'),last:fd.get('last'),phone,cc:fd.get('cc'),birthday:fd.get('birthday'),source:'qr'})).code;
        }else{
          const {data,error}=mode==='new'
            ? await SB.rpc('join_program',{p_slug:slug,p_first:fd.get('first').trim(),p_last:fd.get('last').trim(),p_phone:phone,p_cc:fd.get('cc'),p_birthday:fd.get('birthday')||null,p_password:pw})
            : await SB.rpc('member_login',{p_slug:slug,p_cc:fd.get('cc'),p_phone:phone,p_password:pw});
          if(error) throw error;
          if(data.error) throw new Error(data.error);
          code=data.code;
        }
        localStorage.setItem(memberKey(slug),code);
        go(`#/join/${slug}/done?m=${encodeURIComponent(code)}`);
      }catch(err){ btn.disabled=false; toast(errMsg(err)); } };
    bindSeg(root,'jmode',v=>{ mode=v; draw(); });
    draw();
  }catch(err){ console.error(err); if(root.isConnected) root.innerHTML=unavailableView(errMsg(err)); }
}}));

route('join/done',(q,slug)=>({html:loadingView,async mount(root){
  try{
    const code=(q.get('m')||'').toUpperCase();
    const card=code?await fetchCard(code):null;
    if(!root.isConnected) return;
    if(!card||!card.pub){ localStorage.removeItem(memberKey(slug)); root.innerHTML=unavailableView('لم نجد بطاقتك',`#/join/${slug}?new=1`,'سجّل من جديد'); return; }
    const {b,d,p}=card.pub;
    if(b.slug!==slug){ localStorage.removeItem(memberKey(slug)); root.innerHTML=unavailableView('هذه البطاقة ليست لهذا المحل',`#/join/${slug}?new=1`,'سجّل من جديد'); return; }
    localStorage.setItem(memberKey(slug),card.code);
    document.title=`بطاقتك في ${b.name}`;
    root.innerHTML=`<div class="view"><div class="body" style="padding-top:28px">
        <div class="center stack" style="align-items:center"><div class="success-ic">${icon('check')}</div>
          <h2 class="h-lg">أهلاً ${esc(card.first)}! بطاقتك جاهزة</h2>
          <p class="small muted">أضفها لمحفظتك، واعرضها عند الكاشير في كل زيارة.</p></div>
        ${passHTML({d,p,b,name:shortName({first:card.first,last:card.last}),count:card.balance,code:card.code})}
        ${card.rewards?`<div class="promo"><span style="font-size:28px">🎁</span><div style="flex:1"><b>لديك ${fmt(card.rewards)} مكافأة جاهزة</b><span>${esc(rewardTextFor(p,b.currency))} — اعرض بطاقتك عند الكاشير</span></div></div>`:''}
        <!-- TODO(before production): replace with the official "Add to Google Wallet" button asset from Google's brand guidelines -->
        <button class="gw-btn" id="gw" aria-label="Add to Google Wallet">${icon('wallet')}Add to Google Wallet</button>
        <p class="tiny muted center">احتفظ بهذه الصفحة: يمكنك فتحها من نفس الرابط في أي وقت.</p>
      </div></div>`;
    // use the official button artwork when it has been added at assets/google-wallet-button.svg
    const art=new Image(); art.onload=()=>{ const g=$('#gw',root); if(g){ g.classList.add('gw-official'); g.innerHTML='<img src="assets/google-wallet-button.svg" alt="Add to Google Wallet">'; } }; art.src='assets/google-wallet-button.svg';
    $('#gw',root).onclick=async()=>{
      const btn=$('#gw',root); btn.disabled=true;
      const r=await callWallet('save-link',{code:card.code});
      btn.disabled=false;
      if(r.url){ location.href=r.url; return; }
      if(r.error==='wallet_not_configured'||r.error==='offline'||!r.error||(!S.cloud&&S.user)){
        openSheet('Google Wallet',`<div class="empty" style="padding:8px"><div class="ic">${icon('wallet')}</div><b>الإضافة المباشرة قيد التفعيل</b>
          <span>ربط Google Wallet بانتظار التفعيل. احتفظ بهذه الصفحة: تبقى بطاقتك فيها، ويمكنك إضافتها لمحفظتك فور التفعيل.</span></div>`,
          `<button class="btn btn-primary" data-close-sheet>حسناً</button>`);
      }else toast('تعذّر إنشاء رابط المحفظة، حاول لاحقاً');
    };
  }catch(err){ console.error(err); if(root.isConnected) root.innerHTML=unavailableView(errMsg(err)); }
}}));

/* ---------- Legal ---------- */
const legalPage=(title,sections)=>({html:`<div class="view">${topbar(title,{back:S.user?'#/app/more':'#/'})}
  <div class="body"><article class="prose"><p class="small muted">آخر تحديث: ${new Date().toLocaleDateString('ar',{year:'numeric',month:'long',day:'numeric'})}</p>${sections}</article></div></div>`});
route('privacy',()=>legalPage('سياسة الخصوصية',`
  <p>توضح هذه السياسة كيف تجمع منصة «محلي» البيانات وتستخدمها عند استخدام التجّار للوحة التحكم، وعند انضمام العملاء لبرامج الولاء.</p>
  <h2>البيانات التي نجمعها</h2>
  <ul><li><b>من العملاء:</b> الاسم، رقم الجوال، وبشكل اختياري تاريخ الميلاد والجنس والبريد الإلكتروني.</li>
  <li><b>نشاط الولاء:</b> الأختام أو النقاط المكتسبة، المكافآت المستبدلة، وتواريخ الزيارات.</li>
  <li><b>من التجّار:</b> اسم النشاط، بيانات الفروع، بيانات أعضاء الفريق، وإعدادات البرنامج.</li></ul>
  <h2>كيف نستخدمها</h2>
  <ul><li>إصدار بطاقة الولاء وتحديثها داخل Google Wallet.</li><li>تعرّف الكاشير على العميل وإضافة الأختام والمكافآت.</li>
  <li>إرسال إشعارات البرنامج التي يرسلها التاجر على البطاقة، وإشعارات القرب من الفروع.</li><li>تقارير مجمّعة للتاجر عن أداء برنامجه.</li></ul>
  <h2>Google Wallet</h2>
  <p>عند إضافة البطاقة إلى Google Wallet تُرسل بيانات البطاقة (اسم البرنامج، الرصيد، رمز العضوية، اسمك المختصر) إلى Google لعرضها في محفظتك، وفق سياسة خصوصية Google.</p>
  <h2>المشاركة</h2>
  <p>لا نبيع بياناتك. تُتاح بيانات العميل فقط للتاجر الذي انضم لبرنامجه، ولمزوّدي الخدمة الذين نحتاجهم للتشغيل (الاستضافة و Google Wallet).</p>
  <h2>الاحتفاظ والحذف</h2>
  <p>نحتفظ بالبيانات طالما العضوية فعّالة. يمكنك طلب حذف عضويتك وبياناتك في أي وقت بالتواصل معنا أو مع المحل، وتُحذف البطاقة من محفظتك.</p>
  <h2>الأمان</h2><p>نستخدم اتصالات مشفّرة وصلاحيات وصول محددة لكل تاجر وموظف.</p>
  <h2>تواصل معنا</h2><p>لأي سؤال أو طلب: <a class="link ltr" href="mailto:${CONFIG.supportEmail}">${CONFIG.supportEmail}</a></p>`));
route('terms',()=>legalPage('الشروط والأحكام',`
  <p>باستخدامك منصة «محلي» فإنك توافق على هذه الشروط.</p>
  <h2>الخدمة</h2><p>«محلي» منصة تتيح للتجّار إنشاء برامج ولاء رقمية بالأختام أو النقاط، وإصدار بطاقات للعملاء داخل Google Wallet.</p>
  <h2>مسؤولية التاجر</h2><ul><li>تحديد قواعد البرنامج والمكافآت والوفاء بها لعملائه.</li><li>استخدام بيانات العملاء لأغراض البرنامج فقط وبما يتوافق مع القوانين المحلية.</li><li>عدم إرسال حملات مضللة أو مزعجة.</li></ul>
  <h2>العملاء</h2><p>المكافآت يقدّمها التاجر وليس «محلي». تخضع صلاحية الأختام والمكافآت لسياسات كل برنامج كما تظهر عند الانضمام.</p>
  <h2>إساءة الاستخدام</h2><p>يحق لنا إيقاف أي حساب يسيء استخدام المنصة أو يتلاعب بالأختام والمكافآت.</p>
  <h2>التعديلات</h2><p>قد نحدّث هذه الشروط، ونُعلم التجّار بأي تغيير جوهري.</p>
  <h2>تواصل</h2><p><a class="link ltr" href="mailto:${CONFIG.supportEmail}">${CONFIG.supportEmail}</a></p>`));

/* ============================================================
   Router
   ============================================================ */
const TABS=[['app/home','home','الرئيسية'],['app/customers','users','العملاء'],['app/scan','scan',''],['app/campaigns','megaphone','الحملات'],['app/more','grid','المزيد']];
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
  if(key.startsWith('app/')&&!S.user){ return go('#/auth'); }
  if(key.startsWith('app/')&&!S.onboarded){ return go('#/onboard/1'); }
  const fn=routes[key]||routes[''];
  const v=fn(q,slug);
  current=v;
  const scr=$('#screen'); const host=document.createElement('div'); host.className='host'; host.innerHTML=v.html;
  scr.replaceChildren(host); scr.scrollTop=0;
  v.mount&&v.mount(host);
  const tb=$('#tabbar'); const isApp=key.startsWith('app/')&&TABS.some(t=>t[0]===key);
  tb.hidden=!isApp;
  if(isApp) tb.innerHTML=TABS.map(([k,i,l])=>l?`<a class="tab ${k===key?'on':''}" href="#/${k}">${icon(i)}<span>${l}</span></a>`:`<a class="tab-scan" href="#/${k}" aria-label="مسح">${icon(i)}</a>`).join('');
  document.title = key.startsWith('join') && S.business.name ? `انضم لبرنامج ${S.business.name}` : 'محلي — بطاقات ولاء داخل Google Wallet';
}
window.addEventListener('hashchange',render);

function clearDeviceData(){ localStorage.removeItem(STORE_KEY); Object.keys(localStorage).filter(k=>k.startsWith('mahalli:m:')).forEach(k=>localStorage.removeItem(k)); }
const fatalView = msg => `<div class="view"><div class="body" style="justify-content:center"><div class="empty"><div class="ic">${icon('shield')}</div><b>تعذّر تحميل حسابك</b><span>${esc(msg)}</span>
  <button class="btn btn-primary btn-sm" id="retry" style="margin-top:8px">إعادة المحاولة</button><button class="btn btn-ghost btn-sm" id="fatalOut">تسجيل الخروج</button></div></div></div>`;
async function boot(){
  $('#screen').replaceChildren(Object.assign(document.createElement('div'),{className:'host',innerHTML:loadingView}));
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
    SB.auth.onAuthStateChange(ev=>{ if(ev==='SIGNED_OUT'&&S.cloud){ S=freshState(); toast('انتهت الجلسة، سجّل دخولك من جديد'); go('#/auth'); } });
  }
  render();
}
boot();
