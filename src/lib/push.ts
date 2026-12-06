import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { requireSupabase } from './supabase';

let listenersReady = false;

/** Registers native Android/iOS devices. Browser push is intentionally not claimed here. */
export async function registerNativePush(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  if (listenersReady) { await PushNotifications.register(); return true; }
  const platform = Capacitor.getPlatform();
  if (platform === 'android') await PushNotifications.createChannel({ id: 'black_activity', name: 'BLACK activity', description: 'Follows, conversations and founder activity', importance: 5, visibility: 1 });
  const permission = await PushNotifications.checkPermissions();
  const result = permission.receive === 'granted' ? permission : await PushNotifications.requestPermissions();
  if (result.receive !== 'granted') return false;
  listenersReady = true;

  await PushNotifications.addListener('registration', async token => {
    const { data: auth } = await requireSupabase().auth.getSession();
    const userId = auth.session?.user.id;
    if (!userId) return;
    const { error } = await requireSupabase().from('push_devices').upsert({
      user_id: userId,
      device_token: token.value,
      platform: platform === 'ios' ? 'ios' : 'android',
      enabled: true,
      last_seen_at: new Date().toISOString()
    }, { onConflict: 'user_id,device_token' });
    if (error) console.error('BLACK push token registration failed:', error.message);
  });
  await PushNotifications.addListener('registrationError', error => console.error('BLACK push registration error:', error));
  await PushNotifications.addListener('pushNotificationReceived', notification => {
    window.dispatchEvent(new CustomEvent('black:push-received', { detail: notification }));
  });
  await PushNotifications.addListener('pushNotificationActionPerformed', action => {
    const data = action.notification.data as Record<string, string> | undefined;
    if (data?.entityType === 'post' && data.entityId) window.location.assign(`/post/${data.entityId}`);
    else if (data?.type === 'message') window.location.assign('/messages');
    else window.location.assign('/notifications');
  });
  await PushNotifications.register();
  return true;
}

export async function disableCurrentPushToken() {
  if (!Capacitor.isNativePlatform()) return;
  // The server-side preference is authoritative; the app does not revoke OS permission silently.
  const { data: session } = await requireSupabase().auth.getSession();
  if (!session.session?.user) return;
  await requireSupabase().from('push_devices').update({ enabled: false }).eq('user_id', session.session.user.id);
}
