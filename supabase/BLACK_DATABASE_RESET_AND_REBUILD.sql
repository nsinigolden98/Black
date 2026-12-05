-- BLACK: canonical application database rebuild
-- Run this file ONCE in Supabase SQL Editor for the BLACK project.
-- DESTRUCTIVE: replaces BLACK app tables and app policies.
-- PRESERVES: auth.users (login accounts), Supabase project settings, and storage files.
-- Recreates profiles for existing auth.users so existing accounts can sign in again.

begin;

-- Remove the previous BLACK auth trigger(s), if present.
drop trigger if exists on_auth_user_created on auth.users;
drop trigger if exists handle_new_user on auth.users;
drop trigger if exists black_on_auth_user_created on auth.users;

-- Remove BLACK application tables. CASCADE also removes their old RLS policies,
-- indexes, foreign keys and table triggers. No auth.* tables are dropped.
drop table if exists
  public.opportunity_responses,
  public.opportunities,
  public.notifications,
  public.messages,
  public.conversation_members,
  public.conversations,
  public.community_posts,
  public.community_members,
  public.communities,
  public.bookmarks,
  public.comments,
  public.likes,
  public.post_media,
  public.posts,
  public.follow_requests,
  public.follows,
  public.user_preferences,
  public.profiles,
  public.reports,
  public.blocks
cascade;

-- Remove known legacy BLACK trigger/helper functions only.
drop function if exists public.handle_new_user() cascade;
drop function if exists public.set_updated_at() cascade;
drop function if exists public.can_view_profile(uuid) cascade;
drop function if exists public.is_conversation_member(uuid) cascade;
drop function if exists public.is_community_member(uuid) cascade;
drop function if exists public.black_add_community_owner() cascade;
drop function if exists public.black_create_activity_notification() cascade;
drop function if exists public.black_accept_follow_request() cascade;
drop function if exists public.black_can_view_profile(uuid,uuid) cascade;
drop function if exists public.black_is_blocked(uuid,uuid) cascade;
drop function if exists public.black_can_discover_profile(uuid,uuid) cascade;
drop function if exists public.black_can_view_post(uuid,uuid) cascade;
drop function if exists public.black_is_conversation_member(uuid,uuid) cascade;
drop function if exists public.black_create_conversation(uuid[],text,text) cascade;

-- Remove old BLACK policies on the private media bucket without touching
-- policies for other applications/buckets.
do $$
declare p record;
begin
  for p in
    select policyname
    from pg_policies
    where schemaname='storage'
      and tablename='objects'
      and (
        policyname ilike 'black%'
        or coalesce(qual,'') ilike '%black-media%'
        or coalesce(with_check,'') ilike '%black-media%'
      )
  loop
    execute format('drop policy if exists %I on storage.objects', p.policyname);
  end loop;
end $$;

-- Core identity and preferences.
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text,
  display_name text not null default '',
  bio text not null default '',
  avatar_url text,
  avatar_path text,
  cover_path text,
  is_private boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_format check (
    username is null or username ~ '^[a-z0-9_]{3,24}$'
  )
);
create unique index profiles_username_lower_unique
  on public.profiles (lower(username)) where username is not null;

create table public.user_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  interests text[] not null default '{}',
  theme text not null default 'dark'
    check (theme in ('dark','light','blue','system')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Social graph and private-profile follow requests.
create table public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  following_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  constraint follows_not_self check (follower_id <> following_id)
);
create index follows_following_idx on public.follows(following_id);

create table public.follow_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  target_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending','accepted','declined','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (requester_id,target_id),
  constraint follow_requests_not_self check (requester_id <> target_id)
);
create index follow_requests_target_status_idx
  on public.follow_requests(target_id,status);

-- Posts and post interactions.
create table public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (length(trim(content)) > 0),
  intent text,
  category text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index posts_created_at_idx on public.posts(created_at desc);
create index posts_user_created_idx on public.posts(user_id,created_at desc);

create table public.post_media (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  storage_path text not null unique,
  created_at timestamptz not null default now()
);
create index post_media_post_idx on public.post_media(post_id);

