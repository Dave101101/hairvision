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
