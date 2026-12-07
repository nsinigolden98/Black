# BLACK follow-up fixes

Apply this ZIP over the latest BLACK project that already contains the Production Upgrade and prior social TypeScript fixes.

## Main changes
- Separates the public landing page (`/`) from `/login` and `/signup`.
- Adds a real `/admin` login redirect and preserves the requested destination after sign-in.
- Fixes the admin tab union to include `configuration`.
- Fixes notification preference upsert typing and preserves native push state when saving settings from web.
- Restyles Settings as compact expandable cards with category descriptions.
- Adds a ranked For You feed score using interests, followed authors, recency and engagement (initial deterministic ranking, not machine learning).
- Makes the top bar sticky, adds Home beside the smaller search field, removes duplicate feed compose prompts, and adds like/comment feedback.
- Shows verified badges in profiles, feed posts, search results, communities and conversations.
- Adds @mention search/insertion to the post composer and uses the secure SQL RPC to persist mentions and create mention notifications.
- Uses a secure RPC for opportunity responses and expands the allowed opportunity categories to match the UI.

## Installation
1. Back up the working project.
2. Extract this ZIP into the project root and replace the included files.
3. Run the separate `BLACK_SETTINGS_AND_OPPORTUNITIES_FIX.sql` in Supabase SQL Editor after the existing social and platform production migrations.
4. Run `npm run build` locally. Do not deploy until it passes.

The SQL file is intentionally separate from this ZIP. It does not reset tables or delete existing records. It replaces the opportunity type check constraint with an expanded compatible list and adds narrowly scoped functions/policies/grants.
