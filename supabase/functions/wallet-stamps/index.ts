// Public stamp-grid image for Google Wallet passes (the pass's heroImage). Google fetches it without credentials, so
// this function must be deployed with verify_jwt = false. It reads no database and no secret: the picture depends only
// on the URL, which carries the card design and the stamp count, never anything about the customer.
//   GET /functions/v1/wallet-stamps?v=1&i=2615&r=8&n=3&bg=0F52BA&fg=EEF5FB&ac=A6C5D7   -> image/png (1032x336)
// Anything else -> 400/405 without a body worth caching. A URL never changes meaning (the renderer version is part of
// it), so the image is cached for a year.
import { handle } from './handler.ts';

Deno.serve((req) => {
  try { return handle(req); } catch (e) {
    console.error('wallet-stamps', e instanceof Error ? e.message : 'error');
    return new Response('internal', { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }
});
