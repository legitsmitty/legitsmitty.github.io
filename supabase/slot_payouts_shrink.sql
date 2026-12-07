-- Shrinks the free tip-jar slot machine payouts (applied to the smitty-pinball project, Dec 7 2026).
-- Before: ~3% for 25 tokens, ~25% for 1-5, a counted pull every 20s, 60 tokens a day.
-- Now:    1 in 100 for a 3-token jackpot, 1 in 20 for 1 token, a counted pull every 60s, 3 tokens a day.
-- The daily free clothing item on the first pull is unchanged.
create or replace function public.account_slot_pull(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a public.accounts := session_account(p_token); r double precision := random(); won int := 0; today int; prize jsonb := null; jack boolean := false;
begin
  if a.last_slot_at is not null and a.last_slot_at > now() - interval '60 seconds' then
    return jsonb_build_object('tokens', 0, 'reason', 'cooldown', 'account', account_json(a));
  end if;
  today := case when a.slot_day = current_date then a.slot_today else 0 end;
  if r < 0.01 then won := 3; jack := true; elsif r < 0.06 then won := 1; end if;
  won := greatest(0, least(won, 3 - today));
  if won = 0 then jack := false; end if;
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
  return jsonb_build_object('tokens', won, 'jackpot', jack, 'item', prize,
                            'reason', case when today >= 3 then 'daily_cap' else null end, 'account', account_json(a));
end $$;
