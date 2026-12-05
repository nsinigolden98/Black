# BLACK project map

- `src/app`: application router and authenticated session provider
- `src/components`: shared application shell, setup and navigation UI
- `src/features/auth`: sign-in, registration and onboarding
- `src/features/feed`: timeline, post composer, comments and image attachments
- `src/features/explore`: people, post and community search
- `src/features/opportunities`: Opportunity Centre and responses
- `src/features/messages`: direct and group messaging
- `src/features/communities`: community discovery, creation and membership
- `src/features/notifications`: notification list and realtime inserts
- `src/features/profile`: profile, follow and private-profile request flow
- `src/features/settings`: privacy, appearance and account settings
- `src/lib`: Supabase client and shared data/storage helpers
- `src/types`: shared TypeScript domain types
- `supabase/BLACK_DATABASE_RESET_AND_REBUILD.sql`: canonical one-time database rebuild
- `docs/DATABASE_TABLE_MAP.md`: exact database table/column contract
- `android/`: generated Capacitor Android project (created locally)
- `ios/`: generated Capacitor iOS project (created locally)
