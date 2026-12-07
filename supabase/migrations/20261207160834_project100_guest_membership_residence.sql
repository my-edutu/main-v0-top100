-- Guest residence comes from signup. The chosen community has its own geography.
create or replace function public.project100_fill_guest_membership_residence()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.residence_country = 'Unspecified' then
    new.residence_country := coalesce((
      select nullif(btrim(account.residence_country), '')
      from public.project100_guest_accounts account
      where account.profile_id = new.member_id and account.revoked_at is null
    ), new.residence_country);
  end if;
  return new;
end;
$$;

revoke all on function public.project100_fill_guest_membership_residence() from public, anon, authenticated;
grant execute on function public.project100_fill_guest_membership_residence() to service_role;

drop trigger if exists project100_fill_guest_membership_residence on public.project100_support_memberships;
create trigger project100_fill_guest_membership_residence
before insert on public.project100_support_memberships
for each row execute function public.project100_fill_guest_membership_residence();

update public.project100_support_memberships membership
set residence_country = btrim(account.residence_country)
from public.project100_guest_accounts account
where membership.member_id = account.profile_id
  and membership.residence_country = 'Unspecified'
  and account.revoked_at is null
  and nullif(btrim(account.residence_country), '') is not null;
