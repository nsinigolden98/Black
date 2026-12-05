-- BLACK production foundation hardening and missing feature tables.
-- Safe to run after the initial BLACK schema. Does not delete user data.
begin;

-- Extend the existing schema with fields used by the application.
alter table public.profiles add column if not exists avatar_path text;
alter table public.profiles add column if not exists cover_path text;
alter table public.profiles add column if not exists updated_at timestamptz not null default now();
alter table public.posts add column if not exists intent text;
alter table public.posts add column if not exists category text;
alter table public.posts add column if not exists updated_at timestamptz not null default now();
alter table public.conversations add column if not exists type text not null default 'direct';
alter table public.conversations add column if not exists created_by uuid references auth.users(id) on delete set null;
alter table public.conversations add column if not exists title text;
alter table public.notifications add column if not exists message text;
alter table public.notifications add column if not exists actor_id uuid references auth.users(id) on delete set null;
alter table public.notifications add column if not exists entity_type text;
alter table public.notifications add column if not exists entity_id uuid;
alter table public.messages add column if not exists content text;
alter table public.messages add column if not exists created_at timestamptz not null default now();
alter table public.opportunities add column if not exists type text not null default 'Collaboration';
alter table public.opportunities add column if not exists status text not null default 'open';
alter table public.opportunities add column if not exists description text not null default '';
alter table public.communities add column if not exists slug text;
alter table public.communities add column if not exists created_by uuid references auth.users(id) on delete set null;
alter table public.communities add column if not exists visibility text not null default 'public';

