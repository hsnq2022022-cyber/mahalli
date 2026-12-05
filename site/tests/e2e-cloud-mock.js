/* Cloud code paths (sign-up, sync, RPC, join page, XSS, stale tab, card fixation) against an IN-MEMORY FAKE of Supabase.
   It validates the client logic only; it does not prove the real backend works.
   Run: node site/tests/e2e-cloud-mock.js   (MOBILE=1 for a phone viewport, SHOTS=dir for screenshots) */
// Browser test of the CLOUD code paths against an in-memory fake of Supabase (client-logic check only).
const {chromium}=require('playwright'); const crypto=require('crypto');
const path=require('path'); const SP=process.env.SHOTS||process.argv[2]||'/tmp';
const uuid=()=>crypto.randomUUID();
const db={businesses:[],programs:[],card_designs:[],branches:[],team_members:[],segments:[],campaigns:[],customers:[],events:[]};
const log=[]; let authUser=null;
const CORS={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*','access-control-expose-headers':'*'};
const J=(o,s=200)=>({status:s,headers:{...CORS,'content-type':'application/json'},body:JSON.stringify(o)});
const session=u=>({access_token:'h.'+Buffer.from(JSON.stringify({sub:u.id,exp:9999999999,role:'authenticated'})).toString('base64url')+'.s',token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,refresh_token:'r',user:u});
const filt=(rows,sp)=>{ for(const [k,v] of sp){ if(['select','order','limit','offset','on_conflict','columns'].includes(k)) continue;
  if(v.startsWith('eq.')) rows=rows.filter(r=>String(r[k])===v.slice(3));
  else if(v.startsWith('in.(')) { const s=new Set(v.slice(4,-1).split(',')); rows=rows.filter(r=>s.has(String(r[k]))); } } return rows; };
const bizOf=slug=>db.businesses.find(b=>b.slug===slug);
const pub=b=>{ if(!b) return null; const p=db.programs.find(x=>x.business_id===b.id), d=db.card_designs.find(x=>x.business_id===b.id); if(!p||p.status!=='active') return null;
  return {name:b.name,slug:b.slug,country:b.country,currency:b.currency,program:{type:p.type,required:p.required,reward_type:p.reward_type,reward_value:p.reward_value,reward_name:p.reward_name},design:{shape:d.shape,bg:d.bg,fg:d.fg,accent:d.accent,emoji:d.emoji,logo_url:d.logo_url}}; };
let stampGapMs=0; const lastEarn=new Map();   // like ops_settings.stamp_min_interval_seconds (0 = off, tests switch it on where needed)
const rpc={
  add_customer:a=>{ const c={id:uuid(),business_id:a.p_business,code:'M-'+crypto.randomBytes(5).toString('hex').toUpperCase(),first_name:a.p_first,last_name:a.p_last,phone:a.p_phone,phone_cc:a.p_cc,email:a.p_email||'',birthday:a.p_birthday,gender:a.p_gender,balance:0,earned:0,rewards:0,redeemed:0,source:'manual',joined_at:new Date().toISOString(),last_visit:null}; db.customers.push(c); return c; },
  update_customer:a=>{ const c=db.customers.find(x=>x.id===a.p_customer); if(!c) throw new Error('not allowed'); c.first_name=a.p_first; c.last_name=a.p_last; return c; },
  delete_customer:a=>{ db.customers=db.customers.filter(x=>x.id!==a.p_customer); return null; },
  expire_business:()=>null,
  is_platform_admin:()=>true,
  admin_businesses:()=>db.businesses.map(b=>({id:b.id,name:b.name,slug:b.slug,owner_email:'h@test.co',created_at:new Date().toISOString(),plan_status:b.plan_status||'pending',plan_until:b.plan_until||null,plan_note:'',customers:db.customers.filter(c=>c.business_id===b.id).length})),
  admin_set_plan:a=>{ const b=db.businesses.find(x=>x.id===a.p_business); b.plan_status=a.p_status; b.plan_until=a.p_days?new Date(Date.now()+a.p_days*864e5).toISOString():null; return {plan_status:b.plan_status,plan_until:b.plan_until}; },
  reset_member_password:()=>'abcd2345wx',
  earn:a=>{ const c=db.customers.find(x=>x.id===a.p_customer), p=db.programs.find(x=>x.business_id===c.business_id);
    if(p.type==='stamps'){ if(a.p_amount!==1) throw new Error('invalid amount');   // one scan = one stamp, whatever the client sends
      if(stampGapMs>0&&lastEarn.has(c.id)&&Date.now()-lastEarn.get(c.id)<stampGapMs) throw new Error('duplicate_scan'); }
    lastEarn.set(c.id,Date.now()); c.balance+=a.p_amount; c.earned+=a.p_amount; c.rewards+=Math.floor(c.balance/p.required); c.balance%=p.required; c.last_visit=new Date().toISOString(); return c; },
  redeem:a=>{ const c=db.customers.find(x=>x.id===a.p_customer); c.rewards--; c.redeemed++; return c; },
  public_program:a=>pub(bizOf(a.p_slug)),
  join_program:a=>{ const b=bizOf(a.p_slug); if(!pub(b)) throw new Error('program not found'); if(!a.p_password||a.p_password.length<6) throw new Error('weak password');
    let c=db.customers.find(x=>x.business_id===b.id&&x.phone===a.p_phone); if(!c){ c=rpc.add_customer({p_business:b.id,p_first:a.p_first,p_last:a.p_last,p_phone:a.p_phone,p_cc:a.p_cc}); c.source='qr'; } return {code:c.code}; },
  member_login:a=>{ const b=bizOf(a.p_slug); const c=b&&db.customers.find(x=>x.business_id===b.id&&x.phone===a.p_phone); return c?{code:c.code}:{error:'wrong_password'}; },
  member_card:a=>{ const c=db.customers.find(x=>x.code===a.p_code); if(!c) return null; const b=db.businesses.find(x=>x.id===c.business_id); return {first:c.first_name,last:c.last_name,code:c.code,balance:c.balance,rewards:c.rewards,business:pub(b)}; },
};
(async()=>{
  const b=await chromium.launch(); const ctx=await b.newContext({locale:'en-US',viewport:process.env.MOBILE?{width:390,height:844}:{width:1280,height:900}}); await ctx.addInitScript(()=>localStorage.setItem('mahalli:lang','en')); const p=await ctx.newPage();
  // fake Supabase Realtime (Phoenix vsn 2.0.0: [join_ref, ref, topic, event, payload])
  let rt=null;
  await ctx.routeWebSocket(/\/realtime\/v1\/websocket/, ws=>{
    ws.onMessage(msg=>{ let m; try{ m=JSON.parse(String(msg)); }catch(e){ return; } if(!Array.isArray(m)) return;
      const [jr,ref,topic,event,payload]=m;
      if(event==='phx_join'){ const pc=((payload&&payload.config&&payload.config.postgres_changes)||[]).map((c,i)=>({...c,id:7000+i}));
        if(pc.length) rt={ws,jr,topic,pc}; ws.send(JSON.stringify([jr,ref,topic,'phx_reply',{status:'ok',response:{postgres_changes:pc}}])); }
      else if(event==='heartbeat') ws.send(JSON.stringify([null,ref,'phoenix','phx_reply',{status:'ok',response:{}}]));
      else if(ref) ws.send(JSON.stringify([jr,ref,topic,'phx_reply',{status:'ok',response:{}}])); });
  });
  const rtPush=(table,type,record)=>{ if(!rt) throw new Error('realtime not joined');
    const ids=rt.pc.filter(c=>c.table===table&&(c.event===type||c.event==='*')).map(c=>c.id);
    rt.ws.send(JSON.stringify([rt.jr,null,rt.topic,'postgres_changes',{ids,data:{schema:'public',table,commit_timestamp:new Date().toISOString(),type,columns:[],record,old_record:{},errors:null}}])); };
  let storedBody=null, stored=null; const errs=[]; const opLog=[]; const fault={}; const applied=new Map(); const tombs=new Set(); p.on('pageerror',e=>errs.push('PAGEERR '+e.message));
  p.on('console',m=>{ if(m.type()==='error'&&!/ERR_TUNNEL|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await ctx.route(/supabase\.co/,async route=>{
    const req=route.request(), u=new URL(req.url()), m=req.method();
    if(m==='OPTIONS') return route.fulfill({status:204,headers:CORS});
    const path=u.pathname; let body={}; try{ body=JSON.parse(req.postData()||'{}'); }catch(e){}
    log.push(m+' '+path+u.search.slice(0,60));
    if(path==='/auth/v1/signup'){ authUser={id:uuid(),aud:'authenticated',role:'authenticated',email:body.email,user_metadata:body.data||{},identities:[{id:'x'}],created_at:new Date().toISOString(),app_metadata:{}}; return route.fulfill(J(session(authUser))); }
    if(path==='/auth/v1/token') return route.fulfill(J(session(authUser)));
    if(path==='/auth/v1/user') return route.fulfill(J(authUser));
    if(path==='/auth/v1/logout'){ authUser=null; return route.fulfill({status:204,headers:CORS}); }
    if(path.startsWith('/storage/v1/object/logos/')){ stored=path; storedBody=route.request().postDataBuffer(); return route.fulfill(J({Key:path}));}
    if(path.startsWith('/storage/v1/object/public/logos/')) return route.fulfill({status:200,contentType:'image/png',headers:CORS,body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==','base64')});
    if(path==='/auth/v1/recover') return route.fulfill(J({}));
    if(path.startsWith('/functions/v1/wallet')) return route.fulfill(J({error:'wallet_not_configured'},503));
    if(path.endsWith('/rpc/claim_team_invite')){ const r=db.team_members.find(x=>x.invite_code&&x.invite_code===String(body.p_code).toUpperCase()&&!x.user_id);
      if(!r||!authUser) return route.fulfill(J({message:'invalid_invite',code:'P0001'},400)); r.user_id=authUser.id; r.invite_code=null; return route.fulfill(J(r.business_id)); }
    // earn / redeem / resolve_request with the server's idempotency + tombstone rules; fault injection:
    //   fault[fn]={mode:'before'} request lost before the server sees it; {mode:'after'} applied, answer lost; {delay:ms}
    const opFn=path.split('/').pop();
    if(path.includes('/rest/v1/rpc/')&&['earn','redeem','resolve_request'].includes(opFn)){
      const rid=body.p_request_id||null; opLog.push({fn:opFn,rid,cid:body.p_customer,amt:body.p_amount});
      const f=fault[opFn];
      if(f&&f.mode==='before'){ delete fault[opFn]; return route.abort('failed'); }
      if(f&&f.delay) await new Promise(r=>setTimeout(r,f.delay));
      const cust=db.customers.find(x=>x.id===body.p_customer); let result;
      if(opFn==='resolve_request'){ const a=applied.get(rid); if(a) result={status:'applied',kind:a,customer:cust}; else { tombs.add(rid); result={status:'cancelled',customer:cust}; } }
      else if(rid&&tombs.has(rid)) return route.fulfill(J({message:'request_cancelled',code:'P0001'},400));
      else if(rid&&applied.has(rid)) result=cust;
      else { try{ result=rpc[opFn](body); }catch(e){ return route.fulfill(J({message:e.message,code:'P0001'},400)); } if(rid) applied.set(rid,opFn); }
      if(f&&f.mode==='after'){ delete fault[opFn]; return route.abort('failed'); }
      if(f) delete fault[opFn];
      return route.fulfill(J(result)); }
    if(path.startsWith('/rest/v1/rpc/')){ const fn=path.split('/').pop(); try{ return route.fulfill(J(rpc[fn](body))); }catch(e){ return route.fulfill(J({message:e.message,code:'P0001'},400)); } }
    if(path.startsWith('/rest/v1/')){ const t=path.split('/').pop(); const single=(req.headers()['accept']||'').includes('pgrst.object');
      if(m==='GET'){ const rows=filt(db[t],u.searchParams); return route.fulfill(J(single?(rows[0]||{}):rows)); }
      if(m==='POST'){ const arr=Array.isArray(body)?body:[body]; const pref=req.headers()['prefer']||'';
        for(const r of arr){ if(pref.includes('merge-duplicates')){ const i=db[t].findIndex(x=>x.id===r.id); if(i>=0) Object.assign(db[t][i],r); else db[t].push(t==='team_members'?{...r,invite_code:'TEAMCODE12345678',user_id:null}:{...r}); }
          else { const row={id:uuid(),...r}; if(t==='businesses'){ db.programs.push({business_id:row.id,type:'stamps',required:8,reward_type:'free_item',reward_value:'',reward_name:'',points_per_unit:1,stamps_expire:'never',stamps_expire_days:180,reward_validity:'limited',reward_days:30,status:'draft'}); db.card_designs.push({business_id:row.id,shape:'stamps',bg:'#0F52BA',fg:'#EEF5FB',accent:'#A6C5D7',emoji:'☕',logo_url:null,published:false}); row.default_lang='ar'; row.langs=['ar','en']; row.onboarded=false; row.type=null; }
            db[t].push(row); if(pref.includes('return=representation')) return route.fulfill(J(single?row:[row],201)); } }
        return route.fulfill({status:201,headers:CORS}); }
      if(m==='PATCH'){ const hit=filt(db[t],u.searchParams); for(const r of hit) Object.assign(r,body); const rep=(req.headers()['prefer']||'').includes('return=representation'); return rep?route.fulfill(J(hit)):route.fulfill({status:204,headers:CORS}); }
      if(m==='DELETE'){ const del=new Set(filt(db[t],u.searchParams)); db[t]=db[t].filter(r=>!del.has(r)); return route.fulfill({status:204,headers:CORS}); } }
    return route.fulfill(J({}));
  });
  // served over http like the real site: with file:// URLs Chromium sometimes loses localStorage across a reload
  const http=require('http'), fsx=require('fs'), root=path.resolve(__dirname,'..');
  const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.json':'application/json','.webmanifest':'application/manifest+json','.ico':'image/x-icon','.woff2':'font/woff2'};
  const srv=http.createServer((rq,rs)=>{ const f=path.join(root,decodeURIComponent(new URL(rq.url,'http://x').pathname)); if(!f.startsWith(root)||!fsx.existsSync(f)||fsx.statSync(f).isDirectory()){ rs.writeHead(404); return rs.end(); }
    rs.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'}); fsx.createReadStream(f).pipe(rs); });
  await new Promise(r=>srv.listen(0,'127.0.0.1',r));
  const base=`http://127.0.0.1:${srv.address().port}/index.html`;
  const shot=async n=>{ await p.waitForTimeout(500); await (process.env.MOBILE?p:p.locator('#device')).screenshot({path:`${SP}/c-${n}.png`}); };
  const step=async(name,fn)=>{ try{ await fn(); console.log('ok   ',name); }catch(e){ process.exitCode=1; console.log('FAIL ',name,'-',e.message.split('\n')[0]); await shot('fail-'+name.replace(/\W+/g,'_')); throw e; } };
  try{
  await step('signup',async()=>{ await p.goto(base+'#/auth'); await p.fill('#a_name','حسين'); await p.fill('#a_biz','Milano Coffee'); await p.fill('#a_email','h@test.co'); await p.fill('#a_pw','password1'); await p.check('input[type=checkbox]'); await p.click('button[type=submit]'); await p.waitForSelector('.type-grid'); });
  await step('onboarding',async()=>{ await p.click('.type-tile >> nth=0'); await p.click('#next'); await p.click('#next'); await p.click('.palettes button >> nth=1'); await p.click('#done'); await p.waitForSelector('.kpis'); await shot('home'); });
  await step('activate program',async()=>{ await p.goto(base+'#/app/program'); await p.click('#act'); await p.waitForSelector('.kpis'); });
  await step('add branch w/ coords',async()=>{ await p.goto(base+'#/app/branches'); await p.click('#add'); await p.fill('[name=name]','Karrada'); await p.fill('[name=maps]','https://www.google.com/maps/@33.3,44.4,17z'); await p.click('#save'); await p.waitForTimeout(900); });
  await step('add customer (rpc)',async()=>{ await p.goto(base+'#/app/customers'); await p.click('#addBtn'); await shot('addcust-open'); await p.fill('[name=first]','Sara'); await p.fill('[name=phone]','7801112222'); await p.fill('[name=last]','Ali'); await shot('addcust-filled'); await p.click('#save'); await p.waitForSelector('text=Send the card to the customer'); await shot('addcust-sent'); await p.keyboard.press('Escape'); });
  await step('stamp (rpc earn)',async()=>{ await p.click('#list .li >> nth=0'); await p.click('#stamp'); await p.click('#go'); await p.waitForSelector('text=Stamp added successfully.'); await shot('stamped'); await p.keyboard.press('Escape'); });
  await step('live sync: QR sign-up and stamps from another device appear without reload, no duplicates',async()=>{
    await p.goto(base+'#/app/customers'); await p.waitForSelector('#list .li');
    for(let i=0;i<40&&!rt;i++) await p.waitForTimeout(100);
    const bid=db.businesses[0].id, now=new Date().toISOString(), id=uuid();
    const row={id,business_id:bid,code:'M-RT00000001',first_name:'Layla',last_name:'',phone:'7809998888',phone_cc:'IQ',email:'',birthday:null,gender:null,balance:0,earned:0,rewards:0,redeemed:0,source:'qr',joined_at:now,last_visit:null};
    rtPush('customers','INSERT',row); rtPush('events','INSERT',{id:uuid(),business_id:bid,customer_id:id,kind:'join',amount:1,created_at:now});
    await p.waitForSelector('#list >> text=Layla'); await p.waitForSelector('text=just joined');
    rtPush('customers','UPDATE',{...row,balance:3,earned:3,last_visit:now});
    await p.waitForFunction(()=>S.customers.find(c=>c.code==='M-RT00000001')?.balance===3);
    // our own stamp comes back through realtime: it must replace the local copy, not add a second one
    const before=await p.evaluate(()=>S.events.length);
    const sara=await p.evaluate(()=>{ const c=S.customers.find(x=>x.first==='Sara'); S.events.push({id:'local-x',cid:c.id,kind:'earn',amount:1,at:Date.now(),local:true}); return c.id; });
    const localsBefore=await p.evaluate(()=>S.events.filter(e=>e.local).length);
    rtPush('events','INSERT',{id:uuid(),business_id:bid,customer_id:sara,kind:'earn',amount:1,created_at:new Date().toISOString()});
    await p.waitForTimeout(400);
    const after=await p.evaluate(()=>({n:S.events.length,local:S.events.filter(e=>e.local).length}));
    if(after.n!==before+1||after.local!==localsBefore-1) throw new Error('duplicate or unmatched event: '+JSON.stringify({before,...after})); });
  // ---------- operation identity (earn / redeem) ----------
  const sara=()=>db.customers.find(x=>x.first_name==='Sara');
  const serveSara=async()=>{ await p.goto(base+'#/app/customers'); await p.waitForSelector('#list .li');
    await p.click(`#list [data-c="${sara().id}"]`); await p.click('#stamp'); await p.waitForSelector('#go'); };
  const closeSheet=async()=>{ await p.evaluate(()=>closeSheet()); };
  const since=(n,fn)=>opLog.slice(n).filter(x=>!fn||x.fn===fn);
  const settle=()=>p.waitForTimeout(700);
  await step('op 1: network failure (applied, answer lost) then retry -> same request_id, counted once',async()=>{
    const b0=sara().balance, n0=opLog.length; fault.earn={mode:'after'};
    await serveSara(); await p.click('#go'); await p.waitForSelector('text=may or may not have been saved'); await settle();
    await p.click('#go'); await settle();
    const ids=since(n0,'earn').map(x=>x.rid); if(ids.length!==2||!ids[0]||ids[0]!==ids[1]) throw new Error('ids '+JSON.stringify(ids));
    if(sara().balance-b0!==1) throw new Error('applied '+(sara().balance-b0)+' times'); await closeSheet(); });
  await step('op 2a: new visit after an unresolved request that never reached the server -> tombstoned, fresh id',async()=>{
    const b0=sara().balance, n0=opLog.length; fault.earn={mode:'before'};
    await serveSara(); await p.click('#go'); await p.waitForSelector('text=may or may not have been saved'); await settle(); await closeSheet();
    await serveSara(); await p.click('#go'); await settle();
    const calls=since(n0); const old=calls[0].rid, res=calls.find(x=>x.fn==='resolve_request'), neu=calls.filter(x=>x.fn==='earn').pop().rid;
    if(!res||res.rid!==old) throw new Error('previous request not resolved first: '+JSON.stringify(calls));
    if(neu===old||!tombs.has(old)) throw new Error('fresh id / tombstone missing');
    if(sara().balance-b0!==1) throw new Error('balance moved by '+(sara().balance-b0)); await closeSheet(); });
  await step('op 2b: new visit after an unresolved request that WAS applied -> reported, not repeated, no false success',async()=>{
    const b0=sara().balance, n0=opLog.length; fault.earn={mode:'after'};
    await serveSara(); await p.click('#go'); await settle(); await closeSheet();
    await serveSara(); await p.click('#go'); await p.waitForSelector('text=previous stamp for this customer was already saved'); await settle();
    if(since(n0,'earn').length!==1) throw new Error('a second earn was sent: '+JSON.stringify(since(n0)));
    if(sara().balance-b0!==1) throw new Error('balance moved by '+(sara().balance-b0));
    await p.click('#go'); await settle();
    const ids=since(n0,'earn').map(x=>x.rid); if(ids.length!==2||ids[0]===ids[1]) throw new Error('new stamp must get a fresh id '+JSON.stringify(ids));
    if(sara().balance-b0!==2) throw new Error('second stamp not applied'); await closeSheet(); });
  await step('op 3: two independent visits, same customer and amount -> different ids',async()=>{
    const n0=opLog.length; await serveSara(); await p.click('#go'); await settle(); await closeSheet();
    await serveSara(); await p.click('#go'); await settle(); await closeSheet();
    const ids=since(n0,'earn').map(x=>x.rid); if(ids.length!==2||ids[0]===ids[1]) throw new Error('ids '+JSON.stringify(ids)); });
  await step('op 4: double submission of the same operation -> one request id',async()=>{
    sara().rewards=2; await p.evaluate(id=>{ const c=S.customers.find(x=>x.id===id); c.rewards=2; },sara().id);
    const n0=opLog.length; fault.earn={delay:500};
    await serveSara(); await p.evaluate(()=>{ const b=document.querySelector('#go'); b.click(); b.click(); }); await p.waitForTimeout(1000);
    fault.redeem={delay:500}; await p.evaluate(()=>{ const b=document.querySelector('#redeem'); b.click(); b.click(); }); await p.waitForTimeout(1000);
    for(const fn of ['earn','redeem']){ const ids=since(n0,fn).map(x=>x.rid); if(!ids.length||new Set(ids).size!==1) throw new Error(fn+' ids '+JSON.stringify(ids)); }
    await closeSheet(); });
  await step('op 5: redemption retry after a lost answer -> same id, one reward used',async()=>{
    sara().rewards=1; await p.evaluate(id=>{ S.customers.find(x=>x.id===id).rewards=1; },sara().id);
    const r0=sara().redeemed, n0=opLog.length; fault.redeem={mode:'after'};
    await serveSara(); await p.click('#redeem'); await p.waitForSelector('text=may or may not have been saved'); await settle();
    await p.click('#redeem'); await settle();
    const ids=since(n0,'redeem').map(x=>x.rid); if(ids.length!==2||ids[0]!==ids[1]) throw new Error('ids '+JSON.stringify(ids));
    if(sara().redeemed-r0!==1) throw new Error('redeemed '+(sara().redeemed-r0)+' times'); await closeSheet(); });
  await step('op 6: page reload with an unresolved operation -> resolved on the server, no silent reuse, no false success',async()=>{
    const b0=sara().balance, n0=opLog.length; fault.earn={mode:'after'};
    await serveSara(); await p.click('#go'); await settle();
    const old=since(n0,'earn')[0].rid;
    await p.reload(); await p.waitForFunction(()=>typeof S!=='undefined'&&S.cloud&&S.customers.length>0);
    if(!(await p.evaluate(o=>opsLoad().some(x=>x.id===o),old))) throw new Error('unresolved operation lost on reload');
    await serveSara(); await p.click('#go'); await p.waitForSelector('text=previous stamp for this customer was already saved'); await settle();
    const after=since(n0); if(after.filter(x=>x.fn==='earn'&&x.rid===old).length!==1) throw new Error('old id reused after reload');
    if(after.filter(x=>x.fn==='earn').length!==1) throw new Error('an extra earn was sent');
    if(sara().balance-b0!==1) throw new Error('balance moved by '+(sara().balance-b0));
    if(await p.evaluate(()=>opsLoad().length)) throw new Error('resolved operation still pending'); await closeSheet(); });
  // ---------- one stamp per scan, cashier feedback, designs never touch balances ----------
  const toastNow=()=>p.evaluate(()=>{ const t=document.querySelector('#toast'); return t&&t.classList.contains('show')?t.textContent:''; });
  await step('stamp sheet: no quantity control; one press = one stamp of 1; success only after the server answers; button stays off',async()=>{
    await serveSara();
    const ctrl=await p.evaluate(()=>({inc:!!document.querySelector('#inc'),dec:!!document.querySelector('#dec'),n:!!document.querySelector('#n'),stepper:!!document.querySelector('.stepper')}));
    if(Object.values(ctrl).some(Boolean)) throw new Error('quantity control still present '+JSON.stringify(ctrl));
    const e0=sara().earned, n0=opLog.length; fault.earn={delay:1200};
    await p.click('#go'); await p.waitForTimeout(400);
    if(/Stamp added successfully/.test(await toastNow())) throw new Error('success shown before the server answered');
    if(!(await p.evaluate(()=>document.querySelector('#go').disabled))) throw new Error('button not locked while the request runs');
    await p.waitForFunction(()=>/Stamp added successfully\./.test(document.querySelector('#toast').textContent)); await settle();
    const calls=since(n0,'earn'); if(calls.length!==1||calls[0].amt!==1) throw new Error('earn calls '+JSON.stringify(calls));
    if(sara().earned-e0!==1) throw new Error('earned moved by '+(sara().earned-e0));
    const wasDisabled=await p.evaluate(()=>{ const b=document.querySelector('#go'); const d=b.disabled; b.onclick&&b.onclick(); return d; });   // even a direct call of the handler
    await settle(); if(!wasDisabled||since(n0,'earn').length!==1) throw new Error('a second stamp could be sent from the same scan');
    await closeSheet(); });
  await step('a refused stamp (duplicate scan) shows the server error, never a success, and awards nothing; the button stays usable',async()=>{
    stampGapMs=10000; await serveSara();   // Sara was stamped a moment ago
    const e0=sara().earned, n0=opLog.length; await p.click('#go'); await p.waitForSelector('text=just stamped'); await settle();
    const msg=await toastNow(); stampGapMs=0;
    if(/Stamp added successfully/.test(msg)) throw new Error('success shown for a refused stamp: '+msg);
    if(sara().earned!==e0) throw new Error('a refused stamp changed the balance');
    if(since(n0,'earn').length!==1) throw new Error('requests: '+JSON.stringify(since(n0)));
    if(await p.evaluate(()=>document.querySelector('#go').disabled)) throw new Error('button stayed disabled after a failure');
    await closeSheet(); });
  await step('an old page that still asks for several stamps gets an error, not extra stamps',async()=>{
    const e0=sara().earned; await serveSara();
    await p.evaluate(()=>{ const c=S.customers.find(x=>x.first==='Sara'); return earn(c,5,crypto.randomUUID()).catch(()=>{}); }); await settle();
    if(sara().earned!==e0) throw new Error('a 5-stamp request was applied'); await closeSheet(); });
  await step('a lost request shows a failure (not success); pressing again applies it exactly once',async()=>{
    const e0=sara().earned; fault.earn={mode:'before'}; await serveSara(); await p.click('#go'); await p.waitForSelector('text=may or may not have been saved'); await settle();
    if(/Stamp added successfully/.test(await toastNow())||sara().earned!==e0) throw new Error('success or change after a lost request');
    await p.click('#go'); await p.waitForFunction(()=>/Stamp added successfully\./.test(document.querySelector('#toast').textContent)); await settle();
    if(sara().earned-e0!==1) throw new Error('earned moved by '+(sara().earned-e0)); await closeSheet(); });
  await step('card design update: balances, history and rewards untouched; no customer or ledger request is made',async()=>{
    const snap=()=>JSON.stringify({c:db.customers.map(x=>[x.id,x.balance,x.earned,x.rewards,x.redeemed,x.last_visit]),e:db.events.length});
    const before=snap(), l0=log.length, n0=opLog.length;
    await p.goto(base+'#/app/designer'); await p.click('[data-seg=tab] [data-v=colors]'); await p.click('[data-pal="2"]');
    await p.click('[data-seg=tab] [data-v=icon]'); await p.click('.emoji-grid button >> nth=3');
    await p.click('[data-seg=tab] [data-v=shape]'); await p.click('[data-shape=progress]'); await p.click('#pub'); await p.waitForTimeout(1500);
    const d=db.card_designs[0]; if(d.shape!=='progress'||!d.published) throw new Error('the design edit did not reach the server (test would be vacuous): '+JSON.stringify(d));
    if(snap()!==before) throw new Error('customers or ledger changed after a design update');
    const touched=log.slice(l0).filter(x=>/\/rest\/v1\/(customers|events|reward_grants)|rpc\/(earn|redeem|reverse_earn|resolve_request)/.test(x)&&!/^GET/.test(x));
    if(touched.length||opLog.length!==n0) throw new Error('design update made customer/ledger requests: '+touched.join(' | '));
    await p.goto(base+'#/app/home'); await p.reload(); await p.waitForSelector('.kpis',{timeout:8000});
    const shown=await p.evaluate(()=>S.customers.map(c=>[c.first,c.balance,c.earned,c.rewards,c.redeemed]));
    const server=db.customers.map(c=>[c.first_name,c.balance,c.earned,c.rewards,c.redeemed]);
    if(JSON.stringify(shown.sort())!==JSON.stringify(server.sort())) throw new Error('dashboard shows other balances than the server: '+JSON.stringify(shown)+' vs '+JSON.stringify(server)); });
  await step('stamp-expiry box: empty or 0 never reaches the server',async()=>{
    await p.goto(base+'#/app/program'); await p.click('[data-seg=exp] [data-v=days]'); await p.fill('#expIn','45'); await p.fill('#expIn',''); await p.fill('#expIn','0'); await p.fill('#expIn','-3');
    const v=await p.evaluate(()=>S.program.stampsExpireDays); if(v!==45) throw new Error('stampsExpireDays became '+v);
    await p.click('[data-seg=exp] [data-v=never]'); });

  await step('campaign (wallet off)',async()=>{ await p.goto(base+'#/app/campaigns'); await p.fill('#ctext','hello'); await p.click('#sendC'); await p.waitForSelector('text=requires Google Wallet to be activated first'); });
  await step('campaign over WhatsApp: one prefilled link per customer',async()=>{ await p.goto(base+'#/app/campaigns'); await p.fill('#ctext','Weekend offer');
    await p.click('#waC'); await p.waitForSelector('#waList a[href^="https://wa.me/964"]');
    const href=await p.getAttribute('#waList a','href'); if(!decodeURIComponent(href).includes('Weekend offer')) throw new Error('text not prefilled: '+href);
    await p.evaluate(()=>{ document.querySelector('#waList a').addEventListener('click',e=>e.preventDefault(),{once:true}); }); await p.click('#waList a'); await p.waitForSelector('#waDone >> text=1 /');
    await p.keyboard.press('Escape'); });
  await step('sync wait',async()=>{ await p.waitForTimeout(1200); });
  const slug=db.businesses[0].slug;

  await step('reload keeps session and progress',async()=>{ await p.goto(base+'#/app/home'); await p.reload(); await p.waitForSelector('.kpis',{timeout:8000}); const st=await p.evaluate(()=>({cloud:S.cloud,onb:S.onboarded,prog:S.program.status,type:S.business.type})); if(!st.cloud||!st.onb||st.prog!=='active') throw new Error('state lost after reload '+JSON.stringify(st)); });
  await step('stale tab cannot overwrite newer data',async()=>{
    const p2=await ctx.newPage(); await p2.goto(base+'#/app/home'); await p2.waitForSelector('.kpis');          // tab 2 loads now
    await p.goto(base+'#/app/program'); await p.fill('#rname','Changed in tab 1'); await p.click('#draft'); await p.waitForTimeout(1200);   // tab 1 changes data afterwards
    const before=db.programs[0].reward_name;
    await p2.evaluate(()=>{ Object.defineProperty(document,'hidden',{value:true,configurable:true}); document.dispatchEvent(new Event('visibilitychange')); });  // stale tab leaves => flush
    await p2.waitForTimeout(1200);
    if(db.programs[0].reward_name!=='Changed in tab 1') throw new Error('stale tab overwrote reward_name: '+db.programs[0].reward_name+' (was '+before+')');
    await p2.evaluate(()=>{ lastLoad=0; Object.defineProperty(document,'hidden',{value:false,configurable:true}); document.dispatchEvent(new Event('visibilitychange')); });   // comes back => refresh
    await p2.waitForTimeout(1200);
    const seen=await p2.evaluate(()=>S.program.rewardName); if(seen!=='Changed in tab 1') throw new Error('stale tab did not refresh: '+seen);
    await p2.close(); });
  await step('Arabic digits + leading zero = same customer',async()=>{ await p.goto(base+'#/app/customers'); await p.click('#addBtn'); await p.fill('[name=first]','Dup'); await p.fill('[name=phone]','٠٧٨٠١١١٢٢٢٢'); await p.click('#save'); await p.waitForSelector('text=already registered'); if(db.customers.filter(c=>c.phone==='7801112222').length!==1) throw new Error('duplicate created'); await p.keyboard.press('Escape'); });

  await step('logo upload (no fetch(data:), shows in settings)',async()=>{ await p.goto(base+'#/app/designer'); await p.click('[data-seg=tab] [data-v=brand]'); const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==','base64'); await p.setInputFiles('#logo',{name:'l.png',mimeType:'image/png',buffer:png}); await p.waitForSelector('#rmLogo',{timeout:5000}); if(!stored) throw new Error('logo not uploaded');
    // the stored logo is a 660x660 PNG (Google Wallet logo size) whose corner is transparent (15% safe margin)
    const at=storedBody?storedBody.indexOf(Buffer.from([0x89,0x50,0x4e,0x47])):-1; if(at<0||!/\.png$/.test(stored)) throw new Error('uploaded logo is not a PNG: '+stored);
    const w=storedBody.readUInt32BE(at+16), h=storedBody.readUInt32BE(at+20); if(w!==660||h!==660) throw new Error(`logo is ${w}x${h}, expected 660x660`);
    const corner=await p.evaluate(async b64=>{ const img=new Image(); img.src='data:image/png;base64,'+b64; await img.decode(); const c=document.createElement('canvas'); c.width=c.height=660; const g=c.getContext('2d'); g.drawImage(img,0,0); return [g.getImageData(20,20,1,1).data[3], g.getImageData(330,330,1,1).data[3]]; }, storedBody.subarray(at).toString('base64'));
    if(corner[0]!==0||corner[1]===0) throw new Error('expected a transparent margin and an opaque centre: '+corner); await p.goto(base+'#/app/more'); await p.waitForSelector('.pass-logo img'); });
  await step('XSS: hostile logo_url / emoji / maps never execute',async()=>{
    const slug0=db.businesses[0].slug;
    db.card_designs[0].logo_url='https://x" onerror="window.__xss=1';
    db.card_designs[0].emoji='<img src=x onerror=window.__xss=2>';
    db.card_designs[0].bg='red;} body{display:none';
    db.branches[0].maps_url='javascript:window.__xss=3';
    const code=db.customers[0].code;
    await p.evaluate(()=>{ delete window.__xss; });
    await p.goto(base+'#/join/'+slug0+'/done?m='+code); await p.waitForSelector('#gw'); await p.waitForTimeout(500);
    const hit=await p.evaluate(()=>({xss:window.__xss, bad:!!document.querySelector('[onerror]'), bodyHidden:getComputedStyle(document.body).display==='none'}));
    if(hit.xss||hit.bad||hit.bodyHidden) throw new Error('XSS surface still open '+JSON.stringify(hit));
    await p.goto(base+'#/app/branches'); await p.waitForTimeout(800);
    const href=await p.evaluate(()=>[...document.querySelectorAll('a[href^=javascript]')].length); if(href) throw new Error('javascript: link rendered');
    db.card_designs[0].logo_url=null; db.card_designs[0].emoji='☕'; db.card_designs[0].bg='#6B3F26'; });
  await step('card fixation: code of another business is rejected',async()=>{
    db.businesses.push({id:uuid(),owner_id:'x',name:'Other',slug:'other-shop',country:'IQ',currency:'IQD',timezone:'Asia/Baghdad'});
    db.programs.push({business_id:db.businesses[1].id,type:'stamps',required:8,reward_type:'free_item',reward_value:'',reward_name:'x',status:'active'}); db.card_designs.push({business_id:db.businesses[1].id,shape:'stamps',bg:'#0F52BA',fg:'#EEF5FB',accent:'#A6C5D7',emoji:'☕',logo_url:null});
    await p.evaluate(()=>localStorage.clear());
    await p.goto(base+'#/join/other-shop/done?m='+db.customers[0].code); await p.waitForSelector('text=does not belong to this shop');
    const stored=await p.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('mahalli:m:other')).length); if(stored) throw new Error('foreign code was stored'); });
  await step('customer export CSV; details sheet has no edit / delete / reset-password buttons',async()=>{ await p.goto(base+'#/app/customers'); await p.waitForSelector('#list .li');
    const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#expBtn')]); const fs=require('fs'); const csv=fs.readFileSync(await dl.path(),'utf8'); if(!/first_name/.test(csv)||!/Sara/.test(csv)) throw new Error('csv content: '+csv.slice(0,120));
    // owner + cloud: before Dec 2026 this sheet also showed #edt, #pw and #del
    await p.click('#list .li >> nth=0'); await p.waitForSelector('.sheet #stamp');
    const ids=await p.$$eval('.sheet .sheet-f .btn',bs=>bs.map(b=>b.id).join(',')); if(ids!=='stamp,send') throw new Error('sheet actions: '+ids);
    await p.keyboard.press('Escape'); });
  await step('plan: pending shop sees WhatsApp trial request, admin activates it',async()=>{
    db.businesses[0].plan_status='pending'; db.businesses[0].plan_until=null;
    await p.goto(base+'#/app/subscription'); await p.waitForSelector('a[href^="https://wa.me/964783759775?"]');
    const href=await p.getAttribute('a[href^="https://wa.me/"]','href'); if(!decodeURIComponent(href).includes(db.businesses[0].slug)) throw new Error('shop code missing in WhatsApp text: '+href);
    await p.goto(base+'#/app/home'); await p.waitForSelector('text=not activated yet');
    await p.goto(base+'#/app/admin'); await p.waitForSelector('[data-act="trial"]');
    p.once('dialog',d=>d.accept('test note')); await p.click('[data-act="trial"]'); await p.waitForSelector('text=Updated');
    if(db.businesses[0].plan_status!=='trial') throw new Error('admin did not activate');
    await p.goto(base+'#/app/home'); await p.waitForSelector('.kpis'); if(await p.locator('text=not activated yet').count()) throw new Error('banner still shown'); });
  await step('team: owner adds a member (invite code shown)',async()=>{
    await p.goto(base+'#/app/team'); await p.click('#add'); await p.fill('#tf [name=name]','Noor'); await p.fill('#tf [name=phone]','7805556666'); await p.click('#save');
    await p.waitForSelector('text=TEAMCODE12345678'); });
  await step('sign out',async()=>{ await p.goto(base+'#/app/more'); await p.click('#out'); await p.click('#yes'); await p.waitForSelector('.hero'); });
  await step('anonymous join page',async()=>{ await p.evaluate(()=>localStorage.clear()); await p.goto(base+'#/join/'+slug+'?new=1'); await p.waitForSelector('#jf'); await shot('join'); await p.fill('[name=first]','Omar'); await p.fill('[name=phone]','7803334444'); await p.fill('[name=password]','secret12'); await p.check('#jf input[type=checkbox]'); await p.click('#jf button[type=submit]'); await p.waitForSelector('#gw'); await shot('card'); });
  await step('wallet button (not configured)',async()=>{ await p.click('#gw'); await p.waitForSelector('text=not live yet'); });
  await step('login existing',async()=>{ await p.goto(base+'#/join/'+slug+'?new=1'); await p.click('[data-seg=jmode] >> text=I have a card'); await p.fill('[name=phone]','7803334444'); await p.fill('[name=password]','secret12'); await p.click('#jf button[type=submit]'); await p.waitForSelector('#gw'); });
  await step('team: cashier joins with own account, limited access',async()=>{
    const nBiz=db.businesses.length; await p.goto(base+'?fresh='+Date.now()+'#/auth');
    await p.click('[data-seg=authMode] [data-v=team]'); await p.fill('#a_name','Noor'); await p.fill('#a_email','noor@test.co'); await p.fill('#a_pw','password1'); await p.fill('#a_code','teamcode12345678'); await p.check('input[type=checkbox]'); await p.click('button[type=submit]');
    await p.waitForSelector('#list'); if(db.businesses.length!==nBiz) throw new Error('team signup created a business');
    if(!db.team_members[0].user_id) throw new Error('invite not claimed');
    if(await p.locator('#tabbar a[href="#/app/campaigns"]').count()) throw new Error('cashier sees campaigns tab');
    if(await p.locator('#expBtn').count()) throw new Error('cashier sees export');
    await p.goto(base+'#/app/program'); await p.waitForSelector('#list'); });
  await step('cashier signs out',async()=>{ await p.evaluate(()=>localStorage.clear()); authUser=null; });
  await step('password recovery: counter reset for customer, email link for merchant',async()=>{
    await p.evaluate(()=>localStorage.clear()); authUser=null; await p.goto(base+'?fresh='+Date.now()+'#/auth');
    await p.click('[data-seg=authMode] [data-v=in]'); await p.click('#forgot'); await p.fill('#ff [name=email]','h@test.co'); await p.click('#ff button[type=submit]'); await p.waitForTimeout(600);
    if(!log.some(x=>x.includes('/auth/v1/recover'))) throw new Error('recover not requested'); });
  }catch(e){}
  const bz=db.businesses[0]||{}, pr=db.programs[0]||{}, br=db.branches[0]||{};
  console.log('--- fake-DB state ---');
  console.log('business:',bz.name,'| slug:',bz.slug,'| onboarded:',bz.onboarded);
  console.log('program status:',pr.status,'| reward_name:',pr.reward_name);
  console.log('branch:',br.name,'lat/lng',br.lat,br.lng,'nearby',br.nearby);
  console.log('customers:',db.customers.map(c=>c.first_name+' bal='+c.balance+' src='+c.source).join(', '));
  console.log('campaigns recorded (should be 0, wallet off):',db.campaigns.length);
  console.log('JS errors:',JSON.stringify(errs)); if(errs.length) process.exitCode=1;
  await b.close(); srv.close();
})();
