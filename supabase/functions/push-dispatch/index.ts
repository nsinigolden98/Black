// Supabase Database Webhook target for public.notification_delivery_queue INSERTs.
// Configure secrets: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, PUSH_WEBHOOK_SECRET,
// FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY.
// APNs credentials are configured in Firebase Console for iOS delivery.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-webhook-secret' };
const enc = new TextEncoder();
const b64url = (value: Uint8Array | string) => {
  const bytes = typeof value === 'string' ? enc.encode(value) : value;
  let binary = ''; bytes.forEach(byte => binary += String.fromCharCode(byte));
  return btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
};

async function firebaseAccessToken() {
  const projectId = Deno.env.get('FIREBASE_PROJECT_ID');
  const clientEmail = Deno.env.get('FIREBASE_CLIENT_EMAIL');
  const privateKey = Deno.env.get('FIREBASE_PRIVATE_KEY')?.replace(/\\n/g, '\n');
  if (!projectId || !clientEmail || !privateKey) throw new Error('Firebase service-account secrets are not configured.');
  const pem = privateKey.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, '');
  const binary = Uint8Array.from(atob(pem), char => char.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', binary, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${b64url(JSON.stringify({ iss: clientEmail, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }))}`;
  const signature = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(unsigned)));
  const assertion = `${unsigned}.${b64url(signature)}`;
  const response = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }) });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error_description || data.error || 'Could not authenticate with Firebase.');
  return { token: data.access_token as string, projectId };
}

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: cors });
  const expectedSecret = Deno.env.get('PUSH_WEBHOOK_SECRET');
  if (!expectedSecret || request.headers.get('x-webhook-secret') !== expectedSecret) return new Response('Unauthorized', { status: 401, headers: cors });

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceKey) return new Response('Supabase service configuration is missing.', { status: 500, headers: cors });
  const supabase = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  let queueId: string | undefined;
  try {
    const payload = await request.json();
    const queueRecord = payload.record ?? payload;
    queueId = queueRecord.id;
    const notificationId = queueRecord.notification_id;
    if (!queueId || !notificationId) return new Response('Missing queue record identifiers.', { status: 400, headers: cors });

    await supabase.from('notification_delivery_queue').update({ status: 'processing', attempts: (queueRecord.attempts ?? 0) + 1 }).eq('id', queueId);
    const { data: notification, error: notificationError } = await supabase.from('notifications').select('id,user_id,type,message,entity_type,entity_id,actor_id').eq('id', notificationId).maybeSingle();
    if (notificationError) throw notificationError;
    if (!notification) { await supabase.from('notification_delivery_queue').update({ status: 'skipped', processed_at: new Date().toISOString() }).eq('id', queueId); return new Response('Notification no longer exists.', { headers: cors }); }
    const { data: prefs, error: preferenceError } = await supabase.from('notification_preferences').select('*').eq('user_id', notification.user_id).maybeSingle();
    if (preferenceError) throw preferenceError;
    const preference = prefs ?? { push_enabled: false, categories: {} };
    const categoryEnabled = preference.categories?.[notification.type] !== false;
    if (!preference.push_enabled || !categoryEnabled) {
      await supabase.from('notification_delivery_queue').update({ status: 'skipped', processed_at: new Date().toISOString() }).eq('id', queueId);
      return new Response('Push disabled by user preference.', { headers: cors });
    }
    const { data: deviceRows, error: deviceError } = await supabase.from('push_devices').select('id,device_token,platform').eq('user_id', notification.user_id).eq('enabled', true);
    if (deviceError) throw deviceError;
    if (!deviceRows?.length) { await supabase.from('notification_delivery_queue').update({ status: 'skipped', processed_at: new Date().toISOString() }).eq('id', queueId); return new Response('No registered devices.', { headers: cors }); }

    const { token, projectId } = await firebaseAccessToken();
    const results = await Promise.allSettled(deviceRows.map(async device => {
      const response = await fetch(`https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`, {
        method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ message: { token: device.device_token, notification: { title: 'BLACK', body: notification.message || 'You have a new notification.' }, data: { notificationId: notification.id, type: notification.type, entityType: notification.entity_type ?? '', entityId: notification.entity_id ?? '' }, android: { priority: 'high', notification: { channel_id: 'black_activity' } }, apns: { payload: { aps: { sound: 'default' } } } } })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok && (response.status === 404 || result.error?.details?.some((detail: any) => detail.errorCode === 'UNREGISTERED'))) {
        await supabase.from('push_devices').update({ enabled: false }).eq('id', device.id);
      }
      if (!response.ok) throw new Error(result.error?.message || `FCM delivery failed (${response.status}).`);
      return result;
    }));
    const sent = results.filter(result => result.status === 'fulfilled').length;
    const failures = results.filter(result => result.status === 'rejected').map(result => result.reason instanceof Error ? result.reason.message : 'A device delivery failed.');
    if (!sent) throw new Error(failures.join('; ') || 'No push notification could be delivered.');
    await supabase.from('notification_delivery_queue').update({ status: 'sent', processed_at: new Date().toISOString(), last_error: failures.length ? failures.join('; ').slice(0, 1000) : null }).eq('id', queueId);
    return new Response(JSON.stringify({ sent, failed: failures.length }), { headers: { ...cors, 'content-type': 'application/json' } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Push dispatch failed.';
    if (queueId) await supabase.from('notification_delivery_queue').update({ status: 'failed', last_error: message, processed_at: new Date().toISOString() }).eq('id', queueId);
    return new Response(JSON.stringify({ error: message }), { status: 500, headers: { ...cors, 'content-type': 'application/json' } });
  }
});