create table if not exists public.post_media (
 id uuid primary key default gen_random_uuid(),
 post_id uuid not null references public.posts(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 storage_path text not null unique,
 created_at timestamptz not null default now()
);
create table if not exists public.follow_requests (
 id uuid primary key default gen_random_uuid(),
 requester_id uuid not null references auth.users(id) on delete cascade,
 target_id uuid not null references auth.users(id) on delete cascade,
 status text not null default 'pending' check(status in ('pending','accepted','declined','cancelled')),
 created_at timestamptz not null default now(),
 unique(requester_id,target_id), check(requester_id<>target_id)
);
create table if not exists public.community_members (
 community_id uuid not null references public.communities(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 role text not null default 'member' check(role in ('owner','moderator','member')),
 created_at timestamptz not null default now(),
 primary key(community_id,user_id)
);
alter table public.community_members add column if not exists role text not null default 'member';
create table if not exists public.blocks (
 blocker_id uuid not null references auth.users(id) on delete cascade,
 blocked_id uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(),
 primary key(blocker_id,blocked_id), check(blocker_id<>blocked_id)
);
create table if not exists public.reports (
 id uuid primary key default gen_random_uuid(),
 reporter_id uuid not null references auth.users(id) on delete cascade,
 target_type text not null check(target_type in ('user','post','message','community','opportunity')),
 target_id uuid not null,
 reason text not null,
 details text,
 status text not null default 'open' check(status in ('open','reviewing','resolved','dismissed')),
 created_at timestamptz not null default now()
);

create index if not exists post_media_post_idx on public.post_media(post_id);
create index if not exists follow_requests_target_status_idx on public.follow_requests(target_id,status);
create index if not exists messages_conversation_created_idx on public.messages(conversation_id,created_at);
create index if not exists opportunities_status_created_idx on public.opportunities(status,created_at desc);

-- Ensure RLS is enabled on every user-facing table.
do $$ declare t text; begin
 foreach t in array array['profiles','user_preferences','posts','follows','likes','comments','bookmarks','communities','community_members','community_posts','conversations','conversation_members','messages','notifications','opportunities','opportunity_responses','reports','blocks','post_media','follow_requests'] loop
  execute format('alter table public.%I enable row level security',t);
 end loop;
end $$;

-- Automatically make the creator the first community owner.
create or replace function public.black_add_community_owner()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if new.created_by is not null then
  insert into public.community_members(community_id,user_id,role) values(new.id,new.created_by,'owner') on conflict(community_id,user_id) do nothing;
 end if;
 return new;
end $$;
drop trigger if exists black_community_owner on public.communities;
create trigger black_community_owner after insert on public.communities for each row execute function public.black_add_community_owner();

-- Generate activity notifications from core social actions.
create or replace function public.black_create_activity_notification()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare recipient uuid; actor uuid; entity uuid; kind text; msg text;
begin
 if tg_table_name='likes' then
  actor:=new.user_id; entity:=new.post_id;
  select user_id into recipient from public.posts where id=new.post_id; kind:='like'; msg:='Someone liked your post.';
 elsif tg_table_name='comments' then
  actor:=new.user_id; entity:=new.post_id;
  select user_id into recipient from public.posts where id=new.post_id; kind:='comment'; msg:='Someone shared a thought on your post.';
 elsif tg_table_name='follows' then
  actor:=new.follower_id; entity:=new.following_id;
  recipient:=new.following_id; kind:='follow'; msg:='Someone followed you.';
 else return new; end if;
 if recipient is not null and recipient<>actor then
  insert into public.notifications(user_id,type,actor_id,entity_type,entity_id,message)
  values(recipient,kind,actor,tg_table_name,entity,msg);
 end if;
 return new;
end $$;
drop trigger if exists black_notify_like on public.likes;
create trigger black_notify_like after insert on public.likes for each row execute function public.black_create_activity_notification();
drop trigger if exists black_notify_comment on public.comments;
create trigger black_notify_comment after insert on public.comments for each row execute function public.black_create_activity_notification();
drop trigger if exists black_notify_follow on public.follows;
create trigger black_notify_follow after insert on public.follows for each row execute function public.black_create_activity_notification();

-- Private media: no public bucket URLs. Users can read only media whose post they can read.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('black-media','black-media',false,8388608,array['image/jpeg','image/png','image/webp','image/avif'])
on conflict(id) do update set public=false,file_size_limit=8388608,allowed_mime_types=array['image/jpeg','image/png','image/webp','image/avif'];

-- Drop and recreate only policies owned by this migration. Legacy policies are audited separately below.
drop policy if exists "black post media owner insert" on public.post_media;
drop policy if exists "black post media readable" on public.post_media;
drop policy if exists "black post media owner delete" on public.post_media;
create policy "black post media owner insert" on public.post_media for insert to authenticated with check(user_id=auth.uid() and exists(select 1 from public.posts p where p.id=post_id and p.user_id=auth.uid()));
create policy "black post media readable" on public.post_media for select to authenticated using(exists(select 1 from public.posts p where p.id=post_id and (p.user_id=auth.uid() or not coalesce((select pr.is_private from public.profiles pr where pr.id=p.user_id),false) or exists(select 1 from public.follows f where f.follower_id=auth.uid() and f.following_id=p.user_id))));
create policy "black post media owner delete" on public.post_media for delete to authenticated using(user_id=auth.uid());

drop policy if exists "black follow requests insert own" on public.follow_requests;
drop policy if exists "black follow requests participants read" on public.follow_requests;
drop policy if exists "black follow requests target update" on public.follow_requests;
create policy "black follow requests insert own" on public.follow_requests for insert to authenticated with check(requester_id=auth.uid() and target_id<>auth.uid());
create policy "black follow requests participants read" on public.follow_requests for select to authenticated using(requester_id=auth.uid() or target_id=auth.uid());
create policy "black follow requests target update" on public.follow_requests for update to authenticated using(target_id=auth.uid()) with check(target_id=auth.uid() and status in ('accepted','declined'));

drop policy if exists "black blocks own read" on public.blocks;
drop policy if exists "black blocks own insert" on public.blocks;
drop policy if exists "black blocks own delete" on public.blocks;
create policy "black blocks own read" on public.blocks for select to authenticated using(blocker_id=auth.uid());
create policy "black blocks own insert" on public.blocks for insert to authenticated with check(blocker_id=auth.uid() and blocked_id<>auth.uid());
create policy "black blocks own delete" on public.blocks for delete to authenticated using(blocker_id=auth.uid());

drop policy if exists "black reports insert own" on public.reports;
drop policy if exists "black reports own read" on public.reports;
create policy "black reports insert own" on public.reports for insert to authenticated with check(reporter_id=auth.uid());
create policy "black reports own read" on public.reports for select to authenticated using(reporter_id=auth.uid());

-- Private profiles cannot be followed by bypassing a follow request.
create or replace function public.black_accept_follow_request()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if new.status='accepted' and old.status is distinct from 'accepted' then
  insert into public.follows(follower_id,following_id) values(new.requester_id,new.target_id) on conflict do nothing;
 end if;
 return new;
end $$;
drop trigger if exists black_follow_request_accepted on public.follow_requests;
create trigger black_follow_request_accepted after update of status on public.follow_requests
for each row execute function public.black_accept_follow_request();

drop policy if exists "black private follow guard" on public.follows;
create policy "black private follow guard" on public.follows as restrictive for insert to authenticated
with check (
 follower_id=auth.uid() and (
  not coalesce((select p.is_private from public.profiles p where p.id=following_id),false)
  or exists(select 1 from public.follow_requests r where r.requester_id=follower_id and r.target_id=following_id and r.status='accepted')
 )
);

-- Storage object ownership is anchored to the first folder segment (auth uid).
drop policy if exists "black media authenticated read" on storage.objects;
drop policy if exists "black media owner upload" on storage.objects;
drop policy if exists "black media owner delete" on storage.objects;
create policy "black media authenticated read" on storage.objects for select to authenticated using(bucket_id='black-media' and (storage.foldername(name))[1]=auth.uid()::text or bucket_id='black-media' and exists(select 1 from public.post_media pm join public.posts p on p.id=pm.post_id where pm.storage_path=name and (p.user_id=auth.uid() or not coalesce((select pr.is_private from public.profiles pr where pr.id=p.user_id),false) or exists(select 1 from public.follows f where f.follower_id=auth.uid() and f.following_id=p.user_id))));
create policy "black media owner upload" on storage.objects for insert to authenticated with check(bucket_id='black-media' and (storage.foldername(name))[1]=auth.uid()::text);
create policy "black media owner delete" on storage.objects for delete to authenticated using(bucket_id='black-media' and (storage.foldername(name))[1]=auth.uid()::text);

-- Do not grant broad table access to anonymous users.
revoke all on public.post_media,public.follow_requests,public.reports,public.blocks from anon;
grant select,insert,delete on public.post_media to authenticated;
grant select,insert,update,delete on public.follow_requests to authenticated;
grant execute on function public.black_accept_follow_request() to authenticated;
grant execute on function public.black_create_activity_notification() to authenticated;
grant execute on function public.black_add_community_owner() to authenticated;
grant select,insert on public.reports to authenticated;
grant select,insert,delete on public.blocks to authenticated;

commit;

-- IMPORTANT MANUAL SECURITY REVIEW BEFORE PUBLIC LAUNCH:
-- Review and replace earlier broad policies on profiles, follows, conversations,
-- conversation_members, messages and opportunity_responses. In particular, users
-- must not be allowed to change their own conversation role or message sender_id.
-- The original initial schema's private-profile follow logic has no approval flow;
-- use follow_requests and server-side acceptance before granting private access.
-- Do not expose service_role keys to the browser. Do not set admin roles in profile metadata.
