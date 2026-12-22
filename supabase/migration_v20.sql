-- =============================================================
-- Migration v20 — payment requests from the branch rating page
--   Customers on naguibselim.com/pages/rating can ask to pay at a branch,
--   ask for a collector to visit them, or ask for an e-wallet payment
--   request. Each request is saved here and shown to the call center on
--   the "Payment Requests" page.
--
--   Rows are written ONLY by /api/payment-requests (server side, service
--   role). Nothing is granted to anon: the website never talks to Supabase
--   directly, so customers' phones and addresses are not readable with the
--   public anon key.
-- =============================================================

create table if not exists public.payment_requests (
  id             bigint generated always as identity primary key,
  created_at     timestamptz not null default now(),
  request_type   text not null check (request_type in ('branch', 'collection', 'wallet')),
  customer_name  text,
  phone          text not null,
  wallet_number  text,
  branch_key     text,          -- branch the customer chose (pay at branch)
  branch_name    text,
  source_branch  text,          -- ?branch= of the rating page they came from
  preferred_time text,
  address        text,
  location_url   text,          -- Google Maps link if they shared their location
  note           text,
  lang           text,
  page_url       text,
  status         text not null default 'new'
                 check (status in ('new', 'contacted', 'no_answer', 'scheduled', 'done', 'cancelled')),
  cc_note        text,
  updated_at     timestamptz not null default now()
);

create index if not exists payment_requests_created_idx on public.payment_requests (created_at desc);
create index if not exists payment_requests_status_idx  on public.payment_requests (status);

alter table public.payment_requests enable row level security;
-- No policies on purpose: only the service role (server) can read or write.
revoke all on public.payment_requests from anon, authenticated;
