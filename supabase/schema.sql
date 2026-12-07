-- TUAH schema for Supabase (Postgres). Run once in the Supabase SQL editor.
-- Everything lives in its own "tuah" schema, so TUAH can share a Supabase project with
-- another app without touching its "public" tables. Add "tuah" to Settings > API >
-- Exposed schemas, and set SUPABASE_SCHEMA=tuah in the app's env.
-- The app talks to Supabase only from the server with the service-role key, so row level
-- security is on with no policies, and anon/authenticated get no grants at all.

create schema if not exists tuah;

create table if not exists tuah.families (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  district text not null,
  state text not null,
  prayer_zone text not null,
  parent_pin_hash text,
  created_at timestamptz not null default now()
);

create table if not exists tuah.members (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references tuah.families(id) on delete cascade,
  name text not null,
  nickname text not null,
  role text not null check (role in ('admin', 'member', 'child')),
  avatar_color text not null,
  points integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists tuah.chores (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references tuah.families(id) on delete cascade,
  title text not null,
  points integer not null default 10,
  repeat text not null default 'none' check (repeat in ('none', 'daily', 'weekly')),
  assignee_id uuid references tuah.members(id) on delete set null,
  due_date date,
  status text not null default 'todo' check (status in ('todo', 'done')),
  needs_photo boolean not null default false,
  done_at timestamptz,
  photo_note text,
  created_at timestamptz not null default now()
);

create table if not exists tuah.pantry_items (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references tuah.families(id) on delete cascade,
  name text not null,
  qty numeric not null default 0,
  unit text not null default 'unit',
  low_at numeric not null default 1,
  expires_on date,
  location text not null default 'almari' check (location in ('peti_sejuk', 'freezer', 'almari')),
  created_at timestamptz not null default now()
);

create table if not exists tuah.shopping_list (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references tuah.families(id) on delete cascade,
  item text not null,
  qty text,
  added_by uuid references tuah.members(id) on delete set null,
  bought boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists tuah.events (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references tuah.families(id) on delete cascade,
  title text not null,
  starts_at timestamptz not null,
  member_id uuid references tuah.members(id) on delete set null,
  location text,
  created_by uuid references tuah.members(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists tuah.appliances (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references tuah.families(id) on delete cascade,
  name text not null,
  brand text,
  room text,
  bought_on date,
  warranty_ends date,
  service_every_months integer,
  last_service date,
  created_at timestamptz not null default now()
);

create table if not exists tuah.reminders (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references tuah.families(id) on delete cascade,
  title text not null,
  due_at timestamptz,
  member_id uuid references tuah.members(id) on delete set null,
  done boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists tuah.messages (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references tuah.families(id) on delete cascade,
  member_id uuid references tuah.members(id) on delete set null,
  role text not null check (role in ('user', 'assistant')),
  text text not null,
  tools_used text[] not null default '{}',
  brain text not null check (brain in ('offline', 'ilmu')),
  created_at timestamptz not null default now()
);

create index if not exists members_family on tuah.members(family_id);
create index if not exists chores_family on tuah.chores(family_id, status);
create index if not exists pantry_family on tuah.pantry_items(family_id);
create index if not exists shopping_family on tuah.shopping_list(family_id, bought);
create index if not exists events_family on tuah.events(family_id, starts_at);
create index if not exists appliances_family on tuah.appliances(family_id);
create index if not exists reminders_family on tuah.reminders(family_id, done);
create index if not exists messages_family on tuah.messages(family_id, member_id, created_at);

alter table tuah.families enable row level security;
alter table tuah.members enable row level security;
alter table tuah.chores enable row level security;
alter table tuah.pantry_items enable row level security;
alter table tuah.shopping_list enable row level security;
alter table tuah.events enable row level security;
alter table tuah.appliances enable row level security;
alter table tuah.reminders enable row level security;
alter table tuah.messages enable row level security;

-- Only the server (service_role) may use the tuah schema.
revoke all on schema tuah from public, anon, authenticated;
grant usage on schema tuah to service_role;
grant all on all tables in schema tuah to service_role;
alter default privileges in schema tuah grant all on tables to service_role;

-- ILMU usage log: one row per ILMU call, to watch the credit. No audio or text is stored.
create table if not exists tuah.ilmu_usage (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('chat', 'asr', 'tts', 'vision')),
  model text not null,
  prompt_tokens integer not null default 0,
  completion_tokens integer not null default 0,
  chars integer not null default 0,
  bytes integer not null default 0,
  ok boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists ilmu_usage_created on tuah.ilmu_usage(created_at);
alter table tuah.ilmu_usage enable row level security;
grant all on tuah.ilmu_usage to service_role;

-- Every family member signs in with their own PIN.
alter table tuah.members add column if not exists pin_hash text;

-- Receipt totals for "Belanja bulanan".
create table if not exists tuah.purchases (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references tuah.families(id) on delete cascade,
  shop text not null default '',
  total numeric(10,2) not null default 0,
  items int not null default 0,
  bought_on date not null default ((now() at time zone 'Asia/Kuala_Lumpur')::date),
  member_id uuid references tuah.members(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists purchases_family_date on tuah.purchases (family_id, bought_on);
alter table tuah.purchases enable row level security;
grant all on tuah.purchases to service_role;

-- Announcements from any member, to everyone or to one person, with who has read them.
create table if not exists tuah.announcements (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references tuah.families(id) on delete cascade,
  from_member uuid references tuah.members(id) on delete set null,
  to_member uuid references tuah.members(id) on delete cascade, -- null = everyone
  text text not null,
  read_by jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists announcements_family_created on tuah.announcements (family_id, created_at desc);
alter table tuah.announcements enable row level security;
grant all on tuah.announcements to service_role;
