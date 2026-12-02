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
