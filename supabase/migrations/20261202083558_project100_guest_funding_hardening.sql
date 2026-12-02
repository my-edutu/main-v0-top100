-- Aggregate in one snapshot for long personal giving histories.
create index project100_confirmed_member_group_idx
  on public.project100_support_contributions(member_id, group_id, currency)
  include (amount_minor) where status = 'paid' and paid_at is not null;

create function public.project100_member_funding_total(p_member uuid, p_group uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'NGN', coalesce(sum(amount_minor) filter (where currency = 'NGN'), 0),
    'USD', coalesce(sum(amount_minor) filter (where currency = 'USD'), 0)
  ) from public.project100_support_contributions
    where member_id = p_member and group_id = p_group and status = 'paid' and paid_at is not null;
$$;
revoke all on function public.project100_member_funding_total(uuid,uuid) from public, anon, authenticated;
grant execute on function public.project100_member_funding_total(uuid,uuid) to service_role;

-- The invitation checks use exactly this normalized email expression.
create index if not exists project100_profile_normalized_email_idx on public.profiles(lower(trim(email)));
