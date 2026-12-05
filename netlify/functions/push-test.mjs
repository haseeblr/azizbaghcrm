// POST { token, endpoint } → sends a test notification to that one device,
// only if it is subscribed for the logged-in flatmate.
import { json, missingEnv, rest, sendToSubs } from '../lib/server.mjs';

export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  if (missingEnv().length) return json({ error: 'Reminders are not set up on the server yet' }, 503);

  let token, endpoint;
  try { ({ token, endpoint } = await req.json()); } catch (_) { return json({ error: 'Bad request' }, 400); }
  if (typeof token !== 'string' || typeof endpoint !== 'string') return json({ error: 'Bad request' }, 400);

  const me = await rest('rpc/auth_me', { method: 'POST', body: { p_token: token } });
  if (!me || !me.flatmate_id) return json({ error: 'Please log in again' }, 401);

  const subs = await rest('push_subscriptions?select=endpoint,p256dh,auth&flatmate_id=eq.' + Number(me.flatmate_id) +
    '&endpoint=eq.' + encodeURIComponent(endpoint));
  if (!subs.length) return json({ error: 'This phone is not subscribed. Turn reminders off and on again.' }, 404);

  const [status] = await sendToSubs(subs, {
    title: '🔔 Cleaning reminders are on',
    body: 'This phone will get a nudge when it\'s your cleaning turn.',
    tag: 'cleaning-test', url: '/',
  });
  return status >= 200 && status < 300 ? json({ ok: true }) : json({ error: 'Push service answered ' + status }, 502);
};
