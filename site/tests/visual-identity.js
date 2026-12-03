/* Visual identity checks: self-hosted font, no third-party font requests, text-colour contrast of the design tokens, bilingual
   manifest / link-preview text. Run: node site/tests/visual-identity.js   (needs playwright + Chromium) */
const {chromium}=require('playwright'); const path=require('path'); const http=require('http'); const fs=require('fs');
const root=path.resolve(__dirname,'..'); let pass=0, fail=0;
const check=(name,ok,extra)=>{ if(ok){ pass++; console.log('ok   ',name); } else { fail++; process.exitCode=1; console.log('FAIL ',name,extra!==undefined?'- '+extra:''); } };
const lum=h=>{ const c=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=.03928?v/12.92:((v+.055)/1.055)**2.4); return .2126*c[0]+.7152*c[1]+.0722*c[2]; };
const contrast=(a,b)=>{ const [x,y]=[lum(a),lum(b)].sort((p,q)=>q-p); return (x+.05)/(y+.05); };

// ---- static checks ----
const css=fs.readFileSync(path.join(root,'styles.css'),'utf8');
const tok=n=>{ const m=css.match(new RegExp('--'+n+':\\s*(#[0-9a-fA-F]{6})')); return m&&m[1]; };
for(const t of ['ice','ice-hi','powder','ok','warn','bad']) check(`text token --${t} reaches 4.5:1 on the main blue (${tok(t)})`, contrast(tok(t),tok('sapphire'))>=4.5, contrast(tok(t),tok('sapphire')).toFixed(2));
for(const t of ['powder','ok','warn','bad']) for(const bg of ['sapphire-2','sapphire-3','ink']) check(`--${t} on --${bg} stays ≥ 4.5:1`, contrast(tok(t),tok(bg))>=4.5);
for(const f of ['index.html','privacy.html','terms.html','support.html','tools/build-legal.js']){ const s=fs.readFileSync(path.join(root,f),'utf8');
  check(`${f}: no Google Fonts host (link or CSP)`, !/fonts\.(googleapis|gstatic)\.com/.test(s)); }
const faces=[...css.matchAll(/@font-face\{[^}]*url\(([^)]+)\)/g)].map(m=>m[1]);
check('8 @font-face rules (Arabic + Latin × 4 weights)', faces.length===8, String(faces.length));
check('every font file exists next to the site and the OFL licence is shipped', faces.every(f=>fs.existsSync(path.join(root,f)))&&fs.existsSync(path.join(root,'fonts/OFL-IBM-Plex-Sans-Arabic.txt')));
const man=JSON.parse(fs.readFileSync(path.join(root,'manifest.webmanifest'),'utf8'));
check('manifest name, short name and description carry both languages', [man.name,man.short_name,man.description].every(v=>/[؀-ۿ]/.test(v)&&/[A-Za-z]/.test(v)), JSON.stringify([man.name,man.short_name,man.description]));
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const og=n=>(html.match(new RegExp('property="'+n+'" content="([^"]*)"'))||[])[1]||'';
check('link preview title and description are bilingual', [og('og:title'),og('og:description')].every(v=>/[؀-ۿ]/.test(v)&&/[A-Za-z]{4}/.test(v)));
check('link preview declares Arabic with English as the alternate locale', og('og:locale')==='ar_IQ'&&og('og:locale:alternate')==='en_US');

// ---- browser checks ----
(async()=>{
  const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.json':'application/json','.webmanifest':'application/manifest+json','.woff2':'font/woff2'};
  const srv=http.createServer((rq,rs)=>{ const f=path.join(root,decodeURIComponent(new URL(rq.url,'http://x').pathname)); if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){ rs.writeHead(404); return rs.end(); }
    rs.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'}); fs.createReadStream(f).pipe(rs); });
  await new Promise(r=>srv.listen(0,'127.0.0.1',r)); const base=`http://127.0.0.1:${srv.address().port}`;
  const br=await chromium.launch(); const ctx=await br.newContext({viewport:{width:390,height:844}}); const p=await ctx.newPage();
  const external=[], fonts=[]; p.on('request',r=>{ const u=new URL(r.url()); if(!/^(127\.0\.0\.1|localhost)$/.test(u.hostname)&&!r.url().startsWith('data:')&&!r.url().startsWith('blob:')) external.push(r.url()); if(/\.woff2$/.test(u.pathname)) fonts.push(u.pathname); });
  const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{ if(m.type()==='error'&&!/Failed to load resource|ERR_/.test(m.text())) errs.push(m.text()); });
  for(const lang of ['ar','en']){
    external.length=0; fonts.length=0;
    await p.addInitScript(l=>localStorage.setItem('mahalli:lang',l),lang); await p.goto(base+'/index.html'); await p.waitForSelector('.hero, .view'); await p.evaluate(()=>document.fonts.ready); await p.waitForTimeout(400);
    const info=await p.evaluate(async()=>{ const loaded=[...document.fonts].filter(f=>f.status==='loaded').map(f=>f.weight+':'+f.unicodeRange.slice(0,8));
      return {fam:getComputedStyle(document.body).fontFamily.split(',')[0], loaded, ar:document.fonts.check('600 16px "IBM Plex Sans Arabic"','محلي'), lat:document.fonts.check('600 16px "IBM Plex Sans Arabic"','MAHLI')}; });
    check(`[${lang}] page font is IBM Plex Sans Arabic and Arabic + Latin faces are loaded from our own origin (Arabic face needed on the Arabic page)`, /IBM Plex Sans Arabic/.test(info.fam)&&(lang==='en'||(fonts.some(f=>/-arabic-arabic-/.test(f))&&info.ar))&&fonts.some(f=>/-arabic-latin-/.test(f))&&info.lat, JSON.stringify({fam:info.fam,fonts,ar:info.ar,lat:info.lat}));
    check(`[${lang}] no request leaves the site (no Google Fonts, no other host)`, external.length===0, external.join(' '));
    for(const [pg,sel] of [['privacy.html','.legal'],['terms.html','.legal']]){ external.length=0; await p.goto(base+'/'+pg); await p.waitForSelector(sel); await p.waitForTimeout(300);
      check(`[${lang}] ${pg}: styled, font self-hosted, no external request`, external.length===0&&/IBM Plex Sans Arabic/.test(await p.evaluate(()=>getComputedStyle(document.body).fontFamily)), external.join(' ')); }
  }
  check('no uncaught page errors or CSP violations', errs.length===0, errs.join(' | '));
  console.log(`\nchecks passed: ${pass}, failed: ${fail}`); await br.close(); srv.close();
})().catch(e=>{ console.error('TEST ERROR',e); process.exit(2); });
