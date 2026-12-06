# BLACK production readiness work added in this package

This package is an additive implementation layer over the supplied BLACK project, the already-applied social/push upgrade and the prior TypeScript fixes. It does not replace the original database rebuild SQL.

## Implemented in this source package

- SVG brand assets under `public/brand/`; favicon and HTML metadata point to the BLACK emblem.
- React startup splash using the approved BLACK artwork while Supabase restores the session and loads the profile.
- Public `/download`, `/privacy` and `/terms` routes.
- Download page release metadata, download-start counter, public reviews and authenticated review submission.
- Compact accordion Settings page. Native push controls are rendered only inside Capacitor native builds.
- Preference writes remain against `user_preferences` and `notification_preferences`. The new migration creates missing preference rows for existing profiles and on new profile creation, and fixes the column-level grant needed by PostgREST upsert conflict handling (`user_preferences.user_id`).
- `/admin` dashboard with first-owner bootstrap, role-aware access, account restriction actions, report handling, soft content moderation, review moderation, release publishing, administrator appointment/removal, audit log and public announcement configuration.
- Database restrictions that prevent suspended/frozen/banned accounts from reading normal social data or mutating social records, while allowing the user to read their own profile status.

## Required database order

The existing BLACK reset/rebuild and social/push SQL are prerequisites and should already have been run. Do not run the destructive rebuild again.

Run `supabase/migrations/202612060002_black_platform_production.sql` once in Supabase SQL Editor. Before running it, replace the single `REPLACE_WITH_OWNER_EMAIL` placeholder in the `initial_owner_email` seed with the exact email address of the BLACK account that will own the platform. The account must already exist in Supabase Auth. Then sign in to that account and visit `/admin` to activate owner access.

This migration is additive: it creates new platform administration, release, download-event and review tables; adds account and moderation fields; adds preference row seeding; and adds functions/policies. It does not drop existing tables or user records.

## Download release workflow

The owner uploads a signed APK to a trusted HTTPS release location, then uses `/admin` → Releases to publish the URL, version, build number, minimum Android version and release notes. The public `/download` page only exposes a published latest Android release. The counter records a download-start request, not a verified installation or a guaranteed completed transfer. It is not an active-install count and can be inflated by automated traffic.

## Legal documents

The Privacy Policy and Terms & Conditions routes contain product-specific starter drafts. They are not legal advice and are not ready to be represented as final legal documents until the operator identity, contact information, actual provider list, retention schedule, age policy and jurisdictional terms are verified and reviewed by qualified counsel.

## Important items still requiring external setup or further verification

- Owner email must be set in the SQL migration before it is run.
- A signed APK must be built and hosted at a stable HTTPS URL before the download button can work.
- Firebase FCM credentials, Supabase secrets and the database webhook are still needed for real Android push delivery.
- The first native Android launch frame is controlled by Android/Capacitor. The full SVG splash is shown immediately after the WebView starts; native density resources may still be generated as Android build assets from the canonical SVG source.
- The complete production build and live Supabase integration could not be run in this environment because dependency installation timed out. TypeScript source parsing and SVG XML validation passed, but this is not a substitute for `npm run build`, SQL execution, device tests or load tests.
- Load capacity remains unknown until realistic concurrent-user testing is run against the actual Supabase plan and deployed backend.
