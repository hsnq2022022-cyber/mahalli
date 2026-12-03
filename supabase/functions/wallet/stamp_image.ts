// The stamp-grid picture of a pass (Google Wallet heroImage), drawn by the separate public function `wallet-stamps`.
// Pure: builds the image URL from the card design and the stamp count only. The URL never carries anything about the
// customer (no code, id or name): it is the same for every customer of a shop with the same number of stamps.
// The icon table mirrors supabase/functions/wallet-stamps/params.ts ICONS (checked by tests there).

export const STAMP_RENDER_VERSION = 1;   // = wallet-stamps RENDER_VERSION
export const STAMP_MAX_SLOTS = 20;

const ICON_KEYS: Readonly<Record<string, string>> = {
  '☕': '2615', '🧋': '1f9cb', '🍔': '1f354', '🍕': '1f355', '🌯': '1f32f', '🍰': '1f370',
  '🥐': '1f950', '🍩': '1f369', '🍦': '1f366', '🌸': '1f338', '✂️': '2702', '💈': '1f488',
  '💅': '1f485', '✨': '2728', 'dumbbell': 'dumbbell', '🛍️': '1f6cd', '🩺': '1fa7a', '🚗': '1f697',
  '🔧': '1f527', '⭐': '2b50', '💎': '1f48e', '🎁': '1f381', '❤️': '2764', '🌿': '1f33f',
};

// card_designs.emoji -> image icon key, or null when the icon is not one the image can draw (no substitution).
// Same alias as the website (site/app.js emojiHTML): the weight-lifter emoji is shown as the dumbbell icon.
export function iconKeyOf(emoji: unknown): string | null {
  if (typeof emoji !== 'string') return null;
  const e = emoji === '🏋️' || emoji === '🏋' ? 'dumbbell' : emoji;
  return Object.prototype.hasOwnProperty.call(ICON_KEYS, e) ? ICON_KEYS[e] : null;
}

const hex = (c: unknown) => (typeof c === 'string' && /^#[0-9A-Fa-f]{6}$/.test(c) ? c.slice(1).toUpperCase() : null);

export type StampImage = { uri: string; required: number; balance: number; rtl: boolean };

// The picture exists only where the website shows the stamp grid: a stamp program with the 'stamps' card shape and at
// most 20 stamps. Anything else (points, other shapes, unknown icon, invalid colours, no base URL) -> null, and the
// pass stays exactly as before.
// lang = businesses.default_lang: 'ar' draws the grid right-to-left like the Arabic website (d=r), anything else
// left-to-right (d=l). Google shows one picture whatever the phone's language (an Image cannot be localized).
export function stampImage(base: string | undefined, program: any, design: any, balance: unknown, lang?: unknown): StampImage | null {
  if (!base || !program || !design) return null;
  if (program.type !== 'stamps' || design.shape !== 'stamps') return null;
  const required = program.required;
  if (!Number.isInteger(required) || required < 1 || required > STAMP_MAX_SLOTS) return null;
  const icon = iconKeyOf(design.emoji), bg = hex(design.bg), fg = hex(design.fg), ac = hex(design.accent);
  if (!icon || !bg || !fg || !ac) return null;
  const n = Math.min(required, Math.max(0, Math.floor(Number(balance)) || 0));
  // parameter order and spelling must match wallet-stamps/params.ts exactly (it refuses anything else)
  const rtl = lang === 'ar';
  const q = `v=${STAMP_RENDER_VERSION}&i=${icon}&r=${required}&n=${n}&bg=${bg}&fg=${fg}&ac=${ac}&d=${rtl ? 'r' : 'l'}`;
  return { uri: `${base.replace(/\/+$/, '')}?${q}`, required, balance: n, rtl };
}
