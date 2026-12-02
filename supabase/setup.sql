-- HairVision AI — full database setup (schema + RLS + storage + 131-style catalogue)
-- Paste into Supabase → SQL Editor → New query → Run. Safe to re-run.

-- HairVision AI — core schema
-- Every table has Row Level Security. Admin rights come from public.user_roles,
-- which ordinary users can never write to.

create extension if not exists pgcrypto;

-- ─────────────────────────────────────────────────────────────────────────────
-- Enums
-- ─────────────────────────────────────────────────────────────────────────────
do $$ begin
  create type public.catalog_kind as enum ('men', 'women', 'unisex');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.hair_length as enum ('short', 'medium', 'long', 'very_long');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.hair_texture as enum ('straight', 'wavy', 'curly', 'coily', 'any');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.maintenance_level as enum ('low', 'medium', 'high');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.app_role as enum ('admin', 'user');
exception when duplicate_object then null; end $$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Roles
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.user_roles (
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);
alter table public.user_roles enable row level security;

create or replace function public.is_admin(uid uuid default auth.uid())
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.user_roles where user_id = uid and role = 'admin');
$$;
revoke all on function public.is_admin(uuid) from public;
grant execute on function public.is_admin(uuid) to authenticated, anon;

drop policy if exists "roles: read own" on public.user_roles;
create policy "roles: read own" on public.user_roles
  for select to authenticated using (user_id = auth.uid() or public.is_admin());
-- No insert/update/delete policies: only the service role / SQL editor can grant roles.

-- ─────────────────────────────────────────────────────────────────────────────
-- Profiles
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 80),
  avatar_path text,
  catalog_preference text not null default 'all' check (catalog_preference in ('men', 'women', 'all')),
  preferences jsonb not null default '{}'::jsonb,
  face_consent boolean not null default false,
  face_consent_at timestamptz,
  keep_originals boolean not null default false,
  onboarded boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

drop policy if exists "profiles: read own" on public.profiles;
create policy "profiles: read own" on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_admin());
drop policy if exists "profiles: update own" on public.profiles;
create policy "profiles: update own" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
drop policy if exists "profiles: insert own" on public.profiles;
create policy "profiles: insert own" on public.profiles
  for insert to authenticated with check (id = auth.uid());

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- ─────────────────────────────────────────────────────────────────────────────
-- Hairstyle catalogue
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.hairstyle_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  catalog public.catalog_kind not null,
  description text,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.hairstyle_categories enable row level security;

create table if not exists public.hairstyles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  category_id uuid not null references public.hairstyle_categories (id) on delete restrict,
  catalog public.catalog_kind not null,
  description text not null default '',
  image_url text,
  length public.hair_length not null,
  texture public.hair_texture not null default 'any',
  maintenance public.maintenance_level not null default 'medium',
  tags text[] not null default '{}',
  suits_face_shapes text[] not null default '{}',
  region text,
  prompt_hint text,
  is_featured boolean not null default false,
  is_active boolean not null default true,
  popularity int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists hairstyles_catalog_idx on public.hairstyles (catalog) where is_active;
create index if not exists hairstyles_category_idx on public.hairstyles (category_id);
create index if not exists hairstyles_tags_idx on public.hairstyles using gin (tags);
alter table public.hairstyles enable row level security;

drop trigger if exists hairstyles_touch on public.hairstyles;
create trigger hairstyles_touch before update on public.hairstyles
  for each row execute function public.touch_updated_at();

-- The catalogue is public to browse (landing page + signed-out browsing).
drop policy if exists "categories: public read" on public.hairstyle_categories;
create policy "categories: public read" on public.hairstyle_categories for select using (true);
drop policy if exists "categories: admin write" on public.hairstyle_categories;
create policy "categories: admin write" on public.hairstyle_categories
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "hairstyles: public read active" on public.hairstyles;
create policy "hairstyles: public read active" on public.hairstyles
  for select using (is_active or public.is_admin());
drop policy if exists "hairstyles: admin write" on public.hairstyles;
create policy "hairstyles: admin write" on public.hairstyles
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ─────────────────────────────────────────────────────────────────────────────
-- Face scans (measurements only — never the photo)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.face_scans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  face_shape text not null check (face_shape in ('oval','round','square','rectangle','heart','diamond','triangle')),
  confidence numeric(4,3),
  measurements jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists face_scans_user_idx on public.face_scans (user_id, created_at desc);
alter table public.face_scans enable row level security;
drop policy if exists "face_scans: own" on public.face_scans;
create policy "face_scans: own" on public.face_scans
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ─────────────────────────────────────────────────────────────────────────────
-- Favourites (with optional collections, e.g. "Wedding", "Next barber visit")
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.favourites (
  user_id uuid not null references auth.users (id) on delete cascade,
  hairstyle_id uuid not null references public.hairstyles (id) on delete cascade,
  collection text not null default 'Saved' check (char_length(collection) between 1 and 40),
  note text check (char_length(note) <= 280),
  created_at timestamptz not null default now(),
  primary key (user_id, hairstyle_id)
);
alter table public.favourites enable row level security;
drop policy if exists "favourites: own" on public.favourites;
create policy "favourites: own" on public.favourites
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ─────────────────────────────────────────────────────────────────────────────
-- Generations (AI transformations). Rows are written ONLY by the edge function
-- (service role). Users can read and delete their own.
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.generations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('hairstyle', 'colour')),
  hairstyle_id uuid references public.hairstyles (id) on delete set null,
  colour jsonb,
  provider text not null,
  model text,
  status text not null default 'pending' check (status in ('pending', 'succeeded', 'failed')),
  error text,
  original_path text,
  result_path text,
  is_saved boolean not null default true,
  duration_ms int,
  created_at timestamptz not null default now()
);
create index if not exists generations_user_idx on public.generations (user_id, created_at desc);
create index if not exists generations_created_idx on public.generations (created_at desc);
alter table public.generations enable row level security;
drop policy if exists "generations: read own" on public.generations;
create policy "generations: read own" on public.generations
  for select to authenticated using (user_id = auth.uid() or public.is_admin());
drop policy if exists "generations: delete own" on public.generations;
create policy "generations: delete own" on public.generations
  for delete to authenticated using (user_id = auth.uid());
drop policy if exists "generations: update own saved flag" on public.generations;
create policy "generations: update own saved flag" on public.generations
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Prevent users from tampering with anything except is_saved.
create or replace function public.generations_guard()
returns trigger language plpgsql as $$
begin
  if auth.role() = 'authenticated' then
    if (new.user_id, new.kind, new.hairstyle_id, new.colour, new.provider, new.model, new.status,
        new.error, new.original_path, new.result_path, new.duration_ms, new.created_at)
       is distinct from
       (old.user_id, old.kind, old.hairstyle_id, old.colour, old.provider, old.model, old.status,
        old.error, old.original_path, old.result_path, old.duration_ms, old.created_at) then
      raise exception 'Only is_saved can be changed';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists generations_guard on public.generations;
create trigger generations_guard before update on public.generations
  for each row execute function public.generations_guard();

-- ─────────────────────────────────────────────────────────────────────────────
-- App settings (watermark, generation limits). Non-secret only.
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);
alter table public.app_settings enable row level security;
drop policy if exists "settings: read" on public.app_settings;
create policy "settings: read" on public.app_settings for select using (true);
drop policy if exists "settings: admin write" on public.app_settings;
create policy "settings: admin write" on public.app_settings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

insert into public.app_settings (key, value) values
  ('watermark', '{"enabled": true, "text": "D³ — Dave De Developer", "opacity": 0.55, "scale": 0.026, "margin": 0.025, "color": "#ffffff", "shadow": true}'),
  ('generation_limits', '{"daily_per_user": 10, "monthly_per_user": 100, "global_daily": 500}')
on conflict (key) do nothing;

-- D³ stands for Dave De Developer: correct the watermark text on databases set up earlier.
update public.app_settings
set value = jsonb_set(value, '{text}', to_jsonb(replace(value->>'text', 'Dave the Developer', 'Dave De Developer')))
where key = 'watermark' and value->>'text' like '%Dave the Developer%';

