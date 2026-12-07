-- Run after slot_prizes.sql (already applied to the smitty-pinball project).
-- Clothes no longer unlock with pinball scores: they're free or cost 1-5 tokens.
-- Tokens come from pinball coins and the tip jar slot machine (which also gives one free item a day).
-- New "habit" slot picks what the corner buddy does: mix, smoke, gum, sleepy (all free).

create or replace function public.closet_items() returns jsonb language sql immutable set search_path = public as $$
  select '{"skin":{"s1":0,"s2":0,"s3":0,"s4":0,"s5":0},"hairColor":{"brown":0,"black":0,"blonde":0,"ginger":0,"gray":0},"hair":{"shaggy":0,"buzz":0,"bald":0,"long":0,"mullet":1,"wild":4},"hat":{"none":0,"beanie":0,"trucker":0,"cowboy":2,"lstrucker":3,"partyhat":5},"top":{"tee":0,"hoodie":0,"flannel":1,"pearlsnap":2,"albumtee":3,"redshirt":4,"rhinestone":5},"bottom":{"jeans":0,"shorts":0,"blackjeans":1,"overalls":3,"rhinepants":5},"shoes":{"sneakers":0,"boots":2,"muddy":4},"face":{"none":0,"glasses":0,"shades":1,"stache":2,"bandana":2},"held":{"none":0,"mic":0,"guitar":3,"jug":4,"cig":5,"tnt":5},"habit":{"mix":0,"smoke":0,"gum":0,"sleepy":0}}'::jsonb
$$;

-- whatever an account was already wearing stays theirs
update public.accounts a set bonus_items = a.bonus_items || coalesce((
  select jsonb_agg(jsonb_build_object('slot', w.key, 'id', w.value))
    from jsonb_each_text(a.outfit) w
   where coalesce((public.closet_items() -> w.key ->> w.value)::int, 0) > 0
     and not a.bonus_items @> jsonb_build_array(jsonb_build_object('slot', w.key, 'id', w.value))), '[]'::jsonb);

create or replace function public.owns(a public.accounts, p_slot text, p_id text) returns boolean language sql stable set search_path = public as $$
  select coalesce((closet_items() -> p_slot ->> p_id)::int, 0) = 0
      or a.bonus_items @> jsonb_build_array(jsonb_build_object('slot', p_slot, 'id', p_id))
$$;

create or replace function public.account_save_outfit(p_token text, p_outfit jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a public.accounts := session_account(p_token); items jsonb := closet_items(); slot text; item_id text; clean jsonb := '{}'::jsonb;
begin
  if a.email is null then raise exception 'Add your email first'; end if;
  for slot in select jsonb_object_keys(items) loop
    item_id := p_outfit ->> slot;
    if item_id is null then continue; end if;
    if items -> slot ->> item_id is null then raise exception 'Unknown item'; end if;
    if not owns(a, slot, item_id) then raise exception 'Buy that item first'; end if;
    clean := clean || jsonb_build_object(slot, item_id);
  end loop;
  update accounts set outfit = clean where accounts.id = a.id returning * into a;
  return account_json(a);
end $$;

create or replace function public.account_buy_item(p_token text, p_slot text, p_id text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a public.accounts := session_account(p_token); price int := (closet_items() -> p_slot ->> p_id)::int;
begin
  if price is null then raise exception 'Unknown item'; end if;
  if owns(a, p_slot, p_id) then return account_json(a); end if;
  if a.tokens < price then raise exception 'Not enough tokens'; end if;
  update accounts set tokens = tokens - price, bonus_items = bonus_items || jsonb_build_array(jsonb_build_object('slot', p_slot, 'id', p_id))
   where accounts.id = a.id and tokens >= price returning * into a;
  if a.id is null then raise exception 'Not enough tokens'; end if;
  return account_json(a);
end $$;

create or replace function public.account_record_score(p_token text, p_score integer, p_tokens integer default 0) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a public.accounts := session_account(p_token); got int := greatest(0, least(coalesce(p_tokens, 0), 30));
begin
  if p_score is null or p_score < 0 or p_score > 5000000 then raise exception 'bad score'; end if;
  update accounts set best_score = greatest(best_score, p_score), tokens = tokens + got where accounts.id = a.id returning * into a;
  return jsonb_build_object('account', account_json(a), 'unlocked', '[]'::jsonb, 'tokens_added', got);
end $$;

create or replace function public.account_slot_pull(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a public.accounts := session_account(p_token); r double precision := random(); won int := 0; today int; prize jsonb := null;
begin
  if a.last_slot_at is not null and a.last_slot_at > now() - interval '20 seconds' then
    return jsonb_build_object('tokens', 0, 'reason', 'cooldown', 'account', account_json(a));
  end if;
  today := case when a.slot_day = current_date then a.slot_today else 0 end;
  if r < 0.03 then won := 25; elsif r < 0.28 then won := 1 + floor(random() * 5)::int; end if;
  won := greatest(0, least(won, 60 - today));
  if a.last_item_day is distinct from current_date then
    select jsonb_build_object('slot', s.key, 'id', i.key) into prize
      from jsonb_each(closet_items()) s, jsonb_each_text(s.value) i
     where not owns(a, s.key, i.key)
     order by random() limit 1;
  end if;
  update accounts set last_slot_at = now(), slot_day = current_date, slot_today = today + won, tokens = tokens + won,
         bonus_items = case when prize is null then bonus_items else bonus_items || jsonb_build_array(prize) end,
         last_item_day = case when prize is null then last_item_day else current_date end
   where accounts.id = a.id returning * into a;
  return jsonb_build_object('tokens', won, 'jackpot', won = 25, 'item', prize,
                            'reason', case when today >= 60 then 'daily_cap' else null end, 'account', account_json(a));
end $$;

do $$ declare f text; begin
  foreach f in array array['account_save_outfit(text,jsonb)','account_buy_item(text,text,text)','account_record_score(text,integer,integer)','account_slot_pull(text)'] loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
  revoke all on function public.owns(public.accounts, text, text) from public, anon, authenticated;
end $$;
