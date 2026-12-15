# BLACK database table map

The canonical schema is defined in `supabase/BLACK_DATABASE_RESET_AND_REBUILD.sql`. The frontend uses the following tables and column names.

| Table | Purpose | Important columns used by the app |
|---|---|---|
| `profiles` | One profile per authenticated account | `id`, `username`, `display_name`, `bio`, `avatar_url`, `is_private` |
| `user_preferences` | Onboarding interests and appearance | `user_id`, `interests`, `theme` |
| `posts` | User-created feed posts | `id`, `user_id`, `content`, `intent`, `category`, `created_at` |
| `post_media` | Private image attachments for posts | `post_id`, `user_id`, `storage_path` |
| `follows` | Accepted follow relationships | `follower_id`, `following_id` |
| `follow_requests` | Requests to follow private profiles | `requester_id`, `target_id`, `status` |
| `likes` | Post likes | `post_id`, `user_id` |
| `comments` | Thoughts and replies on posts | `post_id`, `user_id`, `content`, `parent_comment_id` |
| `bookmarks` | Saved posts | `user_id`, `post_id` |
| `communities` | Community spaces | `name`, `slug`, `description`, `created_by`, `visibility` |
| `community_members` | Community membership and role | `community_id`, `user_id`, `role` |
| `community_posts` | Posts associated with communities | `community_id`, `post_id`, `created_by` |
| `conversations` | Direct or group conversation container | `id`, `created_by`, `type`, `title` |
| `conversation_members` | Conversation participants | `conversation_id`, `user_id`, `role` |
| `messages` | Private messages | `conversation_id`, `sender_id`, `content`, `created_at` |
| `notifications` | Activity notifications | `user_id`, `type`, `actor_id`, `entity_type`, `entity_id`, `message`, `read_at` |
| `opportunities` | Opportunity Centre listings | `creator_id`, `title`, `description`, `type`, `status` |
| `opportunity_responses` | Expressions of interest | `opportunity_id`, `user_id`, `message`, `status` |
| `reports` | User-submitted moderation reports | `reporter_id`, `target_type`, `target_id`, `reason`, `status` |
| `blocks` | User blocking relationships | `blocker_id`, `blocked_id` |

## Naming rules that resolve the reported errors

- Posts use `posts.user_id`. They do not use `author_id`.
- Opportunities use `opportunities.creator_id` for the owner and `opportunities.type` for the listing type. They do not require a separate `opportunity_type` column.
- Messages use `messages.sender_id`.
- Profiles use `profiles.id`, which is the same UUID as `auth.users.id`.
- The frontend calls `black_create_conversation(...)` to create a conversation and its participant rows together. It must not insert participant rows directly.

## Incremental migration added for the social/push upgrade

Run `supabase/migrations/202612060001_black_social_and_push.sql` separately after the existing database rebuild has already been applied. It adds `notification_preferences`, `push_devices`, `post_reposts`, `post_mentions`, `muted_users`, `community_messages`, `verification_requests`, and the service-only `notification_delivery_queue`; adds the verified-profile fields; expands opportunity types; and creates notification triggers and the batched `black_community_stats` RPC. It also adds the conversation read-cursor update policy. It does not drop or rebuild existing tables.

The incremental social migration also adds nullable `posts.quoted_post_id`, a self-reference to the original post for repost/quote timeline cards. Existing `posts.content`, `posts.user_id` and all original column names remain unchanged.


## Additional production migration

Run `supabase/migrations/202612060002_black_platform_production.sql` after the existing social/push migration. It adds platform admin roles/settings/audit logs, account status and content moderation fields, app release metadata, download-start events and app reviews; it also ensures preference rows exist and corrects the `user_preferences.user_id` upsert grant. This is additive and does not replace or rerun the database rebuild. Configure `initial_owner_email` in that migration before running it.

## BLACK Storybook additions

The additive Storybook schema uses uniquely namespaced tables and reuses the existing `profiles`, `posts`, `post_media`, and `notifications` infrastructure. See `docs/BLACK_STORYBOOK_IMPLEMENTATION.md` for the complete new-table map and migration order. New tables are prefixed `black_storybook_` for books, series, chapters, social stories, saved books, reading progress and view events. Feed-specific tracking uses `black_feed_impressions` and `black_post_view_events`.

The ZIP provided for this implementation includes only `202612040001_black_production_foundation.sql`. This document references later social/push and production migrations that are not present in that ZIP. Confirm their deployment status in the live Supabase project before applying any migrations that depend on them.