-- ─────────────────────────────────────────────────────────────────────────────
-- Reports (users flag a bad result or catalogue entry; admins triage)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references auth.users (id) on delete set null,
  generation_id uuid references public.generations (id) on delete set null,
  hairstyle_id uuid references public.hairstyles (id) on delete set null,
  reason text not null check (reason in ('identity_changed', 'poor_quality', 'inappropriate', 'wrong_style', 'catalogue_error', 'other')),
  details text check (char_length(details) <= 1000),
  status text not null default 'open' check (status in ('open', 'reviewing', 'resolved', 'dismissed')),
  admin_note text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
alter table public.reports enable row level security;
drop policy if exists "reports: create own" on public.reports;
create policy "reports: create own" on public.reports
  for insert to authenticated with check (reporter_id = auth.uid() and status = 'open');
drop policy if exists "reports: read own or admin" on public.reports;
create policy "reports: read own or admin" on public.reports
  for select to authenticated using (reporter_id = auth.uid() or public.is_admin());
drop policy if exists "reports: admin update" on public.reports;
create policy "reports: admin update" on public.reports
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "reports: admin delete" on public.reports;
create policy "reports: admin delete" on public.reports
  for delete to authenticated using (public.is_admin());

-- ─────────────────────────────────────────────────────────────────────────────
-- Admin RPCs (security definer, guarded by is_admin)
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.admin_list_users(search text default null, page_size int default 50, page_offset int default 0)
returns table (
  id uuid, email text, display_name text, catalog_preference text, onboarded boolean,
  is_admin boolean, generations bigint, created_at timestamptz, last_sign_in_at timestamptz
)
language plpgsql stable security definer set search_path = public, auth
as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
    select u.id, u.email::text, p.display_name, p.catalog_preference, p.onboarded,
           exists (select 1 from public.user_roles r where r.user_id = u.id and r.role = 'admin'),
           (select count(*) from public.generations g where g.user_id = u.id),
           u.created_at, u.last_sign_in_at
    from auth.users u left join public.profiles p on p.id = u.id
    where search is null or u.email ilike '%' || search || '%' or p.display_name ilike '%' || search || '%'
    order by u.created_at desc
    limit least(page_size, 200) offset page_offset;
end $$;
revoke all on function public.admin_list_users(text, int, int) from public, anon;
grant execute on function public.admin_list_users(text, int, int) to authenticated;

create or replace function public.admin_stats()
returns jsonb
language plpgsql stable security definer set search_path = public, auth
as $$
declare result jsonb;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select jsonb_build_object(
    'users_total', (select count(*) from auth.users),
    'users_7d', (select count(*) from auth.users where created_at > now() - interval '7 days'),
    'onboarded', (select count(*) from public.profiles where onboarded),
    'scans_total', (select count(*) from public.face_scans),
    'favourites_total', (select count(*) from public.favourites),
    'hairstyles_active', (select count(*) from public.hairstyles where is_active),
    'generations_total', (select count(*) from public.generations),
    'generations_today', (select count(*) from public.generations where created_at >= date_trunc('day', now())),
    'generations_succeeded', (select count(*) from public.generations where status = 'succeeded'),
    'generations_failed', (select count(*) from public.generations where status = 'failed'),
    'avg_duration_ms', (select coalesce(round(avg(duration_ms)), 0) from public.generations where status = 'succeeded'),
    'open_reports', (select count(*) from public.reports where status in ('open', 'reviewing')),
    'by_provider', coalesce((select jsonb_object_agg(provider, n) from (select provider, count(*) n from public.generations group by provider) t), '{}'::jsonb),
    'by_day', coalesce((
      select jsonb_agg(jsonb_build_object('day', d::date, 'succeeded', s, 'failed', f) order by d)
      from (
        select gs d,
               (select count(*) from public.generations g where g.status = 'succeeded' and g.created_at >= gs and g.created_at < gs + interval '1 day') s,
               (select count(*) from public.generations g where g.status = 'failed' and g.created_at >= gs and g.created_at < gs + interval '1 day') f
        from generate_series(date_trunc('day', now()) - interval '13 days', date_trunc('day', now()), interval '1 day') gs
      ) t), '[]'::jsonb),
    'top_styles', coalesce((
      select jsonb_agg(jsonb_build_object('name', h.name, 'count', t.n) order by t.n desc)
      from (select hairstyle_id, count(*) n from public.generations where hairstyle_id is not null group by hairstyle_id order by n desc limit 8) t
      join public.hairstyles h on h.id = t.hairstyle_id), '[]'::jsonb),
    'top_favourites', coalesce((
      select jsonb_agg(jsonb_build_object('name', h.name, 'count', t.n) order by t.n desc)
      from (select hairstyle_id, count(*) n from public.favourites group by hairstyle_id order by n desc limit 8) t
      join public.hairstyles h on h.id = t.hairstyle_id), '[]'::jsonb),
    'face_shapes', coalesce((select jsonb_object_agg(face_shape, n) from (select face_shape, count(*) n from public.face_scans group by face_shape) t), '{}'::jsonb)
  ) into result;
  return result;
end $$;
revoke all on function public.admin_stats() from public, anon;
grant execute on function public.admin_stats() to authenticated;

-- Admins can promote/demote other users (never themselves, to avoid lock-out mistakes).
create or replace function public.admin_set_role(target uuid, make_admin boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if target = auth.uid() then raise exception 'You cannot change your own role'; end if;
  if make_admin then
    insert into public.user_roles (user_id, role) values (target, 'admin') on conflict do nothing;
  else
    delete from public.user_roles where user_id = target and role = 'admin';
  end if;
end $$;
revoke all on function public.admin_set_role(uuid, boolean) from public, anon;
grant execute on function public.admin_set_role(uuid, boolean) to authenticated;

-- Users can see their own usage against limits.
create or replace function public.my_usage()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'today', (select count(*) from public.generations where user_id = auth.uid() and created_at >= date_trunc('day', now()) and status <> 'failed'),
    'month', (select count(*) from public.generations where user_id = auth.uid() and created_at >= date_trunc('month', now()) and status <> 'failed'),
    'limits', (select value from public.app_settings where key = 'generation_limits')
  );
$$;
revoke all on function public.my_usage() from public, anon;
grant execute on function public.my_usage() to authenticated;

-- Full account data wipe (keeps the auth user; the client then signs out).
create or replace function public.delete_my_data()
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from public.generations where user_id = auth.uid();
  delete from public.face_scans where user_id = auth.uid();
  delete from public.favourites where user_id = auth.uid();
  update public.profiles set avatar_path = null, preferences = '{}'::jsonb, face_consent = false, face_consent_at = null where id = auth.uid();
