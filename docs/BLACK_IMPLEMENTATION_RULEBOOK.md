# BLACK implementation rulebook

This is the acceptance contract for the BLACK premium upgrade. It must be followed for future implementation work and regression fixes.

## Non-negotiable constraints

1. Preserve the working BLACK application and its existing feature folders, aliases, routes, Supabase client, Capacitor configuration and data contracts.
2. Reuse existing `profiles`, `posts`, `post_media`, `bookmarks`, `notifications`, follows, blocks, communities, messages and opportunities. Never create replacement tables for these concepts.
3. Create new tables only for new capabilities, using the `black_storybook_` prefix for Storybook data and `black_`-prefixed feature-specific names for feed analytics.
4. Never run the destructive canonical reset as part of this upgrade. Migrations must be additive and reviewed against the live Supabase schema.
5. Do not introduce video stories or a TikTok-style full-screen feed in this release.
6. Do not replace Supabase with Rust now. Keep service boundaries clean so a future backend can replace the data implementation without rewriting presentation components.
7. Return only files actually created or modified, preserving their paths. Do not regenerate the complete project archive.

## Product requirements

### Platform shell

- Premium BLACK identity from landing page, authentication, onboarding, splash/loading and app shell through profile, settings and sign-out.
- Midnight-blue primary visual language, restrained electric-blue highlights, editorial typography, refined spacing and optional light theme.
- Desktop: left navigation, central content and contextual right rail. The Storybook publication detail uses a large left cover and author/publication details on the right.
- Mobile: five-item bottom navigation with Storybook in the centre, separate create-post action, safe-area-aware top and bottom spacing, and responsive page layouts.
- Unread notification counts remain connected to the existing `notifications` table and realtime subscription.
- Motion must be purposeful, performant, keyboard accessible and disabled/reduced under `prefers-reduced-motion`.

### Ordinary feed and publishing

- Keep a traditional chronological scrolling feed with For You and Following modes.
- Preserve existing post, like, comment, repost, quote, bookmark and share behavior.
- Image editor supports crop ratios, rotation, brightness adjustment, preview and removal. It must remain simple.
- All images are processed client-side to WebP before upload; never upload unprocessed originals.
- Target maximum uploaded sizes: avatar 500 KB, cover 800 KB, post/story/chapter image 1.2 MB. Reject source images above 20 MB before processing.
- Feed pagination uses a stable `(created_at, id)` keyset cursor. For You uses freshness, interest, followed-author and engagement signals, plus exposure-based repeat suppression.
- An impression is recorded only after a post remains substantially visible for a dwell threshold. A qualified view is separately deduplicated per viewer/post/day; authors do not count their own views.

### Storybook

- Storybook is an independent feature, not a replacement for ordinary posts.
- Social stories are image/text only, with a cover, title, category, feed description, optional body text, up to four additional images and a 24-hour expiry by default.
- Long-form books/novels have a mandatory cover, title, optional subtitle, short description, category and author/about section.
- A book contains multiple ordered series; each series contains multiple ordered chapters.
- Authors can create, edit, continue, autosave, preview and publish chapters. Drafts remain private to their author.
- Rich editor supports headings, paragraph, quote, bold, italic, underline, strike-through, lists, secure links, undo/redo and inline images at the cursor. Multiple images can be inserted into one passage.
- Book reader has a contents navigation, chapter progression and saved reading progress.
- Users can save books, browse a saved library and revisit reading history.
- Profiles have separate Posts, Storybook and Drafts views. Storybook displays published books, social stories and author analytics.
- Book cards in feeds show cover, title, category and concise description before opening the dedicated book detail/reader.

### PDF workbook import

- Accept PDF only, maximum 15 MB and 100 pages.
- Use the authenticated `process-document` Supabase Edge Function and PDF.js text extraction.
- Convert extracted text to editable chapter content, then let the author review and correct it before publishing.
- Report scanned pages with no extractable text. OCR, embedded-image extraction and exact layout reconstruction must not be claimed unless implemented and tested.
- The original PDF is not stored by this implementation.

## Data and security requirements

- Storybook tables: `black_storybook_books`, `black_storybook_series`, `black_storybook_chapters`, `black_storybook_social_stories`, `black_storybook_saved_books`, `black_storybook_reading_progress`, `black_storybook_book_views`, `black_storybook_story_views`.
- Feed tables: `black_feed_impressions`, `black_post_view_events`.
- Every table has appropriate RLS, owner checks, indexes and foreign keys. Public content is readable only when published and permitted by the parent publication state.
- Storybook media remains in the existing private `black-media` bucket. Signed reads are permitted only for media referenced by published Storybook content or the current user's own folder.
- Every page uses feature-level data services and handles loading, empty, success and error states. No UI-only mock data may masquerade as persisted content.

## Code organization and quality gates

- Keep page components, presentation components, hooks, services, types, editor extensions and CSS responsibilities separate.
- Avoid empty placeholder files, giant components, duplicated upload logic and unnecessary dependencies.
- Strict TypeScript: no unused imports/locals, avoid `any`, validate external data, and keep domain types explicit.
- Sanitize rich HTML before persistence/rendering. Restrict link protocols and media origins.
- Ensure controls have real actions, keyboard support and accessible labels.
- Validate routes, RLS, storage policies, ownership, drafts, publication, PDF import, image upload limits, view deduplication, feed pagination and mobile safe areas.
- Run `npm ci`, `npm run build`, `npx cap sync android` and end-to-end tests before production. Never report these checks as passed unless they were actually run successfully.
