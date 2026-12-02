/* Generates privacy.html and terms.html (both languages in one file) from the texts the app itself renders.
   Run after changing the privacy/terms messages:   node site/tools/build-legal.js                        */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const ROOT = path.resolve(__dirname, '..');
const INDEX = 'file://' + path.join(ROOT, 'index.html');
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob: https://kaenadpxynaovsibnjfg.supabase.co; connect-src 'self' https://kaenadpxynaovsibnjfg.supabase.co https://api.country.is https://get.geojs.io; object-src 'none'; base-uri 'self'; form-action 'self'; frame-src 'none'";

const shell = (key, blocks) => `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="referrer" content="strict-origin-when-cross-origin">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#0F52BA">
<title>MAHALLI</title>
<link rel="icon" href="icon-512.png">
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="styles.css">
</head>
<body class="legal-page" data-page="${key}">
<main class="legal">
  <div class="legal-head">
    <a class="brand" href="index.html"><div class="mark" data-t="brandHTML.1">م</div><div><b data-t="brandHTML.2">محلي</b></div></a>
    <span id="langslot"></span>
  </div>
${blocks}
  <nav class="legal-nav"><a href="privacy.html" data-t="r_landing.40">Privacy policy</a><a href="terms.html" data-t="r_landing.41">Terms</a><a href="index.html" data-t="unavailableView.1">Home</a></nav>
</main>
<script src="security.js"></script>
<script src="config.js"></script>
<script src="i18n-ar.js"></script>
<script src="i18n-en.js"></script>
<script src="lang.js"></script>
<script src="legal.js"></script>
</body>
</html>
`;

(async () => {
  const browser = await chromium.launch();
  for (const [file, route] of [['privacy.html', 'privacy'], ['terms.html', 'terms']]) {
    const blocks = [];
    for (const lang of ['ar', 'en']) {
      const ctx = await browser.newContext({ locale: lang === 'ar' ? 'ar-IQ' : 'en-US' });
      await ctx.addInitScript(l => localStorage.setItem('mahalli:lang', l), lang);
      const page = await ctx.newPage();
      await page.goto(INDEX + '#/' + route); await page.waitForSelector('article.prose');
      let html = await page.evaluate(() => document.querySelector('.topbar h1').textContent.trim() + '\u0000' + document.querySelector('article.prose').innerHTML);
      const [title, body] = html.split('\u0000');
      const clean = body.replace(/<a class="link ltr" href="mailto:[^"]*">[^<]*<\/a>/g, '<a class="link ltr" data-mail href="#"></a>')
        .replace(/<p class="small muted">[^<]*<\/p>/, '');
      blocks.push(`  <article class="prose" lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}">\n    <h1 class="h-xl">${title}</h1>\n    ${clean.trim()}\n  </article>`);
      await ctx.close();
    }
    fs.writeFileSync(path.join(ROOT, file), shell(route, blocks.join('\n')));
    console.log('wrote', file);
  }
  await browser.close();
})();
