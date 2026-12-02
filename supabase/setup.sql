-- Blockprint: complete database setup for a NEW Supabase project.
-- Paste this whole file into Supabase → SQL Editor → New query → Run.
-- Generated from supabase/migrations (do not edit by hand; see src/lib/setup-sql.test.ts).

-- ===== 20261201000000_init.sql =====
-- Blockprint: core schema
-- Profiles, schematics, likes, categories, upload intents, storage buckets.

create extension if not exists citext with schema extensions;

-- ---------------------------------------------------------------------------
-- Profiles (1:1 with auth.users)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username extensions.citext not null unique
    check (username ~ '^[a-zA-Z0-9_]{3,24}$'),
  display_name text check (char_length(display_name) <= 48),
  avatar_url text check (char_length(avatar_url) <= 500),
  bio text check (char_length(bio) <= 500),
  is_admin boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Create a profile for every new auth user with a unique, valid username.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  base text;
  candidate text;
  n int := 0;
begin
  base := coalesce(
    new.raw_user_meta_data ->> 'user_name',
    new.raw_user_meta_data ->> 'preferred_username',
    split_part(coalesce(new.email, ''), '@', 1),
    'builder'
  );
  base := left(regexp_replace(base, '[^a-zA-Z0-9_]', '_', 'g'), 18);
  if char_length(base) < 3 then
    base := 'builder';
  end if;
  candidate := base;
  while exists (select 1 from public.profiles where username = candidate::extensions.citext) loop
    n := n + 1;
    candidate := base || '_' || substr(md5(random()::text), 1, 4);
    if n > 20 then
      candidate := 'builder_' || substr(replace(new.id::text, '-', ''), 1, 12);
      exit;
    end if;
  end loop;

  insert into public.profiles (id, username, display_name, avatar_url)
  values (
    new.id,
    candidate,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'), 48),
    left(new.raw_user_meta_data ->> 'avatar_url', 500)
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Categories (lookup)
-- ---------------------------------------------------------------------------
create table public.categories (
  slug text primary key check (slug ~ '^[a-z0-9-]{2,32}$'),
  name text not null,
  description text,
  icon text, -- lucide icon name
  sort_order int not null default 0
);

-- ---------------------------------------------------------------------------
-- Schematics
-- ---------------------------------------------------------------------------
create type public.schematic_format as enum ('litematic', 'schem', 'schematic', 'nbt');
create type public.schematic_status as enum ('published', 'unlisted', 'removed');

create table public.schematics (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{3,80}$'),
  owner_id uuid not null references public.profiles (id) on delete cascade,

  title text not null check (char_length(title) between 3 and 100),
  description text not null default '' check (char_length(description) <= 10000),
  category_slug text references public.categories (slug) on update cascade on delete set null,
  tags text[] not null default '{}'
    check (cardinality(tags) <= 10),

  -- Extracted from the file by the server (never trusted from the client).
  format public.schematic_format not null,
  mc_version text,              -- e.g. 1.21.4 (may be overridden by uploader)
  mc_major text,                -- e.g. 1.21, used for filtering
  data_version int,
  size_x int not null check (size_x >= 0),
  size_y int not null check (size_y >= 0),
  size_z int not null check (size_z >= 0),
  volume bigint not null default 0,
  block_count bigint,
  region_count int not null default 1,
  materials jsonb not null default '[]'::jsonb, -- [{id, count}], most common first
  block_ids text[] not null default '{}',       -- distinct ids, for "contains block" filters
  original_author text,

  -- Storage. Provider is recorded per row so buckets can migrate over time.
  storage_provider text not null default 'supabase'
    check (storage_provider in ('supabase', 's3', 'azure')),
  file_key text not null unique,
  file_name text not null,
  file_size bigint not null check (file_size > 0),
  file_sha256 text not null unique check (file_sha256 ~ '^[0-9a-f]{64}$'),
  preview_key text,             -- auto thumbnail (Litematica)
  image_keys text[] not null default '{}' check (cardinality(image_keys) <= 8),

  download_count bigint not null default 0,
  like_count int not null default 0,
  status public.schematic_status not null default 'published',
  search tsvector,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index schematics_search_idx on public.schematics using gin (search);
create index schematics_tags_idx on public.schematics using gin (tags);
create index schematics_block_ids_idx on public.schematics using gin (block_ids);
create index schematics_owner_idx on public.schematics (owner_id, created_at desc);
create index schematics_new_idx on public.schematics (created_at desc) where status = 'published';
create index schematics_downloads_idx on public.schematics (download_count desc) where status = 'published';
create index schematics_likes_idx on public.schematics (like_count desc) where status = 'published';
create index schematics_category_idx on public.schematics (category_slug, created_at desc) where status = 'published';
create index schematics_version_idx on public.schematics (mc_major) where status = 'published';
create index schematics_format_idx on public.schematics (format) where status = 'published';

-- Keep the search vector and updated_at in sync.
create or replace function public.schematics_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.search :=
    setweight(to_tsvector('simple', coalesce(new.title, '')), 'A') ||
    setweight(to_tsvector('simple', array_to_string(new.tags, ' ')), 'B') ||
    setweight(to_tsvector('simple', coalesce(new.original_author, '')), 'C') ||
    setweight(to_tsvector('simple', left(coalesce(new.description, ''), 4000)), 'D');
  new.updated_at := now();
  return new;
end;
$$;

create trigger schematics_before_write
  before insert or update on public.schematics
  for each row execute function public.schematics_before_write();

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Likes
-- ---------------------------------------------------------------------------
create table public.likes (
  user_id uuid not null references public.profiles (id) on delete cascade,
  schematic_id uuid not null references public.schematics (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, schematic_id)
);
create index likes_schematic_idx on public.likes (schematic_id);

create or replace function public.likes_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.schematics set like_count = like_count + 1 where id = new.schematic_id;
  elsif tg_op = 'DELETE' then
    update public.schematics set like_count = greatest(like_count - 1, 0) where id = old.schematic_id;
  end if;
  return null;
end;
$$;

create trigger likes_count
  after insert or delete on public.likes
  for each row execute function public.likes_count();

-- ---------------------------------------------------------------------------
-- Upload intents: every signed upload URL we hand out is recorded here so the
-- finalize step can verify ownership, and orphaned objects can be cleaned up.
-- Only the server (service role) touches this table.
-- ---------------------------------------------------------------------------
create table public.upload_intents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('schematic', 'image')),
  storage_provider text not null,
  object_key text not null unique,
  file_name text not null,
  max_size bigint not null,
  created_at timestamptz not null default now(),
  consumed_at timestamptz
);
create index upload_intents_user_idx on public.upload_intents (user_id, created_at desc);
create index upload_intents_stale_idx on public.upload_intents (created_at) where consumed_at is null;

