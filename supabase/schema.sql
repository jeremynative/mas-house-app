-- Ma's House app: hosted backend (Supabase / Postgres).
-- Run this once in the project's SQL Editor. The app talks to it when .env.local has
-- EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY (see src/lib/supabase.ts).
-- After your own first sign-in, make yourself the first admin (replace the address):
--   update profiles set role = 'admin' where id = (select id from auth.users where email = 'you@example.org');

create type app_role as enum ('visitor', 'alumni', 'admin');   -- order matters: later roles include earlier ones

-- One row per signed-in person. Sign-in is by emailed code or link (no passwords).
-- New accounts are visitors; an admin sets alumni/admin and links the artist page.
create table profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null check (length(name) between 1 and 80),
  role app_role not null default 'visitor',
  artist_slug text,                 -- mashouse.studio/artist/<slug>
  created_at timestamptz not null default now()
);

create function handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, name)
  values (new.id, left(coalesce(nullif(trim(new.raw_user_meta_data->>'name'), ''), split_part(new.email, '@', 1)), 80));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

-- What alumni have written for their artist page (shown in the app in place of the website text).
create table artist_pages (
  artist_slug text primary key,
  bio text, statement text, based_in text, website text, instagram text,
  updated_by uuid references profiles on delete set null, updated_at timestamptz not null default now()
);

create table channels (
  id text primary key check (id ~ '^[a-z0-9-]{1,60}$'),
  name text not null check (length(name) between 1 and 120),
  kind text not null check (kind in ('channel', 'visit')),
  about text,
  min_role app_role not null default 'visitor',
  artist text, visit_date text, archived boolean not null default false,
  created_by uuid references profiles on delete set null, created_at timestamptz not null default now()
);

create table messages (
  id bigint generated always as identity primary key,
  channel_id text not null references channels on delete cascade,
  author uuid not null references profiles on delete cascade,
  body text not null check (length(body) between 1 and 8000),
  as_house boolean not null default false,   -- an admin posting as Ma's House, not under their own name
  created_at timestamptz not null default now()
);
create index on messages (channel_id, created_at);

create table submissions (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('show', 'news')),
  title text not null, venue text, dates text, link text, details text,
  artist_slug text, author uuid not null references profiles on delete cascade, author_name text,
  status text not null default 'pending' check (status in ('pending', 'approved')),
  created_at timestamptz not null default now()
);

-- Row-level security: what each person may read and write.
alter table profiles enable row level security;
alter table artist_pages enable row level security;
alter table channels enable row level security;
alter table messages enable row level security;
alter table submissions enable row level security;

create function my_role() returns app_role language sql stable security definer set search_path = public as
  $$ select coalesce((select role from profiles where id = auth.uid()), 'visitor') $$;
create function my_slug() returns text language sql stable security definer set search_path = public as
  $$ select artist_slug from profiles where id = auth.uid() $$;
-- Studio visits are for alumni and admins; other rooms follow their own minimum role.
create function can_use(c channels) returns boolean language sql stable as
  $$ select my_role() >= c.min_role and (c.kind = 'channel' or my_role() >= 'alumni') $$;

create policy "read profiles" on profiles for select to authenticated using (true);
create policy "edit own name" on profiles for update to authenticated using (id = auth.uid())
  with check (id = auth.uid() and role = my_role() and artist_slug is not distinct from my_slug());
create policy "admins manage profiles" on profiles for update to authenticated using (my_role() = 'admin') with check (my_role() = 'admin');

create policy "read artist pages" on artist_pages for select using (true);
create policy "alumni write own page" on artist_pages for insert to authenticated
  with check ((my_role() = 'alumni' and artist_slug = my_slug()) or my_role() = 'admin');
create policy "alumni edit own page" on artist_pages for update to authenticated
  using ((my_role() = 'alumni' and artist_slug = my_slug()) or my_role() = 'admin')
  with check ((my_role() = 'alumni' and artist_slug = my_slug()) or my_role() = 'admin');

create policy "see channels for my role" on channels for select to authenticated using (can_use(channels));
create policy "members start studio visits" on channels for insert to authenticated
  with check (created_by = auth.uid() and ((kind = 'visit' and min_role = 'alumni' and my_role() >= 'alumni') or my_role() = 'admin'));
create policy "archive own visit or admin" on channels for update to authenticated
  using ((created_by = auth.uid() and kind = 'visit') or my_role() = 'admin')
  with check ((created_by = auth.uid() and kind = 'visit' and min_role = 'alumni') or my_role() = 'admin');

create policy "read messages in my channels" on messages for select to authenticated
  using (exists (select 1 from channels c where c.id = channel_id and can_use(c)));
create policy "post in open channels" on messages for insert to authenticated
  with check (author = auth.uid() and exists (select 1 from channels c where c.id = channel_id and can_use(c) and not c.archived));
create policy "only admins post as the house" on messages as restrictive for insert to authenticated
  with check (not as_house or my_role() = 'admin');
create policy "admins remove messages" on messages for delete to authenticated using (my_role() = 'admin');

