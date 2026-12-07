-- Run after accounts.sql (already applied to the smitty-pinball project).
-- 1) Email is required to sign up; log in with username or email; older accounts add one before saving outfits.
-- 2) Tokens: grabbed on the pinball table, banked to the account at game over (max 30 a game).

alter table public.accounts add column if not exists email text;
create unique index if not exists accounts_email_lower on public.accounts (lower(email)) where email is not null;
alter table public.accounts add column if not exists tokens integer not null default 0;

create or replace function public.valid_email(e text) returns boolean language sql immutable set search_path = public as $$
  select e is not null and char_length(e) <= 254 and e ~* '^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$'
$$;

create or replace function public.account_json(a public.accounts) returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object('username', a.username, 'outfit', a.outfit, 'best_score', a.best_score, 'has_email', a.email is not null, 'tokens', a.tokens)
$$;

drop function if exists public.account_signup(text, text);
create or replace function public.account_signup(p_username text, p_password text, p_email text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u text := btrim(coalesce(p_username, '')); e text := lower(btrim(coalesce(p_email, ''))); a public.accounts; squashed text;
begin
  if u !~ '^[A-Za-z0-9_]{3,14}$' then raise exception 'Name must be 3-14 letters, numbers or _'; end if;
  if not valid_email(e) then raise exception 'Enter a real email'; end if;
  if char_length(coalesce(p_password, '')) < 6 or char_length(p_password) > 72 then raise exception 'Password must be at least 6 characters'; end if;
  squashed := regexp_replace(translate(lower(u), '0@1!|3457$', 'ooiiieasts'), '[^a-z]', '', 'g');
  squashed := regexp_replace(squashed, '(.)\1+', '\1', 'g');
  if squashed ~ '(fuck|fuk|fck|shit|bitch|cunt|pusy|whore|slut|fagot|niger|niga|retard|twat|porn|kike|chink|trany|motherf|onlyfans|jiz|nazi|hitler)'
  then raise exception 'Keep it clean'; end if;
  if exists (select 1 from accounts where lower(username) = lower(u)) then raise exception 'That name is taken'; end if;
  if exists (select 1 from accounts where lower(email) = e) then raise exception 'That email already has an account'; end if;
  if (select count(*) from accounts where created_at > now() - interval '10 minutes') >= 30 then raise exception 'Slow down'; end if;
  insert into accounts(username, pass_hash, email) values (u, extensions.crypt(p_password, extensions.gen_salt('bf', 10)), e) returning * into a;
  return jsonb_build_object('token', new_session(a.id), 'account', account_json(a));
end $$;

create or replace function public.account_login(p_username text, p_password text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u text := lower(btrim(coalesce(p_username, ''))); a public.accounts;
begin
  if (select count(*) from login_failures where username = u and at > now() - interval '15 minutes') >= 10
  then raise exception 'Too many tries. Wait a bit'; end if;
  select * into a from accounts where lower(username) = u or lower(email) = u limit 1;
  if a.id is null or a.pass_hash <> extensions.crypt(coalesce(p_password, ''), a.pass_hash) then
    insert into login_failures(username) values (u);
    delete from login_failures where at < now() - interval '1 day';
    return jsonb_build_object('error', 'Wrong name or password');
  end if;
  return jsonb_build_object('token', new_session(a.id), 'account', account_json(a));
end $$;

create or replace function public.account_set_email(p_token text, p_email text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a public.accounts := session_account(p_token); e text := lower(btrim(coalesce(p_email, '')));
begin
  if not valid_email(e) then raise exception 'Enter a real email'; end if;
  if exists (select 1 from accounts where lower(email) = e and accounts.id <> a.id) then raise exception 'That email already has an account'; end if;
  update accounts set email = e where accounts.id = a.id returning * into a;
  return account_json(a);
end $$;

create or replace function public.account_save_outfit(p_token text, p_outfit jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a public.accounts := session_account(p_token); items jsonb := closet_items(); slot text; item_id text; need int; clean jsonb := '{}'::jsonb;
begin
  if a.email is null then raise exception 'Add your email first'; end if;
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

drop function if exists public.account_record_score(text, integer);
create or replace function public.account_record_score(p_token text, p_score integer, p_tokens integer default 0) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a public.accounts := session_account(p_token); old int := a.best_score; items jsonb := closet_items(); unlocked jsonb;
  got int := greatest(0, least(coalesce(p_tokens, 0), 30));
begin
  if p_score is null or p_score < 0 or p_score > 5000000 then raise exception 'bad score'; end if;
  update accounts set best_score = greatest(best_score, p_score), tokens = tokens + got where accounts.id = a.id returning * into a;
  select coalesce(jsonb_agg(jsonb_build_object('slot', s.key, 'id', i.key)), '[]'::jsonb) into unlocked
    from jsonb_each(items) s, jsonb_each_text(s.value) i
   where i.value::int > old and i.value::int <= a.best_score;
  return jsonb_build_object('account', account_json(a), 'unlocked', unlocked, 'tokens_added', got);
end $$;

do $$ declare f text; begin
  foreach f in array array['account_signup(text,text,text)','account_login(text,text)','account_set_email(text,text)',
                           'account_save_outfit(text,jsonb)','account_record_score(text,integer,integer)'] loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
  revoke all on function public.valid_email(text) from public, anon, authenticated;
end $$;
