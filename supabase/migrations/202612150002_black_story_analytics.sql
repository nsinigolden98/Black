-- BLACK Storybook analytics. Run after 202612150001_black_storybook.sql.
create table if not exists public.black_storybook_book_views (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.black_storybook_books(id) on delete cascade,
  viewer_id uuid references public.profiles(id) on delete set null,
  viewer_fingerprint text,
  view_day date not null default (now() at time zone 'utc')::date,
  viewed_at timestamptz not null default now(),
  check (viewer_id is not null or viewer_fingerprint is not null)
);

create table if not exists public.black_storybook_story_views (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references public.black_storybook_social_stories(id) on delete cascade,
  viewer_id uuid references public.profiles(id) on delete set null,
  viewer_fingerprint text,
  view_day date not null default (now() at time zone 'utc')::date,
  viewed_at timestamptz not null default now(),
  check (viewer_id is not null or viewer_fingerprint is not null)
);

create unique index if not exists black_storybook_book_views_unique_viewer_day_idx on public.black_storybook_book_views(book_id, viewer_id, view_day) where viewer_id is not null;
create unique index if not exists black_storybook_story_views_unique_viewer_day_idx on public.black_storybook_story_views(story_id, viewer_id, view_day) where viewer_id is not null;
create index if not exists black_storybook_book_views_book_day_idx on public.black_storybook_book_views(book_id, view_day);
create index if not exists black_storybook_story_views_story_day_idx on public.black_storybook_story_views(story_id, view_day);

alter table public.black_storybook_book_views enable row level security;
alter table public.black_storybook_story_views enable row level security;

drop policy if exists black_storybook_book_views_owner_read on public.black_storybook_book_views;
create policy black_storybook_book_views_owner_read on public.black_storybook_book_views for select to authenticated using (exists (select 1 from public.black_storybook_books b where b.id = book_id and b.author_id = auth.uid()));
drop policy if exists black_storybook_story_views_owner_read on public.black_storybook_story_views;
create policy black_storybook_story_views_owner_read on public.black_storybook_story_views for select to authenticated using (exists (select 1 from public.black_storybook_social_stories s where s.id = story_id and s.author_id = auth.uid()));
drop policy if exists black_storybook_book_views_insert on public.black_storybook_book_views;
create policy black_storybook_book_views_insert on public.black_storybook_book_views for insert to authenticated with check (viewer_id = auth.uid());
drop policy if exists black_storybook_story_views_insert on public.black_storybook_story_views;
create policy black_storybook_story_views_insert on public.black_storybook_story_views for insert to authenticated with check (viewer_id = auth.uid());

create or replace function public.black_storybook_record_book_view(p_book_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if not exists (select 1 from public.black_storybook_books where id = p_book_id and status = 'published' and public.black_can_view_profile(author_id, auth.uid())) then raise exception 'Book is not available'; end if;
  if exists (select 1 from public.black_storybook_books where id = p_book_id and author_id = auth.uid()) then return; end if;
  insert into public.black_storybook_book_views(book_id, viewer_id)
  values (p_book_id, auth.uid())
  on conflict (book_id, viewer_id, view_day) where viewer_id is not null do nothing;
end;
$$;
create or replace function public.black_storybook_record_story_view(p_story_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if not exists (select 1 from public.black_storybook_social_stories where id = p_story_id and status = 'published' and (expires_at is null or expires_at > now()) and public.black_can_view_profile(author_id, auth.uid())) then raise exception 'Story is not available'; end if;
  if exists (select 1 from public.black_storybook_social_stories where id = p_story_id and author_id = auth.uid()) then return; end if;
  insert into public.black_storybook_story_views(story_id, viewer_id) values (p_story_id, auth.uid())
  on conflict (story_id, viewer_id, view_day) where viewer_id is not null do nothing;
end;
$$;
revoke all on function public.black_storybook_record_book_view(uuid) from public, anon;
revoke all on function public.black_storybook_record_story_view(uuid) from public, anon;
grant execute on function public.black_storybook_record_book_view(uuid) to authenticated;
grant execute on function public.black_storybook_record_story_view(uuid) to authenticated;


grant select, insert on public.black_storybook_book_views, public.black_storybook_story_views to authenticated;
