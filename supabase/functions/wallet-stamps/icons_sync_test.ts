// The image's icon list must be exactly the website's (site/app.js EMOJIS), and the Wallet function must map every one
// of them. Needs read access to the site:
//   deno test --no-prompt --allow-read=site supabase/functions/wallet-stamps/icons_sync_test.ts
// Without it (the plain `deno test supabase/functions/` run) the test is reported as ignored.
import { ICONS } from './params.ts';
import { iconKeyOf } from '../wallet/stamp_image.ts';

const canRead = (await Deno.permissions.query({ name: 'read', path: 'site/app.js' })).state === 'granted';

Deno.test({ name: 'icons: same list and order as site/app.js EMOJIS; every one maps in the Wallet function', ignore: !canRead, fn: async () => {
  const src = await Deno.readTextFile('site/app.js');
  const m = src.match(/const EMOJIS = (\[[^\]]*\]);/);
  if (!m) throw new Error('EMOJIS not found in site/app.js');
  const site: string[] = JSON.parse(m[1].replace(/'/g, '"'));
  const ours = ICONS.map(([e]) => e);
  if (JSON.stringify(site) !== JSON.stringify(ours)) throw new Error(`site ${JSON.stringify(site)} != ${JSON.stringify(ours)}`);
  for (const [e, k] of ICONS) if (iconKeyOf(e) !== k) throw new Error(`${e} maps to ${iconKeyOf(e)}, expected ${k}`);
  if (!src.includes(`(e==='🏋️'||e==='🏋')?'dumbbell'`)) throw new Error('website dumbbell alias changed: update stamp_image.ts');
} });
