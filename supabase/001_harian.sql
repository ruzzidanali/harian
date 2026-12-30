-- Harian's tables. Run this once in the SQL Editor of a NEW Supabase project.
--
-- Only the app's own server can use this data: row level security is on with no
-- policies, and every function below can only be run with the secret key.

create table public.messages (
  id uuid primary key,
  text text not null check (length(text) between 1 and 500),
  day date not null,                 -- the day it was typed, so "esok" can be understood later
  guess jsonb not null,              -- what the model read
  confirmed jsonb not null,          -- what you saved
  model_version text not null check (length(model_version) <= 60),
  created_at timestamptz not null default now()
);

create table public.bills (
  id uuid primary key,
  name text not null check (length(name) between 1 and 200),
  amount_sen integer check (amount_sen between 1 and 100000000),
  next_due date,
  due_day integer check (due_day between 1 and 31),
  repeats text not null check (repeats in ('once', 'monthly', 'yearly')),
  active boolean not null default true,
  message_id uuid references public.messages on delete set null,
  created_at timestamptz not null default now()
);

create table public.money (
  id uuid primary key,
  direction text not null check (direction in ('in', 'out')),
  amount_sen integer not null check (amount_sen between 1 and 100000000),
  name text not null check (length(name) between 1 and 200),
  category text check (category in ('food', 'transport', 'shopping', 'home', 'health', 'fun', 'family', 'other')),
  date date not null,
  bill_id uuid references public.bills on delete set null,
  bill_due date,                     -- the due date this payment was for
  message_id uuid references public.messages on delete set null,
  created_at timestamptz not null default now()
);
create index money_date on public.money (date);

create table public.tasks (
  id uuid primary key,
  title text not null check (length(title) between 1 and 200),
  due_date date,
  done_at timestamptz,
  message_id uuid references public.messages on delete set null,
  created_at timestamptz not null default now()
);

create table public.diary (
  id uuid primary key,
  date date not null,
  text text not null check (length(text) between 1 and 5000),
  message_id uuid references public.messages on delete set null,
  created_at timestamptz not null default now()
);
create index diary_date on public.diary (date);

create table public.devices (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 60),
  credential_id text not null unique,
  public_key text not null,
  counter bigint not null default 0,
  push jsonb,                        -- where to send notifications
  last_used timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- Unlock requests waiting for an answer. Each one can be used once, within 5 minutes.
create table public.challenges (
  challenge text primary key,
  kind text not null check (kind in ('register', 'unlock')),
  expires_at timestamptz not null default now() + interval '5 minutes'
);

-- Counts wrong setup codes. Always exactly one row.
create table public.setup_guard (
  id integer primary key default 1 check (id = 1),
  tries integer not null default 0,
  window_start timestamptz not null default now()
);
insert into public.setup_guard default values;

alter table public.messages enable row level security;
alter table public.bills enable row level security;
alter table public.money enable row level security;
alter table public.tasks enable row level security;
alter table public.diary enable row level security;
alter table public.devices enable row level security;
alter table public.challenges enable row level security;
alter table public.setup_guard enable row level security;

-- ------------------------------------------------------------------ reading

create function public.h_money(p jsonb) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(m) order by m.date desc, m.created_at desc, m.id), '[]')
  from public.money m where m.date between (p->>'from')::date and (p->>'to')::date;
$$;

create function public.h_bills(p jsonb) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(b) order by b.next_due nulls last, b.name, b.id), '[]')
  from public.bills b where b.active;
$$;

-- Open tasks, plus the ones finished in the last 7 days.
create function public.h_tasks(p jsonb) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(t) order by t.due_date nulls last, t.created_at, t.id), '[]')
  from public.tasks t where t.done_at is null or t.done_at > now() - interval '7 days';
$$;

create function public.h_diary(p jsonb) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(d) order by d.date desc, d.created_at, d.id), '[]')
  from public.diary d where d.date between (p->>'from')::date and (p->>'to')::date;
$$;

create function public.h_export(p jsonb) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'money', (select coalesce(jsonb_agg(to_jsonb(x) order by x.date, x.created_at), '[]') from public.money x),
    'bills', (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at), '[]') from public.bills x),
    'tasks', (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at), '[]') from public.tasks x),
    'diary', (select coalesce(jsonb_agg(to_jsonb(x) order by x.date, x.created_at), '[]') from public.diary x),
    'messages', (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at), '[]') from public.messages x));
