-- BLACK feed exposure tracking. Run after 202612150001_black_storybook.sql.
create table if not exists public.black_feed_impressions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  post_id uuid not null references public.posts(id) on delete cascade,
  impression_day date not null default (now() at time zone 'utc')::date,
  dwell_ms integer not null default 0 check (dwell_ms >= 0),
  created_at timestamptz not null default now(),
  unique (user_id, post_id, impression_day)
);

create table if not exists public.black_post_view_events (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  viewer_id uuid references public.profiles(id) on delete set null,
  viewer_fingerprint text,
  view_day date not null default (now() at time zone 'utc')::date,
  viewed_at timestamptz not null default now(),
  check (viewer_id is not null or viewer_fingerprint is not null)
);

create index if not exists black_feed_impressions_user_day_idx on public.black_feed_impressions(user_id, impression_day desc);
create index if not exists black_post_view_events_post_day_idx on public.black_post_view_events(post_id, view_day);

alter table public.black_feed_impressions enable row level security;
alter table public.black_post_view_events enable row level security;

drop policy if exists black_feed_impressions_owner on public.black_feed_impressions;
create policy black_feed_impressions_owner on public.black_feed_impressions for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists black_post_view_events_insert on public.black_post_view_events;
create policy black_post_view_events_insert on public.black_post_view_events for insert to authenticated with check (viewer_id = auth.uid());


grant select, insert, update on public.black_feed_impressions to authenticated;
grant insert on public.black_post_view_events to authenticated;

create unique index if not exists black_post_view_events_unique_viewer_day_idx
  on public.black_post_view_events(post_id, viewer_id, view_day) where viewer_id is not null;

drop policy if exists black_post_view_events_owner_read on public.black_post_view_events;
create policy black_post_view_events_owner_read on public.black_post_view_events
  for select to authenticated using (exists (select 1 from public.posts p where p.id = post_id and p.user_id = auth.uid()));

create or replace function public.black_record_post_view(p_post_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if not exists (select 1 from public.posts p where p.id = p_post_id and public.black_can_view_profile(p.user_id, auth.uid())) then
    raise exception 'Post is not available';
  end if;
  if exists (select 1 from public.posts p where p.id = p_post_id and p.user_id = auth.uid()) then return; end if;
  insert into public.black_post_view_events(post_id, viewer_id)
  values (p_post_id, auth.uid())
  on conflict (post_id, viewer_id, view_day) where viewer_id is not null do nothing;
end;
$$;

create or replace function public.black_get_post_view_counts(p_post_ids uuid[])
returns table(post_id uuid, view_count bigint)
language sql stable security definer set search_path = public as $$
  select requested.post_id, count(events.id)::bigint as view_count
  from unnest(coalesce(p_post_ids, '{}'::uuid[])) as requested(post_id)
  join public.posts p on p.id = requested.post_id and public.black_can_view_profile(p.user_id, auth.uid())
  left join public.black_post_view_events events on events.post_id = requested.post_id
  group by requested.post_id;
$$;

revoke all on function public.black_record_post_view(uuid) from public, anon;
revoke all on function public.black_get_post_view_counts(uuid[]) from public, anon;
grant execute on function public.black_record_post_view(uuid) to authenticated;
grant execute on function public.black_get_post_view_counts(uuid[]) to authenticated;
