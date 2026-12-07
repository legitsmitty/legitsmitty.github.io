-- Token bundles: buy tokens through the Stripe tip link.
-- Run after token_shop.sql (applied to the smitty-pinball project).
-- Flow: the site asks for a one-time ref for a logged-in account, opens Stripe with
-- client_reference_id = ref, and the stripe-webhook Edge Function credits tokens only
-- after Stripe confirms the payment (checked with the webhook signing secret).

create table if not exists public.token_bundles (
  id text primary key,
  cents integer not null check (cents >= 50),
  tokens integer not null check (tokens > 0)
);
insert into public.token_bundles (id, cents, tokens) values
  ('b1', 100, 25), ('b3', 300, 100), ('b5', 500, 200), ('b10', 1000, 500)
on conflict (id) do update set cents = excluded.cents, tokens = excluded.tokens;

create table if not exists public.donation_refs (
  ref text primary key,
  account_id bigint not null references public.accounts(id) on delete cascade,
  bundle text references public.token_bundles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.donations (
  stripe_session text primary key,
  ref text,
  account_id bigint references public.accounts(id) on delete set null,
  cents integer not null,
  tokens integer not null,
  created_at timestamptz not null default now()
);

alter table public.token_bundles enable row level security;
alter table public.donation_refs enable row level security;
alter table public.donations enable row level security;
revoke all on public.token_bundles, public.donation_refs, public.donations from anon, authenticated;

-- The site calls this when a logged-in player picks a bundle (or tips from the slot machine).
-- p_bundle null = a regular tip: 25 tokens per dollar, rounded down.
create or replace function public.account_donation_ref(p_token text, p_bundle text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a public.accounts := session_account(p_token); b public.token_bundles; r text;
begin
  if a.id is null then raise exception 'Log in first'; end if;
  if p_bundle is not null then
    select * into b from token_bundles where id = p_bundle;
    if b.id is null then raise exception 'Unknown bundle'; end if;
  end if;
  r := 'ls_' || replace(gen_random_uuid()::text, '-', '');
  insert into donation_refs(ref, account_id, bundle) values (r, a.id, p_bundle);
  return jsonb_build_object('ref', r, 'cents', b.cents, 'tokens', b.tokens);
end $$;
revoke all on function public.account_donation_ref(text, text) from public;
grant execute on function public.account_donation_ref(text, text) to anon, authenticated;

-- Bundle list for the site
create or replace function public.token_bundle_list() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'cents', cents, 'tokens', tokens) order by cents), '[]'::jsonb) from token_bundles
$$;
revoke all on function public.token_bundle_list() from public;
grant execute on function public.token_bundle_list() to anon, authenticated;

-- Only the webhook (service role) can call this. Each Stripe checkout session counts once.
create or replace function public.credit_donation(p_ref text, p_session text, p_cents integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d public.donation_refs; b public.token_bundles; got int := 0;
begin
  if exists (select 1 from donations where stripe_session = p_session) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;
  select * into d from donation_refs where ref = p_ref;
  if d.ref is null then
    insert into donations(stripe_session, ref, account_id, cents, tokens) values (p_session, p_ref, null, p_cents, 0);
    return jsonb_build_object('ok', true, 'tokens', 0, 'reason', 'no account');
  end if;
  if d.bundle is not null then
    select * into b from token_bundles where id = d.bundle;
    if p_cents >= b.cents then got := b.tokens; else got := (p_cents / 100) * 25; end if;
  else
    got := (p_cents / 100) * 25;
  end if;
  insert into donations(stripe_session, ref, account_id, cents, tokens) values (p_session, p_ref, d.account_id, p_cents, got);
  update accounts set tokens = tokens + got where id = d.account_id;
  delete from donation_refs where ref = p_ref;
  return jsonb_build_object('ok', true, 'tokens', got);
end $$;
revoke all on function public.credit_donation(text, text, integer) from public, anon, authenticated;
grant execute on function public.credit_donation(text, text, integer) to service_role;
