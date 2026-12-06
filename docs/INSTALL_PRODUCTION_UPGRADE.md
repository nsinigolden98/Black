# Installing the BLACK production upgrade

1. Make a backup of the currently working BLACK project.
2. Extract `BLACK-Production-Upgrade.zip` into the existing BLACK project root. Allow the folders to merge and replace only the files included in the archive.
3. Keep your existing `.env`, Supabase project settings, `supabase/` files and Android project. Do not run `BLACK_DATABASE_RESET_AND_REBUILD.sql` again.
4. Copy the separate `BLACK_PLATFORM_PRODUCTION_MIGRATION.sql` into `supabase/migrations/202612060002_black_platform_production.sql` if you keep migrations in your repository. Before running it in Supabase SQL Editor, replace `REPLACE_WITH_OWNER_EMAIL` with the exact email address of the owner account that already exists in Supabase Auth.
5. Run that additive migration once. After it succeeds, sign into the matching BLACK account and visit `/admin` to activate the first owner role.
6. Only after the code and migration are installed should you continue with Capacitor plugin installation, web build and Android synchronization.

The ZIP intentionally contains only changed/new application files and SVG assets. The SQL migration is a separate file and is not inside the ZIP.
