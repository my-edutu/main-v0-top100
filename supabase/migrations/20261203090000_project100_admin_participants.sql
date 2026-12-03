create view public.project100_admin_participants with (security_invoker = true) as
with funding as (
  select member_id, count(*) filter (where status = 'paid' and paid_at is not null) as payments,
    sum(amount_minor) filter (where status = 'paid' and paid_at is not null and currency = 'NGN') as ngn,
    sum(amount_minor) filter (where status = 'paid' and paid_at is not null and currency = 'USD') as usd
  from public.project100_support_contributions group by member_id
), participants as (
  select member_id from public.project100_support_memberships
  union select member_id from funding
  union select profile_id from public.project100_guest_accounts
)
select p.id, coalesce(nullif(trim(p.full_name), ''), 'Unnamed participant') as name,
  case when p.role = 'guest' then 'Guest'
       when exists (select 1 from public.awardees a where a.profile_id = p.id) then 'Awardee'
       else 'Top100 member' end as kind,
  coalesce(g.state, g.country) as community, m.joined_at,
  coalesce(f.payments, 0) as payments, coalesce(f.ngn, 0) as ngn, coalesce(f.usd, 0) as usd
from participants i join public.profiles p on p.id = i.member_id
left join funding f on f.member_id = p.id
left join public.project100_support_memberships m on m.member_id = p.id
left join public.project100_support_groups g on g.id = m.group_id;

revoke all on public.project100_admin_participants from public, anon, authenticated;
grant select on public.project100_admin_participants to service_role;