end $$;
revoke all on function public.delete_my_data() from public, anon;
grant execute on function public.delete_my_data() to authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- Storage
--   originals         private  {uid}/{generation}.jpg   (only if user opts in)
--   generations       private  {uid}/{generation}.png   (written by edge function)
--   avatars           private  {uid}/avatar.jpg
--   hairstyle-images  public   reference photos, admin write only
-- ─────────────────────────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('originals', 'originals', false, 10485760, array['image/jpeg', 'image/png', 'image/webp']),
  ('generations', 'generations', false, 15728640, array['image/jpeg', 'image/png', 'image/webp']),
  ('avatars', 'avatars', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('hairstyle-images', 'hairstyle-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "hv: own files read" on storage.objects;
create policy "hv: own files read" on storage.objects for select to authenticated
  using (bucket_id in ('originals', 'generations', 'avatars') and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "hv: own files delete" on storage.objects;
create policy "hv: own files delete" on storage.objects for delete to authenticated
  using (bucket_id in ('originals', 'generations', 'avatars') and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "hv: own avatar write" on storage.objects;
create policy "hv: own avatar write" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "hv: own avatar update" on storage.objects;
create policy "hv: own avatar update" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "hv: style images public read" on storage.objects;
create policy "hv: style images public read" on storage.objects for select
  using (bucket_id = 'hairstyle-images');
drop policy if exists "hv: style images admin write" on storage.objects;
create policy "hv: style images admin write" on storage.objects for insert to authenticated
  with check (bucket_id = 'hairstyle-images' and public.is_admin());
drop policy if exists "hv: style images admin update" on storage.objects;
create policy "hv: style images admin update" on storage.objects for update to authenticated
  using (bucket_id = 'hairstyle-images' and public.is_admin());
drop policy if exists "hv: style images admin delete" on storage.objects;
create policy "hv: style images admin delete" on storage.objects for delete to authenticated
  using (bucket_id = 'hairstyle-images' and public.is_admin());

-- GENERATED by scripts/generate-seed.mjs — do not edit by hand.
-- Seeds 14 categories and 131 hairstyles. Safe to re-run (upserts by slug).

insert into public.hairstyle_categories (slug, name, catalog, description, sort_order) values
  ('fades', 'Fades', 'men', 'Clean gradients from skin to length — the backbone of modern barbering.', 0),
  ('tapers', 'Tapers', 'men', 'Subtle, gradual reductions around the ears and neckline.', 1),
  ('classic-cuts', 'Classic Cuts', 'men', 'Timeless shapes every barber knows by name.', 2),
  ('textured', 'Textured', 'men', 'Waves, twists and curls that celebrate natural texture.', 3),
  ('mens-braids', 'Braids & Twists', 'men', 'Cornrows, stitch braids and twists, styled for men.', 4),
  ('african-barbering', 'Nigerian & African Barbering', 'men', 'Cuts made famous in Lagos, Accra, Nairobi and Johannesburg barbershops.', 5),
  ('braids', 'Braids', 'women', 'Protective braided styles — from Ghana weaving to knotless.', 6),
  ('twists', 'Twists & Faux Locs', 'women', 'Rope-like twists and locs with movement and volume.', 7),
  ('wigs', 'Wigs & Installs', 'women', 'Bone straight, body wave and frontal looks.', 8),
  ('natural', 'Natural Hair', 'women', 'Afros, coils and twist-outs that celebrate 4A–4C hair.', 9),
  ('nigerian-traditional', 'Nigerian Traditional', 'women', 'Threading, Shuku, Koroba and heritage styles from across Nigeria.', 10),
  ('short-cuts', 'Short Cuts', 'women', 'Bold, low-maintenance short styles and pixies.', 11),
  ('updos', 'Updos & Occasion', 'women', 'Buns, ponytails and bridal styles for owambe and beyond.', 12),
  ('locs', 'Locs', 'unisex', 'Starter to long locs, barrel twists and loc styles for everyone.', 13)
on conflict (slug) do update set name = excluded.name, catalog = excluded.catalog, description = excluded.description, sort_order = excluded.sort_order;

insert into public.hairstyles (slug, name, category_id, catalog, description, length, texture, maintenance, tags, suits_face_shapes, region, is_featured, popularity)
select v.slug, v.name, c.id, v.catalog::public.catalog_kind, v.description, v.length::public.hair_length, v.texture::public.hair_texture, v.maintenance::public.maintenance_level, v.tags, v.suits, v.region, v.featured, v.popularity
from (values
  ('low-fade', 'Low Fade', 'fades', 'men', 'Gradient that starts just above the ears, keeping more weight on the sides for a subtle, professional finish.', 'short', 'any', 'medium', array['fade','clean','office']::text[], array['oval','round','heart','diamond']::text[], null, false, 1000),
  ('mid-fade', 'Mid Fade', 'fades', 'men', 'Fade starting at the temple line — the most versatile fade, balancing contrast and weight.', 'short', 'any', 'medium', array['fade','versatile']::text[], array['oval','round','square','rectangle','heart','diamond','triangle']::text[], null, false, 999),
  ('high-fade', 'High Fade', 'fades', 'men', 'Gradient that starts high near the crown line for strong contrast against the top.', 'short', 'any', 'medium', array['fade','bold','contrast']::text[], array['oval','round','square']::text[], null, false, 998),
  ('skin-fade', 'Skin Fade', 'fades', 'men', 'Fades all the way down to bare skin for the cleanest, sharpest transition.', 'short', 'any', 'high', array['fade','bald fade','sharp']::text[], array['oval','square','round']::text[], null, true, 997),
  ('drop-fade', 'Drop Fade', 'fades', 'men', 'Fade line that drops behind the ear, following the natural curve of the head.', 'short', 'any', 'medium', array['fade','curved']::text[], array['oval','round','diamond']::text[], null, false, 996),
  ('burst-fade', 'Burst Fade', 'fades', 'men', 'Semi-circular fade that bursts around the ear, leaving length at the back and top.', 'short', 'coily', 'medium', array['fade','mohawk','curved']::text[], array['oval','round','heart']::text[], null, false, 995),
  ('temple-fade', 'Temple Fade', 'fades', 'men', 'Fade concentrated at the temples and sideburns with a crisp shape-up.', 'short', 'any', 'medium', array['fade','temp fade','shape-up']::text[], array['oval','square','rectangle']::text[], null, false, 994),
  ('fade-with-hard-part', 'Fade With Hard Part', 'fades', 'men', 'Mid fade with a razor-cut part line for a defined, styled look.', 'short', 'any', 'high', array['fade','part','design']::text[], array['oval','round','square']::text[], null, false, 993),
  ('low-taper', 'Low Taper', 'tapers', 'men', 'Gentle reduction at the sideburns and nape only — tidy and understated.', 'short', 'any', 'low', array['taper','subtle','office']::text[], array['oval','round','square','rectangle','heart','diamond','triangle']::text[], null, false, 992),
  ('mid-taper', 'Mid Taper', 'tapers', 'men', 'Taper that rises to mid-head for a clean outline with natural fullness on top.', 'short', 'any', 'low', array['taper','balanced']::text[], array['oval','round','square','rectangle','heart','diamond','triangle']::text[], null, true, 991),
  ('high-taper', 'High Taper', 'tapers', 'men', 'Taper climbing high on the sides, emphasising the top.', 'short', 'any', 'medium', array['taper','sharp']::text[], array['oval','round','square']::text[], null, false, 990),
  ('afro-taper', 'Afro Taper', 'tapers', 'men', 'Rounded, picked-out afro on top with a tapered neckline and temples.', 'medium', 'coily', 'medium', array['taper','afro','natural']::text[], array['oval','rectangle','diamond','heart']::text[], null, true, 989),
  ('curly-taper', 'Curly Taper', 'tapers', 'men', 'Defined curls on top with a soft taper around the edges.', 'medium', 'curly', 'medium', array['taper','curls']::text[], array['oval','square','rectangle','heart']::text[], null, false, 988),
  ('taper-with-beard-blend', 'Taper With Beard Blend', 'tapers', 'men', 'Taper that flows seamlessly into a groomed beard.', 'short', 'any', 'medium', array['taper','beard']::text[], array['round','oval','triangle']::text[], null, false, 987),
  ('low-cut', 'Low Cut', 'classic-cuts', 'men', 'Evenly cut, very short all over — the default fresh cut in barbershops across Nigeria.', 'short', 'coily', 'low', array['low cut','naija','clean']::text[], array['oval','round','square','rectangle','heart','diamond','triangle']::text[], 'Nigeria', false, 986),
  ('caesar-cut', 'Caesar Cut', 'classic-cuts', 'men', 'Short, even length with a straight, short fringe brushed forward.', 'short', 'any', 'low', array['caesar','fringe']::text[], array['oval','rectangle','diamond','square']::text[], null, false, 985),
  ('crew-cut', 'Crew Cut', 'classic-cuts', 'men', 'Short tapered sides with slightly longer top — clean and classic.', 'short', 'straight', 'low', array['crew','military']::text[], array['oval','square','diamond']::text[], null, false, 984),
  ('flat-top', 'Flat Top', 'classic-cuts', 'men', 'Hair cut flat and level across the top with tight sides — a sculpted retro look.', 'short', 'coily', 'high', array['flat top','retro','90s']::text[], array['oval','round','diamond']::text[], null, false, 983),
  ('high-top-fade', 'High-Top Fade', 'classic-cuts', 'men', 'Tall, squared-off top over a fade — an iconic 80s/90s silhouette.', 'medium', 'coily', 'high', array['high top','retro','90s','fade']::text[], array['oval','round']::text[], null, false, 982),
  ('buzz-cut', 'Buzz Cut', 'classic-cuts', 'men', 'One-guard clipper cut all over for an effortless, bold minimal look.', 'short', 'any', 'low', array['buzz','minimal']::text[], array['oval','square','diamond']::text[], null, false, 981),
  ('bald-clean-shave', 'Bald / Clean Shave', 'classic-cuts', 'men', 'Fully shaved head with a smooth finish.', 'short', 'any', 'medium', array['bald','shaved','minimal']::text[], array['oval','square','diamond']::text[], null, false, 980),
  ('ivy-league', 'Ivy League', 'classic-cuts', 'men', 'Longer crew cut with enough length on top for a neat side part.', 'short', 'straight', 'medium', array['ivy league','side part']::text[], array['oval','square','rectangle']::text[], null, false, 979),
  ('360-waves', '360 Waves', 'textured', 'men', 'Short hair brushed and durag-trained into rippling 360° wave patterns.', 'short', 'coily', 'high', array['waves','360','brush']::text[], array['oval','round','square','rectangle','heart','diamond','triangle']::text[], null, true, 978),
  ('sponge-twists', 'Sponge Twists', 'textured', 'men', 'Small coiled twists created with a twist sponge on short-to-medium natural hair.', 'short', 'coily', 'low', array['twists','sponge','natural']::text[], array['oval','round','heart','diamond']::text[], null, false, 977),
  ('curly-afro', 'Curly Afro', 'textured', 'men', 'Rounded afro with defined, springy curls.', 'medium', 'curly', 'medium', array['afro','curls','volume']::text[], array['oval','rectangle','heart','diamond']::text[], null, false, 976),
  ('textured-crop', 'Textured Crop', 'textured', 'men', 'Choppy, textured top with a short fringe over faded sides.', 'short', 'wavy', 'low', array['crop','fringe','texture']::text[], array['oval','round','square','diamond']::text[], null, false, 975),
  ('short-afro', 'Short Afro', 'textured', 'men', 'Even, rounded short afro shaped with a pick and edge-up.', 'short', 'coily', 'low', array['afro','natural']::text[], array['oval','rectangle','heart','diamond']::text[], null, false, 974),
  ('freeform-twists', 'Freeform Twists', 'textured', 'men', 'Loose, organic twists left to form naturally on top.', 'medium', 'coily', 'low', array['twists','freeform']::text[], array['oval','round','heart']::text[], null, false, 973),
  ('curly-top-mohawk', 'Curly Top Mohawk', 'textured', 'men', 'Curls concentrated through the centre with shaved or faded sides.', 'medium', 'curly', 'medium', array['mohawk','curls']::text[], array['oval','round','square']::text[], null, false, 972),
  ('straight-back-cornrows', 'Straight-Back Cornrows', 'mens-braids', 'men', 'Neat cornrows running straight from the hairline to the nape.', 'medium', 'coily', 'medium', array['cornrows','all back','protective']::text[], array['oval','diamond','heart']::text[], null, false, 971),
  ('stitch-braids-men', 'Stitch Braids (Men)', 'mens-braids', 'men', 'Cornrows with crisp horizontal "stitch" sections for a sharp, graphic finish.', 'medium', 'coily', 'medium', array['stitch','cornrows']::text[], array['oval','diamond','square']::text[], null, false, 970),
  ('two-strand-twists', 'Two-Strand Twists', 'mens-braids', 'men', 'Hair split in two and twisted from root to tip — easy and protective.', 'medium', 'coily', 'low', array['twists','natural','protective']::text[], array['oval','round','square','rectangle','heart','diamond','triangle']::text[], null, false, 969),
  ('short-box-braids-men', 'Short Box Braids (Men)', 'mens-braids', 'men', 'Short individual box braids, often paired with a taper.', 'medium', 'coily', 'medium', array['box braids','short']::text[], array['oval','round','diamond']::text[], null, false, 968),
  ('zig-zag-cornrows', 'Zig-Zag Cornrows', 'mens-braids', 'men', 'Cornrows braided in zig-zag patterns for a bold, artistic statement.', 'medium', 'coily', 'high', array['cornrows','design','zigzag']::text[], array['oval','square']::text[], null, false, 967),
  ('braids-with-fade', 'Braids With Fade', 'mens-braids', 'men', 'Cornrows or plaits on top paired with a clean skin or mid fade.', 'medium', 'coily', 'medium', array['braids','fade']::text[], array['oval','round','square']::text[], null, false, 966),
  ('gentle-man-cut', 'Gentle Man Cut', 'african-barbering', 'men', 'Classic Nigerian low cut with a precise shape-up and lined beard — clean and corporate.', 'short', 'coily', 'low', array['naija','low cut','shape-up']::text[], array['oval','round','square','rectangle','heart','diamond','triangle']::text[], 'Nigeria', false, 965),
  ('punk-mohawk-fade', 'Punk / Mohawk Fade', 'african-barbering', 'men', 'Strip of hair left down the centre over faded sides — a Lagos street favourite.', 'short', 'coily', 'medium', array['punk','mohawk','naija']::text[], array['oval','round','square']::text[], 'Nigeria', false, 964),
  ('davido-cut', 'Davido Cut', 'african-barbering', 'men', 'Low cut with a soft fade and sharp lining, popularised by Afrobeats stars.', 'short', 'coily', 'medium', array['afrobeats','fade','naija']::text[], array['oval','round','heart']::text[], 'Nigeria', false, 963),
  ('wizkid-twist-top', 'Wizkid Twist Top', 'african-barbering', 'men', 'Twists or sponge curls on top with a tight fade — a modern Afrobeats look.', 'medium', 'coily', 'medium', array['twists','afrobeats','fade']::text[], array['oval','diamond','heart']::text[], 'Nigeria', false, 962),
  ('line-design-cut', 'Line Design Cut', 'african-barbering', 'men', 'Short cut with razor-carved lines and patterns on the sides.', 'short', 'coily', 'high', array['design','part','art']::text[], array['oval','round','square']::text[], 'Pan-African', false, 961),
  ('edge-up-low-cut', 'Edge-Up Low Cut', 'african-barbering', 'men', 'Even low cut defined by an ultra-crisp hairline edge-up.', 'short', 'coily', 'medium', array['edge up','line up']::text[], array['oval','round','square','rectangle','heart','diamond','triangle']::text[], 'Pan-African', false, 960),
  ('accra-taper-twist', 'Accra Taper Twist', 'african-barbering', 'men', 'Short coils on top with a tapered back, popular in Accra barbershops.', 'short', 'coily', 'medium', array['ghana','twists','taper']::text[], array['oval','heart','diamond']::text[], 'Ghana', false, 959),
  ('amapiano-fade', 'Amapiano Fade', 'african-barbering', 'men', 'Skin fade with a dyed blonde or coloured top — a Johannesburg trend.', 'short', 'coily', 'medium', array['south africa','fade','dye']::text[], array['oval','round','diamond']::text[], 'South Africa', false, 958),
  ('chiskop', 'Chiskop', 'african-barbering', 'men', 'Clean-shaven head, a timeless South African classic.', 'short', 'any', 'medium', array['south africa','bald','shaved']::text[], array['oval','square','diamond']::text[], 'South Africa', false, 957),
  ('ghana-weaving', 'Ghana Weaving', 'braids', 'women', 'Feed-in cornrows that start thin and grow thicker, creating sleek raised lines.', 'long', 'coily', 'medium', array['ghana weaving','cornrows','naija','protective']::text[], array['oval','heart','diamond','round']::text[], 'Nigeria / Ghana', true, 956),
  ('all-back', 'All-Back', 'braids', 'women', 'Cornrows or Ghana weaving braided straight back from the forehead to the nape.', 'long', 'coily', 'medium', array['all back','cornrows','naija']::text[], array['oval','heart','diamond']::text[], 'Nigeria', false, 955),
  ('shuku', 'Shuku', 'braids', 'women', 'Cornrows braided upward to meet in a crown or bun at the top of the head — a Yoruba classic.', 'medium', 'coily', 'medium', array['shuku','suku','yoruba','traditional','naija']::text[], array['oval','round','heart']::text[], 'Nigeria', true, 954),
  ('knotless-braids', 'Knotless Braids', 'braids', 'women', 'Box braids started with your natural hair and fed in gradually — flat, light and tension-free.', 'very_long', 'coily', 'medium', array['knotless','box braids','protective']::text[], array['oval','round','square','rectangle','heart','diamond','triangle']::text[], null, true, 953),
  ('box-braids', 'Box Braids', 'braids', 'women', 'Square-parted individual braids — a versatile protective classic.', 'very_long', 'coily', 'medium', array['box braids','protective','classic']::text[], array['oval','round','square','rectangle','heart','diamond','triangle']::text[], null, false, 952),
  ('fulani-braids', 'Fulani Braids', 'braids', 'women', 'Centre cornrow with side braids curving toward the face, decorated with beads and cuffs.', 'long', 'coily', 'medium', array['fulani','tribal','beads']::text[], array['oval','heart','diamond','rectangle']::text[], 'West Africa', true, 951),
  ('boho-braids', 'Boho Braids', 'braids', 'women', 'Knotless braids with loose curly strands left out for a soft, romantic finish.', 'very_long', 'curly', 'high', array['boho','knotless','curls']::text[], array['oval','round','square','rectangle','heart','diamond','triangle']::text[], null, false, 950),
  ('goddess-braids', 'Goddess Braids', 'braids', 'women', 'Thick braids or cornrows finished with curly, flowing ends.', 'long', 'curly', 'medium', array['goddess','curly ends']::text[], array['oval','round','square','rectangle','heart','diamond','triangle']::text[], null, true, 949),
  ('lemonade-braids', 'Lemonade Braids', 'braids', 'women', 'Long cornrows swept to one side, made famous by Beyoncé’s Lemonade.', 'very_long', 'coily', 'medium', array['lemonade','side cornrows']::text[], array['oval','heart','diamond','round']::text[], null, false, 948),
  ('stitch-braids', 'Stitch Braids', 'braids', 'women', 'Feed-in cornrows with precise horizontal stitch lines.', 'long', 'coily', 'medium', array['stitch','cornrows','feed-in']::text[], array['oval','heart','diamond']::text[], null, false, 947),
  ('tribal-braids', 'Tribal Braids', 'braids', 'women', 'Mixed cornrow patterns and box braids with beads and cuffs.', 'long', 'coily', 'medium', array['tribal','beads','pattern']::text[], array['oval','heart','diamond','round']::text[], 'West Africa', false, 946),
  ('feed-in-ponytail', 'Feed-In Ponytail', 'braids', 'women', 'Feed-in cornrows gathered into a long, sleek braided ponytail.', 'very_long', 'coily', 'medium', array['ponytail','feed-in']::text[], array['oval','heart','diamond']::text[], null, false, 945),
  ('bob-box-braids', 'Bob Box Braids', 'braids', 'women', 'Chin-to-shoulder length box braids for a light, chic finish.', 'medium', 'coily', 'low', array['box braids','bob','short']::text[], array['oval','heart','rectangle','diamond']::text[], null, false, 944),
  ('jumbo-box-braids', 'Jumbo Box Braids', 'braids', 'women', 'Large-section box braids — quick to install with bold presence.', 'very_long', 'coily', 'low', array['jumbo','box braids']::text[], array['oval','round','square']::text[], null, false, 943),
  ('french-curl-braids', 'French Curl Braids', 'braids', 'women', 'Braids finished with long, loose French curl ends.', 'very_long', 'wavy', 'high', array['french curl','braids']::text[], array['oval','round','square','rectangle','heart','diamond','triangle']::text[], null, false, 942),
  ('micro-braids', 'Micro Braids', 'braids', 'women', 'Very fine individual braids that move like loose hair.', 'very_long', 'coily', 'high', array['micro','braids']::text[], array['oval','round','square','rectangle','heart','diamond','triangle']::text[], null, false, 941),
  ('cornrow-updo', 'Cornrow Updo', 'braids', 'women', 'Cornrows braided upward into an elegant bun or crown.', 'medium', 'coily', 'medium', array['cornrows','updo']::text[], array['oval','heart','diamond','round']::text[], null, false, 940),
  ('senegalese-twists', 'Senegalese Twists', 'twists', 'women', 'Smooth, rope-like two-strand twists with a sleek sheen.', 'very_long', 'straight', 'medium', array['senegalese','rope twists']::text[], array['oval','round','square','rectangle','heart','diamond','triangle']::text[], 'Senegal', false, 939),
  ('passion-twists', 'Passion Twists', 'twists', 'women', 'Bohemian twists made with water-wave hair for a soft, textured finish.', 'long', 'wavy', 'medium', array['passion twists','boho']::text[], array['oval','round','square','rectangle','heart','diamond','triangle']::text[], null, false, 938),
  ('faux-locs', 'Faux Locs', 'twists', 'women', 'Wrapped extensions that mimic mature locs without the commitment.', 'very_long', 'coily', 'medium', array['faux locs','locs','protective']::text[], array['oval','round','square','rectangle','heart','diamond','triangle']::text[], null, false, 937),
  ('marley-twists', 'Marley Twists', 'twists', 'women', 'Chunky twists with kinky Marley hair for a natural-looking texture.', 'long', 'coily', 'medium', array['marley','twists']::text[], array['oval','round','square','rectangle','heart','diamond','triangle']::text[], null, false, 936),
  ('spring-twists', 'Spring Twists', 'twists', 'women', 'Bouncy, coiled short twists that are quick to install.', 'medium', 'coily', 'low', array['spring twists','short']::text[], array['oval','heart','diamond']::text[], null, false, 935),
  ('butterfly-locs', 'Butterfly Locs', 'twists', 'women', 'Distressed, looped faux locs with a carefree, boho texture.', 'long', 'curly', 'medium', array['butterfly locs','distressed']::text[], array['oval','round','square','rectangle','heart','diamond','triangle']::text[], null, false, 934),
  ('kinky-twists', 'Kinky Twists', 'twists', 'women', 'Twists using textured hair that blends with 4C natural hair.', 'long', 'coily', 'medium', array['kinky','twists']::text[], array['oval','round','square','rectangle','heart','diamond','triangle']::text[], null, false, 933),
  ('island-twists', 'Island Twists', 'twists', 'women', 'Small, soft twists with curly ends for a beachy feel.', 'long', 'curly', 'medium', array['island twists','curly']::text[], array['oval','round','square','rectangle','heart','diamond','triangle']::text[], null, false, 932),
  ('bone-straight', 'Bone Straight', 'wigs', 'women', 'Ultra-sleek, poker-straight hair with a glassy shine — a Lagos favourite.', 'very_long', 'straight', 'medium', array['bone straight','wig','sleek','naija']::text[], array['round','square','heart','oval']::text[], 'Nigeria', true, 931),
  ('body-wave', 'Body Wave', 'wigs', 'women', 'Soft, voluminous S-shaped waves with natural movement.', 'long', 'wavy', 'medium', array['body wave','wig']::text[], array['oval','round','square','rectangle','heart','diamond','triangle']::text[], null, false, 930),
  ('water-wave', 'Water Wave', 'wigs', 'women', 'Wet-look wavy pattern with defined, tight ripples.', 'long', 'wavy', 'high', array['water wave','wig']::text[], array['oval','heart','rectangle','diamond']::text[], null, false, 929),
  ('deep-wave', 'Deep Wave', 'wigs', 'women', 'Dense, deep curl pattern with lots of volume.', 'long', 'curly', 'high', array['deep wave','wig']::text[], array['oval','heart','rectangle','diamond']::text[], null, false, 928),
  ('pixie-cut-wig', 'Pixie Cut Wig', 'wigs', 'women', 'Short, cropped pixie with tapered sides and soft top layers.', 'short', 'straight', 'low', array['pixie','wig','short']::text[], array['oval','heart','diamond']::text[], null, false, 927),
  ('bob-wig', 'Bob Wig', 'wigs', 'women', 'Sleek chin-length bob with a blunt or slightly angled cut.', 'medium', 'straight', 'low', array['bob','wig','chic']::text[], array['oval','heart','rectangle','diamond']::text[], null, false, 926),
  ('curly-bob', 'Curly Bob', 'wigs', 'women', 'Bouncy, defined curls cut into a playful bob.', 'medium', 'curly', 'medium', array['bob','curly','wig']::text[], array['oval','heart','rectangle','diamond']::text[], null, false, 925),
  ('frontal-middle-part', 'Frontal Middle Part', 'wigs', 'women', 'HD lace frontal installed with a crisp middle part and laid edges.', 'very_long', 'straight', 'high', array['frontal','lace','middle part']::text[], array['oval','heart','diamond','round']::text[], null, false, 924),
  ('frontal-side-part', 'Frontal Side Part', 'wigs', 'women', 'Frontal install with a deep side part and swooping waves.', 'very_long', 'wavy', 'high', array['frontal','lace','side part']::text[], array['oval','round','square','rectangle','heart','diamond','triangle']::text[], null, false, 923),
  ('frontal-ponytail', 'Frontal Ponytail', 'wigs', 'women', 'Frontal unit pulled into a high, sleek genie ponytail.', 'very_long', 'straight', 'high', array['frontal','ponytail','sleek']::text[], array['oval','heart','diamond']::text[], null, false, 922),
  ('closure-wig-with-bangs', 'Closure Wig With Bangs', 'wigs', 'women', 'Straight unit with a full, blunt fringe.', 'long', 'straight', 'medium', array['bangs','fringe','wig']::text[], array['rectangle','heart','oval']::text[], null, false, 921),
  ('kinky-straight', 'Kinky Straight', 'wigs', 'women', 'Straight hair with a natural blown-out texture that blends with relaxed or natural hair.', 'long', 'straight', 'medium', array['kinky straight','blowout','wig']::text[], array['oval','round','square','rectangle','heart','diamond','triangle']::text[], null, false, 920),
  ('layered-blowout', 'Layered Blowout', 'wigs', 'women', 'Bouncy layered blowout with face-framing volume.', 'long', 'wavy', 'medium', array['layers','blowout','volume']::text[], array['oval','round','square','rectangle','heart','diamond','triangle']::text[], null, false, 919),
  ('pixie-curls', 'Pixie Curls', 'wigs', 'women', 'Short tapered sides with tight curls on top.', 'short', 'curly', 'low', array['pixie','curls']::text[], array['oval','heart','diamond']::text[], null, false, 918),
  ('afro', 'Afro', 'natural', 'women', 'Full, rounded, picked-out afro that celebrates natural volume.', 'medium', 'coily', 'medium', array['afro','natural','volume']::text[], array['oval','rectangle','heart','diamond']::text[], null, false, 917),
  ('bantu-knots', 'Bantu Knots', 'natural', 'women', 'Sectioned hair twisted and wrapped into small knots across the head.', 'short', 'coily', 'medium', array['bantu knots','zulu knots','protective']::text[], array['oval','heart','diamond']::text[], 'Southern Africa', false, 916),
  ('twist-out', 'Twist-Out', 'natural', 'women', 'Defined, fluffy curls created by unravelling set two-strand twists.', 'medium', 'coily', 'medium', array['twist out','defined']::text[], array['oval','round','square','rectangle','heart','diamond','triangle']::text[], null, false, 915),
  ('wash-and-go-curls', 'Wash-and-Go Curls', 'natural', 'women', 'Natural curls defined with gel or cream and left to air-dry.', 'medium', 'curly', 'low', array['wash and go','curls']::text[], array['oval','round','square','rectangle','heart','diamond','triangle']::text[], null, false, 914),
  ('natural-cornrows', 'Natural Cornrows', 'natural', 'women', 'Cornrows using only your natural hair, no extensions.', 'medium', 'coily', 'medium', array['cornrows','natural','no extensions']::text[], array['oval','heart','diamond']::text[], null, false, 913),
  ('finger-coils', 'Finger Coils', 'natural', 'women', 'Individually coiled ringlets formed around the finger for maximum definition.', 'short', 'coily', 'high', array['finger coils','defined']::text[], array['oval','heart','diamond','round']::text[], null, false, 912),
  ('puff', 'Puff', 'natural', 'women', 'Natural hair gathered into a single high afro puff.', 'medium', 'coily', 'low', array['puff','afro puff']::text[], array['oval','round','square','rectangle','heart','diamond','triangle']::text[], null, false, 911),
  ('double-puffs', 'Double Puffs', 'natural', 'women', 'Two playful afro puffs on either side of a centre part.', 'medium', 'coily', 'low', array['puffs','playful']::text[], array['oval','heart','rectangle']::text[], null, false, 910),
  ('braid-out', 'Braid-Out', 'natural', 'women', 'Crimped, voluminous waves created by unravelling set braids.', 'medium', 'coily', 'medium', array['braid out','waves']::text[], array['oval','round','square','rectangle','heart','diamond','triangle']::text[], null, false, 909),
  ('flat-twists', 'Flat Twists', 'natural', 'women', 'Twists lying flat against the scalp like cornrows, but softer.', 'medium', 'coily', 'medium', array['flat twists','protective']::text[], array['oval','heart','diamond']::text[], null, false, 908),
  ('tapered-natural-cut', 'Tapered Natural Cut', 'natural', 'women', 'Natural coils left fuller on top with a tapered back and sides.', 'short', 'coily', 'low', array['tapered','twa','short']::text[], array['oval','heart','diamond']::text[], null, false, 907),
  ('silk-press', 'Silk Press', 'natural', 'women', 'Natural hair professionally straightened to a silky, swinging finish without chemicals.', 'long', 'straight', 'high', array['silk press','straight','natural']::text[], array['oval','round','square','rectangle','heart','diamond','triangle']::text[], null, false, 906),
  ('african-threading-irun-kiko', 'African Threading (Irun Kiko)', 'nigerian-traditional', 'women', 'Sections wrapped tightly with black thread into sculpted, stretched shapes.', 'medium', 'coily', 'medium', array['threading','irun kiko','yoruba','heritage']::text[], array['oval','heart','diamond']::text[], 'Nigeria (Yoruba)', true, 905),
  ('koroba', 'Koroba', 'nigerian-traditional', 'women', 'Cornrows braided from all sides to meet at the crown, shaped like an upturned bowl.', 'medium', 'coily', 'medium', array['koroba','yoruba','heritage']::text[], array['oval','heart','round']::text[], 'Nigeria (Yoruba)', false, 904),
  ('panumo', 'Panumo', 'nigerian-traditional', 'women', 'Two sets of cornrows meeting in a ridge across the top of the head.', 'medium', 'coily', 'medium', array['panumo','yoruba','heritage']::text[], array['oval','heart','diamond']::text[], 'Nigeria (Yoruba)', false, 903),
  ('kolese', 'Kolese', 'nigerian-traditional', 'women', 'Simple straight-back cornrows ending at the nape — a staple school style.', 'medium', 'coily', 'low', array['kolese','cornrows','heritage']::text[], array['oval','heart','diamond','round']::text[], 'Nigeria', false, 902),
  ('ipako-elede', 'Ipako Elede', 'nigerian-traditional', 'women', 'Cornrows braided from the front down toward the nape, gathered at the back.', 'medium', 'coily', 'medium', array['ipako elede','yoruba','heritage']::text[], array['oval','heart','diamond']::text[], 'Nigeria (Yoruba)', false, 901),
  ('eko-bridge', 'Eko Bridge', 'nigerian-traditional', 'women', 'Cornrows arching from both sides over the top like a bridge — named after Lagos’ Eko Bridge.', 'medium', 'coily', 'medium', array['eko bridge','lagos','heritage']::text[], array['oval','heart','diamond']::text[], 'Nigeria (Lagos)', false, 900),
  ('didi', 'Didi', 'nigerian-traditional', 'women', 'Classic Nigerian plaiting pattern in neat rows, often finished with thread or beads.', 'medium', 'coily', 'low', array['didi','hausa','heritage']::text[], array['oval','heart','round']::text[], 'Nigeria', false, 899),
  ('patewo', 'Patewo', 'nigerian-traditional', 'women', 'Cornrows from front and back meeting in the middle, resembling clapping hands.', 'medium', 'coily', 'medium', array['patewo','yoruba','heritage']::text[], array['oval','heart','diamond']::text[], 'Nigeria (Yoruba)', false, 898),
  ('ojompeti', 'Ojompeti', 'nigerian-traditional', 'women', 'Decorative cornrows that sweep in curved patterns, traditionally worn for celebrations.', 'medium', 'coily', 'medium', array['ojompeti','yoruba','heritage']::text[], array['oval','heart']::text[], 'Nigeria (Yoruba)', false, 897),
  ('suku-ologede', 'Suku Ologede', 'nigerian-traditional', 'women', 'Shuku variant where the crown braids form a raised "banana" shape.', 'medium', 'coily', 'medium', array['suku','banana','heritage']::text[], array['oval','heart','diamond']::text[], 'Nigeria (Yoruba)', false, 896),
  ('igbo-isi-owu-threading', 'Igbo Isi Owu Threading', 'nigerian-traditional', 'women', 'Thread-wrapped sculptural spikes and arches from Igbo tradition.', 'medium', 'coily', 'high', array['threading','igbo','heritage']::text[], array['oval','heart','diamond']::text[], 'Nigeria (Igbo)', false, 895),
  ('hausa-kitso-plaits', 'Hausa Kitso Plaits', 'nigerian-traditional', 'women', 'Fine plaits and cornrows in Northern Nigerian kitso style, often with a centre part.', 'long', 'coily', 'medium', array['kitso','hausa','plaits']::text[], array['oval','heart','diamond','round']::text[], 'Nigeria (Hausa)', false, 894),
  ('zulu-knots-crown', 'Zulu Knots Crown', 'nigerian-traditional', 'women', 'Bantu-style knots arranged into a structured crown.', 'short', 'coily', 'medium', array['zulu','knots','heritage']::text[], array['oval','heart','diamond']::text[], 'South Africa', false, 893),
  ('himba-inspired-plaits', 'Himba-Inspired Plaits', 'nigerian-traditional', 'women', 'Thick rope plaits with an ochre-red tone inspired by Himba tradition.', 'long', 'coily', 'high', array['himba','plaits','heritage']::text[], array['oval','heart','diamond']::text[], 'Namibia', false, 892),
  ('twa-teeny-weeny-afro', 'TWA (Teeny Weeny Afro)', 'short-cuts', 'women', 'Short, even afro after the big chop — bold and fuss-free.', 'short', 'coily', 'low', array['twa','big chop','natural']::text[], array['oval','heart','diamond']::text[], null, false, 891),
  ('low-cut-women', 'Low Cut (Women)', 'short-cuts', 'women', 'Very short even cut, popular with Nigerian students and minimalists.', 'short', 'coily', 'low', array['low cut','naija','minimal']::text[], array['oval','heart','diamond','square']::text[], 'Nigeria', false, 890),
  ('finger-wave-pixie', 'Finger Wave Pixie', 'short-cuts', 'women', 'Sleek sculpted S-waves pressed close to the head — vintage glamour.', 'short', 'straight', 'high', array['finger waves','pixie','vintage']::text[], array['oval','heart','diamond']::text[], null, false, 889),
  ('coloured-buzz-cut', 'Coloured Buzz Cut', 'short-cuts', 'women', 'Close buzz cut with a bold blonde, platinum or pastel dye.', 'short', 'coily', 'low', array['buzz','colour','bold']::text[], array['oval','heart','diamond']::text[], null, false, 888),
  ('tapered-pixie', 'Tapered Pixie', 'short-cuts', 'women', 'Soft pixie with short tapered sides and textured top.', 'short', 'straight', 'medium', array['pixie','tapered']::text[], array['oval','heart','diamond']::text[], null, false, 887),
  ('undercut-curls', 'Undercut Curls', 'short-cuts', 'women', 'Shaved side or nape undercut paired with longer curls.', 'medium', 'curly', 'medium', array['undercut','curls','edgy']::text[], array['oval','round','square']::text[], null, false, 886),
  ('sleek-bun', 'Sleek Bun', 'updos', 'women', 'Hair slicked back into a polished low or high bun.', 'medium', 'straight', 'low', array['bun','sleek','office']::text[], array['oval','heart','diamond']::text[], null, false, 885),
  ('packing-gel-ponytail', 'Packing Gel Ponytail', 'updos', 'women', 'Natural hair packed with gel into a sleek ponytail with laid edges.', 'medium', 'coily', 'low', array['packing gel','ponytail','naija']::text[], array['oval','heart','diamond']::text[], 'Nigeria', false, 884),
  ('bridal-updo', 'Bridal Updo', 'updos', 'women', 'Elegant pinned updo with soft curls — ideal under a veil or for owambe.', 'long', 'wavy', 'high', array['bridal','wedding','owambe']::text[], array['oval','round','square','rectangle','heart','diamond','triangle']::text[], null, false, 883),
  ('gele-ready-low-bun', 'Gele-Ready Low Bun', 'updos', 'women', 'Low, flat bun designed to sit comfortably under a gele head-tie.', 'medium', 'any', 'low', array['gele','owambe','bun']::text[], array['oval','round','square','rectangle','heart','diamond','triangle']::text[], 'Nigeria', false, 882),
  ('braided-crown', 'Braided Crown', 'updos', 'women', 'A braid wrapped around the head like a halo crown.', 'medium', 'coily', 'medium', array['crown','halo','braids']::text[], array['oval','heart','rectangle','diamond']::text[], null, false, 881),
  ('high-puff-with-bangs', 'High Puff With Bangs', 'updos', 'women', 'Natural high puff with a swoop or curly fringe at the front.', 'medium', 'coily', 'medium', array['puff','bangs']::text[], array['rectangle','oval','heart']::text[], null, false, 880),
  ('starter-locs', 'Starter Locs', 'locs', 'unisex', 'Early-stage locs started with comb coils or two-strand twists.', 'short', 'coily', 'medium', array['locs','starter','comb coils']::text[], array['oval','round','square','rectangle','heart','diamond','triangle']::text[], null, false, 879),
  ('short-locs', 'Short Locs', 'locs', 'unisex', 'Neat locs just past the ears, often worn with a taper.', 'short', 'coily', 'medium', array['locs','short']::text[], array['oval','round','square','rectangle','heart','diamond','triangle']::text[], null, false, 878),
  ('medium-locs', 'Medium Locs', 'locs', 'unisex', 'Shoulder-length mature locs with versatile styling options.', 'medium', 'coily', 'medium', array['locs','medium']::text[], array['oval','round','square','rectangle','heart','diamond','triangle']::text[], null, true, 877),
  ('long-locs', 'Long Locs', 'locs', 'unisex', 'Long, mature locs reaching mid-back or beyond.', 'very_long', 'coily', 'medium', array['locs','long']::text[], array['oval','round','square','rectangle','heart','diamond','triangle']::text[], null, false, 876),
  ('barrel-twists', 'Barrel Twists', 'locs', 'unisex', 'Locs twisted together into thick, rope-like barrels.', 'medium', 'coily', 'medium', array['barrel twists','locs']::text[], array['oval','round','diamond','heart']::text[], null, false, 875),
  ('sisterlocks-microlocs', 'Sisterlocks / Microlocs', 'locs', 'unisex', 'Very small, uniform locs that style almost like loose hair.', 'long', 'coily', 'high', array['microlocs','sisterlocks']::text[], array['oval','round','square','rectangle','heart','diamond','triangle']::text[], null, false, 874),
  ('freeform-locs', 'Freeform Locs', 'locs', 'unisex', 'Locs left to form naturally with minimal manipulation.', 'long', 'coily', 'low', array['freeform','locs']::text[], array['oval','round','square','rectangle','heart','diamond','triangle']::text[], null, false, 873),
  ('loc-retwist-with-taper', 'Loc Retwist With Taper', 'locs', 'unisex', 'Freshly retwisted short locs over a clean taper.', 'short', 'coily', 'medium', array['locs','taper','retwist']::text[], array['oval','round','square']::text[], null, false, 872),
  ('loc-updo', 'Loc Updo', 'locs', 'unisex', 'Mature locs styled into a high bun, pineapple or crown.', 'long', 'coily', 'medium', array['locs','updo','bun']::text[], array['oval','round','square','rectangle','heart','diamond','triangle']::text[], null, false, 871),
  ('coloured-loc-tips', 'Coloured Loc Tips', 'locs', 'unisex', 'Locs with dyed blonde, copper or burgundy ends.', 'medium', 'coily', 'medium', array['locs','colour','dyed tips']::text[], array['oval','round','square','rectangle','heart','diamond','triangle']::text[], null, false, 870)
) as v(slug, name, category_slug, catalog, description, length, texture, maintenance, tags, suits, region, featured, popularity)
join public.hairstyle_categories c on c.slug = v.category_slug
on conflict (slug) do nothing;

-- Newer Supabase projects don't automatically expose new tables to the Data API.
-- Grant table privileges to the API roles explicitly. Row Level Security still
-- decides which ROWS each user can see or change — these grants only open the door.

grant usage on schema public to anon, authenticated, service_role;

-- Public catalogue + settings (read-only for visitors)
grant select on public.hairstyle_categories, public.hairstyles, public.app_settings to anon;

-- Signed-in users (RLS policies restrict each table to the user's own rows / admins)
grant select, insert, update, delete on
  public.profiles, public.face_scans, public.favourites, public.generations,
  public.reports, public.hairstyle_categories, public.hairstyles, public.app_settings
  to authenticated;
grant select on public.user_roles to authenticated;

-- Edge function (service role) needs full access
grant all on all tables in schema public to service_role;

-- RPC functions
grant execute on function public.is_admin(uuid) to anon, authenticated;
grant execute on function public.admin_list_users(text, int, int) to authenticated;
grant execute on function public.admin_stats() to authenticated;
grant execute on function public.admin_set_role(uuid, boolean) to authenticated;
grant execute on function public.my_usage() to authenticated;
grant execute on function public.delete_my_data() to authenticated;

-- HairVision AI — credits & Paystack billing
-- Users buy credit packs through Paystack; each AI generation uses 1 credit.
-- Balances can ONLY be changed by security-definer functions called from the
-- edge functions (service role) or by admins — never directly by users.

-- ── Wallets ──────────────────────────────────────────────────────────────────
create table if not exists public.wallets (
  user_id uuid primary key references auth.users (id) on delete cascade,
  balance int not null default 0 check (balance >= 0),
  updated_at timestamptz not null default now()
);
alter table public.wallets enable row level security;
drop policy if exists "wallets: read own" on public.wallets;
create policy "wallets: read own" on public.wallets
  for select to authenticated using (user_id = auth.uid() or public.is_admin());

-- ── Ledger ───────────────────────────────────────────────────────────────────
create table if not exists public.credit_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  delta int not null,
  reason text not null check (reason in ('signup_bonus', 'purchase', 'generation', 'refund', 'admin_adjust')),
  reference text unique,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists credit_tx_user_idx on public.credit_transactions (user_id, created_at desc);
alter table public.credit_transactions enable row level security;
drop policy if exists "credit_tx: read own" on public.credit_transactions;
create policy "credit_tx: read own" on public.credit_transactions
  for select to authenticated using (user_id = auth.uid() or public.is_admin());

-- ── Payments (Paystack) ──────────────────────────────────────────────────────
create table if not exists public.payments (
  reference text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  pack_id text not null,
  credits int not null check (credits > 0),
  amount_kobo bigint not null check (amount_kobo > 0),
  currency text not null default 'NGN',
  status text not null default 'pending' check (status in ('pending', 'success', 'failed', 'abandoned')),
  channel text,
  provider_response jsonb,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index if not exists payments_user_idx on public.payments (user_id, created_at desc);
create index if not exists payments_created_idx on public.payments (created_at desc);
alter table public.payments enable row level security;
drop policy if exists "payments: read own" on public.payments;
create policy "payments: read own" on public.payments
  for select to authenticated using (user_id = auth.uid() or public.is_admin());

-- ── Core credit function (service role / internal only) ─────────────────────
-- Applies a change atomically and idempotently (same reference = applied once).
create or replace function public.apply_credits(target uuid, change int, why text, ref text default null, memo text default null)
returns int
language plpgsql security definer set search_path = public as $$
declare new_balance int;
begin
  if ref is not null and exists (select 1 from public.credit_transactions where reference = ref) then
    select balance into new_balance from public.wallets where user_id = target;
    return coalesce(new_balance, 0);
  end if;
  insert into public.wallets (user_id, balance) values (target, 0) on conflict (user_id) do nothing;
  update public.wallets set balance = balance + change, updated_at = now()
    where user_id = target and balance + change >= 0
    returning balance into new_balance;
  if new_balance is null then
    raise exception 'INSUFFICIENT_CREDITS';
  end if;
  insert into public.credit_transactions (user_id, delta, reason, reference, note) values (target, change, why, ref, memo);
  return new_balance;
end $$;
revoke all on function public.apply_credits(uuid, int, text, text, text) from public, anon, authenticated;
grant execute on function public.apply_credits(uuid, int, text, text, text) to service_role;

-- Admin adjustment (refunds, goodwill credits)
create or replace function public.admin_adjust_credits(target uuid, change int, memo text default null)
returns int language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return public.apply_credits(target, change, 'admin_adjust', null, coalesce(memo, 'Adjusted by admin'));
end $$;
revoke all on function public.admin_adjust_credits(uuid, int, text) from public, anon;
grant execute on function public.admin_adjust_credits(uuid, int, text) to authenticated;

-- ── Signup bonus ─────────────────────────────────────────────────────────────
create or replace function public.handle_new_user_credits()
returns trigger language plpgsql security definer set search_path = public as $$
declare bonus int;
begin
  select coalesce((value->>'signup_credits')::int, 0) into bonus from public.app_settings where key = 'billing';
  insert into public.wallets (user_id, balance) values (new.id, 0) on conflict do nothing;
  if coalesce(bonus, 0) > 0 then
    perform public.apply_credits(new.id, bonus, 'signup_bonus', 'signup-' || new.id::text, 'Welcome credits');
  end if;
  return new;
end $$;
drop trigger if exists on_auth_user_created_credits on auth.users;
create trigger on_auth_user_created_credits after insert on auth.users
  for each row execute function public.handle_new_user_credits();

-- ── Settings ─────────────────────────────────────────────────────────────────
-- Prices: Gemini ≈ $0.039/image → +25% ≈ $0.049 (~₦76 at ₦1,550/$), then Paystack's
-- 1.5% (+₦100 from ₦2,500) is covered on top. Admins can edit these any time.
insert into public.app_settings (key, value) values
  ('billing', '{"enabled": true, "currency": "NGN", "signup_credits": 2, "cost_per_image_usd": 0.039, "usd_to_ngn": 1550, "markup_percent": 25}'),
  ('credit_packs', '[{"id": "starter", "name": "Starter", "credits": 10, "price_ngn": 800}, {"id": "popular", "name": "Popular", "credits": 30, "price_ngn": 2300, "badge": "Most popular"}, {"id": "pro", "name": "Pro", "credits": 100, "price_ngn": 7800, "badge": "Best value"}]')
on conflict (key) do nothing;

-- Give existing users their welcome credits (one time, idempotent by reference)
do $$
declare u record;
begin
  for u in select id from auth.users loop
    perform public.apply_credits(u.id, 2, 'signup_bonus', 'signup-' || u.id::text, 'Welcome credits');
  end loop;
end $$;

-- ── Admin: revenue stats & user credits ──────────────────────────────────────
create or replace function public.admin_billing_stats()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'revenue_kobo_total', (select coalesce(sum(amount_kobo), 0) from public.payments where status = 'success'),
    'revenue_kobo_30d', (select coalesce(sum(amount_kobo), 0) from public.payments where status = 'success' and paid_at > now() - interval '30 days'),
    'payments_success', (select count(*) from public.payments where status = 'success'),
    'payments_pending', (select count(*) from public.payments where status = 'pending'),
    'credits_sold', (select coalesce(sum(delta), 0) from public.credit_transactions where reason = 'purchase'),
    'credits_used', (select coalesce(-sum(delta), 0) from public.credit_transactions where reason = 'generation'),
    'credits_refunded', (select coalesce(sum(delta), 0) from public.credit_transactions where reason = 'refund'),
    'credits_outstanding', (select coalesce(sum(balance), 0) from public.wallets),
    'paying_users', (select count(distinct user_id) from public.payments where status = 'success')
  );
end $$;
revoke all on function public.admin_billing_stats() from public, anon;
grant execute on function public.admin_billing_stats() to authenticated;

-- ── Data API grants (new Supabase projects need these explicitly) ────────────
grant select on public.wallets, public.credit_transactions, public.payments to authenticated;
grant all on public.wallets, public.credit_transactions, public.payments to service_role;

-- ─────────────────────────────────────────────────────────────────────────────
-- Make yourself admin: AFTER signing up on the site, replace the email and run
-- this one line on its own.
-- insert into public.user_roles (user_id, role) select id, 'admin' from auth.users where email = 'YOUR_EMAIL' on conflict do nothing;
