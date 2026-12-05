-- Cleaning reminders (push notifications). Run once in the Supabase SQL editor.
-- Safe to run again. Needs the session functions from the earlier SQL files (_session_user).
begin;

-- One row per phone. Tied to the flatmate, not the login session, so reminders keep
-- arriving after a session expires. A phone that logs in as someone else is re-bound.
create table if not exists push_subscriptions (
  endpoint    text primary key,
  p256dh      text not null,
  auth        text not null,
  user_id     bigint not null references users(id) on delete cascade,
  flatmate_id bigint not null references flatmates(id) on delete cascade,
  created_at  timestamptz not null default now()
);
create index if not exists push_subscriptions_flatmate_idx on push_subscriptions (flatmate_id);

-- Which reminders have gone out, so a doubled scheduled run never sends twice.
create table if not exists push_log (
  turn_start  date   not null,
  kind        text   not null,
  flatmate_id bigint not null,
  sent_at     timestamptz not null default now(),
  primary key (turn_start, kind, flatmate_id)
);

-- No policies = no access from the browser. Only the functions below and the
-- server (service key, in Netlify) can touch these tables.
alter table push_subscriptions enable row level security;
alter table push_log           enable row level security;

create or replace function push_subscribe(p_token text, p_endpoint text, p_p256dh text, p_auth text)
returns void language plpgsql security definer set search_path = public as $$
declare u users%rowtype;
begin
  u := _session_user(p_token);
  if u.flatmate_id is null then
    raise exception 'Only flatmates get cleaning reminders';
  end if;
  if p_endpoint !~ '^https://' or length(p_endpoint) > 1000
     or coalesce(length(p_p256dh), 0) not between 80 and 100
     or coalesce(length(p_auth), 0) not between 16 and 30 then
    raise exception 'Invalid push subscription';
  end if;
  insert into push_subscriptions (endpoint, p256dh, auth, user_id, flatmate_id)
  values (p_endpoint, p_p256dh, p_auth, u.id, u.flatmate_id)
  on conflict (endpoint) do update
     set p256dh = excluded.p256dh, auth = excluded.auth,
         user_id = excluded.user_id, flatmate_id = excluded.flatmate_id, created_at = now();
end $$;

create or replace function push_unsubscribe(p_token text, p_endpoint text)
returns void language plpgsql security definer set search_path = public as $$
declare u users%rowtype;
begin
  u := _session_user(p_token);
  delete from push_subscriptions where endpoint = p_endpoint and user_id = u.id;
end $$;

revoke all on function push_subscribe(text, text, text, text) from public;
revoke all on function push_unsubscribe(text, text) from public;
grant execute on function push_subscribe(text, text, text, text) to anon;
grant execute on function push_unsubscribe(text, text) to anon;

commit;