create policy "read approved or own submissions" on submissions for select
  using (status = 'approved' or author = auth.uid() or my_role() = 'admin');
create policy "alumni submit" on submissions for insert to authenticated
  with check (author = auth.uid() and my_role() >= 'alumni' and status = 'pending');
create policy "admins review" on submissions for update to authenticated using (my_role() = 'admin') with check (my_role() = 'admin');
create policy "admins remove submissions" on submissions for delete to authenticated using (my_role() = 'admin');

-- Table access for the app's two kinds of caller; the policies above narrow it row by row.
grant select on artist_pages, submissions to anon;
grant select, update on profiles to authenticated;
grant select, insert, update on artist_pages, channels to authenticated;
grant select, insert, delete on messages to authenticated;
grant select, insert, update, delete on submissions to authenticated;

-- Settings every app reads by itself. 'station_url' is the address of the station on the house PC,
-- so visitors can scan artworks without typing anything. An admin sets it under Account > Save and test.
create table app_settings (key text primary key, value text not null, updated_at timestamptz not null default now());
alter table app_settings enable row level security;
create policy "read settings" on app_settings for select using (true);
create policy "admins add settings" on app_settings for insert to authenticated with check (my_role() = 'admin');
create policy "admins change settings" on app_settings for update to authenticated using (my_role() = 'admin') with check (my_role() = 'admin');
grant select on app_settings to anon, authenticated;
grant insert, update on app_settings to authenticated;

-- Live chat: new messages and room changes reach open apps as they happen.
alter publication supabase_realtime add table messages, channels;

insert into channels (id, name, kind, about, min_role) values
  ('general', 'general', 'channel', 'Everyone at Ma''s House', 'visitor'),
  ('opportunities', 'opportunities', 'channel', 'Open calls, grants and shows worth sharing', 'visitor'),
  ('alumni', 'alumni', 'channel', 'Resident alumni only', 'alumni'),
  ('house-team', 'house-team', 'channel', 'Staff and volunteers', 'admin');

-- Artworks an admin has marked as on view at the house (ids are the app's artwork ids).
create table if not exists on_view (artwork_id text primary key, added_at timestamptz not null default now());
alter table on_view enable row level security;
create policy "anyone reads on view" on on_view for select to anon, authenticated using (true);
create policy "admins mark on view" on on_view for insert to authenticated with check (my_role() = 'admin');
create policy "admins take off view" on on_view for delete to authenticated using (my_role() = 'admin');
grant select on on_view to anon, authenticated;
grant insert, delete on on_view to authenticated;

-- 2026-12-28: rough recordings artists make about their own artworks. Private: the artist and admins only.
create table if not exists artwork_takes (
  id bigint generated always as identity primary key,
  artwork_id text not null, artwork_title text, artist_slug text,
  author uuid not null references profiles on delete cascade, author_name text,
  path text not null, seconds int,
  status text not null default 'new' check (status in ('new', 'done')),
  created_at timestamptz not null default now()
);
alter table artwork_takes enable row level security;
create policy "own takes or admin" on artwork_takes for select to authenticated using (author = auth.uid() or my_role() = 'admin');
create policy "artists send takes for their own work" on artwork_takes for insert to authenticated
  with check (author = auth.uid() and status = 'new' and artist_slug is not null and artist_slug = my_slug());
create policy "admins mark takes" on artwork_takes for update to authenticated using (my_role() = 'admin') with check (my_role() = 'admin');
create policy "admins remove takes" on artwork_takes for delete to authenticated using (my_role() = 'admin');

insert into storage.buckets (id, name, public, file_size_limit) values ('takes', 'takes', false, 52428800) on conflict (id) do nothing;
create policy "artists upload their takes" on storage.objects for insert to authenticated
  with check (bucket_id = 'takes' and public.my_slug() is not null and (storage.foldername(name))[1] = auth.uid()::text);
create policy "hear own takes or admin" on storage.objects for select to authenticated
  using (bucket_id = 'takes' and ((storage.foldername(name))[1] = auth.uid()::text or public.my_role() = 'admin'));
create policy "admins remove take files" on storage.objects for delete to authenticated
  using (bucket_id = 'takes' and public.my_role() = 'admin');

-- 2026-12-28: what the app stores require: delete your own account, and report messages in chat.
create or replace function delete_my_account() returns void language sql security definer set search_path = public, auth as
  $$ delete from auth.users where id = auth.uid() $$;
revoke all on function delete_my_account() from public, anon;
grant execute on function delete_my_account() to authenticated;

create table if not exists message_reports (
  id bigint generated always as identity primary key,
  message_id bigint not null references messages on delete cascade,
  reporter uuid not null default auth.uid() references profiles on delete cascade,
  reason text, created_at timestamptz not null default now(),
  unique (message_id, reporter)
);
alter table message_reports enable row level security;
create policy "report a message" on message_reports for insert to authenticated with check (reporter = auth.uid());
create policy "admins read reports" on message_reports for select to authenticated using (my_role() = 'admin');
create policy "admins clear reports" on message_reports for delete to authenticated using (my_role() = 'admin');
