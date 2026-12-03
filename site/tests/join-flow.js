/* Customer join / login page: every request ends in a terminal UI state (success, actionable error or timeout).
   Browser test against an IN-MEMORY FAKE of Supabase and of Google (client logic only: it does not prove the real backend).
   Covers: new registration, existing login, invalid phone, duplicate phone (wrong password), backend failure, locked account,
   rpc timeout, wallet timeout, wallet link that never loads, Back from Google (page restored from the cache), double submit.
   Run: node site/tests/join-flow.js   (served over a local http server; needs playwright + Chromium; takes about 1 minute) */
const {chromium}=require('playwright'); const path=require('path'); const http=require('http'); const fs=require('fs');
const CORS={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*','access-control-expose-headers':'*'};
const J=(o,s=200)=>({status:s,headers:{...CORS,'content-type':'application/json'},body:JSON.stringify(o)});
const PUB={name:'Milano Coffee',slug:'milano',country:'IQ',currency:'IQD',default_lang:'ar',langs:['ar','en'],
  program:{type:'stamps',required:8,reward_type:'free_item',reward_value:'',reward_name:''},
  design:{shape:'stamps',bg:'#0F52BA',fg:'#EEF5FB',accent:'#A6C5D7',emoji:'☕',logo_url:null}};
const SAVE='https://pay.google.com/gp/v/save/abc.def-ghi_jkl';
const CODE='M-ABCDEF123456';
const TXT={
  en:{wrong:'Incorrect phone number or password',locked:'Too many wrong attempts. Try again in 15 minutes',net:'Could not reach the server, check your internet connection',
      phone:'The phone number is not valid (6 to 15 digits)',generic:'Something unexpected went wrong, please try again',walletFail:null},
  ar:{wrong:'رقم الجوال أو كلمة المرور مو صح',locked:'محاولات غلط هواي. جرّب بعد 15 دقيقة',net:'ما كدرنا نتصل بالخادم، تأكد من الإنترنت',
      phone:'رقم الجوال مو صحيح (من 6 إلى 15 رقم)',generic:'صار خطأ غير متوقع، جرّب مرة ثانية'}};
let pass=0, fail=0;
const check=(name,ok,extra)=>{ if(ok){ pass++; console.log('ok   ',name); } else { fail++; process.exitCode=1; console.log('FAIL ',name,extra!==undefined?'- '+extra:''); } };

(async()=>{
  const br=await chromium.launch(); const root=process.env.SITE_ROOT||path.resolve(__dirname,'..');
  const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.json':'application/json','.webmanifest':'application/manifest+json','.ico':'image/x-icon','.woff2':'font/woff2'};
  const srv=http.createServer((rq,rs)=>{ const f=path.join(root,decodeURIComponent(new URL(rq.url,'http://x').pathname)); if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){ rs.writeHead(404); return rs.end(); }
    rs.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'}); fs.createReadStream(f).pipe(rs); });
  await new Promise(r=>srv.listen(0,'127.0.0.1',r));
  const base=`http://127.0.0.1:${srv.address().port}/index.html`;

  // one scenario = one fresh browser context; h = how the fake backend answers
  async function scenario(lang,h){
    const calls={join:0,login:0,wallet:0,google:0};
    const ctx=await br.newContext({locale:lang==='ar'?'ar-IQ':'en-US',viewport:{width:390,height:844}});
    await ctx.addInitScript(l=>localStorage.setItem('mahalli:lang',l),lang);
    const p=await ctx.newPage();
    await ctx.route(url=>!/^http:\/\/127\.0\.0\.1/.test(url.href)&&!/supabase\.co/.test(url.href),async route=>{
      const u=route.request().url();
      if(u.startsWith('https://pay.google.com/')){ calls.google++; if(h.google==='stay') return route.fulfill({status:204}); return route.fulfill({status:200,contentType:'text/html',body:'<title>google</title><p id=g>wallet</p>'}); }
      return route.abort();
    });
    await ctx.route(/supabase\.co/,async route=>{
      const req=route.request(), u=new URL(req.url()), m=req.method(), pth=u.pathname;
      if(m==='OPTIONS') return route.fulfill({status:204,headers:CORS});
      if(pth.endsWith('/rpc/public_program')) return route.fulfill(J(PUB));
      if(pth.endsWith('/rpc/join_program')){ calls.join++; return h.join?h.join(route):route.fulfill(J({code:CODE})); }
      if(pth.endsWith('/rpc/member_login')){ calls.login++; return h.login?h.login(route):route.fulfill(J({code:CODE})); }
      if(pth.startsWith('/functions/v1/wallet')){ calls.wallet++; return h.wallet?h.wallet(route):route.fulfill(J({url:SAVE})); }
      if(pth.endsWith('/rpc/member_card')) return route.fulfill(J({first:'Omar',last:'',code:CODE,balance:0,rewards:0,business:PUB}));
      return route.fulfill(J({}));
    });
    await p.goto(base+'#/join/milano?new=1'); await p.waitForSelector('#jf');
    if(h.login!==undefined||h.mode==='login'){ await p.click('[data-seg=jmode] >> text='+(lang==='ar'?'عندي بطاقة':'I have a card')).catch(()=>{}); }
    return {p,ctx,calls};
  }
  const fillNew=async(p,phone='0780 333 4444')=>{ await p.fill('[name=first]','Omar'); await p.fill('[name=phone]',phone); await p.fill('[name=password]','secret12'); await p.check('#jf input[type=checkbox]'); };
  const toastText=async p=>{ await p.waitForSelector('#toast.show'); return (await p.textContent('#toast')).trim(); };
  const submitEnabled=p=>p.locator('#jf button[type=submit]').isEnabled();

  for(const lang of ['en','ar']){
    const T=TXT[lang], tag=`[${lang}] `;

    { // 1. new registration -> straight to Google Wallet
      const {p,ctx,calls}=await scenario(lang,{});
      await fillNew(p); await p.click('#jf button[type=submit]');
      await p.waitForSelector('#g',{timeout:8000}).catch(()=>{});
      check(tag+'new registration reaches the Google Wallet save link',p.url()===SAVE&&calls.join===1&&calls.wallet===1,p.url()+' '+JSON.stringify(calls));
      await ctx.close(); }

    { // 2. invalid phone -> actionable message, no request, button enabled
      const {p,ctx,calls}=await scenario(lang,{});
      await fillNew(p,'12'); await p.click('#jf button[type=submit]');
      const tx=await toastText(p);
      check(tag+'invalid phone shows the validation message and sends nothing',tx===T.phone&&calls.join===0&&await submitEnabled(p),tx+' '+JSON.stringify(calls));
      await ctx.close(); }

    { // 3. duplicate phone (server answers wrong_password) -> error shown, form usable again
      const {p,ctx,calls}=await scenario(lang,{join:r=>r.fulfill(J({error:'wrong_password'}))});
      await fillNew(p); await p.click('#jf button[type=submit]');
      const tx=await toastText(p);
      check(tag+'existing number with a different password: error shown, loading cleared',tx===T.wrong&&calls.join===1&&calls.wallet===0&&await submitEnabled(p),tx);
      await ctx.close(); }

    { // 4. backend failure (HTTP 500) -> error shown, loading cleared, retry works
      let fail=true;
      const {p,ctx,calls}=await scenario(lang,{join:r=>fail?r.fulfill(J({message:'boom',code:'XX000'},500)):r.fulfill(J({code:CODE}))});
      await fillNew(p); await p.click('#jf button[type=submit]');
      const tx=await toastText(p);
      check(tag+'backend failure: error toast and the form is usable again',tx===T.generic&&await submitEnabled(p),tx);
      fail=false; await p.click('#jf button[type=submit]'); await p.waitForSelector('#g',{timeout:8000}).catch(()=>{});
      check(tag+'retry after the failure succeeds',p.url()===SAVE&&calls.join===2,p.url());
      await ctx.close(); }

    { // 5. network drop
      const {p,ctx}=await scenario(lang,{join:r=>r.abort('failed')});
      await fillNew(p); await p.click('#jf button[type=submit]');
      const tx=await toastText(p);
      check(tag+'dropped connection: network message, form usable again',tx===T.net&&await submitEnabled(p),tx);
      await ctx.close(); }

    { // 6. existing customer login ok, wrong password, locked
      const answers=[{code:CODE},{error:'wrong_password'},{error:'locked'}]; let i=0;
      const {p,ctx,calls}=await scenario(lang,{mode:'login',login:r=>r.fulfill(J(answers[Math.min(i++,2)]))});
      await p.fill('[name=phone]','07803334444'); await p.fill('[name=password]','secret12');
      await p.click('#jf button[type=submit]'); await p.waitForSelector('#g',{timeout:8000}).catch(()=>{});
      check(tag+'existing customer login reaches the save link',p.url()===SAVE&&calls.login===1,p.url());
      await p.goBack().catch(()=>{}); await p.goto(base+'#/join/milano?new=1'); await p.waitForSelector('#jf');
      await p.click('[data-seg=jmode] >> text='+(lang==='ar'?'عندي بطاقة':'I have a card')); await p.fill('[name=phone]','7803334444'); await p.fill('[name=password]','wrongpass1');
      await p.click('#jf button[type=submit]'); let tx=await toastText(p);
      check(tag+'login with a wrong password: message and form usable',tx===T.wrong&&await submitEnabled(p),tx);
      await p.waitForTimeout(2400); await p.click('#jf button[type=submit]'); tx=await toastText(p);
      check(tag+'locked account: lockout message shown, form usable',tx===T.locked&&await submitEnabled(p),tx);
      await ctx.close(); }

    { // 7. double submit sends one request
      const {p,ctx,calls}=await scenario(lang,{join:async r=>{ await new Promise(x=>setTimeout(x,600)); return r.fulfill(J({code:CODE})); }});
      await fillNew(p); await p.evaluate(()=>{ const b=document.querySelector('#jf button[type=submit]'); b.click(); b.click(); document.querySelector('#jf').requestSubmit(); });
      await p.waitForSelector('#g',{timeout:8000}).catch(()=>{});
      check(tag+'double submit creates one registration request',calls.join===1,JSON.stringify(calls));
      await ctx.close(); }
  }

  // slow cases, English only for the wording (the Arabic strings are the same keys), run in parallel
  const slow=await Promise.all([
    (async()=>{ // 8. registration request never answers -> timeout message, form usable
      const {p,ctx}=await scenario('en',{join:()=>{}});
      await fillNew(p); const t0=Date.now(); await p.click('#jf button[type=submit]');
      await p.waitForSelector('#toast.show',{timeout:30000}); const tx=(await p.textContent('#toast')).trim();
      const r={tx,ms:Date.now()-t0,enabled:await submitEnabled(p)}; await ctx.close(); return r; })(),
    (async()=>{ // 9. wallet function never answers -> done page with the retry button (account exists)
      const {p,ctx,calls}=await scenario('en',{wallet:()=>{}});
      await fillNew(p); const t0=Date.now(); await p.click('#jf button[type=submit]');
      await p.waitForSelector('#gw',{timeout:35000}).catch(()=>{});
      const r={ok:await p.locator('#gw').count()>0,ms:Date.now()-t0,url:p.url(),calls}; await ctx.close(); return r; })(),
    (async()=>{ // 10. save link returned but the browser never leaves the page (blocked / no content) -> done page after the fallback
      const {p,ctx}=await scenario('en',{google:'stay'});
      await fillNew(p); const t0=Date.now(); await p.click('#jf button[type=submit]');
      await p.waitForSelector('#gw',{timeout:30000}).catch(()=>{});
      const r={ok:await p.locator('#gw').count()>0,ms:Date.now()-t0}; await ctx.close(); return r; })(),
    (async()=>{ // 11. the join page is restored from the cache (Back from Google) -> done page at once, not a dead form
      const {p,ctx}=await scenario('en',{google:'stay'});
      await fillNew(p); await p.click('#jf button[type=submit]'); await p.waitForTimeout(800);
      const stuck=await p.locator('#jf button[type=submit]').isDisabled();   // the dead-form state this test guards against
      await p.evaluate(()=>window.dispatchEvent(Object.assign(new Event('pageshow'),{persisted:true})));
      await p.waitForSelector('#gw',{timeout:3000}).catch(()=>{});
      const r={stuck,ok:await p.locator('#gw').count()>0}; await ctx.close(); return r; })(),
  ]);
  check('[en] rpc that never answers: network message after the timeout, form usable',slow[0].tx===TXT.en.net&&slow[0].ms>=19000&&slow[0].ms<26000&&slow[0].enabled,JSON.stringify(slow[0]));
  check('[en] wallet function that never answers: done page with the retry button after the timeout',slow[1].ok&&slow[1].ms>=19000&&slow[1].ms<30000&&slow[1].calls.join===1,JSON.stringify(slow[1]));
  check('[en] browser never leaves the page after the save link: done page after the fallback delay',slow[2].ok&&slow[2].ms>=11000&&slow[2].ms<20000,JSON.stringify(slow[2]));
  check('[en] page restored from the cache after Back: done page, not a dead form',slow[3].stuck&&slow[3].ok,JSON.stringify(slow[3]));

  await br.close(); srv.close();
  console.log(`\n${pass} passed, ${fail} failed`);
})().catch(e=>{ console.error(e); process.exit(1); });
