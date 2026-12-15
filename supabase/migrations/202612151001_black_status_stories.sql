-- BLACK ephemeral profile status stories (separate from Storybook books/publications).
create table if not exists public.black_status_stories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  text text not null default '',
  media_path text,
  background text not null default '#12365b',
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  constraint black_status_stories_content_check check (length(btrim(text)) > 0 or media_path is not null),
  constraint black_status_stories_text_length check (length(text) <= 700)
);

create index if not exists black_status_stories_active_idx
  on public.black_status_stories (expires_at desc, created_at desc);
create index if not exists black_status_stories_user_idx
  on public.black_status_stories (user_id, created_at desc);

alter table public.black_status_stories enable row level security;
drop policy if exists black_status_stories_read_active on public.black_status_stories;
create policy black_status_stories_read_active on public.black_status_stories
for select to authenticated using (
  expires_at > now() and (
    user_id = auth.uid()
    or not coalesce((select p.is_private from public.profiles p where p.id = user_id), false)
    or exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.following_id = user_id)
  )
);
drop policy if exists black_status_stories_insert_owner on public.black_status_stories;
create policy black_status_stories_insert_owner on public.black_status_stories
for insert to authenticated with check (user_id = auth.uid());
drop policy if exists black_status_stories_delete_owner on public.black_status_stories;
create policy black_status_stories_delete_owner on public.black_status_stories
for delete to authenticated using (user_id = auth.uid());

grant select, insert, delete on public.black_status_stories to authenticated;
revoke all on public.black_status_stories from anon;

drop policy if exists black_status_media_read_active on storage.objects;
create policy black_status_media_read_active on storage.objects
for select to authenticated using (
  bucket_id = 'black-media' and exists (
    select 1 from public.black_status_stories s
    where s.media_path = name and s.expires_at > now()
      and (
        s.user_id = auth.uid()
        or not coalesce((select p.is_private from public.profiles p where p.id = s.user_id), false)
        or exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.following_id = s.user_id)
      )
  )
);
