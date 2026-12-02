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
  ('watermark', '{"enabled": true, "text": "D³ — Dave the Developer", "opacity": 0.55, "scale": 0.026, "margin": 0.025, "color": "#ffffff", "shadow": true}'),
  ('generation_limits', '{"daily_per_user": 10, "monthly_per_user": 100, "global_daily": 500}')
on conflict (key) do nothing;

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
