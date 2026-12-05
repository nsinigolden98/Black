# BLACK — Ideas. People. Possibilities.

BLACK is a standalone social platform owned by BlueSea Mobile. It has its own app identity, Supabase project connection, database, storage, web deployment and Capacitor Android/iOS packaging. The BlueSea Mobile source archive is only a technical reference.

## Included application areas

- Email/password authentication, email verification and onboarding
- Profiles, privacy, interests and themes
- Feed, text/image posts, likes, comments and bookmarks
- Explore people, posts and communities
- Communities and membership
- Opportunity Centre and responses
- One-to-one and group messaging
- Notifications
- Reporting and blocking database foundations
- Private image storage
- Responsive desktop and mobile layouts
- Capacitor Android/iOS configuration

No fake accounts or seeded feed content are included.

## IMPORTANT: one-time database rebuild

The previous SQL files created a mixed schema. This project now includes **one canonical SQL file** that matches the actual frontend field names.

File: `supabase/BLACK_DATABASE_RESET_AND_REBUILD.sql`

### What this rebuild deletes

- BLACK application tables and all their existing rows
- Policies, indexes, foreign keys and triggers attached to those application tables
- Previous BLACK-specific policies on the `black-media` storage bucket

### What it preserves

- Your Supabase project itself and its project URL
- `auth.users` login accounts (you do not need to register again)
- Supabase Authentication settings and email provider configuration
- Existing files in the `black-media` storage bucket
- Other Supabase schemas and unrelated storage buckets

Existing auth accounts are automatically given a fresh `profiles` row during the rebuild. Their usernames/profile details will need to be completed again if those details were only stored in the deleted app tables.

### Before running the rebuild

1. Make sure you have selected the correct **BLACK** project in the Supabase Dashboard.
2. If there is any data you want to keep, export/back it up first. This rebuild intentionally clears all BLACK app data.
3. Do not run the old `202612040001_black_production_foundation.sql` file. It has been removed from this version.
4. Do not run separate SQL snippets from earlier instructions. Run only the single canonical SQL file below.

### Run the rebuild

1. Open Supabase Dashboard → select BLACK.
2. Open **SQL Editor**.
3. Click **New query**.
4. Open `supabase/BLACK_DATABASE_RESET_AND_REBUILD.sql` from this project.
5. Copy the entire file and paste it into the SQL Editor.
6. Click **Run** once.
7. Wait for the success message. If it reports an error, stop and send the complete error text. Do not run only part of the script.

The SQL runs inside a transaction. If it fails before `COMMIT`, PostgreSQL rolls back the rebuild instead of leaving half the new schema installed.

### Verify the tables

After the query succeeds, run this separate read-only verification query:

```sql
select table_name
from information_schema.tables
where table_schema = 'public'
  and table_type = 'BASE TABLE'
order by table_name;
```

You should see these 20 application tables:

`blocks`, `bookmarks`, `comments`, `communities`, `community_members`, `community_posts`, `conversation_members`, `conversations`, `follow_requests`, `follows`, `likes`, `messages`, `notifications`, `opportunities`, `opportunity_responses`, `post_media`, `posts`, `profiles`, `reports`, `user_preferences`.

The SQL also creates a private Storage bucket named `black-media`.

## Local setup

Requirements: Node.js 22 LTS (or another supported Node.js LTS release) and npm.

1. Extract the ZIP into a folder named `BLACK`.
2. Rename `.env.example` to `.env`.
3. Fill in your existing Supabase project URL and **publishable** key:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_SUPABASE_PUBLISHABLE_KEY
VITE_SITE_URL=http://localhost:5173
```

Find these in Supabase → Project Settings → API. Never put a Supabase secret/service-role key in `.env` for the frontend.

4. Open a terminal in the BLACK folder:

```bash
npm install
npm run build
npm run dev
```

5. Open `http://localhost:5173`.

## Authentication configuration

In Supabase → Authentication → URL Configuration:

- Add `http://localhost:5173/**` to Redirect URLs.
- Add `http://127.0.0.1:5173/**` to Redirect URLs.
- Add the final deployed website URL and its `/**` redirect pattern before launch.
- Keep Email authentication enabled and email confirmation enabled.
- Configure a reliable custom SMTP provider before public launch.

## Deploy website

1. Push the BLACK folder to a new private GitHub repository. Do not put it in the BlueSea Mobile repository.
2. In Vercel, choose **Add New → Project** and import the BLACK repository.
3. Build command: `npm run build`. Output directory: `dist`.
4. Add `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` and `VITE_SITE_URL` in Vercel Environment Variables.
5. Deploy, then add the deployed URL to Supabase Authentication → URL Configuration.

## Android

The Capacitor configuration is included. On a computer with Android Studio and Android SDK installed:

```bash
npm install
npm run build
npx cap add android
npx cap sync android
npx cap open android
```

Create a new BLACK signing key. Do not reuse a BlueSea Mobile keystore.

## Production readiness

This rebuild aligns the database with the current application's table and column names and tightens core RLS boundaries. It is **not a substitute for production acceptance testing**. Before public launch, test with at least two accounts and verify private profiles, blocks, storage authorization, conversation membership, message access, moderation workflows, account deletion, email delivery, backups, monitoring and abuse/rate limiting. Admin moderation interfaces and some workflow controls still require implementation before public launch.
