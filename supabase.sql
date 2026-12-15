-- Run once in Supabase: SQL Editor > New query > paste > Run.

create table if not exists public.visits (
  id          text primary key,
  date        date not null,
  client      text not null,
  phone       text not null default '',
  location    text not null default '',
  reference   text not null default '',
  architect   text not null default '',
  dealer      text not null default '',
  salesperson text not null default '',
  status      text not null default 'Visit only',
  interest    text not null default '',
  remarks     text not null default '',
  created     bigint not null default 0
);
create index if not exists visits_date_idx on public.visits (date);

create table if not exists public.quotations (
  id       text primary key,            -- the quotation / invoice number
  date     date not null,
  client   text not null default '',
  sales    text not null default '',
  contact  text not null default '',
  total    numeric not null default 0,
  status   text not null default 'Open', -- Open, Won or Lost
  data     jsonb not null,               -- the full quotation (items, terms, charges)
  updated  bigint not null default 0
);
create index if not exists quotations_date_idx on public.quotations (date);

-- Lock both tables: only the server (service_role key) can read or write them.
-- No policies are added, so the public anon key gets nothing.
alter table public.visits enable row level security;
alter table public.quotations enable row level security;

-- ===== Dealers module (safe to run again) =====
create table if not exists public.dealers (
  id          text primary key,
  name        text not null,
  type        text not null default '',
  contact     text not null default '',
  phone       text not null default '',
  city        text not null default '',
  address     text not null default '',
  owners      text not null default '',     -- sales people looking after the dealer
  stage       text not null default 'Lead',
  priority    text not null default 'Normal',
  next_follow date,                         -- next planned follow-up
  notes       text not null default '',
  created     bigint not null default 0,
  updated     bigint not null default 0
);

create table if not exists public.dealer_activity (   -- follow-up log
  id          text primary key,
  dealer_id   text not null references public.dealers(id) on delete cascade,
  date        date not null,
  kind        text not null default 'Call',
  by_person   text not null default '',
  note        text not null default '',
  next_follow date,
  created     bigint not null default 0
);
create index if not exists dealer_activity_dealer_idx on public.dealer_activity (dealer_id, date);

create table if not exists public.sample_dispatches (  -- samples sent to dealers
  id          text primary key,
  dealer_id   text not null references public.dealers(id) on delete cascade,
  date        date,                          -- sent / delivered date (may be unknown for old records)
  kind        text not null default 'Partial',   -- Full set, Partial, Update (new samples)
  status      text not null default 'To be sent',-- To be sent, Sent, Delivered, Returned
  qty         integer not null default 0,
  codes       text not null default '',      -- comma separated sample codes
  method      text not null default '',
  by_person   text not null default '',
  return_due  date,
  notes       text not null default '',
  created     bigint not null default 0
);
create index if not exists sample_dispatches_dealer_idx on public.sample_dispatches (dealer_id);

create table if not exists public.sample_catalog (     -- sample codes you offer
  id          text primary key,              -- the sample code, for example 2118
  name        text not null default '',
  batch       text not null default '',
  added       date,                          -- empty = part of the original set
  status      text not null default 'Active',-- Active or Discontinued
  created     bigint not null default 0
);

alter table public.dealers enable row level security;
alter table public.dealer_activity enable row level security;
alter table public.sample_dispatches enable row level security;
alter table public.sample_catalog enable row level security;

-- ---------------------------------------------------------------
-- Version 3 additions (safe to run again)
-- ---------------------------------------------------------------
alter table public.sample_dispatches add column if not exists photo text not null default '';

create table if not exists public.sample_stock (       -- full-set stock ledger
  id          text primary key,
  kind        text not null default 'Received',  -- Opening, Received, Written off, Reorder level
  qty         integer not null default 0,
  date        date not null,
  note        text not null default '',
  created     bigint not null default 0
);
alter table public.sample_stock enable row level security;

-- private bucket for delivery photos / receipts
insert into storage.buckets (id, name, public) values ('attachments', 'attachments', false) on conflict (id) do nothing;

-- ---------------------------------------------------------------
-- Version 4 additions: follow-up outcome and next step (safe to run again)
-- ---------------------------------------------------------------
alter table public.dealer_activity add column if not exists outcome   text not null default '';
alter table public.dealer_activity add column if not exists next_step text not null default '';

-- ---------------------------------------------------------------
-- Version 5 additions: dealer sales (from the ERP sheet) and explicit dealer links (safe to run again)
-- ---------------------------------------------------------------
alter table public.visits add column if not exists dealer_id text not null default '';

create table if not exists public.dealer_sales (       -- one row per ERP customer per period
  id            text primary key,
  period        text not null default '',
  customer_code text not null default '',
  customer_name text not null default '',
  dealer_id     text not null default '',            -- '' = not linked to a dealer yet
  ignored       integer not null default 0,          -- 1 = internal / not a dealer (e.g. samples account)
  auto          integer not null default 0,          -- 1 = suggested by the importer, not yet confirmed
  orders        integer not null default 0,
  sales         numeric not null default 0,
  profit        numeric not null default 0,
  open_orders   numeric not null default 0,
  created       bigint not null default 0
);
create index if not exists dealer_sales_period_idx on public.dealer_sales (period);
alter table public.dealer_sales enable row level security;

-- ---------------------------------------------------------------
-- Version 6 additions: direct customers, monthly targets (safe to run again)
-- ---------------------------------------------------------------
alter table public.dealer_sales add column if not exists direct integer not null default 0;  -- 1 = direct customer (no dealer)

create table if not exists public.targets (           -- monthly sales target per salesperson or dealer
  id      text primary key,
  scope   text not null default 'person',            -- 'person' or 'dealer'
  name    text not null default '',
  month   text not null default '',                  -- YYYY-MM
  amount  numeric not null default 0,
  created bigint not null default 0
);
alter table public.targets enable row level security;

-- ---------------------------------------------------------------
-- Version 7 additions: lead temperature on visits (safe to run again)
-- ---------------------------------------------------------------
alter table public.visits add column if not exists temp text not null default '';   -- Hot / Warm / Cold
