begin;

create or replace view public.award_deliveries_awaiting_booking
with (security_invoker = true) as
select d.*
from public.award_delivery_orders d
join public.award_orders a on a.id = d.order_id
where d.status = 'paid'
  and d.waybill is null
  and d.booking_started_at is null
  and nullif(d.booking_response->>'waybill', '') is null
  and d.paid_at is not null
  and d.payment_evidence->>'status' = 'paid'
  and d.payment_evidence->>'purpose' = 'afl_award_delivery_v1'
  and d.payment_evidence->>'checkout_id' = d.checkout_id
  and d.payment_evidence->>'charge_id' = d.charge_id
  and d.payment_evidence->>'reference' = d.reference
  and d.payment_evidence->>'amount_minor' = d.amount_minor::text
  and public.award_delivery_order_is_paid(a)
  and not public.award_delivery_order_has_legacy_dispatch(a)
  and not exists (
    select from public.award_delivery_orders other
    where other.order_id = d.order_id and other.id <> d.id
      and (other.status in ('booking', 'dispatched', 'needs_review')
           or other.waybill is not null or other.booking_started_at is not null)
  );

revoke all on public.award_deliveries_awaiting_booking from public, anon, authenticated;
grant select on public.award_deliveries_awaiting_booking to service_role;
notify pgrst, 'reload schema';
commit;
