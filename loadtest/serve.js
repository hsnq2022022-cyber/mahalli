/* Local static server used as the system under test for the public-site load test.
   It imitates what GitHub Pages does for a static site: pre-compressed text assets (gzip), ETag, Cache-Control: max-age=600.
   It is NOT GitHub's CDN: results describe this machine, not github.io.
   Usage: node loadtest/serve.js [port=8080] [root=site]                                                              */
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');

const port = Number(process.argv[2] || 8080);
const root = path.resolve(process.argv[3] || path.join(__dirname, '..', 'site'));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const files = new Map();

(function load(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (!['tests', 'tools', 'node_modules'].includes(e.name)) load(p); continue; }
    const ext = path.extname(p), body = fs.readFileSync(p), rel = '/' + path.relative(root, p).replace(/\\/g, '/');
    const text = /\.(html|js|css|json|webmanifest|svg)$/.test(ext);
    files.set(rel, { type: TYPES[ext] || 'application/octet-stream', body, gz: text ? zlib.gzipSync(body, { level: 9 }) : null, etag: '"' + crypto.createHash('sha1').update(body).digest('hex').slice(0, 16) + '"' });
  }
})(root);
files.set('/', files.get('/index.html'));

http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  const f = files.get(url);
  if (!f) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('not found'); }
  const h = { 'content-type': f.type, etag: f.etag, 'cache-control': 'max-age=600', vary: 'accept-encoding' };
  if (req.headers['if-none-match'] === f.etag) { res.writeHead(304, h); return res.end(); }
  if (f.gz && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) { res.writeHead(200, { ...h, 'content-encoding': 'gzip', 'content-length': f.gz.length }); return res.end(f.gz); }
  res.writeHead(200, { ...h, 'content-length': f.body.length }); res.end(f.body);
}).listen(port, '127.0.0.1', () => console.log(`serving ${files.size} files from ${root} on http://127.0.0.1:${port}`));
