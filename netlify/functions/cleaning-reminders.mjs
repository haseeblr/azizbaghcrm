// Scheduled: 09:00 and 20:00 India time (03:30 and 14:30 UTC).
// Sends cleaning-duty reminders to whoever is on the current/next cleaning turn. Never kitchen.
import { dueReminders } from '../lib/reminders.mjs';
import { json, missingEnv, rest, sendToSubs } from '../lib/server.mjs';

export default async () => {
  const missing = missingEnv();
  if (missing.length) { console.error('cleaning-reminders: missing env', missing); return json({ error: 'missing env', missing }, 500); }

  const [turns, settingsRows] = await Promise.all([
    rest('turns?select=id,start_date,end_date,assignee_id,completed_at,swap&order=start_date'),
    rest('settings?select=key,value'),
  ]);
  const settings = Object.fromEntries(settingsRows.map(r => [r.key, r.value]));
  const due = dueReminders({ turns, settings, timeZone: process.env.REMINDER_TZ || 'Asia/Kolkata' });

  const log = [];
  for (const r of due) {
    // Claim the reminder before sending, so a retried or doubled run never sends it twice.
    const claimed = await rest('push_log?on_conflict=turn_start,kind,flatmate_id', {
      method: 'POST',
      body: { turn_start: r.turn.start_date, kind: r.kind, flatmate_id: r.flatmateId },
      prefer: 'resolution=ignore-duplicates,return=representation',
    });
    if (!claimed || !claimed.length) { log.push({ kind: r.kind, flatmate: r.flatmateId, skipped: 'already sent' }); continue; }
    const subs = await rest('push_subscriptions?select=endpoint,p256dh,auth&flatmate_id=eq.' + r.flatmateId);
    log.push({ kind: r.kind, flatmate: r.flatmateId, devices: await sendToSubs(subs, r.payload) });
  }
  console.log('cleaning-reminders', JSON.stringify(log));
  return json({ sent: log });
};

export const config = { schedule: '30 3,14 * * *' };
