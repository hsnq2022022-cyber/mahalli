/* Customer join / login page and the customer's card page: every request ends in a terminal UI state (success, actionable error or timeout).
   Browser test against an IN-MEMORY FAKE of Supabase and of Google (client logic only: it does not prove the real backend).
   Covers: new registration, existing login, invalid phone, duplicate phone (wrong password), backend failure, locked account,
   rpc timeout, double submit; the card page: Android (Google Wallet button) vs iPhone (home-screen hint, no Wallet button),
   returning visitor, card link from the shop (code removed from the address), balance refresh, remove from this device,
   wallet function that never answers.
   Run: node site/tests/join-flow.js   (served over a local http server; needs playwright + Chromium; takes about 1 minute) */
const {chromium}=require('playwright'); const path=require('path'); const http=require('http'); const fs=require('fs');
const CORS={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*','access-control-expose-headers':'*'};
const J=(o,s=200)=>({status:s,headers:{...CORS,'content-type':'application/json'},body:JSON.stringify(o)});
const PUB={name:'Milano Coffee',slug:'milano',country:'IQ',currency:'IQD',default_lang:'ar',langs:['ar','en'],
  program:{type:'stamps',required:8,reward_type:'free_item',reward_value:'',reward_name:'Free latte'},
  design:{shape:'stamps',bg:'#0F52BA',fg:'#EEF5FB',accent:'#A6C5D7',emoji:'☕',logo_url:null}};
const SAVE='https://pay.google.com/gp/v/save/abc.def-ghi_jkl';
const CODE='M-ABCDEF123456';
const IPHONE='Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
const ANDROID='Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36';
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
    const calls={join:0,login:0,wallet:0,google:0,card:0};
    const ctx=await br.newContext({locale:lang==='ar'?'ar-IQ':'en-US',viewport:{width:390,height:844},...(h.ua?{userAgent:h.ua}:{})});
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
      if(pth.endsWith('/rpc/member_card')){ calls.card++; return route.fulfill(J({first:'Omar',last:'',code:CODE,balance:h.balance?h.balance():0,rewards:0,business:PUB})); }
      return route.fulfill(J({}));
    });
    if(h.noForm) return {p,ctx,calls};
    await p.goto(base+'#/join/milano?new=1'); await p.waitForSelector('#jf');
    if(h.login!==undefined||h.mode==='login'){ await p.click('[data-seg=jmode] >> text='+(lang==='ar'?'عندي بطاقة':'I have a card')).catch(()=>{}); }
    return {p,ctx,calls};
  }
  const fillNew=async(p,phone='0780 333 4444')=>{ await p.fill('[name=first]','Omar'); await p.fill('[name=phone]',phone); await p.fill('[name=password]','secret12'); await p.check('#jf input[type=checkbox]'); };
  const toastText=async p=>{ await p.waitForSelector('#toast.show'); return (await p.textContent('#toast')).trim(); };
  const submitEnabled=p=>p.locator('#jf button[type=submit]').isEnabled();
  const onCard=p=>p.waitForSelector('#mcard .pass',{timeout:8000}).then(()=>true,()=>false);
  const saved=p=>p.evaluate(()=>localStorage.getItem('mahalli:m:milano'));

  for(const lang of ['en','ar']){
    const T=TXT[lang], tag=`[${lang}] `;

    { // 1. new registration -> the card page (no automatic redirect to Google), card saved on this device, no code in the address
      const {p,ctx,calls}=await scenario(lang,{});
      await fillNew(p); await p.click('#jf button[type=submit]');
      const ok=await onCard(p);
      check(tag+'new registration opens the card page and saves the card on this device',ok&&calls.join===1&&calls.wallet===0&&await saved(p)===CODE&&!p.url().includes(CODE)&&await p.locator('.success-ic').count()===1,p.url()+' '+JSON.stringify(calls));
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
      fail=false; await p.click('#jf button[type=submit]');
      check(tag+'retry after the failure succeeds',await onCard(p)&&calls.join===2,p.url());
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
      await p.click('#jf button[type=submit]');
      check(tag+'existing customer login opens the card page',await onCard(p)&&calls.login===1&&calls.wallet===0,p.url());
      await p.goto(base+'#/join/milano?new=1'); await p.waitForSelector('#jf');
      await p.click('[data-seg=jmode] >> text='+(lang==='ar'?'عندي بطاقة':'I have a card')); await p.fill('[name=phone]','7803334444'); await p.fill('[name=password]','wrongpass1');
      await p.click('#jf button[type=submit]'); let tx=await toastText(p);
      check(tag+'login with a wrong password: message and form usable',tx===T.wrong&&await submitEnabled(p),tx);
      await p.waitForTimeout(2400); await p.click('#jf button[type=submit]'); tx=await toastText(p);
      check(tag+'locked account: lockout message shown, form usable',tx===T.locked&&await submitEnabled(p),tx);
      await ctx.close(); }

    { // 7. double submit sends one request
      const {p,ctx,calls}=await scenario(lang,{join:async r=>{ await new Promise(x=>setTimeout(x,600)); return r.fulfill(J({code:CODE})); }});
      await fillNew(p); await p.evaluate(()=>{ const b=document.querySelector('#jf button[type=submit]'); b.click(); b.click(); document.querySelector('#jf').requestSubmit(); });
      await onCard(p);
      check(tag+'double submit creates one registration request',calls.join===1,JSON.stringify(calls));
      await ctx.close(); }

    { // 8. Android: the card page offers Google Wallet; the button reaches the save link
      const {p,ctx,calls}=await scenario(lang,{ua:ANDROID});
      await fillNew(p); await p.click('#jf button[type=submit]'); await onCard(p);
      const ui={gw:await p.locator('#gw').count(),hint:await p.locator('#a2hs').count()};
      await p.click('#gw'); await p.waitForSelector('#g',{timeout:8000}).catch(()=>{});
      check(tag+'Android: card page with the Google Wallet button, which reaches the save link',ui.gw===1&&ui.hint===0&&p.url()===SAVE&&calls.wallet===1,JSON.stringify({ui,url:p.url(),calls}));
      await ctx.close(); }

    { // 9. iPhone: the same card, no Google Wallet button, the home-screen hint instead
      const {p,ctx,calls}=await scenario(lang,{ua:IPHONE});
      await fillNew(p); await p.click('#jf button[type=submit]'); const ok=await onCard(p);
      const ui={gw:await p.locator('#gw').count(),hint:await p.locator('#a2hs').count(),stamps:await p.locator('#mcard .stamp').count(),qr:await p.locator('#mcard .pass-qr svg').count(),code:(await p.textContent('#mcard .pass-qr span')||'').trim()};
      check(tag+'iPhone: card page with the stamps, the QR and the home-screen hint, no Google Wallet button',ok&&ui.gw===0&&ui.hint===1&&ui.stamps===8&&ui.qr===1&&ui.code===CODE&&calls.wallet===0,JSON.stringify(ui));
      await ctx.close(); }

    { // 10. returning visitor: scanning the shop QR again opens the saved card, no form; ?new=1 still shows the form
      const {p,ctx,calls}=await scenario(lang,{});
      await fillNew(p); await p.click('#jf button[type=submit]'); await onCard(p);
      await p.goto(base+'#/join/milano'); const ok=await onCard(p);
      const again={form:await p.locator('#jf').count(),welcome:await p.locator('.success-ic').count()};
      await p.goto(base+'#/join/milano?new=1'); await p.waitForSelector('#jf');
      check(tag+'returning visitor: the shop QR opens the saved card without the form',ok&&again.form===0&&again.welcome===0&&calls.join===1,JSON.stringify(again));
      await ctx.close(); }

    { // 11. card link sent by the shop (?m=): the card opens, is saved, and the code leaves the address bar
      const {p,ctx}=await scenario(lang,{noForm:true});
      await p.goto(base+'#/join/milano?m='+CODE); const ok=await onCard(p);
      check(tag+'card link from the shop opens the card and removes the code from the address',ok&&await saved(p)===CODE&&!p.url().includes(CODE),p.url());
      await ctx.close(); }

    { // 12. a stamp given at the counter shows up when the customer comes back to the page
      let bal=0; const {p,ctx}=await scenario(lang,{balance:()=>bal});
      await fillNew(p); await p.click('#jf button[type=submit]'); await onCard(p);
      const before=await p.locator('#mcard .stamp.f').count();
      bal=3; await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
      await p.waitForFunction(()=>document.querySelectorAll('#mcard .stamp.f').length===3,null,{timeout:5000}).catch(()=>{});
      check(tag+'balance refresh: new stamps appear without reloading',before===0&&await p.locator('#mcard .stamp.f').count()===3);
      await ctx.close(); }

    { // 14. save the card as an image: a PNG download whose QR decodes to the card code
      const {p,ctx}=await scenario(lang,{});
      await fillNew(p); await p.click('#jf button[type=submit]'); await onCard(p);
      await p.evaluate(()=>{ Object.defineProperty(navigator,'canShare',{value:undefined,configurable:true}); });   // the desktop path: a download
      const [dl]=await Promise.all([p.waitForEvent('download',{timeout:8000}).catch(()=>null),p.click('#dl')]);
      let info={dl:!!dl};
      if(dl){ const buf=require('fs').readFileSync(await dl.path());
        info.name=dl.suggestedFilename(); info.png=buf.slice(1,4).toString()==='PNG'; info.size=buf.length; info.w=buf.readUInt32BE(16); info.h=buf.readUInt32BE(20);
        info.qr=await p.evaluate(async b64=>{ const im=new Image(); im.src='data:image/png;base64,'+b64; await im.decode();
          if(!('BarcodeDetector' in window)) return 'no-detector';
          const r=await new BarcodeDetector({formats:['qr_code']}).detect(im); return r[0]?r[0].rawValue:'none'; },buf.toString('base64')).catch(e=>'err '+e.message); }
      check(tag+'save as image: a PNG of the card is downloaded'+(info.qr==='no-detector'?' (QR decode not available in this browser)':' and its QR reads the card code'),
        info.dl&&info.png&&info.name==='mahalli-milano.png'&&info.size>100000&&info.w===1080&&info.h>1800&&(info.qr===CODE||info.qr==='no-detector'),JSON.stringify(info));
      await ctx.close(); }

    { // 15. the reward section shows the shop's real reward name and the progress towards it
      let bal=3; const {p,ctx}=await scenario(lang,{balance:()=>bal});
      await fillNew(p); await p.click('#jf button[type=submit]'); await onCard(p);
      const txt=async()=>(await p.textContent('#rwd')).replace(/\s+/g,' ').trim();
      const want=lang==='ar'?['3 من 8 ختم · باقي 5','4 من 8 ختم · باقي 4']:['3 of 8 stamps · 5 to go','4 of 8 stamps · 4 to go'];
      const a=await txt(), w1=await p.$eval('#rwd .rb-bar i',i=>i.style.width);
      bal=4; await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
      await p.waitForFunction(w=>document.querySelector('#rwd')?.textContent.replace(/\s+/g,' ').includes(w),want[1],{timeout:5000}).catch(()=>{});
      const b=await txt(), w2=await p.$eval('#rwd .rb-bar i',i=>i.style.width);
      check(tag+'reward section: shop reward name and progress, updated with the balance',a.includes('Free latte')&&a.includes(want[0])&&w1==='38%'&&b.includes(want[1])&&w2==='50%',JSON.stringify({a,b,w1,w2}));
      await ctx.close(); }

    { // 13. remove the card from this device (after a confirmation)
      const {p,ctx}=await scenario(lang,{});
      await fillNew(p); await p.click('#jf button[type=submit]'); await onCard(p);
      await p.click('#forget'); await p.waitForSelector('.sheet #yes'); await p.click('.sheet #yes'); await p.waitForSelector('#jf');
      await p.goto(base+'#/join/milano'); await p.waitForSelector('#jf',{timeout:8000}).catch(()=>{});
      check(tag+'remove from this device: card forgotten, the shop QR shows the form again',await saved(p)===null&&await p.locator('#jf').count()===1);
      await ctx.close(); }
  }

  // slow cases, English only for the wording (the Arabic strings are the same keys), run in parallel
  const slow=await Promise.all([
    (async()=>{ // 8. registration request never answers -> timeout message, form usable
      const {p,ctx}=await scenario('en',{join:()=>{}});
      await fillNew(p); const t0=Date.now(); await p.click('#jf button[type=submit]');
      await p.waitForSelector('#toast.show',{timeout:30000}); const tx=(await p.textContent('#toast')).trim();
      const r={tx,ms:Date.now()-t0,enabled:await submitEnabled(p)}; await ctx.close(); return r; })(),
    (async()=>{ // 9. wallet function never answers -> the button works again with a message (the card stays on the page)
      const {p,ctx,calls}=await scenario('en',{wallet:()=>{}});
      await fillNew(p); await p.click('#jf button[type=submit]'); await onCard(p);
      const t0=Date.now(); await p.click('#gw');
      await p.waitForSelector('#toast.show',{timeout:35000}).catch(()=>{});
      const r={sheet:(await p.textContent('#toast')).trim()==='Could not create the wallet link, please try later',enabled:await p.locator('#gw').isEnabled(),card:await p.locator('#mcard .pass').count(),ms:Date.now()-t0,calls}; await ctx.close(); return r; })(),
  ]);
  check('[en] rpc that never answers: network message after the timeout, form usable',slow[0].tx===TXT.en.net&&slow[0].ms>=19000&&slow[0].ms<26000&&slow[0].enabled,JSON.stringify(slow[0]));
  check('[en] wallet function that never answers: message after the timeout, button usable, card still shown',slow[1].sheet&&slow[1].enabled&&slow[1].card===1&&slow[1].ms>=19000&&slow[1].ms<30000,JSON.stringify(slow[1]));

  await br.close(); srv.close();
  console.log(`\n${pass} passed, ${fail} failed`);
})().catch(e=>{ console.error(e); process.exit(1); });
