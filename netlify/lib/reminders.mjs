// Decides which cleaning reminders are due right now. Pure logic, no I/O, so it can be tested.
// Cleaning only: the kitchen rota never sends reminders.
//
// The function runs twice a day (09:00 and 20:00 India time). Per turn, the person on duty gets:
//   evening before  · 20:00 the day before it starts   "You're on cleaning from tomorrow"
//   first day       · 09:00 on the start date           "Your cleaning turn starts today"
//   last day        · 09:00 on the end date             "Last day of your cleaning turn"
//   last evening    · 20:00 on the end date             "Cleaning not marked yet"
// Nothing is sent once the turn is marked as cleaned.

export const DEFAULT_TASKS = '🗑️ Empty bins, 🚮 Take out garbage, 🧹 Sweep hall, 🧽 Mop hall, 🪣 Clean entrance';

// Same rule as activeAssigneeId() in index.html: an accepted swap hands the turn over.
export function activeAssigneeId(t) { return (t.swap && t.swap.status === 'accepted') ? t.swap.toId : t.assignee_id; }

export function localClock(now, timeZone) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23',
  }).formatToParts(now).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
}

function addDaysIso(iso, n) { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function dayMonth(iso) { const d = new Date(iso + 'T00:00:00Z'); return { day: d.getUTCDate(), mon: d.toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' }) }; }
function weekday(iso) { return new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' }); }
export function spanLabel(startIso, endIso) {
  const a = dayMonth(startIso), b = dayMonth(endIso);
  if (startIso === endIso) return `${a.day} ${a.mon}`;
  return a.mon === b.mon ? `${a.day}–${b.day} ${a.mon}` : `${a.day} ${a.mon}–${b.day} ${b.mon}`;
}
function taskLine(settings) {
  return String(settings.tasks || DEFAULT_TASKS).split(',').map(s => s.trim()).filter(Boolean).join(', ');
}

export function message(kind, turn, settings = {}) {
  const range = spanLabel(turn.start_date, turn.end_date);
  const oneDay = turn.start_date === turn.end_date;
  const tasks = 'Tasks: ' + taskLine(settings);
  const app = settings.app_name || 'Ghar';
  const copy = {
    eve_before: ['🧹 You\'re on cleaning from tomorrow', (oneDay ? 'Your turn is tomorrow, ' + range : 'Your turn: ' + range) + '. ' + tasks],
    start: ['🧹 Your cleaning turn starts today', (oneDay ? 'Today only. ' : range + ', until ' + weekday(turn.end_date) + '. ') + tasks],
    last_am: ['⏰ Last day of your cleaning turn', 'It ends tonight. Already done? Open ' + app + ' and tap Mark as Cleaned.'],
    last_pm: ['⏰ Cleaning not marked yet', 'Your turn ends tonight. Tap here to mark it cleaned once it\'s done.'],
  }[kind];
  // One tag per turn: a newer reminder replaces the older one instead of stacking up.
  return { title: copy[0], body: copy[1], tag: 'cleaning-' + turn.start_date, url: '/' };
}

// → [{ kind, turn, flatmateId, payload }]
export function dueReminders({ now = new Date(), turns, settings = {}, timeZone = 'Asia/Kolkata' }) {
  const { date: today, hour } = localClock(now, timeZone);
  const evening = hour >= 15; // the 09:00 run is "morning", the 20:00 run is "evening"
  const out = [];
  const add = (kind, turn) => {
    const flatmateId = activeAssigneeId(turn);
    if (flatmateId != null) out.push({ kind, turn, flatmateId: Number(flatmateId), payload: message(kind, turn, settings) });
  };

  const cur = turns.find(t => t.start_date <= today && today <= t.end_date);
  if (cur && !cur.completed_at) {
    if (!evening && today === cur.start_date) add('start', cur);
    else if (!evening && today === cur.end_date) add('last_am', cur);
    if (evening && today === cur.end_date) add('last_pm', cur);
  }
  if (evening) {
    const next = turns.find(t => t.start_date === addDaysIso(today, 1));
    if (next && !next.completed_at) add('eve_before', next);
  }
  return out;
}
