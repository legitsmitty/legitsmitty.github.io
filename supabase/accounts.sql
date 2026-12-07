-- Legit Smitty accounts: username + password logins and dress-up characters.
-- Paste into Supabase > SQL Editor and Run (already applied to the smitty-pinball project).
-- Nothing here is readable or writable directly: everything goes through the functions below.

create table if not exists public.accounts (
  id bigint generated always as identity primary key,
  username text not null,
  pass_hash text not null,
  outfit jsonb not null default '{}'::jsonb,
  best_score integer not null default 0,
  created_at timestamptz not null default now()
);
create unique index if not exists accounts_username_lower on public.accounts (lower(username));

create table if not exists public.sessions (
  token text primary key,
  account_id bigint not null references public.accounts(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.login_failures (
  username text not null,
  at timestamptz not null default now()
);

alter table public.accounts enable row level security;
alter table public.sessions enable row level security;
alter table public.login_failures enable row level security;
revoke all on public.accounts, public.sessions, public.login_failures from anon, authenticated;

-- unlock score for every closet item (must match closet.js)
create or replace function public.closet_items() returns jsonb language sql immutable as $$
  select '{"skin":{"s1":0,"s2":0,"s3":0,"s4":0,"s5":0},"hairColor":{"brown":0,"black":0,"blonde":0,"ginger":0,"gray":0},"hair":{"shaggy":0,"buzz":0,"bald":0,"long":0,"mullet":10000,"wild":100000},"hat":{"none":0,"beanie":0,"trucker":0,"cowboy":25000,"lstrucker":50000,"partyhat":150000},"top":{"tee":0,"hoodie":0,"flannel":10000,"pearlsnap":25000,"albumtee":50000,"redshirt":75000,"rhinestone":400000},"bottom":{"jeans":0,"shorts":0,"blackjeans":10000,"overalls":50000,"rhinepants":400000},"shoes":{"sneakers":0,"boots":25000,"muddy":100000},"face":{"none":0,"glasses":0,"shades":10000,"stache":25000,"bandana":25000},"held":{"none":0,"mic":0,"guitar":50000,"jug":100000,"cig":150000,"tnt":250000}}'::jsonb
$$;

create or replace function public.account_json(a public.accounts) returns jsonb language sql stable as $$
  select jsonb_build_object('username', a.username, 'outfit', a.outfit, 'best_score', a.best_score)
$$;

create or replace function public.session_account(p_token text) returns public.accounts
language plpgsql security definer set search_path = public as $$
declare a public.accounts;
begin
  select ac.* into a from sessions s join accounts ac on ac.id = s.account_id
   where s.token = p_token and s.created_at > now() - interval '120 days';
  if a.id is null then raise exception 'Not logged in'; end if;
  return a;
end $$;

create or replace function public.new_session(p_account bigint) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare t text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  insert into sessions(token, account_id) values (t, p_account);
  return t;
end $$;

create or replace function public.account_signup(p_username text, p_password text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u text := btrim(coalesce(p_username, '')); a public.accounts; squashed text;
begin
  if u !~ '^[A-Za-z0-9_]{3,14}$' then raise exception 'Name must be 3-14 letters, numbers or _'; end if;
  if char_length(coalesce(p_password, '')) < 6 or char_length(p_password) > 72 then raise exception 'Password must be at least 6 characters'; end if;
  squashed := regexp_replace(translate(lower(u), '0@1!|3457$', 'ooiiieasts'), '[^a-z]', '', 'g');
  squashed := regexp_replace(squashed, '(.)\1+', '\1', 'g');
  if squashed ~ '(fuck|fuk|fck|shit|bitch|cunt|pusy|whore|slut|fagot|niger|niga|retard|twat|porn|kike|chink|trany|motherf|onlyfans|jiz|nazi|hitler)'
  then raise exception 'Keep it clean'; end if;
  if exists (select 1 from accounts where lower(username) = lower(u)) then raise exception 'That name is taken'; end if;
  if (select count(*) from accounts where created_at > now() - interval '10 minutes') >= 30 then raise exception 'Slow down'; end if;
  insert into accounts(username, pass_hash) values (u, extensions.crypt(p_password, extensions.gen_salt('bf', 10))) returning * into a;
  return jsonb_build_object('token', new_session(a.id), 'account', account_json(a));
end $$;

create or replace function public.account_login(p_username text, p_password text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u text := lower(btrim(coalesce(p_username, ''))); a public.accounts;
begin
  if (select count(*) from login_failures where username = u and at > now() - interval '15 minutes') >= 10
  then raise exception 'Too many tries. Wait a bit'; end if;
  select * into a from accounts where lower(username) = u;
  if a.id is null or a.pass_hash <> extensions.crypt(coalesce(p_password, ''), a.pass_hash) then
    -- returned, not raised, so the failed attempt is kept and counts toward the lockout
    insert into login_failures(username) values (u);
    delete from login_failures where at < now() - interval '1 day';
    return jsonb_build_object('error', 'Wrong name or password');
  end if;
  return jsonb_build_object('token', new_session(a.id), 'account', account_json(a));
end $$;

create or replace function public.account_me(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin return account_json(session_account(p_token)); end $$;

create or replace function public.account_logout(p_token text) returns void
language sql security definer set search_path = public as $$
  delete from sessions where token = p_token
$$;

-- save an outfit: every slot must be a real item the account has unlocked
create or replace function public.account_save_outfit(p_token text, p_outfit jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a public.accounts := session_account(p_token); items jsonb := closet_items(); slot text; item_id text; need int; clean jsonb := '{}'::jsonb;
begin
  for slot in select jsonb_object_keys(items) loop
    item_id := p_outfit ->> slot;
    if item_id is null then continue; end if;
    need := (items -> slot ->> item_id)::int;
    if need is null then raise exception 'Unknown item'; end if;
    if need > a.best_score then raise exception 'That item is still locked'; end if;
    clean := clean || jsonb_build_object(slot, item_id);
  end loop;
  update accounts set outfit = clean where accounts.id = a.id returning * into a;
  return account_json(a);
end $$;

-- a finished pinball game: keep the best score and report what it newly unlocked
create or replace function public.account_record_score(p_token text, p_score integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a public.accounts := session_account(p_token); old int := a.best_score; items jsonb := closet_items(); unlocked jsonb;
begin
  if p_score is null or p_score <= 0 or p_score > 5000000 then raise exception 'bad score'; end if;
  if p_score > old then update accounts set best_score = p_score where id = a.id returning * into a; end if;
  select coalesce(jsonb_agg(jsonb_build_object('slot', s.key, 'id', i.key)), '[]'::jsonb) into unlocked
    from jsonb_each(items) s, jsonb_each_text(s.value) i
   where i.value::int > old and i.value::int <= a.best_score;
  return jsonb_build_object('account', account_json(a), 'unlocked', unlocked);
end $$;

do $$ declare f text; begin
  foreach f in array array['account_signup(text,text)','account_login(text,text)','account_me(text)','account_logout(text)',
                           'account_save_outfit(text,jsonb)','account_record_score(text,integer)'] loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
  foreach f in array array['session_account(text)','new_session(bigint)','account_json(public.accounts)','closet_items()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;

alter function public.closet_items() set search_path = public;
alter function public.account_json(public.accounts) set search_path = public;
