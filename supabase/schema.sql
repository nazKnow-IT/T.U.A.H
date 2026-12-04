-- TUAH schema for Supabase (Postgres). Run once in the Supabase SQL editor.
-- The app talks to Supabase only from the server with the service-role key, so row level
-- security is switched on with no policies: the browser (anon key) can read nothing.

create extension if not exists pgcrypto;

create table if not exists families (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  district text not null,
  state text not null,
  prayer_zone text not null,
  parent_pin_hash text,
  created_at timestamptz not null default now()
);

create table if not exists members (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families(id) on delete cascade,
  name text not null,
  nickname text not null,
  role text not null check (role in ('admin', 'member', 'child')),
  avatar_color text not null,
  points integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists chores (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families(id) on delete cascade,
  title text not null,
  points integer not null default 10,
  repeat text not null default 'none' check (repeat in ('none', 'daily', 'weekly')),
  assignee_id uuid references members(id) on delete set null,
  due_date date,
  status text not null default 'todo' check (status in ('todo', 'done')),
  needs_photo boolean not null default false,
  done_at timestamptz,
  photo_note text,
  created_at timestamptz not null default now()
);

create table if not exists pantry_items (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families(id) on delete cascade,
  name text not null,
  qty numeric not null default 0,
  unit text not null default 'unit',
  low_at numeric not null default 1,
  expires_on date,
  location text not null default 'almari' check (location in ('peti_sejuk', 'freezer', 'almari')),
  created_at timestamptz not null default now()
);

create table if not exists shopping_list (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families(id) on delete cascade,
  item text not null,
  qty text,
  added_by uuid references members(id) on delete set null,
  bought boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists events (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families(id) on delete cascade,
  title text not null,
  starts_at timestamptz not null,
  member_id uuid references members(id) on delete set null,
  location text,
  created_by uuid references members(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists appliances (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families(id) on delete cascade,
  name text not null,
  brand text,
  room text,
  bought_on date,
  warranty_ends date,
  service_every_months integer,
  last_service date,
  created_at timestamptz not null default now()
);

create table if not exists reminders (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families(id) on delete cascade,
  title text not null,
  due_at timestamptz,
  member_id uuid references members(id) on delete set null,
  done boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists messages (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families(id) on delete cascade,
  member_id uuid references members(id) on delete set null,
  role text not null check (role in ('user', 'assistant')),
  text text not null,
  tools_used text[] not null default '{}',
  brain text not null check (brain in ('offline', 'ilmu')),
  created_at timestamptz not null default now()
);

create index if not exists members_family on members(family_id);
create index if not exists chores_family on chores(family_id, status);
create index if not exists pantry_family on pantry_items(family_id);
create index if not exists shopping_family on shopping_list(family_id, bought);
create index if not exists events_family on events(family_id, starts_at);
create index if not exists appliances_family on appliances(family_id);
create index if not exists reminders_family on reminders(family_id, done);
create index if not exists messages_family on messages(family_id, member_id, created_at);

alter table families enable row level security;
alter table members enable row level security;
alter table chores enable row level security;
alter table pantry_items enable row level security;
alter table shopping_list enable row level security;
alter table events enable row level security;
alter table appliances enable row level security;
alter table reminders enable row level security;
alter table messages enable row level security;
