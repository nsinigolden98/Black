# BLACK brand assets and splash screen

The approved reference is the user-provided square splash artwork from 6 December 2026.

## SVG source assets

- `public/brand/black-logo.svg`: standalone emblem only; no wordmark, slogan, loading text or background.
- `public/brand/black-wordmark.svg`: standalone Black wordmark.
- `public/brand/black-splash.svg`: full splash composition in SVG.
- `public/brand/black-splash-animated.svg`: full splash with an animated loading bar.
- `public/brand/favicon.svg`: favicon derived from the approved emblem.
- `public/brand/black-icon.svg`: square icon source.

The web UI references these SVG files directly. No PNG logo has been added to the web source.

## Launch sequence

Capacitor's native launch screen is an operating-system-controlled first frame. After the WebView starts, React displays `black-splash-animated.svg` while Supabase restores the session and the profile is loaded. Signed-in users then enter the app; signed-out users see the authentication/landing screen. The splash is presentation and startup coordination, not a vulnerability scanner.

Android 12+ applies system launch-screen restrictions. If a later native Android asset pipeline requires raster density resources, those are generated build resources from the SVG source, not replacements for the canonical SVG brand asset.
