begin;

-- The service retrieves the authenticated Bachs session and verifies its original
-- NGN price, purpose, charge identity and refund state. Permit a different
-- provider charge currency only for the order-bound DHL checkout. Keep both
-- currencies and the foreign gross amount in the existing payment evidence.
create or replace function public.settle_award_delivery_checkout(
  p_id uuid,
  p_checkout jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_order public.award_orders%rowtype;
  v_delivery public.award_delivery_orders%rowtype;
  v_status text;
  v_amount bigint;
  v_charge_id text;
  v_other_active boolean;
begin
  if p_id is null or p_checkout is null or jsonb_typeof(p_checkout) <> 'object' then
    raise exception using errcode = '22023', message = 'authenticated checkout evidence is required';
  end if;

  -- Parent order first: settlement must serialize with quote, reservation, and
  -- dispatch claim operations for the same award.
  select o.* into v_order
  from public.award_orders o
  join public.award_delivery_orders d on d.order_id = o.id
  where d.id = p_id
  for update of o;
  if not found then
    raise exception using errcode = 'P0001', message = 'delivery quote was not found';
  end if;
  select * into v_delivery
  from public.award_delivery_orders
  where id = p_id
  for update;

  v_status := lower(trim(coalesce(p_checkout->>'status', '')));
  if v_status not in ('paid', 'expired', 'open') then
    raise exception using errcode = '22023', message = 'checkout status must be paid, expired, or open';
  end if;
  if nullif(trim(p_checkout->>'checkout_id'), '') is null
     or p_checkout->>'checkout_id' is distinct from v_delivery.checkout_id
     or p_checkout->>'reference' is distinct from v_delivery.reference
     or p_checkout->>'purpose' is distinct from 'afl_award_delivery_v1'
     or p_checkout->>'currency' is distinct from v_delivery.currency
     or p_checkout->>'delivery_id' is not null and p_checkout->>'delivery_id' is distinct from v_delivery.id::text
     or p_checkout->>'order_id' is not null and p_checkout->>'order_id' is distinct from v_delivery.order_id::text
     or p_checkout->>'member_id' is not null and p_checkout->>'member_id' is distinct from v_delivery.member_id::text then
    raise exception using errcode = '22023', message = 'authenticated checkout identity does not match the delivery';
  end if;

  begin
    v_amount := (p_checkout->>'amount_minor')::bigint;
  exception when invalid_text_representation or numeric_value_out_of_range then
    raise exception using errcode = '22023', message = 'authenticated checkout amount is invalid';
  end;
  if v_amount is distinct from v_delivery.amount_minor then
    raise exception using errcode = '22023', message = 'authenticated checkout amount does not match the delivery quote';
  end if;
  if p_checkout->>'charge_currency' is not null
     and p_checkout->>'charge_currency' is distinct from v_delivery.currency
     and not (
       coalesce(v_delivery.resolved_delivery->>'provider' = 'dhl', false)
       and v_status = 'paid'
       and p_checkout->>'charge_currency' ~ '^[A-Z]{3}$'
       and coalesce(p_checkout->>'gross_amount', '') ~ '^[0-9]{1,15}\.[0-9]{2}$'
       and coalesce(p_checkout->>'gross_amount', '') ~ '[1-9]'
     ) then
    raise exception using errcode = '22023', message = 'authenticated charge currency does not match the delivery currency';
  end if;

  v_charge_id := nullif(trim(p_checkout->>'charge_id'), '');
  if v_status = 'paid' and v_charge_id is null then
    raise exception using errcode = '22023', message = 'paid checkout evidence requires a charge ID';
  end if;
  if v_status <> 'paid' and v_charge_id is not null then
    raise exception using errcode = '22023', message = 'non-paid checkout evidence cannot include a charge ID';
  end if;

  if v_order.status = 'cancelled' then
    if v_delivery.status in ('quoted', 'creating', 'open', 'paid', 'expired') then
      update public.award_delivery_orders
      set status = 'needs_review',
          payment_evidence = case when v_delivery.status = 'paid'
            then v_delivery.payment_evidence else p_checkout end,
          booking_response = jsonb_build_object(
            'settlement_conflict', p_checkout,
            'reason', 'parent award order is cancelled'
          )
      where id = v_delivery.id
        and status in ('quoted', 'creating', 'open', 'paid', 'expired');
      select * into v_delivery from public.award_delivery_orders where id = p_id;
    end if;
    return to_jsonb(v_delivery);
  end if;

  if v_status = 'paid' and not public.award_delivery_order_is_paid(v_order) then
    if v_delivery.status in ('quoted', 'creating', 'open', 'expired') then
      update public.award_delivery_orders
      set status = 'needs_review',
          payment_evidence = p_checkout,
          booking_response = jsonb_build_object(
            'settlement_conflict', p_checkout,
            'reason', 'award fee is no longer confirmed'
          )
      where id = v_delivery.id
        and status in ('quoted', 'creating', 'open', 'expired');
      select * into v_delivery from public.award_delivery_orders where id = p_id;
    end if;
    return to_jsonb(v_delivery);
  end if;

  if v_status = 'open' then
    if v_delivery.status = 'creating' then
      update public.award_delivery_orders
      set status = 'open',
          payment_evidence = p_checkout
      where id = v_delivery.id and status = 'creating';
      select * into v_delivery from public.award_delivery_orders where id = p_id;
    elsif v_delivery.status = 'open' then
      update public.award_delivery_orders
      set payment_evidence = p_checkout
      where id = v_delivery.id
        and payment_evidence is distinct from p_checkout;
      select * into v_delivery from public.award_delivery_orders where id = p_id;
    end if;
    return to_jsonb(v_delivery);
  end if;

  if v_status = 'expired' then
    -- A late expiry may not regress a paid or dispatched row.  All other
    -- chargeable/open rows are safely made terminal and remain in history.
    if v_delivery.status in ('creating', 'open', 'quoted') then
      update public.award_delivery_orders
      set status = 'expired',
          payment_evidence = p_checkout
      where id = v_delivery.id
        and status in ('creating', 'open', 'quoted');
      select * into v_delivery from public.award_delivery_orders where id = p_id;
    elsif v_delivery.status = 'expired' then
      update public.award_delivery_orders
      set payment_evidence = p_checkout
      where id = v_delivery.id
        and payment_evidence is distinct from p_checkout;
      select * into v_delivery from public.award_delivery_orders where id = p_id;
    end if;
    return to_jsonb(v_delivery);
  end if;

  -- A paid provider event after an explicit provider/local expiry transition
  -- or after another delivery has already become chargeable/dispatchable is a
  -- manual-review conflict, not a reason to overwrite the active delivery.
  v_other_active := v_delivery.status = 'expired'
    or exists (
      select 1
      from public.award_delivery_orders d
      where d.order_id = v_delivery.order_id
        and d.id <> v_delivery.id
        and d.status in ('creating', 'open', 'paid', 'booking', 'dispatched', 'needs_review')
    );
  if v_other_active then
    if v_delivery.status in ('creating', 'open', 'quoted', 'expired') then
      update public.award_delivery_orders
      set status = 'needs_review',
          payment_evidence = p_checkout,
          booking_response = jsonb_build_object(
            'settlement_conflict', p_checkout,
            'reason', case when v_delivery.status = 'expired'
              then 'late payment after explicit quote/provider expiry'
              else 'payment conflicts with another active delivery' end
          )
      where id = v_delivery.id
        and status in ('creating', 'open', 'quoted', 'expired');
      select * into v_delivery from public.award_delivery_orders where id = p_id;
    end if;
    return to_jsonb(v_delivery);
  end if;

  if v_delivery.status = 'paid' then
    if v_delivery.charge_id is distinct from v_charge_id then
      raise exception using errcode = '23505', message = 'delivery is already settled with a different charge';
    end if;
    return to_jsonb(v_delivery);
  end if;
  if v_delivery.status not in ('creating', 'open') then
    return to_jsonb(v_delivery);
  end if;

  if exists (
    select 1
    from public.award_delivery_orders d
    where d.charge_id = v_charge_id
      and d.id <> v_delivery.id
  ) then
    update public.award_delivery_orders
    set status = 'needs_review',
        payment_evidence = p_checkout,
        booking_response = jsonb_build_object(
          'settlement_conflict', p_checkout,
          'reason', 'charge ID is already attached to another delivery'
        )
    where id = v_delivery.id;
    select * into v_delivery from public.award_delivery_orders where id = p_id;
    return to_jsonb(v_delivery);
  end if;

  update public.award_delivery_orders
  set status = 'paid',
      charge_id = v_charge_id,
      paid_at = now(),
      payment_evidence = p_checkout
  where id = v_delivery.id
    and status in ('creating', 'open')
    and charge_id is null
    and paid_at is null;
  select * into v_delivery from public.award_delivery_orders where id = p_id;
  return to_jsonb(v_delivery);
end;
$$;

comment on function public.settle_award_delivery_checkout(uuid, jsonb)
  is 'Settles only authenticated exact-match Bachs delivery evidence; it never mutates award-fee or legacy order totals/status.';

revoke all on function public.settle_award_delivery_checkout(uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.settle_award_delivery_checkout(uuid, jsonb)
  to service_role;

notify pgrst, 'reload schema';
commit;
