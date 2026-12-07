-- Album Quest: the album-making game at /albumquest/. Run after accounts.sql and token_shop.sql.
-- Uses the same accounts and session tokens as My Character, so one login covers the whole site.
-- Nothing here is readable or writable directly: everything goes through the functions below.

create table if not exists public.aq_albums (
  account_id bigint primary key references public.accounts(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create table if not exists public.aq_songs (
  account_id bigint not null references public.accounts(id) on delete cascade,
  id text not null,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (account_id, id)
);
-- mood board pictures, resized in the browser to a small JPEG/WebP data URL before upload
create table if not exists public.aq_images (
  id bigint generated always as identity primary key,
  account_id bigint not null references public.accounts(id) on delete cascade,
  song_id text not null,
  data text not null,
  created_at timestamptz not null default now()
);
create index if not exists aq_images_song on public.aq_images (account_id, song_id);
-- each reward can be earned once (key), and Album Quest pays at most 15 tokens a day
create table if not exists public.aq_rewards (
  account_id bigint not null references public.accounts(id) on delete cascade,
  key text not null,
  tokens int not null,
  at timestamptz not null default now(),
  primary key (account_id, key)
);

alter table public.aq_albums enable row level security;
alter table public.aq_songs enable row level security;
alter table public.aq_images enable row level security;
alter table public.aq_rewards enable row level security;
revoke all on public.aq_albums, public.aq_songs, public.aq_images, public.aq_rewards from anon, authenticated;

create or replace function public.aq_load(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a public.accounts := session_account(p_token);
begin
  return jsonb_build_object(
    'account', account_json(a),
    'album', coalesce((select data from aq_albums where account_id = a.id), '{}'::jsonb),
    'songs', coalesce((select jsonb_agg(data || jsonb_build_object('id', id)) from aq_songs where account_id = a.id), '[]'::jsonb),
    'images', coalesce((select jsonb_object_agg(song_id, n) from (select song_id, count(*) n from aq_images where account_id = a.id group by song_id) c), '{}'::jsonb),
    'earned_today', coalesce((select sum(tokens) from aq_rewards where account_id = a.id and at > date_trunc('day', now())), 0)
  );
end $$;

create or replace function public.aq_save_album(p_token text, p_data jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare a public.accounts := session_account(p_token);
begin
  if jsonb_typeof(p_data) <> 'object' or pg_column_size(p_data) > 200000 then raise exception 'Album data too big'; end if;
  insert into aq_albums(account_id, data) values (a.id, p_data)
  on conflict (account_id) do update set data = excluded.data, updated_at = now();
end $$;

create or replace function public.aq_save_song(p_token text, p_id text, p_data jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare a public.accounts := session_account(p_token);
begin
  if p_id !~ '^[a-z0-9]{4,40}$' then raise exception 'Bad song id'; end if;
  if jsonb_typeof(p_data) <> 'object' or pg_column_size(p_data) > 300000 then raise exception 'Song is too big to save'; end if;
  if not exists (select 1 from aq_songs where account_id = a.id and id = p_id)
     and (select count(*) from aq_songs where account_id = a.id) >= 300 then raise exception 'That is a lot of songs. Remove a few first'; end if;
  insert into aq_songs(account_id, id, data) values (a.id, p_id, p_data - 'id')
  on conflict (account_id, id) do update set data = excluded.data, updated_at = now();
end $$;

create or replace function public.aq_delete_song(p_token text, p_id text) returns void
language plpgsql security definer set search_path = public as $$
declare a public.accounts := session_account(p_token);
begin
  delete from aq_images where account_id = a.id and song_id = p_id;
  delete from aq_songs where account_id = a.id and id = p_id;
end $$;

create or replace function public.aq_images(p_token text, p_song text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a public.accounts := session_account(p_token);
begin
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'data', data) order by id)
                     from aq_images where account_id = a.id and song_id = p_song), '[]'::jsonb);
end $$;

create or replace function public.aq_add_image(p_token text, p_song text, p_data text) returns bigint
language plpgsql security definer set search_path = public as $$
declare a public.accounts := session_account(p_token); new_id bigint;
begin
  if p_data !~ '^data:image/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$' then raise exception 'That is not a picture'; end if;
  if octet_length(p_data) > 450000 then raise exception 'Picture is too big'; end if;
  if not exists (select 1 from aq_songs where account_id = a.id and id = p_song) then raise exception 'Save the song first'; end if;
  if (select count(*) from aq_images where account_id = a.id and song_id = p_song) >= 40 then raise exception 'Mood board is full (40 pictures)'; end if;
  if (select count(*) from aq_images where account_id = a.id) >= 600 then raise exception 'You are out of picture space'; end if;
  insert into aq_images(account_id, song_id, data) values (a.id, p_song, p_data) returning id into new_id;
  return new_id;
end $$;

create or replace function public.aq_delete_image(p_token text, p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare a public.accounts := session_account(p_token);
begin
  delete from aq_images where account_id = a.id and id = p_id;
end $$;

-- pay tokens for real progress: each key pays once, and only so much a day
create or replace function public.aq_reward(p_token text, p_key text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a public.accounts := session_account(p_token); amt int; today int;
begin
  if p_key !~ '^(quest|stage|landmark|streak|first):[a-z0-9:_-]{1,80}$' then raise exception 'Bad reward'; end if;
  amt := case split_part(p_key, ':', 1) when 'landmark' then 3 when 'streak' then 2 when 'first' then 2 else 1 end;
  if exists (select 1 from aq_rewards where account_id = a.id and key = p_key) then
    return jsonb_build_object('tokens', 0, 'reason', 'already', 'account', account_json(a));
  end if;
  today := coalesce((select sum(tokens) from aq_rewards where account_id = a.id and at > date_trunc('day', now())), 0);
  amt := greatest(0, least(amt, 15 - today));
  insert into aq_rewards(account_id, key, tokens) values (a.id, p_key, amt);
  if amt > 0 then update accounts set tokens = tokens + amt where accounts.id = a.id returning * into a; end if;
  return jsonb_build_object('tokens', amt, 'reason', case when amt = 0 then 'daily_cap' else null end, 'account', account_json(a));
end $$;

do $$ declare f text; begin
  foreach f in array array['aq_load(text)','aq_save_album(text,jsonb)','aq_save_song(text,text,jsonb)','aq_delete_song(text,text)',
                           'aq_images(text,text)','aq_add_image(text,text,text)','aq_delete_image(text,bigint)','aq_reward(text,text)'] loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
end $$;
