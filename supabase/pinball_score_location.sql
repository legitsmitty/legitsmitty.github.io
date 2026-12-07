-- Optional "where ya from" on high scores (applied to the smitty-pinball project, Dec 7 2026).
alter table public.pinball_scores add column if not exists location text not null default '' check (char_length(location) <= 24);
-- submit_pinball_score(p_name, p_note, p_score, p_email, p_phone, p_opt_in, p_location) stores it (max 24 chars, no links);
-- the 6-argument version still works and saves no location.
