-- BLACK additive migration. Existing BLACK profiles/posts remain canonical; no duplicate core tables are created.

create table if not exists public.black_storybook_books (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 140),
  subtitle text,
  description text not null default '' check (char_length(description) <= 600),
  category text not null default 'Other',
  cover_path text,
  about_author text,
  status text not null default 'draft' check (status in ('draft','published','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz
);

create table if not exists public.black_storybook_series (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.black_storybook_books(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 140),
  description text,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  unique (book_id, position),
  unique (id, book_id)
);

create table if not exists public.black_storybook_chapters (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.black_storybook_books(id) on delete cascade,
  series_id uuid not null,
  author_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 180),
  body jsonb not null default '{"format":"html","html":""}'::jsonb,
  excerpt text,
  position integer not null default 0,
  status text not null default 'draft' check (status in ('draft','published','archived')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (series_id, position),
  foreign key (series_id, book_id) references public.black_storybook_series(id, book_id) on delete cascade
);

create table if not exists public.black_storybook_social_stories (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 90),
  description text not null default '' check (char_length(description) <= 240),
  category text not null default 'Other',
  cover_path text not null,
  body jsonb not null default '{}'::jsonb,
  status text not null default 'published' check (status in ('draft','published','archived')),
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.black_storybook_saved_books (
  book_id uuid not null references public.black_storybook_books(id) on delete cascade,
  reader_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (book_id, reader_id)
);

create table if not exists public.black_storybook_reading_progress (
  reader_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  book_id uuid not null references public.black_storybook_books(id) on delete cascade,
  chapter_id uuid not null references public.black_storybook_chapters(id) on delete cascade,
  progress_percent numeric(5,2) not null default 0 check (progress_percent between 0 and 100),
  last_read_at timestamptz not null default now(),
  primary key (reader_id, chapter_id)
);

create index if not exists black_storybook_books_author_updated_idx on public.black_storybook_books(author_id, updated_at desc);
create index if not exists black_storybook_books_published_idx on public.black_storybook_books(updated_at desc) where status = 'published';
create index if not exists black_storybook_series_book_position_idx on public.black_storybook_series(book_id, position);
create index if not exists black_storybook_chapters_series_position_idx on public.black_storybook_chapters(series_id, position);
create index if not exists black_storybook_chapters_book_status_idx on public.black_storybook_chapters(book_id, status);
create index if not exists black_storybook_social_stories_author_created_idx on public.black_storybook_social_stories(author_id, created_at desc);
create index if not exists black_storybook_social_stories_active_idx on public.black_storybook_social_stories(created_at desc) where status = 'published';
create index if not exists black_storybook_saved_books_reader_idx on public.black_storybook_saved_books(reader_id, created_at desc);
create index if not exists black_storybook_progress_reader_idx on public.black_storybook_reading_progress(reader_id, last_read_at desc);

alter table public.black_storybook_books enable row level security;
alter table public.black_storybook_series enable row level security;
alter table public.black_storybook_chapters enable row level security;
alter table public.black_storybook_social_stories enable row level security;
alter table public.black_storybook_saved_books enable row level security;
alter table public.black_storybook_reading_progress enable row level security;

-- Policies are dropped and recreated by name so rerunning this migration is safe.
drop policy if exists black_storybook_books_read on public.black_storybook_books;
create policy black_storybook_books_read on public.black_storybook_books for select to authenticated using ((status = 'published' and public.black_can_view_profile(author_id, auth.uid())) or author_id = auth.uid());
drop policy if exists black_storybook_books_insert on public.black_storybook_books;
create policy black_storybook_books_insert on public.black_storybook_books for insert to authenticated with check (author_id = auth.uid());
drop policy if exists black_storybook_books_update on public.black_storybook_books;
create policy black_storybook_books_update on public.black_storybook_books for update to authenticated using (author_id = auth.uid()) with check (author_id = auth.uid());
drop policy if exists black_storybook_books_delete on public.black_storybook_books;
create policy black_storybook_books_delete on public.black_storybook_books for delete to authenticated using (author_id = auth.uid());

drop policy if exists black_storybook_series_read on public.black_storybook_series;
create policy black_storybook_series_read on public.black_storybook_series for select to authenticated using (exists (select 1 from public.black_storybook_books b where b.id = book_id and ((b.status = 'published' and public.black_can_view_profile(b.author_id, auth.uid())) or b.author_id = auth.uid())));
drop policy if exists black_storybook_series_manage on public.black_storybook_series;
create policy black_storybook_series_manage on public.black_storybook_series for all to authenticated using (exists (select 1 from public.black_storybook_books b where b.id = book_id and b.author_id = auth.uid())) with check (exists (select 1 from public.black_storybook_books b where b.id = book_id and b.author_id = auth.uid()));

drop policy if exists black_storybook_chapters_read on public.black_storybook_chapters;
create policy black_storybook_chapters_read on public.black_storybook_chapters for select to authenticated using ((status = 'published' and exists (select 1 from public.black_storybook_books b where b.id = book_id and b.status = 'published' and public.black_can_view_profile(b.author_id, auth.uid()))) or author_id = auth.uid());
drop policy if exists black_storybook_chapters_manage on public.black_storybook_chapters;
create policy black_storybook_chapters_manage on public.black_storybook_chapters for all to authenticated using (author_id = auth.uid() and exists (select 1 from public.black_storybook_books b where b.id = book_id and b.author_id = auth.uid())) with check (author_id = auth.uid() and exists (select 1 from public.black_storybook_books b where b.id = book_id and b.author_id = auth.uid()));

drop policy if exists black_storybook_social_stories_read on public.black_storybook_social_stories;
create policy black_storybook_social_stories_read on public.black_storybook_social_stories for select to authenticated using ((status = 'published' and (expires_at is null or expires_at > now()) and public.black_can_view_profile(author_id, auth.uid())) or author_id = auth.uid());
drop policy if exists black_storybook_social_stories_manage on public.black_storybook_social_stories;
create policy black_storybook_social_stories_manage on public.black_storybook_social_stories for all to authenticated using (author_id = auth.uid()) with check (author_id = auth.uid());

drop policy if exists black_storybook_saved_books_owner on public.black_storybook_saved_books;
create policy black_storybook_saved_books_owner on public.black_storybook_saved_books for all to authenticated using (reader_id = auth.uid()) with check (reader_id = auth.uid());
drop policy if exists black_storybook_progress_owner on public.black_storybook_reading_progress;
create policy black_storybook_progress_owner on public.black_storybook_reading_progress for all to authenticated using (reader_id = auth.uid()) with check (reader_id = auth.uid());


grant select, insert, update, delete on public.black_storybook_books to authenticated;
grant select, insert, update, delete on public.black_storybook_series to authenticated;
grant select, insert, update, delete on public.black_storybook_chapters to authenticated;
grant select, insert, update, delete on public.black_storybook_social_stories to authenticated;
grant select, insert, delete on public.black_storybook_saved_books to authenticated;
grant select, insert, update on public.black_storybook_reading_progress to authenticated;

-- Permit signed reads of media attached to published Storybook content without making the bucket public.
drop policy if exists black_storybook_media_read_published on storage.objects;
create policy black_storybook_media_read_published on storage.objects
for select to authenticated using (
  bucket_id = 'black-media' and (
    exists (select 1 from public.black_storybook_books b where b.cover_path = name and b.status = 'published' and public.black_can_view_profile(b.author_id, auth.uid()))
    or exists (select 1 from public.black_storybook_social_stories s where s.status = 'published' and (s.expires_at is null or s.expires_at > now()) and public.black_can_view_profile(s.author_id, auth.uid()) and (s.cover_path = name or exists (select 1 from jsonb_array_elements(coalesce(s.body->'images','[]'::jsonb)) as attachments(item) where item->>'path' = name)))
    or exists (select 1 from public.black_storybook_chapters c where c.status = 'published' and exists (select 1 from public.black_storybook_books b where b.id = c.book_id and b.status = 'published' and public.black_can_view_profile(b.author_id, auth.uid())) and coalesce(c.body->>'html','') like '%' || name || '%')
  )
);

-- Signed access for visible member avatars/covers used in the right rail and author panels.
drop policy if exists black_profile_media_read_visible on storage.objects;
create policy black_profile_media_read_visible on storage.objects
for select to authenticated using (
  bucket_id = 'black-media' and exists (
    select 1 from public.profiles p
    where (p.avatar_path = name or p.cover_path = name)
      and public.black_can_view_profile(p.id, auth.uid())
  )
);

-- Keep a book's discovery ordering fresh when its chapters change.
create or replace function public.black_storybook_touch_book_updated_at()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.black_storybook_books
  set updated_at = now()
  where id = new.book_id;
  return new;
end;
$$;

drop trigger if exists black_storybook_chapter_touch_book on public.black_storybook_chapters;
create trigger black_storybook_chapter_touch_book
after insert or update on public.black_storybook_chapters
for each row execute function public.black_storybook_touch_book_updated_at();
