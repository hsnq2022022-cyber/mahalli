-- The customer page now honours the shop's language settings (default language + languages offered to customers).
create or replace function public.public_program(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'name', b.name, 'slug', b.slug, 'country', b.country, 'currency', b.currency,
    'default_lang', b.default_lang, 'langs', to_jsonb(b.langs),
    'program', jsonb_build_object('type', p.type, 'required', p.required, 'reward_type', p.reward_type,
        'reward_value', p.reward_value, 'reward_name', p.reward_name),
    'design', jsonb_build_object('shape', d.shape, 'bg', d.bg, 'fg', d.fg, 'accent', d.accent,
        'emoji', d.emoji, 'logo_url', d.logo_url))
  from public.businesses b
  join public.programs p on p.business_id = b.id and p.status = 'active'
  join public.card_designs d on d.business_id = b.id
  where b.slug = p_slug;
$$;
