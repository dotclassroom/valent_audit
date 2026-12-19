-- Phase 1: the data foundation.
--
-- One row per idea, following the Product scope doc's "Core tables".
-- Scores, findings, check-ins and actions come in later phases.
--
-- Security: row-level security is switched on for every table and no policies
-- are added. That means the browser-facing (publishable) key can read nothing.
-- Only Netlify functions, using the secret key, can read or write. Per-client
-- policies get added when personal logins arrive.

create extension if not exists pgcrypto;

-- A client workspace.
create table public.clients (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name          text not null,
  url           text,
  domain        text,
  brand_terms   text[] not null default '{}',
  checkin_cadence text,              -- e.g. 'monthly'; open question, set later
  active        boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- Which property, account or report to read for a client and source.
-- Tokens are encrypted by the app before they are stored (secret_encrypted).
create table public.connections (
  id                uuid primary key default gen_random_uuid(),
  client_id         uuid not null references public.clients(id) on delete cascade,
  source            text not null check (source in ('gsc', 'ga4', 'ahrefs', 'brand_radar', 'psi')),
  target            text,             -- e.g. 'sc-domain:example.com', a GA4 property id, a Brand Radar report id
  auth_mode         text check (auth_mode in ('oauth', 'service_account', 'api_key', 'none')),
  account_email     text,
  secret_encrypted  text,             -- AES-256-GCM, key in TOKEN_ENCRYPTION_KEY
  settings          jsonb not null default '{}',
  connected_at      timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (client_id, source)
);

-- One scheduled (or manual) pull for one client and source.
create table public.collection_runs (
  id            uuid primary key default gen_random_uuid(),
  client_id     uuid not null references public.clients(id) on delete cascade,
  source        text not null,
  kind          text not null default 'daily' check (kind in ('daily', 'weekly', 'backfill', 'manual')),
  status        text not null default 'running' check (status in ('running', 'done', 'error', 'skipped')),
  step          text,
  period_start  date,
  period_end    date,
  rows_written  integer not null default 0,
  api_units     integer,
  error         text,
  attempt       integer not null default 1,
  started_at    timestamptz not null default now(),
  finished_at   timestamptz
);
create index collection_runs_client_started on public.collection_runs (client_id, started_at desc);

-- Every API reply as received, so metrics can be recalculated. Kept 12 months.
create table public.raw_responses (
  id         bigint generated always as identity primary key,
  run_id     uuid references public.collection_runs(id) on delete set null,
  client_id  uuid not null references public.clients(id) on delete cascade,
  source     text not null,
  endpoint   text not null,
  request    jsonb,
  response   jsonb not null,
  fetched_at timestamptz not null default now()
);
create index raw_responses_client_fetched on public.raw_responses (client_id, fetched_at desc);

-- What each metric means.
create table public.metric_catalog (
  metric     text primary key,         -- e.g. 'gsc.clicks'
  source     text not null,
  label      text not null,
  unit       text not null,            -- 'count', 'percent', 'position', 'score', 'currency', 'ms'
  direction  text not null check (direction in ('higher', 'lower')),
  theme      text check (theme in ('presence', 'preference', 'relevance', 'authority', 'accuracy', 'site_health')),
  channel    text,
  notes      text
);

-- The single table every chart, score and finding reads from.
-- dimension_type / dimension say what the row is broken down by
-- ('' for a site total, so the unique key works without nulls).
create table public.metrics_daily (
  client_id       uuid not null references public.clients(id) on delete cascade,
  day             date not null,
  metric          text not null references public.metric_catalog(metric),
  dimension_type  text not null default '',   -- '', 'query', 'page', 'device', 'country', 'platform', 'channel'
  dimension       text not null default '',
  value           double precision not null,
  run_id          uuid references public.collection_runs(id) on delete set null,
  updated_at      timestamptz not null default now(),
  primary key (client_id, metric, dimension_type, dimension, day)
);
create index metrics_daily_client_day on public.metrics_daily (client_id, day);

-- A dated note shown on charts, such as a site launch.
create table public.annotations (
  id         uuid primary key default gen_random_uuid(),
  client_id  uuid not null references public.clients(id) on delete cascade,
  day        date not null,
  label      text not null,
  details    text,
  created_at timestamptz not null default now()
);

-- Today's whole-audit snapshots, moved from Netlify Blobs so the current
-- dashboard keeps working while metrics_daily fills up. Retire in Phase 2.
create table public.audit_snapshots (
  id          text primary key,
  client_id   uuid references public.clients(id) on delete cascade,
  created_at  timestamptz not null,
  mode        text not null,
  sources_ok  jsonb not null default '{}',
  snapshot    jsonb not null
);
create index audit_snapshots_client_created on public.audit_snapshots (client_id, created_at desc);

-- Small app-wide values, such as the manual audit's run status.
create table public.app_state (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);

-- Lock every table to the server.
alter table public.clients          enable row level security;
alter table public.connections      enable row level security;
alter table public.collection_runs  enable row level security;
alter table public.raw_responses    enable row level security;
alter table public.metric_catalog   enable row level security;
alter table public.metrics_daily    enable row level security;
alter table public.annotations      enable row level security;
alter table public.audit_snapshots  enable row level security;
alter table public.app_state        enable row level security;
