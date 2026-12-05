// Run with: node --test netlify/
import test from 'node:test';
import assert from 'node:assert/strict';
import { dueReminders, localClock, message, spanLabel } from './reminders.mjs';

const AM = (d) => new Date(d + 'T03:30:00Z'); // 09:00 India time
const PM = (d) => new Date(d + 'T14:30:00Z'); // 20:00 India time
const week = [
  { id: 1, start_date: '2026-12-05', end_date: '2026-12-11', assignee_id: 1, completed_at: null, swap: null },
  { id: 2, start_date: '2026-12-12', end_date: '2026-12-18', assignee_id: 3, completed_at: null,
    swap: { fromId: 3, toId: 4, status: 'accepted', type: 'skip' } },
  { id: 3, start_date: '2026-12-19', end_date: '2026-12-25', assignee_id: 5, completed_at: null,
    swap: { fromId: 5, toId: 6, status: 'pending' } },
];
const summary = (r) => r.map(x => x.kind + ':' + x.flatmateId + ':' + x.turn.id);

test('India clock, not UTC', () => {
  assert.deepEqual(localClock(new Date('2026-12-10T18:45:00Z'), 'Asia/Kolkata'), { date: '2026-12-11', hour: 0 });
  assert.deepEqual(localClock(AM('2026-12-05'), 'Asia/Kolkata'), { date: '2026-12-05', hour: 9 });
  assert.deepEqual(localClock(PM('2026-12-05'), 'Asia/Kolkata'), { date: '2026-12-05', hour: 20 });
});

test('a weekly turn gets: first day, last day, last evening; the next person gets the evening before', () => {
  assert.deepEqual(summary(dueReminders({ now: AM('2026-12-05'), turns: week })), ['start:1:1']);
  assert.deepEqual(summary(dueReminders({ now: PM('2026-12-05'), turns: week })), []);
  assert.deepEqual(summary(dueReminders({ now: AM('2026-12-08'), turns: week })), []);
  assert.deepEqual(summary(dueReminders({ now: PM('2026-12-08'), turns: week })), []);
  assert.deepEqual(summary(dueReminders({ now: AM('2026-12-11'), turns: week })), ['last_am:1:1']);
  assert.deepEqual(summary(dueReminders({ now: PM('2026-12-11'), turns: week })), ['last_pm:1:1', 'eve_before:4:2']);
});

test('reminders stop once the turn is marked cleaned', () => {
  const done = week.map(t => t.id === 1 ? { ...t, completed_at: '2026-12-09T10:00:00Z' } : t);
  assert.deepEqual(summary(dueReminders({ now: AM('2026-12-11'), turns: done })), []);
  assert.deepEqual(summary(dueReminders({ now: PM('2026-12-11'), turns: done })), ['eve_before:4:2']);
});

test('an accepted swap or "away" goes to the cover; a pending swap still goes to the original person', () => {
  assert.deepEqual(summary(dueReminders({ now: AM('2026-12-12'), turns: week })), ['start:4:2']);
  assert.deepEqual(summary(dueReminders({ now: PM('2026-12-18'), turns: week })), ['last_pm:4:2', 'eve_before:5:3']);
});

test('one-day turns get one morning nudge, not two', () => {
  const daily = [
    { id: 7, start_date: '2026-12-05', end_date: '2026-12-05', assignee_id: 2, completed_at: null, swap: null },
    { id: 8, start_date: '2026-12-06', end_date: '2026-12-06', assignee_id: 3, completed_at: null, swap: null },
  ];
  assert.deepEqual(summary(dueReminders({ now: AM('2026-12-05'), turns: daily })), ['start:2:7']);
  assert.deepEqual(summary(dueReminders({ now: PM('2026-12-05'), turns: daily })), ['last_pm:2:7', 'eve_before:3:8']);
  assert.equal(message('start', daily[0]).body.startsWith('Today only.'), true);
});

test('no schedule, no reminders', () => {
  assert.deepEqual(dueReminders({ now: AM('2026-12-05'), turns: [] }), []);
});

test('message copy uses the flat\'s own tasks and dates', () => {
  const m = message('start', week[0], { tasks: '🧹 Sweep hall, 🧽 Mop hall', app_name: 'Ghar' });
  assert.equal(m.title, '🧹 Your cleaning turn starts today');
  assert.equal(m.body, '5–11 Dec, until Friday. Tasks: 🧹 Sweep hall, 🧽 Mop hall');
  assert.equal(m.tag, 'cleaning-2026-12-05');
  assert.equal(spanLabel('2026-12-28', '2027-01-03'), '28 Dec–3 Jan');
  assert.match(message('last_am', week[0], { app_name: 'Ghar' }).body, /Open Ghar and tap Mark as Cleaned/);
});