create table public.likes (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(post_id,user_id)
);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  parent_comment_id uuid references public.comments(id) on delete cascade,
  content text not null check (length(trim(content)) > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index comments_post_created_idx on public.comments(post_id,created_at);

create table public.bookmarks (
  user_id uuid not null references public.profiles(id) on delete cascade,
  post_id uuid not null references public.posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(user_id,post_id)
);

-- Communities.
create table public.communities (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  slug text not null unique,
  description text not null default '',
  created_by uuid not null references public.profiles(id) on delete cascade,
  visibility text not null default 'public' check (visibility in ('public','private')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index communities_created_idx on public.communities(created_at desc);

create table public.community_members (
  community_id uuid not null references public.communities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','moderator','member')),
  created_at timestamptz not null default now(),
  primary key(community_id,user_id)
);

create table public.community_posts (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  post_id uuid not null references public.posts(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(community_id,post_id)
);

-- Direct and group messaging.
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references public.profiles(id) on delete cascade,
  type text not null default 'direct' check (type in ('direct','group')),
  title text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','member')),
  joined_at timestamptz not null default now(),
  last_read_at timestamptz,
  primary key(conversation_id,user_id)
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (length(trim(content)) > 0),
  created_at timestamptz not null default now(),
  edited_at timestamptz
);
create index messages_conversation_created_idx
  on public.messages(conversation_id,created_at);

-- Opportunities and expressions of interest.
-- The frontend uses opportunities.type (NOT opportunity_type).
create table public.opportunities (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (length(trim(title)) > 0),
  description text not null default '',
  type text not null default 'Collaboration'
    check (type in ('Collaboration','Mentorship','Startup feedback','Business enquiry','Project opportunity','Talent request')),
  status text not null default 'open' check (status in ('open','closed','filled','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index opportunities_status_created_idx
  on public.opportunities(status,created_at desc);

create table public.opportunity_responses (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  message text not null default '',
  status text not null default 'pending' check (status in ('pending','accepted','declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(opportunity_id,user_id)
);

-- Notifications, reports and blocks.
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null,
  actor_id uuid references public.profiles(id) on delete set null,
  entity_type text,
  entity_id uuid,
  message text not null default '',
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_created_idx
  on public.notifications(user_id,created_at desc);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  target_type text not null check (target_type in ('user','post','message','community','opportunity')),
  target_id uuid not null,
  reason text not null,
  details text,
  status text not null default 'open' check (status in ('open','reviewing','resolved','dismissed')),
  created_at timestamptz not null default now()
);

create table public.blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(blocker_id,blocked_id),
  constraint blocks_not_self check (blocker_id <> blocked_id)
);

-- Shared helpers. SECURITY DEFINER is intentional: these helpers inspect rows
-- without recursively invoking the caller's RLS policies.
create or replace function public.black_set_updated_at()
returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
  new.updated_at := now();
  return new;
end $$;

create or replace function public.black_can_view_profile(target_id uuid, viewer_id uuid default auth.uid())
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
  select case
    when viewer_id is null then false
    when viewer_id = target_id then true
    when exists (
      select 1 from public.blocks b
      where (b.blocker_id=viewer_id and b.blocked_id=target_id)
         or (b.blocker_id=target_id and b.blocked_id=viewer_id)
    ) then false
    else
      not coalesce((select p.is_private from public.profiles p where p.id=target_id),true)
      or exists(select 1 from public.follows f where f.follower_id=viewer_id and f.following_id=target_id)
  end
$$;

create or replace function public.black_is_blocked(user_a uuid, user_b uuid)
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
  select exists(
    select 1 from public.blocks b
    where (b.blocker_id=user_a and b.blocked_id=user_b)
       or (b.blocker_id=user_b and b.blocked_id=user_a)
  )
$$;

create or replace function public.black_can_discover_profile(target_id uuid, viewer_id uuid default auth.uid())
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
  select viewer_id is not null
     and exists(select 1 from public.profiles p where p.id=target_id)
     and (viewer_id=target_id or not public.black_is_blocked(viewer_id,target_id))
$$;

create or replace function public.black_can_view_post(target_post_id uuid, viewer_id uuid default auth.uid())
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
  select exists (
    select 1 from public.posts p
    where p.id=target_post_id
      and public.black_can_view_profile(p.user_id,viewer_id)
  )
$$;

create or replace function public.black_is_conversation_member(target_conversation_id uuid, viewer_id uuid default auth.uid())
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
  select exists (
    select 1 from public.conversation_members cm
    where cm.conversation_id=target_conversation_id and cm.user_id=viewer_id
  )
  and not exists (
    select 1
    from public.conversation_members cm
    join public.blocks b
      on (b.blocker_id=viewer_id and b.blocked_id=cm.user_id)
      or (b.blocker_id=cm.user_id and b.blocked_id=viewer_id)
    where cm.conversation_id=target_conversation_id
      and cm.user_id<>viewer_id
  )
$$;

create or replace function public.black_is_community_member(target_community_id uuid, viewer_id uuid default auth.uid())
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
  select exists (
    select 1 from public.community_members cm
    where cm.community_id=target_community_id and cm.user_id=viewer_id
  )
$$;

-- Auth signup creates the profile row. Existing auth users are backfilled below.
create or replace function public.black_handle_new_user()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  insert into public.profiles(id,display_name)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'display_name',''),
             nullif(split_part(coalesce(new.email,''),'@',1),''),
             'BLACK member')
  )
  on conflict(id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.black_handle_new_user();

insert into public.profiles(id,display_name)
select
  u.id,
  coalesce(nullif(u.raw_user_meta_data->>'display_name',''),
           nullif(split_part(coalesce(u.email,''),'@',1),''),
           'BLACK member')
from auth.users u
on conflict(id) do nothing;

-- Community creator becomes its owner automatically.
create or replace function public.black_add_community_owner()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  insert into public.community_members(community_id,user_id,role)
  values(new.id,new.created_by,'owner')
  on conflict(community_id,user_id) do nothing;
  return new;
end $$;
create trigger black_community_owner
after insert on public.communities
for each row execute function public.black_add_community_owner();

-- Accepting a private-profile follow request creates the follow relationship.
create or replace function public.black_accept_follow_request()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if new.status='accepted' and old.status is distinct from 'accepted' then
    insert into public.follows(follower_id,following_id)
    values(new.requester_id,new.target_id)
    on conflict do nothing;
  end if;
  return new;
end $$;
create trigger black_follow_request_accepted
after update of status on public.follow_requests
for each row execute function public.black_accept_follow_request();

-- Activity notifications for likes, comments and follows.
create or replace function public.black_create_activity_notification()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare
  recipient uuid;
  actor uuid;
  entity uuid;
  kind text;
  msg text;
begin
  if tg_table_name='likes' then
    actor:=new.user_id; entity:=new.post_id;
    select p.user_id into recipient from public.posts p where p.id=new.post_id;
    kind:='like'; msg:='Someone liked your post.';
  elsif tg_table_name='comments' then
    actor:=new.user_id; entity:=new.post_id;
    select p.user_id into recipient from public.posts p where p.id=new.post_id;
    kind:='comment'; msg:='Someone shared a thought on your post.';
  elsif tg_table_name='follows' then
    actor:=new.follower_id; entity:=new.following_id;
    recipient:=new.following_id;
    kind:='follow'; msg:='Someone followed you.';
  else
    return new;
  end if;
  if recipient is not null and recipient<>actor then
    insert into public.notifications(user_id,type,actor_id,entity_type,entity_id,message)
    values(recipient,kind,actor,tg_table_name,entity,msg);
  end if;
  return new;
end $$;

create trigger black_notify_like after insert on public.likes
for each row execute function public.black_create_activity_notification();
create trigger black_notify_comment after insert on public.comments
for each row execute function public.black_create_activity_notification();
create trigger black_notify_follow after insert on public.follows
for each row execute function public.black_create_activity_notification();

-- Secure conversation creation. The browser cannot add arbitrary members
-- directly; it must call this function, which validates all participants.
create or replace function public.black_create_conversation(
  p_member_ids uuid[],
  p_type text default 'direct',
  p_title text default null
)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare
  actor uuid := auth.uid();
  conversation_id uuid;
  requested_count integer;
  distinct_count integer;
begin
  if actor is null then
    raise exception 'You must be signed in to create a conversation.';
  end if;
  if p_type not in ('direct','group') then
    raise exception 'Conversation type must be direct or group.';
  end if;

  select count(*),count(distinct member_id)
    into requested_count,distinct_count
  from unnest(coalesce(p_member_ids,'{}'::uuid[])) as recipients(member_id);

  if requested_count=0 or requested_count<>distinct_count then
    raise exception 'Choose one or more unique recipients.';
  end if;
  if p_type='direct' and requested_count<>1 then
    raise exception 'A direct conversation must have exactly one recipient.';
  end if;
  if p_type='group' and requested_count>49 then
    raise exception 'A group can have at most 50 members including you.';
  end if;
  if actor=any(coalesce(p_member_ids,'{}'::uuid[])) then
    raise exception 'Do not include your own account in the recipient list.';
  end if;
  if exists (
    select 1 from unnest(coalesce(p_member_ids,'{}'::uuid[])) as recipients(member_id)
    left join public.profiles p on p.id=member_id
    where p.id is null
  ) then
    raise exception 'One or more recipients could not be found.';
  end if;
  if exists (
    select 1 from public.blocks b
    where
      (b.blocker_id=actor and b.blocked_id=any(coalesce(p_member_ids,'{}'::uuid[])))
      or (b.blocked_id=actor and b.blocker_id=any(coalesce(p_member_ids,'{}'::uuid[])))
      or (
        b.blocker_id=any(coalesce(p_member_ids,'{}'::uuid[]))
        and b.blocked_id=any(coalesce(p_member_ids,'{}'::uuid[]))
      )
  ) then
    raise exception 'A conversation cannot be started because a participant has blocked another participant.';
  end if;

  insert into public.conversations(created_by,type,title)
  values(actor,p_type,nullif(trim(p_title),''))
  returning id into conversation_id;

  insert into public.conversation_members(conversation_id,user_id,role)
  values(conversation_id,actor,'owner');

  insert into public.conversation_members(conversation_id,user_id,role)
  select conversation_id,member_id,'member'
  from unnest(coalesce(p_member_ids,'{}'::uuid[])) as recipients(member_id);

  return conversation_id;
end $$;

-- Updated-at triggers.
create trigger profiles_updated_at before update on public.profiles
for each row execute function public.black_set_updated_at();
create trigger preferences_updated_at before update on public.user_preferences
for each row execute function public.black_set_updated_at();
create trigger posts_updated_at before update on public.posts
for each row execute function public.black_set_updated_at();
create trigger comments_updated_at before update on public.comments
for each row execute function public.black_set_updated_at();
create trigger communities_updated_at before update on public.communities
for each row execute function public.black_set_updated_at();
create trigger conversations_updated_at before update on public.conversations
for each row execute function public.black_set_updated_at();
create trigger opportunities_updated_at before update on public.opportunities
for each row execute function public.black_set_updated_at();
create trigger opportunity_responses_updated_at before update on public.opportunity_responses
for each row execute function public.black_set_updated_at();
create trigger follow_requests_updated_at before update on public.follow_requests
for each row execute function public.black_set_updated_at();

-- Enable RLS on every application table.
alter table public.profiles enable row level security;
alter table public.user_preferences enable row level security;
alter table public.follows enable row level security;
alter table public.follow_requests enable row level security;
alter table public.posts enable row level security;
alter table public.post_media enable row level security;
alter table public.likes enable row level security;
alter table public.comments enable row level security;
alter table public.bookmarks enable row level security;
alter table public.communities enable row level security;
alter table public.community_members enable row level security;
alter table public.community_posts enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.opportunities enable row level security;
alter table public.opportunity_responses enable row level security;
alter table public.notifications enable row level security;
alter table public.reports enable row level security;
alter table public.blocks enable row level security;

-- Profiles and preferences.
create policy profiles_select_visible on public.profiles
for select to authenticated
using (public.black_can_discover_profile(id,auth.uid()));
create policy profiles_update_self on public.profiles
for update to authenticated
using (id=auth.uid()) with check (id=auth.uid());

create policy preferences_select_self on public.user_preferences
for select to authenticated using (user_id=auth.uid());
create policy preferences_insert_self on public.user_preferences
for insert to authenticated with check (user_id=auth.uid());
create policy preferences_update_self on public.user_preferences
for update to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());

-- Follow graph.
create policy follows_select_visible on public.follows
for select to authenticated
using (
  public.black_can_view_profile(follower_id,auth.uid())
  and public.black_can_view_profile(following_id,auth.uid())
);
create policy follows_insert_public_or_accepted on public.follows
for insert to authenticated
with check (
  follower_id=auth.uid()
  and public.black_can_view_profile(following_id,auth.uid())
);
create policy follows_delete_self on public.follows
for delete to authenticated using (follower_id=auth.uid());

create policy follow_requests_select_participants on public.follow_requests
for select to authenticated
using (requester_id=auth.uid() or target_id=auth.uid());
create policy follow_requests_insert_self on public.follow_requests
for insert to authenticated
with check (
  requester_id=auth.uid()
  and target_id<>auth.uid()
  and not public.black_is_blocked(auth.uid(),target_id)
);
create policy follow_requests_update_target on public.follow_requests
for update to authenticated
using (target_id=auth.uid() and status='pending')
with check (target_id=auth.uid() and status in ('accepted','declined'));

-- Posts, media and interactions.
create policy posts_select_visible on public.posts
for select to authenticated
using (public.black_can_view_profile(user_id,auth.uid()));
create policy posts_insert_self on public.posts
for insert to authenticated with check (user_id=auth.uid());
create policy posts_update_self on public.posts
for update to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
create policy posts_delete_self on public.posts
for delete to authenticated using (user_id=auth.uid());

create policy post_media_select_visible on public.post_media
for select to authenticated
using (public.black_can_view_post(post_id,auth.uid()));
create policy post_media_insert_owner on public.post_media
for insert to authenticated
with check (user_id=auth.uid() and exists (
  select 1 from public.posts p where p.id=post_id and p.user_id=auth.uid()
));
create policy post_media_delete_owner on public.post_media
for delete to authenticated using (user_id=auth.uid());

create policy likes_select_visible on public.likes
for select to authenticated
using (public.black_can_view_post(post_id,auth.uid()));
create policy likes_insert_self on public.likes
for insert to authenticated
with check (user_id=auth.uid() and public.black_can_view_post(post_id,auth.uid()));
create policy likes_delete_self on public.likes
for delete to authenticated using (user_id=auth.uid());

create policy comments_select_visible on public.comments
for select to authenticated
using (public.black_can_view_post(post_id,auth.uid()));
create policy comments_insert_self on public.comments
for insert to authenticated
with check (user_id=auth.uid() and public.black_can_view_post(post_id,auth.uid()));

create policy bookmarks_select_self on public.bookmarks
for select to authenticated using (user_id=auth.uid());
create policy bookmarks_insert_self on public.bookmarks
for insert to authenticated
with check (user_id=auth.uid() and public.black_can_view_post(post_id,auth.uid()));
create policy bookmarks_update_self on public.bookmarks
for update to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
create policy bookmarks_delete_self on public.bookmarks
for delete to authenticated using (user_id=auth.uid());

-- Communities.
create policy communities_select_public_or_member on public.communities
for select to authenticated
using (visibility='public' or created_by=auth.uid() or public.black_is_community_member(id,auth.uid()));
create policy communities_insert_self on public.communities
for insert to authenticated with check (created_by=auth.uid());
create policy communities_update_owner on public.communities
for update to authenticated using (created_by=auth.uid()) with check (created_by=auth.uid());
create policy communities_delete_owner on public.communities
for delete to authenticated using (created_by=auth.uid());

create policy community_members_select_public_or_self on public.community_members
for select to authenticated
using (
  user_id=auth.uid()
  or exists(select 1 from public.communities c where c.id=community_id and c.visibility='public')
  or public.black_is_community_member(community_id,auth.uid())
);
create policy community_members_join_public on public.community_members
for insert to authenticated
with check (
  user_id=auth.uid()
  and exists(select 1 from public.communities c where c.id=community_id and c.visibility='public')
);
create policy community_members_leave_self on public.community_members
for delete to authenticated using (user_id=auth.uid());

create policy community_posts_select_member_or_public on public.community_posts
for select to authenticated
using (
  public.black_is_community_member(community_id,auth.uid())
  or exists(select 1 from public.communities c where c.id=community_id and c.visibility='public')
);
create policy community_posts_insert_member on public.community_posts
for insert to authenticated
with check (created_by=auth.uid() and public.black_is_community_member(community_id,auth.uid()));
create policy community_posts_delete_owner on public.community_posts
for delete to authenticated using (created_by=auth.uid());

-- Conversations and messages.
create policy conversations_select_member on public.conversations
for select to authenticated
using (public.black_is_conversation_member(id,auth.uid()));

create policy conversation_members_select_member on public.conversation_members
for select to authenticated
using (public.black_is_conversation_member(conversation_id,auth.uid()));
create policy conversation_members_delete_self on public.conversation_members
for delete to authenticated using (user_id=auth.uid());

create policy messages_select_member on public.messages
for select to authenticated
using (public.black_is_conversation_member(conversation_id,auth.uid()));
create policy messages_insert_sender_member on public.messages
for insert to authenticated
with check (
  sender_id=auth.uid()
  and public.black_is_conversation_member(conversation_id,auth.uid())
);

-- Opportunities.
create policy opportunities_select_open_or_creator on public.opportunities
for select to authenticated using (status='open' or creator_id=auth.uid());
create policy opportunities_insert_creator on public.opportunities
for insert to authenticated with check (creator_id=auth.uid());
create policy opportunities_update_creator on public.opportunities
for update to authenticated using (creator_id=auth.uid()) with check (creator_id=auth.uid());
create policy opportunities_delete_creator on public.opportunities
for delete to authenticated using (creator_id=auth.uid());

create policy opportunity_responses_select_participant on public.opportunity_responses
for select to authenticated
using (
  user_id=auth.uid()
  or exists(select 1 from public.opportunities o where o.id=opportunity_id and o.creator_id=auth.uid())
);
create policy opportunity_responses_insert_self on public.opportunity_responses
for insert to authenticated
with check (
  user_id=auth.uid()
  and exists(select 1 from public.opportunities o where o.id=opportunity_id and o.status='open' and o.creator_id<>auth.uid())
);
create policy opportunity_responses_update_self on public.opportunity_responses
for update to authenticated
using (user_id=auth.uid())
with check (user_id=auth.uid());

-- Notifications, reports and blocks.
create policy notifications_select_self on public.notifications
for select to authenticated using (user_id=auth.uid());
create policy notifications_update_self on public.notifications
for update to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());

create policy reports_insert_self on public.reports
for insert to authenticated with check (reporter_id=auth.uid());
create policy reports_select_self on public.reports
for select to authenticated using (reporter_id=auth.uid());

create policy blocks_select_self on public.blocks
for select to authenticated using (blocker_id=auth.uid());
create policy blocks_insert_self on public.blocks
for insert to authenticated with check (blocker_id=auth.uid() and blocked_id<>auth.uid());
create policy blocks_delete_self on public.blocks
for delete to authenticated using (blocker_id=auth.uid());

-- Explicit grants. RLS remains the row-level authorization boundary.
revoke all on
  public.profiles,public.user_preferences,public.follows,public.follow_requests,
  public.posts,public.post_media,public.likes,public.comments,public.bookmarks,
  public.communities,public.community_members,public.community_posts,
  public.conversations,public.conversation_members,public.messages,
  public.opportunities,public.opportunity_responses,public.notifications,
  public.reports,public.blocks
from anon,authenticated;

grant select on public.profiles,public.user_preferences,public.follows,
  public.follow_requests,public.posts,public.post_media,public.likes,
  public.comments,public.bookmarks,public.communities,public.community_members,
  public.community_posts,public.conversations,public.conversation_members,
  public.messages,public.opportunities,public.opportunity_responses,
  public.notifications,public.reports,public.blocks
to authenticated;

grant update(display_name,username,bio,avatar_url,avatar_path,cover_path,is_private,updated_at)
  on public.profiles to authenticated;

grant select,insert,update(interests,theme,updated_at)
  on public.user_preferences to authenticated;

grant insert,delete on public.follows to authenticated;
grant insert,update(status),delete on public.follow_requests to authenticated;
grant insert,update(content,intent,category,updated_at),delete on public.posts to authenticated;
grant insert,delete on public.post_media to authenticated;
grant insert,delete on public.likes to authenticated;
grant insert on public.comments to authenticated;
grant select,insert,update(user_id,post_id),delete on public.bookmarks to authenticated;
grant insert,update(name,slug,description,visibility,updated_at),delete on public.communities to authenticated;
grant insert,delete on public.community_members to authenticated;
grant insert,delete on public.community_posts to authenticated;
grant delete on public.conversation_members to authenticated;
grant insert on public.messages to authenticated;
grant insert,update(title,description,type,status,updated_at),delete on public.opportunities to authenticated;
grant insert,update(opportunity_id,user_id,message,status,updated_at) on public.opportunity_responses to authenticated;
grant update(read_at) on public.notifications to authenticated;
grant insert on public.reports to authenticated;
grant insert,delete on public.blocks to authenticated;

revoke all on function public.black_can_view_profile(uuid,uuid) from public,anon;
revoke all on function public.black_can_view_post(uuid,uuid) from public,anon;
revoke all on function public.black_is_blocked(uuid,uuid) from public,anon;
revoke all on function public.black_can_discover_profile(uuid,uuid) from public,anon;
revoke all on function public.black_is_conversation_member(uuid,uuid) from public,anon;
revoke all on function public.black_is_community_member(uuid,uuid) from public,anon;
revoke all on function public.black_create_conversation(uuid[],text,text) from public,anon;
grant execute on function public.black_can_view_profile(uuid,uuid) to authenticated;
grant execute on function public.black_can_view_post(uuid,uuid) to authenticated;
grant execute on function public.black_is_blocked(uuid,uuid) to authenticated;
grant execute on function public.black_can_discover_profile(uuid,uuid) to authenticated;
grant execute on function public.black_is_conversation_member(uuid,uuid) to authenticated;
grant execute on function public.black_is_community_member(uuid,uuid) to authenticated;
grant execute on function public.black_create_conversation(uuid[],text,text) to authenticated;

-- Private media bucket. Existing stored files are kept.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('black-media','black-media',false,8388608,
       array['image/jpeg','image/png','image/webp','image/avif'])
on conflict(id) do update
set public=false,file_size_limit=8388608,
    allowed_mime_types=array['image/jpeg','image/png','image/webp','image/avif'];

create policy black_media_read_authorized on storage.objects
for select to authenticated
using (
  bucket_id='black-media'
  and (
    (storage.foldername(name))[1]=auth.uid()::text
    or exists(
      select 1 from public.post_media pm
      where pm.storage_path=name
        and public.black_can_view_post(pm.post_id,auth.uid())
    )
  )
);

create policy black_media_upload_own_folder on storage.objects
for insert to authenticated
with check (
  bucket_id='black-media'
  and (storage.foldername(name))[1]=auth.uid()::text
);

create policy black_media_delete_own_folder on storage.objects
for delete to authenticated
using (
  bucket_id='black-media'
  and (storage.foldername(name))[1]=auth.uid()::text
);

-- Realtime publication entries are added only if they are not already present.
do $$
begin
  if exists(select 1 from pg_publication where pubname='supabase_realtime') then
    if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='messages') then
      alter publication supabase_realtime add table public.messages;
    end if;
    if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='notifications') then
      alter publication supabase_realtime add table public.notifications;
    end if;
  end if;
end $$;

commit;

-- Expected application tables:
-- profiles, user_preferences, follows, follow_requests, posts, post_media,
-- likes, comments, bookmarks, communities, community_members, community_posts,
-- conversations, conversation_members, messages, opportunities,
-- opportunity_responses, notifications, reports, blocks.

-- Refresh Supabase PostgREST's cached column definitions.
notify pgrst, 'reload schema';
