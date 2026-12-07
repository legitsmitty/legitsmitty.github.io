-- Legit Smitty guest book. Paste this whole thing into Supabase > SQL Editor and click Run (once).
-- Anyone can read the flyers. Nobody can write to the table directly: posts only go in
-- through submit_guestbook(), which enforces the same rules as the pinball high score notes.

create table if not exists public.guestbook (
  id bigint generated always as identity primary key,
  name text not null check (char_length(name) between 1 and 14),
  note text not null check (char_length(note) between 1 and 120),
  created_at timestamptz not null default now()
);

alter table public.guestbook enable row level security;
drop policy if exists "anyone can read the guest book" on public.guestbook;
create policy "anyone can read the guest book" on public.guestbook for select to anon, authenticated using (true);
grant select on public.guestbook to anon, authenticated;
revoke insert, update, delete on public.guestbook from anon, authenticated;

create or replace function public.submit_guestbook(p_name text, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare
  n text := left(btrim(coalesce(p_name, '')), 14);
  t text := left(btrim(coalesce(p_note, '')), 120);
  squashed text;
begin
  if n = '' then n := 'ANON'; end if;
  if t = '' then raise exception 'Write something on your flyer'; end if;

  -- no links, emails, @handles, phone numbers, keyboard mashing or promo spam
  if (n || ' ' || t) ~* '(https?://|www\.|\.(com|net|org|io|co|xyz|ru|ly|gg|me)\M|@[a-z0-9_]{2,})'
     or (n || ' ' || t) ~ '([0-9][[:space:]().-]*){7,}'
     or (n || ' ' || t) ~ '(.)\1{5,}'
     or (n || ' ' || t) ~* '\m(free|promo|discount|crypto|bitcoin|giveaway|followers|subscribe|click)\M'
  then raise exception 'No links, numbers or spam'; end if;

  -- no cussing or slurs (letters only, leetspeak folded, repeated letters squashed)
  squashed := regexp_replace(translate(lower(n || t), '0@1!|3457$', 'ooiiieasts'), '[^a-z]', '', 'g');
  squashed := regexp_replace(squashed, '(.)\1+', '\1', 'g');
  if squashed ~ '(fuck|fuk|fck|shit|bitch|cunt|pusy|whore|slut|fagot|niger|niga|retard|twat|porn|kike|chink|trany|motherf|onlyfans|jiz)'
  then raise exception 'Keep it clean'; end if;

  -- no reposting the same flyer, and no flooding the board
  if exists (select 1 from public.guestbook where lower(note) = lower(t) and created_at > now() - interval '1 day')
  then raise exception 'Already pinned'; end if;
  if (select count(*) from public.guestbook where created_at > now() - interval '1 minute') >= 5
  then raise exception 'Slow down'; end if;

  insert into public.guestbook (name, note) values (n, t);
end $$;

revoke all on function public.submit_guestbook(text, text) from public;
grant execute on function public.submit_guestbook(text, text) to anon, authenticated;