$$;

-- ------------------------------------------------------------------ saving

-- Adds or replaces one row. Also used to bring back a deleted row.
create function public.h_put(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare r jsonb := p->'row';
begin
  case p->>'table'
    when 'money' then
      insert into public.money (id, direction, amount_sen, name, category, date, bill_id, bill_due, message_id)
      select x.id, x.direction, x.amount_sen, x.name, x.category, x.date,
             (select b.id from public.bills b where b.id = x.bill_id), x.bill_due,
             (select m.id from public.messages m where m.id = x.message_id)
      from jsonb_populate_record(null::public.money, r) x
      on conflict (id) do update set direction = excluded.direction, amount_sen = excluded.amount_sen,
        name = excluded.name, category = excluded.category, date = excluded.date;
    when 'bills' then
      insert into public.bills (id, name, amount_sen, next_due, due_day, repeats, active, message_id)
      select x.id, x.name, x.amount_sen, x.next_due, x.due_day, x.repeats, x.active,
             (select m.id from public.messages m where m.id = x.message_id)
      from jsonb_populate_record(null::public.bills, r) x
      on conflict (id) do update set name = excluded.name, amount_sen = excluded.amount_sen,
        next_due = excluded.next_due, due_day = excluded.due_day, repeats = excluded.repeats, active = excluded.active;
    when 'tasks' then
      insert into public.tasks (id, title, due_date, done_at, message_id)
      select x.id, x.title, x.due_date, x.done_at,
             (select m.id from public.messages m where m.id = x.message_id)
      from jsonb_populate_record(null::public.tasks, r) x
      on conflict (id) do update set title = excluded.title, due_date = excluded.due_date, done_at = excluded.done_at;
    when 'diary' then
      insert into public.diary (id, date, text, message_id)
      select x.id, x.date, x.text, (select m.id from public.messages m where m.id = x.message_id)
      from jsonb_populate_record(null::public.diary, r) x
      on conflict (id) do update set date = excluded.date, text = excluded.text;
    else raise exception 'unknown table';
  end case;
  return 'true';
end $$;

create function public.h_remove(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare i uuid := (p->>'id')::uuid; m public.money;
begin
  case p->>'table'
    when 'money' then
      delete from public.money where id = i returning * into m;
      -- If this was the latest payment of a bill, that bill has to be paid again.
      if m.bill_id is not null and not exists (
        select 1 from public.money o where o.bill_id = m.bill_id and (o.bill_due > m.bill_due or o.created_at > m.created_at)) then
        update public.bills set active = true, next_due = coalesce(m.bill_due, next_due) where id = m.bill_id;
      end if;
    when 'bills' then delete from public.bills where id = i;
    when 'tasks' then delete from public.tasks where id = i;
    when 'diary' then delete from public.diary where id = i;
    else raise exception 'unknown table';
  end case;
  return 'true';
end $$;

-- Saves a message and everything in it, or nothing at all. Saving the same id twice changes nothing.
create function public.h_save_message(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare t text; r jsonb;
begin
  insert into public.messages (id, text, day, guess, confirmed, model_version)
  values ((p->>'id')::uuid, p->>'text', (p->>'day')::date, p->'guess', p->'confirmed', p->>'model_version')
  on conflict (id) do nothing;
  if not found then return 'false'; end if;
  foreach t in array array['money', 'bills', 'tasks', 'diary'] loop
    for r in select * from jsonb_array_elements(p->'rows'->t) loop
      perform public.h_put(jsonb_build_object('table', t, 'row', r || jsonb_build_object('message_id', p->>'id')));
    end loop;
  end loop;
  return 'true';
end $$;

create function public.h_undo_message(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare i uuid := (p->>'id')::uuid;
begin
  delete from public.money where message_id = i;
  delete from public.bills where message_id = i;
  delete from public.tasks where message_id = i;
  delete from public.diary where message_id = i;
  delete from public.messages where id = i;
  return 'true';
end $$;

-- Records the payment and moves the bill on. "due" must be the date you saw, so a bill can't be paid twice.
create function public.h_pay_bill(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare b public.bills;
begin
  select * into b from public.bills where id = (p->>'bill_id')::uuid for update;
  if b.id is null or not b.active or b.next_due is distinct from (p->>'due')::date then return 'false'; end if;
  insert into public.money (id, direction, amount_sen, name, category, date, bill_id, bill_due)
  values ((p->>'money_id')::uuid, 'out', (p->>'amount_sen')::integer, b.name, p->>'category', (p->>'date')::date, b.id, b.next_due);
  update public.bills set next_due = coalesce((p->>'next')::date, next_due), active = (p->>'next') is not null where id = b.id;
  return 'true';
end $$;

-- ------------------------------------------------------------------ unlocking

create function public.h_code_try(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare n integer;
begin
  update public.setup_guard set
    tries = case when window_start < now() - interval '1 hour' then 1 else tries + 1 end,
    window_start = case when window_start < now() - interval '1 hour' then now() else window_start end
  where id = 1 returning tries into n;
  return to_jsonb(n <= 5);
end $$;

create function public.h_code_ok(p jsonb) returns jsonb language sql set search_path = '' as $$
  update public.setup_guard set tries = 0 where id = 1;
  select 'true'::jsonb;
$$;

create function public.h_challenge_new(p jsonb) returns jsonb language sql set search_path = '' as $$
  delete from public.challenges where expires_at < now();
  insert into public.challenges (challenge, kind) values (p->>'challenge', p->>'kind');
  select 'true'::jsonb;
$$;

create function public.h_challenge_take(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
begin
  delete from public.challenges where challenge = p->>'challenge' and kind = p->>'kind' and expires_at > now();
  return to_jsonb(found);
end $$;

create function public.h_device_add(p jsonb) returns jsonb language sql set search_path = '' as $$
  insert into public.devices (name, credential_id, public_key, counter)
  values (p->>'name', p->>'credential_id', p->>'public_key', (p->>'counter')::bigint)
  returning to_jsonb(id);
$$;

create function public.h_device_find(p jsonb) returns jsonb language sql stable set search_path = '' as $$
  select to_jsonb(d) from public.devices d where d.credential_id = p->>'credential_id';
$$;

-- True while the device is still allowed in. Removing a device locks it out at once.
create function public.h_device_touch(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
begin
  update public.devices set last_used = now(), counter = greatest(counter, coalesce((p->>'counter')::bigint, 0))
  where id = (p->>'id')::uuid;
  return to_jsonb(found);
end $$;

create function public.h_devices(p jsonb) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'last_used', last_used,
    'notifies', push is not null) order by created_at), '[]') from public.devices;
$$;

create function public.h_device_remove(p jsonb) returns jsonb language sql set search_path = '' as $$
  delete from public.devices where id = (p->>'id')::uuid;
  select 'true'::jsonb;
$$;

-- ------------------------------------------------------------------ reminders

create function public.h_push_set(p jsonb) returns jsonb language sql set search_path = '' as $$
  update public.devices set push = case when p->'push' = 'null' then null else p->'push' end where id = (p->>'id')::uuid;
  select 'true'::jsonb;
$$;

create function public.h_push_list(p jsonb) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'push', push)), '[]') from public.devices where push is not null;
$$;

create function public.h_due_counts(p jsonb) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'bills', (select count(*) from public.bills where active and next_due <= (p->>'today')::date),
    'tasks', (select count(*) from public.tasks where done_at is null and due_date <= (p->>'today')::date));
$$;

-- ------------------------------------------------------------------ lock it all down

do $$
declare f record;
begin
  for f in select oid::regprocedure as name from pg_proc
           where pronamespace = 'public'::regnamespace and proname like 'h\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.name);
    execute format('grant execute on function %s to service_role', f.name);
  end loop;
end $$;
revoke all on public.messages, public.bills, public.money, public.tasks, public.diary,
  public.devices, public.challenges, public.setup_guard from anon, authenticated;
grant select, insert, update, delete on public.messages, public.bills, public.money, public.tasks,
  public.diary, public.devices, public.challenges, public.setup_guard to service_role;

-- A private place for a model trained on your own messages.
insert into storage.buckets (id, name, public) values ('model', 'model', false) on conflict (id) do nothing;
