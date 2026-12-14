begin;

-- Keep one active request per member and courier so members can compare offers.
drop index public.award_delivery_assistance_one_active;
create unique index award_delivery_assistance_one_active_per_carrier
  on public.award_delivery_assistance (member_id, coalesce(recipient->>'carrier', 'local'))
  where status <> 'closed';

alter table public.award_delivery_assistance add constraint guo_offer_checkout_minimum
  check (recipient->>'carrier' is distinct from 'guo' or amount_minor >= 100);

create function public.prepare_counter_award_quote(p_member uuid, p_request uuid, p_revision timestamptz, p_provider text)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  parent public.award_orders%rowtype;
  offer public.award_delivery_assistance%rowtype;
  latest public.award_delivery_orders%rowtype;
  address jsonb;
  saved jsonb;
begin
  if p_provider is null or p_provider not in ('guo') then
    raise exception 'Unsupported carrier';
  end if;
  select * into strict parent from public.award_orders
    where profile_id = p_member and status <> 'cancelled'
    order by created_at desc, id desc limit 1 for update;
  if not public.award_delivery_order_is_paid(parent) or public.award_delivery_order_has_legacy_dispatch(parent) then
    raise exception 'Award is not eligible for a separate delivery';
  end if;
  select * into offer from public.award_delivery_assistance
    where id = p_request and member_id = p_member and status = 'accepted'
      and updated_at = p_revision and recipient->>'carrier' = p_provider for update;
  if not found then raise exception 'Accepted offer is no longer available'; end if;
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
    'provider', p_provider, 'mode', address->>'preference', 'formattedAddress', offer.route_description,
    'assistanceId', offer.id
  ), offer.amount_minor, jsonb_build_object('source','accepted_counter_offer','assistanceId',offer.id));
  return (saved->>'id')::uuid;
end;
$$;

-- Record a physical handoff and its tracking number in one transaction.
create function public.record_counter_award_handoff(p_delivery uuid, p_waybill text, p_staff uuid, p_provider text)
returns text language plpgsql security invoker set search_path = '' as $$
declare
  delivery public.award_delivery_orders%rowtype;
  receipt text := btrim(p_waybill);
  carrier_tracking_url text;
  handoff_description text;
  result jsonb;
begin
  if p_provider = 'guo' then
    carrier_tracking_url := 'https://guologistics.com/contact-us';
    handoff_description := 'Handed to GUO Logistics';
    if receipt !~ '^[A-Za-z0-9][A-Za-z0-9-]{3,59}$' then raise exception 'Invalid GUO parcel ID'; end if;
  else
    raise exception 'Unsupported carrier';
  end if;
  if p_staff is null or receipt is null then raise exception 'Missing staff member or tracking number'; end if;
  perform 1 from public.award_orders a join public.award_delivery_orders d on d.order_id = a.id
    where d.id = p_delivery for update of a;
  select * into delivery from public.award_delivery_orders where id = p_delivery for update;
  if not found or delivery.resolved_delivery->>'provider' is distinct from p_provider then
    raise exception 'Delivery carrier does not match the tracking number';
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
  result := public.claim_award_delivery_dispatch(p_delivery);
  if result->>'status' is distinct from 'booking' then return coalesce(result->>'status', 'needs_review'); end if;
  result := public.finish_award_delivery_dispatch(p_delivery, receipt, carrier_tracking_url, jsonb_build_object(
    'provider', p_provider, 'recorded_by', p_staff,
    'source', 'guo_handoff'
  ));
  if result->>'status' = 'dispatched' then
    update public.award_delivery_orders set tracking_status = 'collected',
      tracking_description = handoff_description, tracking_event_at = now()
      where id = p_delivery;
    update public.award_delivery_assistance set status = 'closed', updated_at = now()
      where id = (delivery.resolved_delivery->>'assistanceId')::uuid and member_id = delivery.member_id and status = 'accepted';
  end if;
  return result->>'status';
end;
$$;

revoke all on function public.prepare_counter_award_quote(uuid,uuid,timestamptz,text),
  public.record_counter_award_handoff(uuid,text,uuid,text) from public, anon, authenticated;
grant execute on function public.prepare_counter_award_quote(uuid,uuid,timestamptz,text),
  public.record_counter_award_handoff(uuid,text,uuid,text) to service_role;
notify pgrst, 'reload schema';
commit;