-- ---------------------------------------------------------------------------
-- Counters callable by anyone (download counting) and site stats
-- ---------------------------------------------------------------------------
create or replace function public.increment_downloads(schematic uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.schematics
     set download_count = download_count + 1
   where id = schematic and status <> 'removed';
$$;

create or replace function public.site_stats()
returns table (schematics bigint, downloads bigint, creators bigint, blocks bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::bigint,
         coalesce(sum(download_count), 0)::bigint,
         count(distinct owner_id)::bigint,
         coalesce(sum(block_count), 0)::bigint
    from public.schematics
   where status = 'published';
$$;

create or replace function public.category_counts()
returns table (slug text, total bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select category_slug, count(*)::bigint
    from public.schematics
   where status = 'published' and category_slug is not null
   group by category_slug;
$$;

revoke execute on function public.increment_downloads(uuid) from public, anon, authenticated;
grant execute on function public.site_stats() to anon, authenticated;
grant execute on function public.category_counts() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.schematics enable row level security;
alter table public.likes enable row level security;
alter table public.upload_intents enable row level security;

create policy "profiles are public" on public.profiles
  for select using (true);
create policy "users update own profile" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create policy "categories are public" on public.categories
  for select using (true);

create policy "published and unlisted schematics are readable" on public.schematics
  for select using (status <> 'removed' or owner_id = (select auth.uid()));
-- Inserts and deletes go through the server (service role) after the file has
-- been validated. Owners may edit descriptive fields only (see grants below).
create policy "owners update own schematics" on public.schematics
  for update to authenticated
  using (owner_id = (select auth.uid()) and status <> 'removed')
  with check (owner_id = (select auth.uid()) and status <> 'removed');

create policy "likes are public" on public.likes
  for select using (true);
create policy "users like as themselves" on public.likes
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "users unlike as themselves" on public.likes
  for delete to authenticated using (user_id = (select auth.uid()));

-- Column-level privileges: clients can only change what they own the meaning of.
revoke insert, update, delete on public.schematics from anon, authenticated;
grant update (title, description, category_slug, tags, mc_version, mc_major, status)
  on public.schematics to authenticated;

revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (username, display_name, avatar_url, bio) on public.profiles to authenticated;

revoke all on public.upload_intents from anon, authenticated;
revoke insert, update, delete on public.categories from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Storage buckets (used when STORAGE_PROVIDER=supabase)
-- schematics: private, served through short-lived signed URLs (so downloads
--             are counted); media: public screenshots and thumbnails.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('schematics', 'schematics', false, 104857600, null),
  ('media', 'media', true, 10485760, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

-- ===== 20261201000100_categories.sql =====
-- Default categories (in a migration so hosted projects get them too).
insert into public.categories (slug, name, description, icon, sort_order) values
  ('houses',     'Houses & Bases',   'Starter homes, mansions and survival bases',        'house',        10),
  ('castles',    'Castles & Medieval','Keeps, walls, villages and fantasy builds',         'castle',       20),
  ('redstone',   'Redstone',         'Contraptions, doors, computers and logic',          'cpu',          30),
  ('farms',      'Farms',            'Mob, crop and resource farms',                       'wheat',        40),
  ('modern',     'Modern & City',    'Skyscrapers, roads and modern architecture',         'building-2',   50),
  ('ships',      'Ships & Vehicles', 'Boats, airships, trains and spacecraft',             'ship',         60),
  ('statues',    'Statues & Art',    'Statues, pixel art and organics',                    'palette',      70),
  ('terrain',    'Terrain',          'Mountains, trees, islands and landscapes',           'mountain',     80),
  ('interiors',  'Interiors',        'Rooms, furniture and decoration',                    'sofa',         90),
  ('other',      'Other',            'Everything else',                                    'shapes',      100)
on conflict (slug) do nothing;

-- ===== 20261202000000_voxel_models.sql =====
-- 3D viewer: gzipped voxel model stored in the media bucket next to previews.
alter table public.schematics add column model_key text;

-- Allow the binary model files in the public media bucket.
update storage.buckets
   set allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp', 'application/octet-stream']
 where id = 'media';

-- ===== 20261203000000_comments_reports.sql =====
-- Comments on schematics, and user reports for moderation.

-- ---------------------------------------------------------------------------
-- Comments
-- ---------------------------------------------------------------------------
alter table public.schematics add column comment_count int not null default 0;

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  schematic_id uuid not null references public.schematics (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index comments_schematic_idx on public.comments (schematic_id, created_at desc);
create index comments_user_idx on public.comments (user_id, created_at desc);

-- Keep schematics.comment_count in sync, and slow down comment floods.
create or replace function public.comments_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (
    select count(*) from public.comments
     where user_id = new.user_id and created_at > now() - interval '1 minute'
  ) >= 5 then
    raise exception 'You are commenting too fast. Please wait a minute.'
      using errcode = 'P0001', hint = 'rate_limited';
  end if;
  new.body := btrim(new.body);
  return new;
end;
$$;

create trigger comments_before_insert
  before insert on public.comments
  for each row execute function public.comments_before_insert();

create or replace function public.comments_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.schematics set comment_count = comment_count + 1 where id = new.schematic_id;
  elsif tg_op = 'DELETE' then
    update public.schematics set comment_count = greatest(comment_count - 1, 0) where id = old.schematic_id;
  end if;
  return null;
end;
$$;

create trigger comments_count
  after insert or delete on public.comments
  for each row execute function public.comments_count();

alter table public.comments enable row level security;

create policy "comments on visible schematics are public" on public.comments
  for select using (
    exists (select 1 from public.schematics s where s.id = schematic_id and s.status <> 'removed')
  );
create policy "users comment as themselves on visible schematics" on public.comments
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.schematics s where s.id = schematic_id and s.status <> 'removed')
  );
create policy "users delete own comments" on public.comments
  for delete to authenticated using (user_id = (select auth.uid()));

revoke update on public.comments from anon, authenticated;
revoke insert, delete on public.comments from anon;

-- ---------------------------------------------------------------------------
-- Reports (read and resolved only by the server / admins)
-- ---------------------------------------------------------------------------
create type public.report_reason as enum ('stolen', 'broken', 'inappropriate', 'spam', 'other');
create type public.report_status as enum ('open', 'resolved', 'dismissed');

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  schematic_id uuid not null references public.schematics (id) on delete cascade,
  comment_id uuid references public.comments (id) on delete cascade,
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  reason public.report_reason not null,
  details text not null default '' check (char_length(details) <= 1000),
  status public.report_status not null default 'open',
  resolved_by uuid references public.profiles (id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);
create index reports_open_idx on public.reports (created_at desc) where status = 'open';
-- One open report per person per item.
create unique index reports_one_open_per_user
  on public.reports (reporter_id, schematic_id, coalesce(comment_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where status = 'open';

alter table public.reports enable row level security;
create policy "users file reports as themselves" on public.reports
  for insert to authenticated with check (reporter_id = (select auth.uid()) and status = 'open');
revoke select, insert, update, delete on public.reports from anon, authenticated;
grant insert (schematic_id, comment_id, reporter_id, reason, details) on public.reports to authenticated;
