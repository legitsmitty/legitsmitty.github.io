-- Pinball coins bank at most 5 tokens a day per account (applied to the smitty-pinball project, Dec 7 2026).
-- Before: up to 30 tokens a game, no daily limit.
alter table public.accounts add column if not exists pinball_token_day date;
alter table public.accounts add column if not exists pinball_tokens_today integer not null default 0;

create or replace function public.account_record_score(p_token text, p_score integer, p_tokens integer default 0) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a public.accounts := session_account(p_token); today int; got int;
begin
  if p_score is null or p_score < 0 or p_score > 5000000 then raise exception 'bad score'; end if;
  today := case when a.pinball_token_day = current_date then a.pinball_tokens_today else 0 end;
  got := greatest(0, least(coalesce(p_tokens, 0), 5 - today));
  update accounts set best_score = greatest(best_score, p_score), tokens = tokens + got,
         pinball_token_day = current_date, pinball_tokens_today = today + got
   where accounts.id = a.id returning * into a;
  return jsonb_build_object('account', account_json(a), 'unlocked', '[]'::jsonb, 'tokens_added', got,
                            'daily_cap', today + got >= 5);
end $$;
