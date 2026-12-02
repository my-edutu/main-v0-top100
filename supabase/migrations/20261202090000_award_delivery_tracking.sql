-- Additive tracking metadata for both delivery ledgers.
--
-- `award_delivery_orders` remains the canonical row for separately paid
-- delivery attempts.  `award_orders` is the historical combined-payment
-- ledger and must keep its existing status/waybill rows.  These columns only
-- record the latest carrier observation; they do not create a second
-- delivery, rewrite quote/payment evidence, or change dispatch ownership.

alter table if exists public.award_delivery_orders
  add column if not exists tracking_status text,
  add column if not exists tracking_description text,
  add column if not exists tracking_checked_at timestamptz,
  add column if not exists tracking_event_at timestamptz;

create index if not exists award_delivery_orders_tracking_idx
  on public.award_delivery_orders (status, tracking_checked_at)
  where waybill is not null;

alter table if exists public.award_orders
  add column if not exists gig_tracking_status text,
  add column if not exists gig_tracking_checked_at timestamptz,
  add column if not exists gig_tracking_event_at timestamptz;

create index if not exists award_orders_tracking_idx
  on public.award_orders (status, gig_tracking_checked_at)
  where gig_waybill is not null;

notify pgrst, 'reload schema';
