// Request handling for the wallet-stamps function (separate from index.ts so tests can call it without a server).
import { parseParams } from './params.ts';
import { renderStamps } from './render.ts';
import { encodePng } from './png.ts';

const cache = new Map<string, Uint8Array>();   // per instance; small (a handful of designs per shop)
const CACHE_MAX = 64;

export function handle(req: Request): Response {
  if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('method', { status: 405, headers: { Allow: 'GET, HEAD' } });
  const url = new URL(req.url);
  const p = parseParams(url.search.slice(1));   // raw text: encoded or reordered variants are refused
  if (!p) return new Response('bad_request', { status: 400, headers: { 'Cache-Control': 'no-store' } });
  const key = url.search;
  let png = cache.get(key);
  if (!png) {
    png = encodePng(renderStamps(p), false);
    if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
    cache.set(key, png);
  }
  return new Response(req.method === 'HEAD' ? null : png, {
    headers: {
      'Content-Type': 'image/png',
      'Content-Length': String(png.length),
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
