alter table public.project100_guest_links add column organisation text;
grant update (organisation) on public.project100_guest_links to service_role;
alter table public.project100_guest_accounts add column organisation text;
alter table public.project100_support_contributions add column public_credit boolean not null default false,
  add constraint project100_public_organisation_credit check (not public_credit or (attribution = 'organisation' and not anonymous));

create function public.project100_begin_organisation_link(p_link text, p_email text, p_name text, p_referral text, p_organisation text, p_country text default null)
returns text language plpgsql security invoker set search_path = '' as $$
declare decision text;
begin
  if p_organisation is null or length(trim(p_organisation)) not between 2 and 120 then raise exception 'Invalid organisation name'; end if;
  decision := public.project100_begin_guest_link(p_link,p_email,p_name,p_referral,p_country);
  if decision = 'send' then
    update public.project100_guest_links set organisation = trim(p_organisation) where token_hash = p_link;
  end if;
  return decision;
end;
$$;
revoke all on function public.project100_begin_organisation_link(text,text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.project100_begin_organisation_link(text,text,text,text,text,text) to service_role;

alter function public.project100_redeem_guest_link(text,text) rename to project100_redeem_guest_identity;
create function public.project100_redeem_guest_link(p_link text,p_session text)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare org text; member uuid;
begin
  select organisation into org from public.project100_guest_links where token_hash = p_link for update;
  member := public.project100_redeem_guest_identity(p_link,p_session);
  if member is not null and org is not null then
    update public.project100_guest_accounts set organisation = org where profile_id = member and organisation is null;
  end if;
  return member;
end;
$$;
revoke all on function public.project100_redeem_guest_link(text,text) from public, anon, authenticated;
grant execute on function public.project100_redeem_guest_link(text,text) to service_role;

-- Staff record confirmed shared activities with permission to credit the organisation.
create table public.project100_activity_supporters (
  organisation text primary key check (length(trim(organisation)) between 2 and 120),
  activity text not null check (length(trim(activity)) between 2 and 200)
);
alter table public.project100_activity_supporters enable row level security;
revoke all on public.project100_activity_supporters from public, anon, authenticated;
grant select,insert,update,delete on public.project100_activity_supporters to service_role;

create view public.project100_public_supporters with (security_invoker=true) as
select distinct on (lower(trim(name))) trim(name) as organisation, activity
from (
  select organisation as name, activity from public.project100_activity_supporters
  union all
  select organisation, null from public.project100_support_contributions
    where status='paid' and attribution='organisation' and public_credit and not anonymous
) credited
order by lower(trim(name)), activity nulls last, name;
revoke all on public.project100_public_supporters from public, anon, authenticated;
grant select on public.project100_public_supporters to service_role;

create or replace function public.reserve_project100_contribution(p_member uuid,p_input jsonb,p_name text,p_email text,p_allow_any_group boolean default false)
returns public.project100_support_contributions language plpgsql set search_path = public as $$
declare v public.project100_support_contributions; v_id uuid := gen_random_uuid(); begin
  perform pg_advisory_xact_lock(hashtextextended(p_member::text || (p_input->>'idempotencyKey'),0));
  select * into v from project100_support_contributions where member_id=p_member and idempotency_key=(p_input->>'idempotencyKey')::uuid;
  if found then
    if v.public_credit <> coalesce((p_input->>'publicCredit')::boolean,false) or v.group_id<>(p_input->>'groupId')::uuid or v.amount_minor<>(p_input->>'amountMinor')::bigint or v.currency<>p_input->>'currency'
       or v.attribution<>p_input->>'attribution' or coalesce(v.organisation,'')<>coalesce(p_input->>'organisation','') or v.anonymous<>(p_input->>'anonymous')::boolean then
      raise exception 'This checkout is already reserved for different details';
    end if;
    return v;
  end if;
  if not p_allow_any_group and not exists(select 1 from project100_support_memberships where member_id=p_member and group_id=(p_input->>'groupId')::uuid) then raise exception 'New support must go to your joined group'; end if;
  if not exists(select 1 from project100_support_groups where id=(p_input->>'groupId')::uuid and active) then raise exception 'This group is not accepting support'; end if;
  insert into project100_support_contributions(id,member_id,group_id,amount_minor,currency,donor_name,payer_email,display_name,attribution,organisation,anonymous,public_credit,idempotency_key,reference)
    values(v_id,p_member,(p_input->>'groupId')::uuid,(p_input->>'amountMinor')::bigint,p_input->>'currency',p_name,p_email,
      case when p_input->>'attribution'='organisation' then p_input->>'organisation' else p_name end,
      p_input->>'attribution',p_input->>'organisation',(p_input->>'anonymous')::boolean,coalesce((p_input->>'publicCredit')::boolean,false),(p_input->>'idempotencyKey')::uuid,'AFL-P100-'||v_id::text)
    returning * into v;
  return v;
end $$;
