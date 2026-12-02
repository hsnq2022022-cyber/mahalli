// Request validation for the join function (pure, tested). Mirrors the database constraints so obviously bad
// requests are refused before a CAPTCHA verification or a database call is spent on them.

export type JoinInput = {
  slug: string; first: string; last: string; phone: string; cc: string; birthday: string | null; password: string;
};

const str = (v: unknown, max: number): string | null =>
  typeof v === 'string' && v.length <= max ? v : null;

export function validJoin(b: unknown): JoinInput | null {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return null;
  const o = b as Record<string, unknown>;
  const slug = str(o.slug, 40), first = str(o.first, 30), last = str(o.last ?? '', 30);
  const phone = str(o.phone, 32), cc = str(o.cc ?? 'IQ', 2), password = str(o.password, 72);
  if (slug === null || first === null || last === null || phone === null || cc === null || password === null) return null;
  if (!/^[^\s/#?%]{2,40}$/.test(slug)) return null;
  if (!first.trim()) return null;
  if (!/^[A-Z]{2}$/.test(cc)) return null;
  if (password.length < 8) return null;
  let birthday: string | null = null;
  if (o.birthday !== undefined && o.birthday !== null && o.birthday !== '') {
    if (typeof o.birthday !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.birthday) || isNaN(Date.parse(o.birthday))) return null;
    birthday = o.birthday;
  }
  return { slug, first, last, phone, cc, birthday, password };
}

// The client's address as seen by Supabase's edge: Cloudflare sets cf-connecting-ip itself and overwrites any value
// the client sends. Other headers (x-real-ip, x-forwarded-for) are NOT used: if the platform ever passed them through
// unchanged, a visitor could pick a fresh "address" per request and walk around the per-IP limits.
export function clientIp(h: Headers): string | null {
  const v = (h.get('cf-connecting-ip') || '').trim();
  return /^[0-9a-fA-F:.]{3,45}$/.test(v) ? v : null;
}
