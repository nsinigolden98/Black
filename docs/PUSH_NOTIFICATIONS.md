# BLACK push notifications (Capacitor Android and iOS)

BLACK uses Supabase for notification records, preferences, device registration and event processing. Firebase Cloud Messaging (FCM) delivers native push notifications. For iOS, configure APNs inside Firebase; FCM then routes notifications to APNs.

## What is already prepared in this source

- `src/lib/push.ts` requests native notification permission only when the user enables push in Settings.
- Native device tokens are stored in `public.push_devices` and associated with the currently signed-in Supabase user.
- Per-user delivery preferences are stored in `public.notification_preferences`.
- Activity creates rows in `public.notifications`; a database trigger adds each row to `public.notification_delivery_queue`.
- `supabase/functions/push-dispatch/index.ts` sends queued notifications through FCM HTTP v1 and disables invalid device tokens.
- In-app notifications remain available independently of external push delivery.

## Firebase project setup (credentials are not included)

1. Create a Firebase project at https://console.firebase.google.com/.
2. Add an Android app using the exact application ID from `capacitor.config.ts`: `com.blueseamobile.black`. In Firebase Project Settings > General > Your apps, download `google-services.json` and place it at `android/app/google-services.json` after generating Android with `npm run mobile:add:android`.
3. Add an iOS app using the final iOS bundle identifier you choose for BLACK. Download `GoogleService-Info.plist` and place it in the iOS app target after running `npx cap add ios`.
4. In Firebase Console, open Project Settings > Cloud Messaging. Enable Firebase Cloud Messaging API (HTTP v1). For iOS, add your Apple Push Notification authentication key (APNs `.p8`) and its Key ID and Team ID.
5. If the Android project generator has not already applied the Google Services Gradle plugin, add the Google Services plugin to the Android project as required by the current Firebase Android setup instructions.
6. Ensure the iOS target has Push Notifications capability and the `aps-environment` entitlement. Add Firebase Messaging to the iOS target using Swift Package Manager (`https://github.com/firebase/firebase-ios-sdk`) or CocoaPods (`pod 'FirebaseMessaging'`).
7. In the Capacitor 8 iOS `AppDelegate.swift`, import `FirebaseCore` and `FirebaseMessaging`, call `FirebaseApp.configure()` during app launch, and exchange the APNs device token for an FCM token before notifying Capacitor. The registration callback should follow this pattern:

```swift
import FirebaseCore
import FirebaseMessaging

// In didFinishLaunchingWithOptions:
FirebaseApp.configure()

func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
  Messaging.messaging().apnsToken = deviceToken
  Messaging.messaging().token { token, error in
    if let error = error {
      NotificationCenter.default.post(name: .capacitorDidFailToRegisterForRemoteNotifications, object: error)
    } else if let token = token {
      NotificationCenter.default.post(name: .capacitorDidRegisterForRemoteNotifications, object: token)
    }
  }
}

func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
  NotificationCenter.default.post(name: .capacitorDidFailToRegisterForRemoteNotifications, object: error)
}
```

This is important: the Supabase push dispatcher sends using FCM HTTP v1, so the iOS token saved in `push_devices` must be an FCM registration token, not the raw APNs device token.
8. Run `npm run mobile:sync` after adding the native files and dependencies.
9. For the server credential, open Firebase Project Settings > Service Accounts, choose Generate new private key, and take `project_id`, `client_email` and `private_key` from the downloaded JSON. Store these values only as Supabase Edge Function secrets; do not commit the JSON file or private key.

## Supabase Edge Function secrets

Create a Firebase service account with permission to send Firebase Cloud Messaging messages. Keep its private key server-side; never put it in Vite variables, the browser bundle, GitHub or a mobile app file.

Set the following Edge Function secrets (replace the values with your own):

```bash
supabase secrets set FIREBASE_PROJECT_ID="your-firebase-project-id"
supabase secrets set FIREBASE_CLIENT_EMAIL="firebase-service-account@your-project.iam.gserviceaccount.com"
supabase secrets set FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\\nYOUR_PRIVATE_KEY\\n-----END PRIVATE KEY-----\\n"
supabase secrets set PUSH_WEBHOOK_SECRET="a-long-random-secret-value"
```

Supabase supplies `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions. Do not expose the service-role key to the client.

Deploy the function:

```bash
npx supabase login
npx supabase link --project-ref YOUR_SUPABASE_PROJECT_REF
npx supabase functions deploy push-dispatch --no-verify-jwt
```

The function uses a dedicated `x-webhook-secret` header for webhook authentication. `--no-verify-jwt` is intentional because the database webhook authenticates using that secret instead of a user JWT.

## Connect the database webhook

In Supabase Dashboard:

1. Open Database > Webhooks and create a webhook.
2. Table: `public.notification_delivery_queue`.
3. Event: `INSERT` only.
4. Type: Supabase Edge Function; select `push-dispatch`.
5. Add header `x-webhook-secret` with the exact value used for `PUSH_WEBHOOK_SECRET` and `Content-Type: application/json`.
6. Use the default webhook payload, which includes the inserted `record` fields (`id` and `notification_id`).

## User controls and delivery

Users choose whether to receive in-app and push notifications and can enable/disable categories in BLACK Settings. Native OS permission is still required. A device without permission or a registered FCM token will continue to receive in-app notifications only.

## Important scope note

This source prepares native Android/iOS push delivery. Browser push for the standalone website requires Firebase Web Messaging configuration, a web service worker, browser VAPID setup and HTTPS service-worker registration; it is not activated by the native Capacitor plugin alone. Do not mark website browser push as enabled until that separate setup is implemented and tested.
