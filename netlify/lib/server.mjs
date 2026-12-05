// Shared plumbing for the Netlify functions: env checks, Supabase REST, and sending to a flatmate.
import { sendPush } from './webpush.mjs';

const REQUIRED = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY'];

export function missingEnv() { return REQUIRED.filter(k => !process.env[k]); }

export function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

// Supabase REST with the service key: only ever runs server-side, never in the page.
export async function rest(path, { method = 'GET', body, prefer } = {}) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const res = await fetch(process.env.SUPABASE_URL.replace(/\/$/, '') + '/rest/v1/' + path, {
    method,
    headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', ...(prefer ? { Prefer: prefer } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(method + ' ' + path.split('?')[0] + ' → ' + res.status + ' ' + text.slice(0, 200));
  return text ? JSON.parse(text) : null;
}

export function vapid() {
  return {
    publicKey: process.env.VAPID_PUBLIC_KEY,
    privateKey: process.env.VAPID_PRIVATE_KEY,
    subject: process.env.VAPID_SUBJECT || process.env.URL || 'https://azizbaghcrm.netlify.app',
  };
}

// Sends to every subscribed device in `subs`, dropping the ones the push service says are gone.
export async function sendToSubs(subs, payload) {
  const results = [];
  for (const s of subs) {
    let status;
    try { status = await sendPush(s, payload, vapid()); } catch (e) { status = 'error: ' + e.message; }
    if (status === 404 || status === 410) {
      await rest('push_subscriptions?endpoint=eq.' + encodeURIComponent(s.endpoint), { method: 'DELETE' }).catch(() => {});
    }
    results.push(status);
  }
  return results;
}
