/* Merchant onboarding & business type (cloud code path) against an IN-MEMORY FAKE of Supabase (client logic only; it does not
   prove the real backend). Covers: sign-up validation, business type persistence and ownership, back/forward state, resuming an
   interrupted onboarding, legacy merchants, no duplicate businesses, staff and finished merchants cannot re-enter onboarding.
   Run: node site/tests/onboarding.js   (served over a local http server; needs playwright + Chromium) */
const {chromium}=require('playwright'); const crypto=require('crypto'); const path=require('path'); const http=require('http'); const fs=require('fs');
const uuid=()=>crypto.randomUUID();
const db={businesses:[],programs:[],card_designs:[],branches:[],team_members:[],segments:[],campaigns:[],customers:[],events:[]};
let authUser=null; const reqs=[];
const CORS={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*','access-control-expose-headers':'*'};
const J=(o,s=200)=>({status:s,headers:{...CORS,'content-type':'application/json'},body:JSON.stringify(o)});
const session=u=>({access_token:'h.'+Buffer.from(JSON.stringify({sub:u.id,exp:9999999999,role:'authenticated'})).toString('base64url')+'.s',token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,refresh_token:'r',user:u});
const filt=(rows,sp)=>{ for(const [k,v] of sp){ if(['select','order','limit','offset','on_conflict','columns'].includes(k)) continue;
  if(v.startsWith('eq.')) rows=rows.filter(r=>String(r[k])===v.slice(3));
  else if(v.startsWith('in.(')){ const s=new Set(v.slice(4,-1).split(',')); rows=rows.filter(r=>s.has(String(r[k]))); } } return rows; };
const newProgram=id=>({business_id:id,type:'stamps',required:8,reward_type:'free_item',reward_value:'',reward_name:'',points_per_unit:1,stamps_expire:'never',stamps_expire_days:180,reward_validity:'limited',reward_days:30,status:'draft'});
const newDesign=id=>({business_id:id,shape:'stamps',bg:'#0F52BA',fg:'#EEF5FB',accent:'#A6C5D7',emoji:'☕',logo_url:null,published:false});
const seedBusiness=(owner,o={})=>{ const id=uuid(); const b={id,owner_id:owner,name:'Seed',slug:'seed-'+id.slice(0,4),type:null,country:'IQ',currency:'IQD',timezone:'Asia/Baghdad',default_lang:'ar',langs:['ar','en'],onboarded:false,plan_status:'active',...o};
  db.businesses.push(b); db.programs.push(newProgram(id)); db.card_designs.push(newDesign(id)); return b; };
let pass=0, fail=0;
const check=(name,ok,extra)=>{ if(ok){ pass++; console.log('ok   ',name); } else { fail++; process.exitCode=1; console.log('FAIL ',name,extra!==undefined?'- '+extra:''); } };

(async()=>{
  const br=await chromium.launch(); const root=path.resolve(__dirname,'..');
  const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.json':'application/json','.webmanifest':'application/manifest+json','.ico':'image/x-icon','.woff2':'font/woff2'};
  const srv=http.createServer((rq,rs)=>{ const f=path.join(root,decodeURIComponent(new URL(rq.url,'http://x').pathname)); if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){ rs.writeHead(404); return rs.end(); }
    rs.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'}); fs.createReadStream(f).pipe(rs); });
  await new Promise(r=>srv.listen(0,'127.0.0.1',r)); const base=`http://127.0.0.1:${srv.address().port}/index.html`;

  const newCtx=async()=>{
    const ctx=await br.newContext({locale:'en-US',viewport:{width:390,height:844}}); await ctx.addInitScript(()=>localStorage.setItem('mahalli:lang','en'));
    await ctx.routeWebSocket(/\/realtime\/v1\/websocket/,ws=>{ ws.onMessage(msg=>{ let m; try{ m=JSON.parse(String(msg)); }catch(e){ return; } if(!Array.isArray(m)) return;
      const [jr,ref,topic,event,payload]=m;
      if(event==='phx_join'){ const pc=((payload&&payload.config&&payload.config.postgres_changes)||[]).map((c,i)=>({...c,id:7000+i})); ws.send(JSON.stringify([jr,ref,topic,'phx_reply',{status:'ok',response:{postgres_changes:pc}}])); }
      else if(event==='heartbeat') ws.send(JSON.stringify([null,ref,'phoenix','phx_reply',{status:'ok',response:{}}])); else if(ref) ws.send(JSON.stringify([jr,ref,topic,'phx_reply',{status:'ok',response:{}}])); }); });
    await ctx.route(/supabase\.co/,async route=>{
      const req=route.request(), u=new URL(req.url()), m=req.method(); if(m==='OPTIONS') return route.fulfill({status:204,headers:CORS});
      const p=u.pathname; let body={}; try{ body=JSON.parse(req.postData()||'{}'); }catch(e){} reqs.push({m,p,body});
      if(p==='/auth/v1/signup'){ authUser={id:uuid(),aud:'authenticated',role:'authenticated',email:body.email,user_metadata:body.data||{},identities:[{id:'x'}],created_at:new Date().toISOString(),app_metadata:{}}; return route.fulfill(J(session(authUser))); }
      if(p==='/auth/v1/token') return authUser?route.fulfill(J(session(authUser))):route.fulfill(J({error:'invalid_grant',error_description:'Invalid login credentials'},400));
      if(p==='/auth/v1/user') return route.fulfill(J(authUser)); if(p==='/auth/v1/logout'){ authUser=null; return route.fulfill({status:204,headers:CORS}); }
      if(p.endsWith('/rpc/claim_team_invite')){ const r=db.team_members.find(x=>x.invite_code&&x.invite_code===String(body.p_code).toUpperCase()&&!x.user_id); if(!r||!authUser) return route.fulfill(J({message:'invalid_invite',code:'P0001'},400)); r.user_id=authUser.id; r.invite_code=null; return route.fulfill(J(r.business_id)); }
      if(p.startsWith('/rest/v1/rpc/')) return route.fulfill(J(p.endsWith('is_platform_admin')?false:null));
      if(p.startsWith('/functions/v1/')) return route.fulfill(J({error:'wallet_not_configured'},503));
      if(p.startsWith('/rest/v1/')){ const t=p.split('/').pop(); const single=(req.headers()['accept']||'').includes('pgrst.object'); const pref=req.headers()['prefer']||'';
        // like RLS: an owner sees the businesses they own, a team member the one they belong to
        const visible=rows=>{ if(!authUser) return []; const mine=new Set(db.businesses.filter(b=>b.owner_id===authUser.id).map(b=>b.id)); db.team_members.filter(x=>x.user_id===authUser.id).forEach(x=>mine.add(x.business_id));
          return t==='businesses'?rows.filter(r=>mine.has(r.id)):t==='team_members'?rows.filter(r=>mine.has(r.business_id)&&(r.user_id===authUser.id||db.businesses.some(b=>b.id===r.business_id&&b.owner_id===authUser.id))):rows.filter(r=>mine.has(r.business_id)); };
        if(m==='GET'){ let rows=filt(visible(db[t]),u.searchParams); if(u.searchParams.get('limit')==='1') rows=rows.slice(0,1); return route.fulfill(J(single?(rows[0]||null):rows),single&&!rows[0]?200:200); }
        if(m==='POST'){ const arr=Array.isArray(body)?body:[body]; let ret=[];
          for(const r of arr){ if(pref.includes('merge-duplicates')){ const i=db[t].findIndex(x=>x.id===r.id); if(i>=0) Object.assign(db[t][i],r); else db[t].push({...r}); }
            else { const row={id:uuid(),onboarded:false,type:null,plan_status:'pending',...r}; if(t==='businesses'){ if(db.businesses.some(b=>b.slug===row.slug)) return route.fulfill(J({code:'23505',message:'duplicate key'},409));
                row.default_lang='ar'; row.langs=['ar','en']; db.programs.push(newProgram(row.id)); db.card_designs.push(newDesign(row.id)); } db[t].push(row); ret.push(row); } }
          return pref.includes('return=representation')?route.fulfill(J(single?ret[0]:ret,201)):route.fulfill({status:201,headers:CORS}); }
        if(m==='PATCH'){ const hit=filt(visible(db[t]),u.searchParams); for(const r of hit) Object.assign(r,body); return pref.includes('return=representation')?route.fulfill(J(hit)):route.fulfill({status:204,headers:CORS}); }
        if(m==='DELETE') return route.fulfill({status:204,headers:CORS}); }
      return route.fulfill(J({}));
    });
    const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.errs=errs; return {ctx,p};
  };
  const reset=()=>{ for(const k of Object.keys(db)) db[k]=[]; authUser=null; reqs.length=0; };
  const signUp=async(p,{name='Hussein',biz='Milano Coffee',email='h@test.co'}={})=>{ await p.goto(base+'#/auth'); await p.fill('#a_name',name); await p.fill('#a_biz',biz); await p.fill('#a_email',email); await p.fill('#a_pw','password1'); await p.check('input[type=checkbox]'); await p.click('button[type=submit]'); };
  const signIn=async(p,email='h@test.co')=>{ await p.goto(base+'#/auth'); await p.click('[data-seg=authMode] [data-v=in]'); await p.fill('#a_email',email); await p.fill('#a_pw','password1'); await p.click('button[type=submit]'); };
  const hash=p=>p.evaluate(()=>location.hash); const settle=p=>p.waitForTimeout(900);

  // ---------- 1. sign-up validation ----------
  for(const [label,opts] of [['shop name',{biz:'   '}],['owner name',{name:'   '}]]){
    reset(); const {ctx,p}=await newCtx(); await signUp(p,opts); await p.waitForTimeout(700);
    check(`sign-up with a blank (spaces) ${label} is not submitted and creates no business`, !reqs.some(r=>r.p==='/auth/v1/signup')&&db.businesses.length===0, `signup requests=${reqs.filter(r=>r.p==='/auth/v1/signup').length}, businesses=${db.businesses.length}, name="${(db.businesses[0]||{}).name}"`);
    await ctx.close(); }
  { reset(); const {ctx,p}=await newCtx(); await signUp(p,{biz:'  Milano Coffee  ',name:'  Hussein '}); await p.waitForSelector('.type-grid');
    check('a valid sign-up goes to onboarding step 1 and creates exactly one business', db.businesses.length===1&&(await hash(p))==='#/onboard/1', `businesses=${db.businesses.length} hash=${await hash(p)}`);
    check('the shop name is stored trimmed and owned by the new user', db.businesses[0].name==='Milano Coffee'&&db.businesses[0].owner_id===authUser.id, db.businesses[0].name);
    check('the business type is empty and Next is disabled until one is chosen', db.businesses[0].type===null&&(await p.locator('#next').isDisabled()), String(db.businesses[0].type));
    await ctx.close(); }

  // ---------- 2. type persistence, back/forward ----------
  { reset(); const {ctx,p}=await newCtx(); await signUp(p); await p.waitForSelector('.type-grid');
    await p.click('.type-tile[data-t=barber]'); await settle(p);
    const b=db.businesses[0];
    check('the chosen business type is saved on the merchant\'s own business', b.type==='barber'&&b.owner_id===authUser.id&&db.businesses.length===1, `type=${b.type}`);
    check('choosing a type sets only the card icon default (design), not the program', db.card_designs[0].emoji==='✂️'&&db.programs[0].status==='draft'&&db.programs[0].type==='stamps');
    await p.click('.type-tile[data-t=gym]'); await settle(p);
    check('changing the choice replaces the type (one value, one business)', b.type==='gym'&&db.businesses.length===1, b.type);
    await p.click('#next'); await p.waitForSelector('.choice'); await p.click('.choice[data-t=points]'); await settle(p);
    await p.click('#next'); await p.waitForSelector('.palettes'); await p.click('.palettes button >> nth=2'); await settle(p);
    const bg=db.card_designs[0].bg;
    await p.click('a.icon-btn[href="#/onboard/2"]'); await p.waitForSelector('.choice');
    check('back from step 3 keeps the program type chosen in step 2', await p.locator('.choice[data-t=points].on').count()===1);
    await p.click('a.icon-btn[href="#/onboard/1"]'); await p.waitForSelector('.type-grid');
    check('back from step 2 keeps the business type chosen in step 1', await p.locator('.type-tile[data-t=gym].on').count()===1&&!(await p.locator('#next').isDisabled()));
    await p.click('#next'); await p.waitForSelector('.choice'); check('forward again still shows points selected', await p.locator('.choice[data-t=points].on').count()===1);
    await p.click('#next'); await p.waitForSelector('.palettes'); check('forward again keeps the card colour chosen in step 3', (await p.locator('.palettes button.on').count())===1&&db.card_designs[0].bg===bg);
    await p.click('a.icon-btn[href="#/onboard/2"]'); await p.waitForSelector('.choice'); await p.click('a.icon-btn[href="#/onboard/1"]'); await p.waitForSelector('.type-grid');
    await p.click('a.icon-btn[href="#/auth"]'); await p.waitForTimeout(700);
    check('the back arrow on step 1 stays inside onboarding with the type kept', (await hash(p))==='#/onboard/1'&&await p.locator('.type-tile[data-t=gym].on').count()===1, await hash(p));
    check('the language switch keeps the selection', await (async()=>{ await p.evaluate(()=>window.onLangChange&&window.onLangChange()); return await p.locator('.type-tile[data-t=gym].on').count()===1; })());
    await ctx.close(); }

  // ---------- 3. interrupted onboarding is resumed, not skipped ----------
  { reset(); const {ctx,p}=await newCtx(); await signUp(p); await p.waitForSelector('.type-grid'); await p.click('.type-tile[data-t=barber]'); await settle(p);
    await p.goto(base+'#/app/home'); await p.reload(); await p.waitForTimeout(1500);
    check('reloading after step 1 (type chosen, nothing else) returns to onboarding, not the dashboard', (await hash(p))==='#/onboard/1'&&db.businesses[0].onboarded===false, `hash=${await hash(p)} onboarded=${db.businesses[0].onboarded}`);
    check('...and the saved type is still selected there', await p.locator('.type-tile[data-t=barber].on').count()===1);
    await p.click('#next'); await p.waitForSelector('.choice'); await p.click('.choice[data-t=points]'); await settle(p);
    await p.evaluate(()=>localStorage.removeItem('x')); await p.goto(base+'?again=1#/auth'); await p.waitForTimeout(800);
    // new visit = new page load: sign out of the page state, sign in again as the same merchant
    await p.evaluate(()=>{ Object.keys(localStorage).filter(k=>k.startsWith('sb-')).forEach(k=>localStorage.removeItem(k)); }); await p.goto(base+'?again=2#/auth'); await signIn(p); await p.waitForTimeout(1500);
    check('signing in again after step 2 resumes onboarding with the choices kept', (await hash(p))==='#/onboard/1'&&db.businesses.length===1&&db.programs[0].type==='points'&&db.businesses[0].type==='barber', `hash=${await hash(p)} n=${db.businesses.length} prog=${db.programs[0].type}`);
    await p.click('#next'); await p.waitForSelector('.choice'); await p.click('#next'); await p.waitForSelector('.palettes'); await p.click('#done'); await p.waitForSelector('.kpis'); await settle(p);
    check('finishing sets onboarded=true once, keeps type and program, one business', db.businesses.length===1&&db.businesses[0].onboarded===true&&db.businesses[0].type==='barber'&&db.programs[0].type==='points');
    await p.reload(); await p.waitForSelector('.kpis'); await settle(p); check('after finishing, reload opens the dashboard and creates no second business', db.businesses.length===1&&(await hash(p))==='#/app/home', `n=${db.businesses.length}`);
    // a finished merchant must not be able to re-run steps that rewrite the live program
    db.programs[0].type='points'; db.programs[0].required=100; db.programs[0].status='active'; await p.reload(); await p.waitForSelector('.kpis');
    await p.goto(base+'#/onboard/2'); await p.waitForTimeout(800); if(await p.locator('.choice[data-t=stamps]').count()) await p.click('.choice[data-t=stamps]'); await settle(p);
    check('a finished merchant opening #/onboard/2 cannot overwrite the live program', db.programs[0].type==='points'&&db.programs[0].required===100&&(await hash(p))==='#/app/home', `type=${db.programs[0].type} req=${db.programs[0].required} hash=${await hash(p)}`);
    await p.goto(base+'#/onboard/1'); await p.waitForTimeout(600);
    check('a finished merchant opening #/onboard/1 is sent to the dashboard', (await hash(p))==='#/app/home', await hash(p));
    check('no uncaught page errors', p.errs.length===0, p.errs.join('|'));
    await ctx.close(); }

  // ---------- 4. legacy merchants stay compatible ----------
  { reset(); const {ctx,p}=await newCtx(); const O=uuid(); authUser={id:O,aud:'authenticated',role:'authenticated',email:'old@test.co',user_metadata:{},identities:[{id:'x'}],created_at:new Date().toISOString(),app_metadata:{}};
    const old=seedBusiness(O,{type:'cafe',onboarded:false,name:'Old shop'}); db.programs[0].status='active';
    await signIn(p,'old@test.co'); await p.waitForSelector('.kpis'); await settle(p);
    check('a legacy merchant with an active program (onboarded flag never written) opens the dashboard', (await hash(p))==='#/app/home'&&db.businesses.length===1);
    check('...and the flag is repaired on the server', old.onboarded===true, String(old.onboarded)); await ctx.close(); }
  { reset(); const {ctx,p}=await newCtx(); const O=uuid(); authUser={id:O,aud:'authenticated',role:'authenticated',email:'old@test.co',user_metadata:{},identities:[{id:'x'}],created_at:new Date().toISOString(),app_metadata:{}};
    const b=seedBusiness(O,{type:'cafe',onboarded:false}); db.branches.push({id:uuid(),business_id:b.id,name:'Main',msg:'',address:'',maps_url:'',phone:'',phone_cc:'IQ',active:true,nearby:false,created_at:new Date().toISOString()});
    await signIn(p,'old@test.co'); await p.waitForSelector('.kpis'); check('a merchant that already has a branch is never sent back to onboarding', (await hash(p))==='#/app/home'); await ctx.close(); }
  { reset(); const {ctx,p}=await newCtx(); const O=uuid(); authUser={id:O,aud:'authenticated',role:'authenticated',email:'old@test.co',user_metadata:{},identities:[{id:'x'}],created_at:new Date().toISOString(),app_metadata:{}};
    const b=seedBusiness(O,{type:null,onboarded:true}); await signIn(p,'old@test.co'); await p.waitForSelector('.kpis'); check('onboarded=true without a type (older sign-up) opens the dashboard', (await hash(p))==='#/app/home'&&b.type===null); await ctx.close(); }
  { reset(); const {ctx,p}=await newCtx(); const O=uuid(); authUser={id:O,aud:'authenticated',role:'authenticated',email:'old@test.co',user_metadata:{},identities:[{id:'x'}],created_at:new Date().toISOString(),app_metadata:{}};
    await signIn(p,'old@test.co'); await p.waitForSelector('.type-grid'); await settle(p);
    check('an account without any business gets exactly one created (from its sign-up data) and starts onboarding', db.businesses.length===1&&db.businesses[0].owner_id===O&&(await hash(p))==='#/onboard/1', `n=${db.businesses.length}`);
    await p.reload(); await p.waitForSelector('.type-grid'); await p.reload(); await p.waitForSelector('.type-grid'); check('reloading twice does not create a second business', db.businesses.length===1, String(db.businesses.length)); await ctx.close(); }

  // ---------- 5. team members never enter or change onboarding ----------
  { reset(); const {ctx,p}=await newCtx(); const O=uuid(); const b=seedBusiness(O,{type:'cafe',onboarded:true,name:'Owner shop'});
    db.team_members.push({id:uuid(),business_id:b.id,user_id:null,name:'Noor',phone:'',phone_cc:'IQ',role:'cashier',branch_id:null,active:true,invite_code:'TEAMCODE12345678'});
    await p.goto(base+'#/auth'); await p.click('[data-seg=authMode] [data-v=team]'); await p.fill('#a_name','Noor'); await p.fill('#a_email','noor@test.co'); await p.fill('#a_pw','password1'); await p.fill('#a_code','teamcode12345678'); await p.check('input[type=checkbox]'); await p.click('button[type=submit]');
    await p.waitForSelector('#list'); const before=JSON.stringify(db.businesses[0]);
    await p.goto(base+'#/onboard/1'); await p.waitForTimeout(700); if(await p.locator('.type-tile[data-t=spa]').count()) await p.click('.type-tile[data-t=spa]'); await settle(p);
    check('a cashier opening #/onboard/1 is sent to the customers screen and cannot change the shop type', (await hash(p))==='#/app/customers'&&JSON.stringify(db.businesses[0])===before&&db.businesses.length===1, `hash=${await hash(p)} type=${db.businesses[0].type}`);
    await ctx.close(); }

  console.log(`\nchecks passed: ${pass}, failed: ${fail}`); await br.close(); srv.close();
})().catch(e=>{ console.error('TEST ERROR',e); process.exit(2); });
