# BLACK product capability map

This document separates existing capabilities from the incremental social/push migration and external setup dependencies.

## Existing in the supplied project/schema

- Supabase email/password authentication with persisted sessions and automatic token refresh.
- Profiles, username uniqueness, avatar/cover storage paths and private-profile controls.
- Follow relationships and private-profile follow requests.
- Posts, image attachments, likes, comments and bookmarks.
- Communities, memberships and community-linked posts.
- Direct/group conversations and messages.
- In-app notification records for follows, likes and comments.
- Opportunities and expressions of interest.
- Reports, blocks, secure account deletion Edge Function.

## Added by `202612060001_black_social_and_push.sql`

- Per-user notification preferences and category switches.
- Native push-device token registration and a server-only delivery queue.
- Reposts and quote posts stored as timeline entries linked to the original post, with profile/feed rendering and activity notifications.
- Automatic `@username` post mentions and mention notifications.
- Muted-account relationships.
- Community chat messages with realtime support and member-only posting.
- Founder/professional verification requests and verified-profile flag.
- Notifications for direct messages, community chat, reposts/quotes, mentions, opportunity responses and verification status changes.
- Opportunity types for funding, employment, cofounders, investor introductions, accelerators and pitch opportunities.
- Conversation read cursors and typing presence are implemented using the existing conversation membership table and Supabase Realtime Presence.

## External setup still required

- Run the incremental SQL migration.
- Deploy `push-dispatch`, set Firebase service-account secrets and configure the database webhook.
- Add Firebase native config files and APNs credentials for iOS.
- Native camera permission declarations in generated Android/iOS projects.
- A trusted verification reviewer/admin process must review requests and update request status. Client users cannot approve themselves.
- Website browser push requires a separate Firebase Web Messaging/VAPID service-worker integration; native Capacitor push is not the same as browser push.

## Security principles

- Keep the Supabase service-role key and Firebase service-account private key exclusively in trusted server-side secrets.
- Verification status and `profiles.is_verified` are changed only by a trusted admin/service-role workflow.
- RLS policies constrain notification preferences, push devices, reposts, muted accounts, community messages and verification submissions.
- Push delivery is best-effort and subject to OS permission, valid device token, Firebase configuration and network availability.

### Verification review operation

Members submit applications from Settings. A trusted reviewer must change `verification_requests.status` to `approved` or `rejected` using an authorized backend/admin workflow. The migration's database triggers then update `profiles.is_verified`/`verified_at` and create an in-app notification (which is also queued for push if the member opted in). Never expose the service-role key or allow a normal client session to update verification status.
