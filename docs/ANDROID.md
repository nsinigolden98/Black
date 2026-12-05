# Android build

The source repository is Capacitor-ready. The native Android project is intentionally generated locally (rather than shipping generated Gradle files that may not match your installed Android Studio SDK).

1. Install Android Studio and Android SDK Platform 35 or the currently supported stable platform.
2. Install Node.js 22 LTS.
3. From the BLACK folder run `npm install` then `npm run mobile:add:android`.
4. Run `npm run mobile:sync`.
5. Run `npm run mobile:android` to open Android Studio.
6. Test login, email verification deep-link return, image permissions, keyboard behavior and safe-area navigation on a physical Android device.
7. Generate a new app signing key specifically for BLACK. Store it in a password manager and a secure offline backup. Never commit it to Git.
