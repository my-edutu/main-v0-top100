-- Run only after the provider's full payment history was reconciled successfully.
create or replace function public.expire_unpaid_delivery_checkouts()
returns table(delivery_id uuid) language sql security invoker set search_path=public as $$
  update public.award_delivery_orders d
  set status='expired'
  where d.status='creating'
    and d.checkout_url='https://checkout.bachs.io/pay/pl_2d4914db4ed0'
    and d.checkout_request::jsonb->>'kind'='external_payment_link'
    and d.updated_at <= now() - interval '30 minutes'
    and d.checkout_id is null and d.charge_id is null and d.paid_at is null
    and d.payment_evidence is null and d.waybill is null and d.booking_started_at is null
    and not exists (
      select 1 from public.award_delivery_payment_receipts r
      where r.delivery_id=d.id or (r.status='review'
        and (r.evidence->>'amount_minor')::bigint=d.amount_minor
        and (r.evidence->>'paid_at')::timestamptz >= d.created_at)
    )
  returning d.id
$$;
revoke all on function public.expire_unpaid_delivery_checkouts() from public, anon, authenticated;
grant execute on function public.expire_unpaid_delivery_checkouts() to service_role;
