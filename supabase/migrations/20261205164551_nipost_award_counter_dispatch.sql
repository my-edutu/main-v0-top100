begin;

alter table public.award_delivery_orders
  add column nipost_dispatch_approved_at timestamptz,
  add column nipost_dispatch_approved_by uuid references public.profiles(id) on delete set null;

create function public.approve_nipost_award_dispatch(p_delivery uuid, p_staff uuid)
returns text language sql security invoker set search_path = public as $$
  update public.award_delivery_orders
    set nipost_dispatch_approved_at = now(), nipost_dispatch_approved_by = p_staff
    where id = p_delivery and p_staff is not null and status = 'paid' and waybill is null
      and resolved_delivery->>'provider' = 'nipost' and nipost_dispatch_approved_at is null
      and paid_at is not null and charge_id is not null and checkout_id is not null
      and payment_evidence->>'status' = 'paid'
      and payment_evidence->>'purpose' = 'afl_award_delivery_v1'
      and payment_evidence->>'reference' = reference
      and payment_evidence->>'checkout_id' = checkout_id
      and payment_evidence->>'charge_id' = charge_id
      and payment_evidence->>'amount_minor' = amount_minor::text
  returning 'approved'::text;
$$;

-- A counter estimate becomes payable only after staff price the actual route
-- and the member accepts that offer. Reuse the normal award delivery ledger.
create function public.prepare_nipost_award_quote(p_member uuid, p_request uuid, p_revision timestamptz)
returns uuid language plpgsql security invoker set search_path = public as $$
declare
  parent public.award_orders%rowtype;
  offer public.award_delivery_assistance%rowtype;
  latest public.award_delivery_orders%rowtype;
  address jsonb;
  saved jsonb;
begin
  select * into strict parent from public.award_orders
    where profile_id = p_member and status <> 'cancelled' order by created_at desc, id desc limit 1 for update;
  if not public.award_delivery_order_is_paid(parent) or public.award_delivery_order_has_legacy_dispatch(parent) then
    raise exception 'Award is not eligible for a separate delivery';
  end if;
  select * into offer from public.award_delivery_assistance
    where id = p_request and member_id = p_member and status = 'accepted'
      and updated_at = p_revision and recipient->>'carrier' = 'nipost' and recipient ? 'postalPilot' for update;
  if not found then raise exception 'NIPOST offer is no longer available'; end if;
  address := offer.recipient;
  select * into latest from public.award_delivery_orders where order_id = parent.id
    order by created_at desc, id desc limit 1;
  if latest.resolved_delivery->>'assistanceId' = p_request::text
     and (latest.status in ('creating','open','paid','booking','dispatched','needs_review')
          or (latest.status = 'quoted' and latest.expires_at > now())) then
    return latest.id;
  end if;
  saved := public.save_award_delivery_quote(p_member, jsonb_build_object(
    'recipientName', address->>'recipientName', 'phone', address->>'phone', 'addressLine1', address->>'address',
    'addressLine2', '', 'city', address->>'city', 'state', address->>'state', 'country', address->>'country',
    'countryCode', address->>'countryCode', 'postalCode', address->>'postalCode', 'deliveryMode', address->>'preference'
  ), jsonb_build_object(
    'provider', 'nipost', 'mode', address->>'preference', 'formattedAddress', offer.route_description,
    'assistanceId', offer.id
  ), offer.amount_minor, jsonb_build_object('source','accepted_counter_offer','assistanceId',offer.id));
  return (saved->>'id')::uuid;
end;
$$;

-- Record the physical counter receipt atomically. No carrier purchase occurs.
create function public.record_nipost_award_posting(p_delivery uuid, p_waybill text, p_staff uuid)
returns text language plpgsql security invoker set search_path = public as $$
declare
  delivery public.award_delivery_orders%rowtype;
  receipt text := upper(btrim(p_waybill));
  result jsonb;
begin
  if p_staff is null or receipt is null or receipt !~ '^[A-Z0-9][A-Z0-9-]{4,39}$' then
    raise exception 'Invalid postal receipt';
  end if;
  perform 1 from public.award_orders a join public.award_delivery_orders d on d.order_id = a.id
    where d.id = p_delivery for update of a;
  select * into delivery from public.award_delivery_orders where id = p_delivery for update;
  if not found or delivery.resolved_delivery->>'provider' is distinct from 'nipost' then
    raise exception 'Expected a NIPOST delivery';
  end if;
  if delivery.status = 'dispatched' and delivery.waybill = receipt then return 'dispatched'; end if;
  if delivery.status <> 'paid' or delivery.paid_at is null or delivery.charge_id is null or delivery.checkout_id is null
     or delivery.payment_evidence->>'purpose' is distinct from 'afl_award_delivery_v1'
     or delivery.payment_evidence->>'status' is distinct from 'paid'
     or delivery.payment_evidence->>'reference' is distinct from delivery.reference
     or delivery.payment_evidence->>'checkout_id' is distinct from delivery.checkout_id
     or delivery.payment_evidence->>'charge_id' is distinct from delivery.charge_id
     or delivery.payment_evidence->>'amount_minor' is distinct from delivery.amount_minor::text then
    raise exception 'A confirmed delivery payment is required';
  end if;
  if delivery.nipost_dispatch_approved_at is null then
    raise exception 'Staff must approve dispatch before a receipt can be recorded';
  end if;
  result := public.claim_award_delivery_dispatch(p_delivery);
  if result->>'status' is distinct from 'booking' then return coalesce(result->>'status', 'needs_review'); end if;
  result := public.finish_award_delivery_dispatch(p_delivery, receipt, 'https://tracking.nipost.gov.ng/',
    jsonb_build_object('provider','nipost','source','postal_counter_receipt','recorded_by',p_staff));
  if result->>'status' = 'dispatched' then
    update public.award_delivery_orders set tracking_status = 'collected',
      tracking_description = 'Accepted at the NIPOST counter', tracking_event_at = now()
      where id = p_delivery;
    update public.award_delivery_assistance set status = 'closed', updated_at = now()
      where id = (delivery.resolved_delivery->>'assistanceId')::uuid and member_id = delivery.member_id and status = 'accepted';
  end if;
  return result->>'status';
end;
$$;

revoke all on function public.prepare_nipost_award_quote(uuid,uuid,timestamptz),
  public.record_nipost_award_posting(uuid,text,uuid), public.approve_nipost_award_dispatch(uuid,uuid) from public, anon, authenticated;
grant execute on function public.prepare_nipost_award_quote(uuid,uuid,timestamptz),
  public.record_nipost_award_posting(uuid,text,uuid), public.approve_nipost_award_dispatch(uuid,uuid) to service_role;
notify pgrst, 'reload schema';
commit;
