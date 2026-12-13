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

-- Take a stage or quest reward back when someone un-clicks it. Deletes the reward row
-- (so it can be earned again later) and removes the tokens, never going below zero.
create or replace function public.aq_unreward(p_token text, p_key text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a public.accounts := session_account(p_token); amt int;
begin
  if p_key !~ '^(quest|stage):[a-z0-9:_-]{1,80}$' then raise exception 'Bad reward'; end if;
  delete from aq_rewards where account_id = a.id and key = p_key returning tokens into amt;
  amt := coalesce(amt, 0);
  if amt > 0 then update accounts set tokens = greatest(0, tokens - amt) where accounts.id = a.id returning * into a; end if;
  return jsonb_build_object('tokens', amt, 'account', account_json(a));
end $$;
revoke all on function public.aq_unreward(text,text) from public;
grant execute on function public.aq_unreward(text,text) to anon, authenticated;

do $$ declare f text; begin
  foreach f in array array['aq_load(text)','aq_save_album(text,jsonb)','aq_save_song(text,text,jsonb)','aq_delete_song(text,text)',
                           'aq_images(text,text)','aq_add_image(text,text,text)','aq_delete_image(text,bigint)','aq_reward(text,text)'] loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
end $$;

-- ===================== Album Quest audio: lossless FLAC in Supabase Storage =====================
-- The browser turns each WAV into FLAC (same quality, about half the size) and uploads it here.
-- The free plan caps a file at 50 MB and storage at 1 GB, so each account gets 900 MB of audio.
-- Uploads and deletes are only allowed for a path that one of the functions below has just
-- handed out (it expires after 30 minutes). The bucket is public, but every path starts with
-- a random 32-character folder, so a song can only be heard by someone who has its link.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('aq-audio', 'aq-audio', true, 52428800, array['audio/flac'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create table if not exists public.aq_audio (
  path text primary key,
  account_id bigint not null references public.accounts(id) on delete cascade,
  song_id text not null,
  bytes bigint not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists public.aq_audio_ops (
  path text primary key,
  account_id bigint not null references public.accounts(id) on delete cascade,
  song_id text not null,
  op text not null check (op in ('up', 'del')),
  expires timestamptz not null default now() + interval '30 minutes'
);
alter table public.aq_audio enable row level security;
alter table public.aq_audio_ops enable row level security;
revoke all on public.aq_audio, public.aq_audio_ops from anon, authenticated;

create or replace function public.aq_audio_op_ok(p_name text, p_op text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from aq_audio_ops where path = p_name and op = p_op and expires > now());
$$;
revoke all on function public.aq_audio_op_ok(text, text) from public;
grant execute on function public.aq_audio_op_ok(text, text) to anon, authenticated;

drop policy if exists "aq audio upload" on storage.objects;
create policy "aq audio upload" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'aq-audio' and public.aq_audio_op_ok(name, 'up'));
drop policy if exists "aq audio see" on storage.objects;
create policy "aq audio see" on storage.objects for select to anon, authenticated
  using (bucket_id = 'aq-audio' and (public.aq_audio_op_ok(name, 'up') or public.aq_audio_op_ok(name, 'del')));
drop policy if exists "aq audio delete" on storage.objects;
create policy "aq audio delete" on storage.objects for delete to anon, authenticated
  using (bucket_id = 'aq-audio' and public.aq_audio_op_ok(name, 'del'));

create or replace function public.aq_audio_begin(p_token text, p_song text, p_bytes bigint) returns text
language plpgsql security definer set search_path = public as $$
declare a public.accounts := session_account(p_token); p text;
begin
  if not exists (select 1 from aq_songs where account_id = a.id and id = p_song) then raise exception 'Save the song first'; end if;
  if p_bytes is null or p_bytes <= 0 or p_bytes > 52428800 then raise exception 'Audio files have to be 50 MB or less'; end if;
  if coalesce((select sum(bytes) from aq_audio where account_id = a.id), 0) + p_bytes > 943718400 then
    raise exception 'You are out of audio space (900 MB). Delete some old versions first'; end if;
  delete from aq_audio_ops where expires < now();
  p := replace(gen_random_uuid()::text, '-', '') || '/' || p_song || '.flac';
  insert into aq_audio_ops(path, account_id, song_id, op) values (p, a.id, p_song, 'up');
  return p;
end $$;

create or replace function public.aq_audio_finish(p_token text, p_path text) returns jsonb
language plpgsql security definer set search_path = public, storage as $$
declare a public.accounts := session_account(p_token); o record; sz bigint;
begin
  select * into o from aq_audio_ops where path = p_path and account_id = a.id and op = 'up';
  if not found then raise exception 'That upload expired. Try again'; end if;
  select coalesce((metadata->>'size')::bigint, 0) into sz from storage.objects where bucket_id = 'aq-audio' and name = p_path;
  if not found then raise exception 'The upload did not arrive. Try again'; end if;
  insert into aq_audio(path, account_id, song_id, bytes) values (p_path, a.id, o.song_id, sz) on conflict (path) do nothing;
  delete from aq_audio_ops where path = p_path;
  return jsonb_build_object('path', p_path, 'bytes', sz,
    'used', (select coalesce(sum(bytes), 0) from aq_audio where account_id = a.id));
end $$;

create or replace function public.aq_audio_remove(p_token text, p_path text) returns void
language plpgsql security definer set search_path = public as $$
declare a public.accounts := session_account(p_token); s text;
begin
  select song_id into s from aq_audio where path = p_path and account_id = a.id;
  if not found then return; end if;
  delete from aq_audio where path = p_path;
  insert into aq_audio_ops(path, account_id, song_id, op) values (p_path, a.id, s, 'del')
  on conflict (path) do update set op = 'del', expires = now() + interval '30 minutes';
end $$;

create or replace function public.aq_audio_used(p_token text) returns bigint
language plpgsql security definer set search_path = public as $$
declare a public.accounts := session_account(p_token);
begin
  return coalesce((select sum(bytes) from aq_audio where account_id = a.id), 0);
end $$;

do $$ declare f text; begin
  foreach f in array array['aq_audio_begin(text,text,bigint)','aq_audio_finish(text,text)','aq_audio_remove(text,text)','aq_audio_used(text)'] loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
end $$;

-- Share links: a public, read-only view of a record (progress plus the current version of each song with its tape deck effects).
-- Off until the player turns it on. Lyrics, notes, tasks and pictures are never included.
create table if not exists public.aq_shares (
  slug text primary key,
  account_id bigint not null unique references public.accounts(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.aq_shares enable row level security;
revoke all on public.aq_shares from anon, authenticated;

create or replace function public.aq_share_status(p_token text) returns text
language plpgsql security definer set search_path = public as $$
declare a public.accounts := session_account(p_token);
begin
  return (select slug from aq_shares where account_id = a.id);
end $$;

create or replace function public.aq_share_start(p_token text) returns text
language plpgsql security definer set search_path = public as $$
declare a public.accounts := session_account(p_token); s text;
begin
  select slug into s from aq_shares where account_id = a.id;
  if s is null then
    s := substr(replace(gen_random_uuid()::text, '-', ''), 1, 16);
    insert into aq_shares(slug, account_id) values (s, a.id);
  end if;
  return s;
end $$;

create or replace function public.aq_share_stop(p_token text) returns void
language plpgsql security definer set search_path = public as $$
declare a public.accounts := session_account(p_token);
begin
  delete from aq_shares where account_id = a.id;
end $$;

create or replace function public.aq_share_get(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare aid bigint; al jsonb;
begin
  if p_slug !~ '^[a-f0-9]{16}$' then raise exception 'That share link does not work'; end if;
  select account_id into aid from aq_shares where slug = p_slug;
  if aid is null then raise exception 'That share link is turned off'; end if;
  select data into al from aq_albums where account_id = aid;
  return jsonb_build_object(
    'artist', (select username from accounts where id = aid),
    'outfit', (select outfit from accounts where id = aid),
    'album', jsonb_build_object('title', al->'title', 'release', al->'release', 'sched', al->'sched'),
    'songs', coalesce((select jsonb_agg(jsonb_build_object(
        'id', id, 'title', data->'title', 'order', data->'order', 'lead', data->'lead', 'inAlbum', true,
        'lv', data->'lv', 'lvv', data->'lvv', 'p', data->'p', 'fx', data->'fx',
        'audio', coalesce((select jsonb_build_array(v - 'name') from jsonb_array_elements(case when jsonb_typeof(data->'audio') = 'array' then data->'audio' else '[]'::jsonb end) v
                           where v->>'path' = data->>'play' limit 1),
                          case when jsonb_array_length(case when jsonb_typeof(data->'audio') = 'array' then data->'audio' else '[]'::jsonb end) > 0
                               then jsonb_build_array((data->'audio'->-1) - 'name') else '[]'::jsonb end)
      ) order by (data->>'order')::numeric nulls last)
      from aq_songs where account_id = aid and (data->>'inAlbum')::boolean is true), '[]'::jsonb)
  );
end $$;
grant execute on function public.aq_share_get(text) to anon, authenticated;

-- Share options, listeners' notes and mixes (added Dec 2026)
alter table public.aq_shares add column if not exists comments boolean not null default false;
alter table public.aq_shares add column if not exists opts jsonb not null default '{"downloads":true,"release":true,"progress":true,"songprog":true}'::jsonb;

create table if not exists public.aq_share_comments (
  id bigserial primary key,
  account_id bigint not null references public.accounts(id) on delete cascade,
  song_id text not null,
  t numeric,
  name text not null,
  body text not null default '',
  fx jsonb,
  created_at timestamptz not null default now()
);
create index if not exists aq_share_comments_acct on public.aq_share_comments(account_id, created_at);
alter table public.aq_share_comments enable row level security;
revoke all on public.aq_share_comments from anon, authenticated;

drop function if exists public.aq_share_status(text);
create or replace function public.aq_share_status(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a public.accounts := session_account(p_token); r record;
begin
  select slug, comments, opts into r from aq_shares where account_id = a.id;
  if r.slug is null then return null; end if;
  return jsonb_build_object('slug', r.slug, 'comments', r.comments, 'opts', r.opts);
end $$;

create or replace function public.aq_share_set_comments(p_token text, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
declare a public.accounts := session_account(p_token);
begin
  update aq_shares set comments = coalesce(p_on, false) where account_id = a.id;
end $$;

create or replace function public.aq_share_set_opts(p_token text, p_opts jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare a public.accounts := session_account(p_token);
begin
  update aq_shares set opts = jsonb_build_object(
    'downloads', coalesce((p_opts->>'downloads')::boolean, true),
    'release',   coalesce((p_opts->>'release')::boolean, true),
    'progress',  coalesce((p_opts->>'progress')::boolean, true),
    'songprog',  coalesce((p_opts->>'songprog')::boolean, true))
  where account_id = a.id;
end $$;

create or replace function public.aq_share_comment(p_slug text, p_song text, p_t numeric, p_name text, p_body text, p_fx jsonb default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare aid bigint; on_ boolean; n text := btrim(coalesce(p_name, '')); b text := btrim(coalesce(p_body, '')); new_id bigint;
begin
  if p_slug !~ '^[a-f0-9]{16}$' then raise exception 'That share link does not work'; end if;
  select account_id, comments into aid, on_ from aq_shares where slug = p_slug;
  if aid is null then raise exception 'That share link is turned off'; end if;
  if not on_ then raise exception 'Comments are turned off for this record'; end if;
  if length(n) < 1 or length(n) > 30 then raise exception 'Add your name (up to 30 letters)'; end if;
  if p_fx is not null and (jsonb_typeof(p_fx) <> 'object' or length(p_fx::text) > 2000) then raise exception 'Those settings did not come through'; end if;
  if p_fx is null and (length(b) < 1) then raise exception 'Write something first'; end if;
  if length(b) > 500 then raise exception 'Comments can be up to 500 letters'; end if;
  if not exists (select 1 from aq_songs where account_id = aid and id = p_song and (data->>'inAlbum')::boolean is true) then raise exception 'That song is not on the record'; end if;
  if (select count(*) from aq_share_comments where account_id = aid) >= 2000 then raise exception 'This record has a full guest book'; end if;
  if (select count(*) from aq_share_comments where account_id = aid and created_at > now() - interval '1 minute') >= 20 then raise exception 'Slow down a little and try again in a minute'; end if;
  insert into aq_share_comments(account_id, song_id, t, name, body, fx)
  values (aid, p_song, case when p_t is null or p_t < 0 then null else round(p_t, 1) end, n, b, p_fx) returning id into new_id;
  return jsonb_build_object('id', new_id);
end $$;

create or replace function public.aq_comments_mine(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a public.accounts := session_account(p_token);
begin
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'song', song_id, 't', t, 'name', name, 'body', body, 'fx', fx, 'at', created_at) order by created_at)
    from aq_share_comments where account_id = a.id), '[]'::jsonb);
end $$;

create or replace function public.aq_comment_delete(p_token text, p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare a public.accounts := session_account(p_token);
begin
  delete from aq_share_comments where id = p_id and account_id = a.id;
end $$;

create or replace function public.aq_share_get(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare aid bigint; al jsonb; on_ boolean; o jsonb; showlv boolean;
begin
  if p_slug !~ '^[a-f0-9]{16}$' then raise exception 'That share link does not work'; end if;
  select account_id, comments, opts into aid, on_, o from aq_shares where slug = p_slug;
  if aid is null then raise exception 'That share link is turned off'; end if;
  o := coalesce(o, '{}'::jsonb);
  showlv := coalesce((o->>'progress')::boolean, true) or coalesce((o->>'songprog')::boolean, true);
  select data into al from aq_albums where account_id = aid;
  return jsonb_build_object(
    'artist', (select username from accounts where id = aid),
    'outfit', (select outfit from accounts where id = aid),
    'opts', jsonb_build_object('downloads', coalesce((o->>'downloads')::boolean, true), 'release', coalesce((o->>'release')::boolean, true),
                               'progress', coalesce((o->>'progress')::boolean, true), 'songprog', coalesce((o->>'songprog')::boolean, true)),
    'comments_on', on_,
    'comments', case when on_ then coalesce((select jsonb_agg(jsonb_build_object('id', id, 'song', song_id, 't', t, 'name', name, 'body', body, 'fx', fx is not null, 'at', created_at) order by created_at)
                  from aq_share_comments where account_id = aid), '[]'::jsonb) else '[]'::jsonb end,
    'album', jsonb_build_object('title', al->'title',
                                'release', case when coalesce((o->>'release')::boolean, true) then al->'release' else null end,
                                'sched', case when showlv then al->'sched' else null end),
    'songs', coalesce((select jsonb_agg(jsonb_build_object(
        'id', id, 'title', data->'title', 'order', data->'order', 'lead', data->'lead', 'inAlbum', true,
        'lv', case when showlv then data->'lv' else null end, 'lvv', case when showlv then data->'lvv' else null end, 'p', case when showlv then data->'p' else null end,
        'fx', data->'shareFx',
        'audio', coalesce((select jsonb_build_array(v - 'name') from jsonb_array_elements(case when jsonb_typeof(data->'audio') = 'array' then data->'audio' else '[]'::jsonb end) v
                           where v->>'path' = data->>'play' limit 1),
                          case when jsonb_array_length(case when jsonb_typeof(data->'audio') = 'array' then data->'audio' else '[]'::jsonb end) > 0
                               then jsonb_build_array((data->'audio'->-1) - 'name') else '[]'::jsonb end)
      ) order by (data->>'order')::numeric nulls last)
      from aq_songs where account_id = aid and (data->>'inAlbum')::boolean is true), '[]'::jsonb)
  );
end $$;

do $$ declare f text; begin
  foreach f in array array['aq_share_status(text)','aq_share_set_comments(text,boolean)','aq_share_set_opts(text,jsonb)',
    'aq_share_comment(text,text,numeric,text,text,jsonb)','aq_comments_mine(text)','aq_comment_delete(text,bigint)'] loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
end $$;

-- ===== Shop, ring tokens and islands in the sky (Dec 2026) =====
-- Album Quest shop: more outfits, island decorations, plane gear, tape deck looks and tapes; ring coins; islands in the sky
create or replace function public.closet_items() returns jsonb language sql immutable set search_path = public as $$
  select '{"skin":{"s1":0,"s2":0,"s3":0,"s4":0,"s5":0},"hairColor":{"brown":0,"black":0,"blonde":0,"ginger":0,"gray":0},"hair":{"shaggy":0,"buzz":0,"bald":0,"long":0,"mullet":1,"wild":4},"hat":{"none":0,"beanie":0,"trucker":0,"cowboy":2,"legithat":2,"bucket":2,"partyhat":5,"crown":8},"top":{"tee":0,"hoodie":0,"flannel":1,"pearlsnap":2,"lovels":2,"albumtee":3,"denim":3,"bowling":4,"redshirt":4,"rhinestone":5},"bottom":{"jeans":0,"shorts":0,"blackjeans":1,"camo":3,"overalls":3,"rhinepants":5},"shoes":{"sneakers":0,"flipflops":1,"boots":2,"muddy":4},"face":{"none":0,"glasses":0,"shades":1,"stache":2,"bandana":2,"beard":3},"held":{"none":0,"mic":0,"coffee":1,"guitar":3,"banjo":4,"jug":4,"cig":5,"tnt":5},"habit":{"mix":0,"smoke":0,"gum":0,"sleepy":0},"aqdeco":{"palms":2,"flag":2,"dog":3,"windmill":4,"balloon":5,"lighthouse":6},"aqplane":{"red":0,"gold":2,"camo":2,"midnight":3,"rainbow":5},"aqtrail":{"smoke":0,"sparkle":2,"hearts":3,"rainbow":4},"aqengine":{"prop":0,"turbo":3,"jet":6},"aqdeck":{"classic":0,"walnut":2,"sunburst":3,"chrome":4,"neon":5},"aqtape":{"reel":3,"vhs":4}}'::jsonb
$$;

-- account_save_outfit only keeps the character slots, so the Album Quest gear slots never end up in an outfit
create or replace function public.account_save_outfit(p_token text, p_outfit jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a public.accounts := session_account(p_token); items jsonb := closet_items(); slot text; item_id text; clean jsonb := '{}'::jsonb;
begin
  if a.email is null then raise exception 'Add your email first'; end if;
  for slot in select jsonb_object_keys(items) loop
    if slot like 'aq%' then continue; end if;
    item_id := p_outfit ->> slot;
    if item_id is null then continue; end if;
    if items -> slot ->> item_id is null then raise exception 'Unknown item'; end if;
    if not owns(a, slot, item_id) then raise exception 'Buy that item first'; end if;
    clean := clean || jsonb_build_object(slot, item_id);
  end loop;
  update accounts set outfit = clean where accounts.id = a.id returning * into a;
  return account_json(a);
end $$;

-- rings in the flying game pay 1 coin each, up to 5 a day (inside the usual 15 a day)
create or replace function public.aq_reward(p_token text, p_key text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a public.accounts := session_account(p_token); amt int; today int; rings int;
begin
  if p_key !~ '^(quest|stage|landmark|streak|first|ring):[a-z0-9:_-]{1,80}$' then raise exception 'Bad reward'; end if;
  amt := case split_part(p_key, ':', 1) when 'landmark' then 3 when 'streak' then 2 when 'first' then 2 else 1 end;
  if exists (select 1 from aq_rewards where account_id = a.id and key = p_key) then
    return jsonb_build_object('tokens', 0, 'reason', 'already', 'account', account_json(a));
  end if;
  if split_part(p_key, ':', 1) = 'ring' then
    if p_key !~ '^ring:[0-9]{8}:[0-9]{1,2}$' or split_part(p_key, ':', 2) <> to_char(now(), 'YYYYMMDD') then raise exception 'Bad reward'; end if;
    rings := (select count(*) from aq_rewards where account_id = a.id and key like 'ring:%' and tokens > 0 and at > date_trunc('day', now()));
    if rings >= 5 then return jsonb_build_object('tokens', 0, 'reason', 'ring_cap', 'account', account_json(a)); end if;
  end if;
  today := coalesce((select sum(tokens) from aq_rewards where account_id = a.id and at > date_trunc('day', now())), 0);
  amt := greatest(0, least(amt, 15 - today));
  insert into aq_rewards(account_id, key, tokens) values (a.id, p_key, amt);
  if amt > 0 then update accounts set tokens = tokens + amt where accounts.id = a.id returning * into a; end if;
  return jsonb_build_object('tokens', amt, 'reason', case when amt = 0 then 'daily_cap' else null end, 'account', account_json(a));
end $$;

-- share options: "public" (show my island off in the distance for other players) is off unless the owner turns it on
create or replace function public.aq_share_set_opts(p_token text, p_opts jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare a public.accounts := session_account(p_token);
begin
  update aq_shares set opts = jsonb_build_object(
    'downloads', coalesce((p_opts->>'downloads')::boolean, true),
    'release',   coalesce((p_opts->>'release')::boolean, true),
    'progress',  coalesce((p_opts->>'progress')::boolean, true),
    'songprog',  coalesce((p_opts->>'songprog')::boolean, true),
    'public',    coalesce((p_opts->>'public')::boolean, false))
  where account_id = a.id;
end $$;

-- the decorations someone has bought and put out, for drawing their island
create or replace function public.aq_deco_of(p_aid bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_agg(d) from accounts ac, aq_albums al, jsonb_array_elements_text(case when jsonb_typeof(al.data->'deco') = 'array' then al.data->'deco' else '[]'::jsonb end) d
    where ac.id = p_aid and al.account_id = p_aid and closet_items() -> 'aqdeco' ? d and owns(ac, 'aqdeco', d)), '[]'::jsonb)
$$;
revoke all on function public.aq_deco_of(bigint) from public, anon, authenticated;

-- islands of friends (share links you have opened) that are still shared, and players who chose to be seen
create or replace function public.aq_islands(p_slugs text[]) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  return jsonb_build_object(
    'friends', coalesce((select jsonb_agg(jsonb_build_object('slug', s.slug, 'artist', ac.username, 'title', al.data->'title', 'deco', aq_deco_of(s.account_id)))
       from aq_shares s join accounts ac on ac.id = s.account_id left join aq_albums al on al.account_id = s.account_id
       where s.slug = any(coalesce(p_slugs[1:24], '{}'))), '[]'::jsonb),
    'public', coalesce((select jsonb_agg(x) from (select jsonb_build_object('slug', s.slug, 'artist', ac.username, 'title', al.data->'title', 'deco', aq_deco_of(s.account_id)) x
       from aq_shares s join accounts ac on ac.id = s.account_id left join aq_albums al on al.account_id = s.account_id
       where coalesce((s.opts->>'public')::boolean, false) order by random() limit 6) q), '[]'::jsonb));
end $$;
grant execute on function public.aq_islands(text[]) to anon, authenticated;

create or replace function public.aq_share_get(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare aid bigint; al jsonb; on_ boolean; o jsonb; showlv boolean;
begin
  if p_slug !~ '^[a-f0-9]{16}$' then raise exception 'That share link does not work'; end if;
  select account_id, comments, opts into aid, on_, o from aq_shares where slug = p_slug;
  if aid is null then raise exception 'That share link is turned off'; end if;
  o := coalesce(o, '{}'::jsonb);
  showlv := coalesce((o->>'progress')::boolean, true) or coalesce((o->>'songprog')::boolean, true);
  select data into al from aq_albums where account_id = aid;
  return jsonb_build_object(
    'artist', (select username from accounts where id = aid),
    'outfit', (select outfit from accounts where id = aid),
    'opts', jsonb_build_object('downloads', coalesce((o->>'downloads')::boolean, true), 'release', coalesce((o->>'release')::boolean, true),
                               'progress', coalesce((o->>'progress')::boolean, true), 'songprog', coalesce((o->>'songprog')::boolean, true), 'public', coalesce((o->>'public')::boolean, false)),
    'comments_on', on_,
    'deco', aq_deco_of(aid),
    'comments', case when on_ then coalesce((select jsonb_agg(jsonb_build_object('id', id, 'song', song_id, 't', t, 'name', name, 'body', body, 'fx', fx is not null, 'at', created_at) order by created_at)
                  from aq_share_comments where account_id = aid), '[]'::jsonb) else '[]'::jsonb end,
    'album', jsonb_build_object('title', al->'title',
                                'release', case when coalesce((o->>'release')::boolean, true) then al->'release' else null end,
                                'sched', case when showlv then al->'sched' else null end),
    'songs', coalesce((select jsonb_agg(jsonb_build_object(
        'id', id, 'title', data->'title', 'order', data->'order', 'lead', data->'lead', 'inAlbum', true,
        'lv', case when showlv then data->'lv' else null end, 'lvv', case when showlv then data->'lvv' else null end, 'p', case when showlv then data->'p' else null end,
        'fx', data->'shareFx',
        'audio', coalesce((select jsonb_build_array(v - 'name') from jsonb_array_elements(case when jsonb_typeof(data->'audio') = 'array' then data->'audio' else '[]'::jsonb end) v
                           where v->>'path' = data->>'play' limit 1),
                          case when jsonb_array_length(case when jsonb_typeof(data->'audio') = 'array' then data->'audio' else '[]'::jsonb end) > 0
                               then jsonb_build_array((data->'audio'->-1) - 'name') else '[]'::jsonb end)
      ) order by (data->>'order')::numeric nulls last)
      from aq_songs where account_id = aid and (data->>'inAlbum')::boolean is true), '[]'::jsonb)
  );
end $$;

-- Samply import: each player can connect their own Samply API token. The token stays server-side:
-- the browser can save, check and clear it, and only the aq-samply edge function (service role) can read it.
create table if not exists public.aq_samply (
  account_id bigint primary key references public.accounts(id) on delete cascade,
  key text not null,
  connected_at timestamptz not null default now()
);
alter table public.aq_samply enable row level security;
revoke all on public.aq_samply from anon, authenticated;

create or replace function public.aq_samply_set(p_token text, p_key text) returns void
language plpgsql security definer set search_path = public as $$
declare a public.accounts := session_account(p_token);
begin
  if p_key is null or length(p_key) < 10 or length(p_key) > 400 then raise exception 'That does not look like a Samply token'; end if;
  insert into aq_samply(account_id, key) values (a.id, p_key)
  on conflict (account_id) do update set key = excluded.key, connected_at = now();
end $$;

create or replace function public.aq_samply_status(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a public.accounts := session_account(p_token); t timestamptz;
begin
  select connected_at into t from aq_samply where account_id = a.id;
  return jsonb_build_object('connected', t is not null, 'at', t);
end $$;

create or replace function public.aq_samply_clear(p_token text) returns void
language plpgsql security definer set search_path = public as $$
declare a public.accounts := session_account(p_token);
begin
  delete from aq_samply where account_id = a.id;
end $$;

create or replace function public.aq_samply_key(p_token text) returns text
language plpgsql security definer set search_path = public as $$
declare a public.accounts := session_account(p_token);
begin
  return (select key from aq_samply where account_id = a.id);
end $$;

revoke all on function public.aq_samply_set(text,text) from public;
revoke all on function public.aq_samply_status(text) from public;
revoke all on function public.aq_samply_clear(text) from public;
revoke all on function public.aq_samply_key(text) from public, anon, authenticated;
grant execute on function public.aq_samply_set(text,text) to anon, authenticated;
grant execute on function public.aq_samply_status(text) to anon, authenticated;
grant execute on function public.aq_samply_clear(text) to anon, authenticated;
grant execute on function public.aq_samply_key(text) to service_role;
grant execute on function public.aq_samply_set(text,text) to service_role; -- the edge function saves the token after Samply accepts it


-- Album art: one square JPEG (data URL) per player, kept beside the album so the album row stays small.
-- It shows on the player's own record and on their share page, along with the album's theme colors.
alter table public.aq_albums add column if not exists art text;

create or replace function public.aq_art_set(p_token text, p_data text) returns void
language plpgsql security definer set search_path = public as $$
declare a public.accounts := session_account(p_token);
begin
  if p_data is not null and (p_data !~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$' or length(p_data) > 400000) then
    raise exception 'That picture did not work. Try a smaller JPEG or PNG'; end if;
  insert into aq_albums(account_id, art) values (a.id, p_data)
  on conflict (account_id) do update set art = excluded.art, updated_at = now();
end $$;

create or replace function public.aq_art_get(p_token text) returns text
language plpgsql stable security definer set search_path = public as $$
declare a public.accounts := session_account(p_token);
begin
  return (select art from aq_albums where account_id = a.id);
end $$;

revoke all on function public.aq_art_set(text,text) from public;
revoke all on function public.aq_art_get(text) from public;
grant execute on function public.aq_art_set(text,text) to anon, authenticated;
grant execute on function public.aq_art_get(text) to anon, authenticated;

-- share pages now carry the album art and theme
create or replace function public.aq_share_get(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare aid bigint; al jsonb; on_ boolean; o jsonb; showlv boolean;
begin
  if p_slug !~ '^[a-f0-9]{16}$' then raise exception 'That share link does not work'; end if;
  select account_id, comments, opts into aid, on_, o from aq_shares where slug = p_slug;
  if aid is null then raise exception 'That share link is turned off'; end if;
  o := coalesce(o, '{}'::jsonb);
  showlv := coalesce((o->>'progress')::boolean, true) or coalesce((o->>'songprog')::boolean, true);
  select data into al from aq_albums where account_id = aid;
  return jsonb_build_object(
    'artist', (select username from accounts where id = aid),
    'outfit', (select outfit from accounts where id = aid),
    'opts', jsonb_build_object('downloads', coalesce((o->>'downloads')::boolean, true), 'release', coalesce((o->>'release')::boolean, true),
                               'progress', coalesce((o->>'progress')::boolean, true), 'songprog', coalesce((o->>'songprog')::boolean, true), 'public', coalesce((o->>'public')::boolean, false)),
    'comments_on', on_,
    'deco', aq_deco_of(aid),
    'comments', case when on_ then coalesce((select jsonb_agg(jsonb_build_object('id', id, 'song', song_id, 't', t, 'name', name, 'body', body, 'fx', fx is not null, 'at', created_at) order by created_at)
                  from aq_share_comments where account_id = aid), '[]'::jsonb) else '[]'::jsonb end,
    'art', (select art from aq_albums where account_id = aid),
    'album', jsonb_build_object('title', al->'title', 'theme', al->'theme',
                                'release', case when coalesce((o->>'release')::boolean, true) then al->'release' else null end,
                                'sched', case when showlv then al->'sched' else null end),
    'songs', coalesce((select jsonb_agg(jsonb_build_object(
        'id', id, 'title', data->'title', 'order', data->'order', 'lead', data->'lead', 'inAlbum', true,
        'lv', case when showlv then data->'lv' else null end, 'lvv', case when showlv then data->'lvv' else null end, 'p', case when showlv then data->'p' else null end,
        'fx', data->'shareFx',
        'audio', coalesce((select jsonb_build_array(v - 'name') from jsonb_array_elements(case when jsonb_typeof(data->'audio') = 'array' then data->'audio' else '[]'::jsonb end) v
                           where v->>'path' = data->>'play' limit 1),
                          case when jsonb_array_length(case when jsonb_typeof(data->'audio') = 'array' then data->'audio' else '[]'::jsonb end) > 0
                               then jsonb_build_array((data->'audio'->-1) - 'name') else '[]'::jsonb end)
      ) order by (data->>'order')::numeric nulls last)
      from aq_songs where account_id = aid and (data->>'inAlbum')::boolean is true), '[]'::jsonb)
  );
end $$;
