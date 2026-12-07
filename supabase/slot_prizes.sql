-- Run after accounts_email_tokens.sql (already applied to the smitty-pinball project).
-- Tip jar slot machine prizes for logged-in players. The server rolls, so wins can't be faked.
--   tokens: ~1 in 4 pulls pays 1-5, ~1 in 33 pays 25; one pull counts every 20 seconds; max 60 slot tokens a day
--   items:  the first pull each day wins one random item you haven't unlocked yet (wearable regardless of score)

alter table public.accounts add column if not exists last_slot_at timestamptz;
alter table public.accounts add column if not exists slot_day date;
alter table public.accounts add column if not exists slot_today integer not null default 0;
alter table public.accounts add column if not exists bonus_items jsonb not null default '[]'::jsonb;
alter table public.accounts add column if not exists last_item_day date;

create or replace function public.account_json(a public.accounts) returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object('username', a.username, 'outfit', a.outfit, 'best_score', a.best_score, 'has_email', a.email is not null,
                            'tokens', a.tokens, 'bonus', a.bonus_items, 'item_today', a.last_item_day = current_date)
$$;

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
    if need > a.best_score and not a.bonus_items @> jsonb_build_array(jsonb_build_object('slot', slot, 'id', item_id))
    then raise exception 'That item is still locked'; end if;
    clean := clean || jsonb_build_object(slot, item_id);
  end loop;
  update accounts set outfit = clean where accounts.id = a.id returning * into a;
  return account_json(a);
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
     where i.value::int > a.best_score
       and not a.bonus_items @> jsonb_build_array(jsonb_build_object('slot', s.key, 'id', i.key))
     order by random() limit 1;
  end if;
  update accounts set last_slot_at = now(), slot_day = current_date, slot_today = today + won, tokens = tokens + won,
         bonus_items = case when prize is null then bonus_items else bonus_items || jsonb_build_array(prize) end,
         last_item_day = case when prize is null then last_item_day else current_date end
   where accounts.id = a.id returning * into a;
  return jsonb_build_object('tokens', won, 'jackpot', won = 25, 'item', prize,
                            'reason', case when today >= 60 then 'daily_cap' else null end, 'account', account_json(a));
end $$;
revoke all on function public.account_slot_pull(text) from public;
grant execute on function public.account_slot_pull(text) to anon, authenticated;
