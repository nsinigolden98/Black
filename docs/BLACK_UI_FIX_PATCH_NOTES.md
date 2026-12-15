# BLACK UI correction patch

Apply this patch over the existing BLACK project root. It contains only changed/new files.

## Supabase change required for profile status stories

Run `supabase/migrations/202612151001_black_status_stories.sql` against the same Supabase project used by BLACK. This creates the isolated `black_status_stories` table and an RLS-protected read policy for active statuses. It reuses the existing `profiles` table and `black-media` storage bucket; it does not create profile or post tables.

## PDF workbook import

The PDF importer now displays an actionable message when the `process-document` Edge Function cannot be reached. Deploy it to the correct Supabase project:

```bash
supabase functions deploy process-document
```

Make sure the app's `VITE_SUPABASE_URL` and publishable key point to that same project. The function requires a valid signed-in user.

## Apply and test

```bash
npm install
npm run build
npx cap sync android
```

Then build the Android debug APK from the Android project.

## Changed behaviour

- Community chat history scrolls inside its panel; the message composer remains anchored at the bottom. The latest messages are loaded first.
- Direct messages open at the newest message, keep the composer visible, and load older messages when scrolling to the top.
- Expanded post details now have a Back action.
- Home uses a separate 24-hour status-story feature, not Storybook publications. Status images use the existing image compression and private storage pipeline.
- Storybook Discover is now reserved for books/publications. Drafts and other Storybook tabs are URL-addressable so they can be opened and revisited.
- Rich text inputs/contenteditable areas are explicitly left-to-right.
- The BLACK mark is a reusable inline SVG component. Web app references to the old PNG logo/wordmark/splash have been replaced.

## Legacy assets

The following old web image assets are no longer referenced by the updated web source. Remove them manually only after confirming your separate native Android project does not use them:

- `public/brand/black-logo.png`
- `public/brand/black-wordmark.png`
- `public/brand/black-icon.png`
- `public/brand/black-splash.png`
- `public/brand/black-splash-animated.png`
- `public/brand/favicon.png`
- `public/Logo.png`
- `Logo.png`

## Verification note

The TypeScript compiler was available, but dependency installation did not finish in this environment. A full `npm run build` and Android build have therefore not been verified here. The changed TSX files were checked for TypeScript parser/syntax diagnostics; full type checking still needs to be run in the user's installed project.
