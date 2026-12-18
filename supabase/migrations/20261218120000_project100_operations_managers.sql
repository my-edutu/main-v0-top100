begin;

alter table public.project100_support_groups
  add column operations_manager_member_id uuid references public.profiles(id) on delete set null;

create table public.project100_operations_manager_applications (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.profiles(id) on delete cascade,
  group_id uuid not null references public.project100_support_groups(id) on delete cascade,
  experience text not null check (char_length(btrim(experience)) between 20 and 2000),
  coordination_plan text not null check (char_length(btrim(coordination_plan)) between 30 and 2500),
  availability text not null check (char_length(btrim(availability)) between 5 and 300),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'replaced')),
  whatsapp_invite_url text check (whatsapp_invite_url is null or whatsapp_invite_url ~ '^https://chat[.]whatsapp[.]com/[A-Za-z0-9_-]{10,80}$'),
  decided_by uuid references public.profiles(id) on delete set null,
  decided_at timestamptz,
  approval_email_sent_at timestamptz,
  approval_email_error text,
  approval_email_attempts integer not null default 0 check (approval_email_attempts >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index project100_operations_manager_review_idx
  on public.project100_operations_manager_applications(status, created_at desc);
create unique index project100_operations_manager_one_pending_idx
  on public.project100_operations_manager_applications(member_id, group_id) where status = 'pending';
create unique index project100_operations_manager_one_appointed_idx
  on public.project100_operations_manager_applications(group_id) where status = 'approved';

alter table public.project100_operations_manager_applications enable row level security;
revoke all on public.project100_operations_manager_applications from public, anon, authenticated;
grant select, insert, update, delete on public.project100_operations_manager_applications to service_role;
grant select, update on public.project100_support_groups to service_role;

create function public.project100_submit_operations_manager_application(
  p_member uuid,
  p_group uuid,
  p_experience text,
  p_coordination_plan text,
  p_availability text
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  v_profile public.profiles%rowtype;
  v_application uuid;
begin
  select * into v_profile from public.profiles where id = p_member;
  if not found or not public.project100_member_can_participate(v_profile.id, v_profile.role, v_profile.membership_status) then
    raise exception 'A Project100 member account is required.';
  end if;
  if not exists (
    select 1 from public.project100_support_memberships m
    join public.project100_support_groups g on g.id = m.group_id and g.active
    where m.member_id = p_member and m.group_id = p_group
  ) then raise exception 'Apply for the community you have joined.'; end if;
  if char_length(btrim(p_experience)) not between 20 and 2000
      or char_length(btrim(p_coordination_plan)) not between 30 and 2500
      or char_length(btrim(p_availability)) not between 5 and 300 then
    raise exception 'Complete each application answer.';
  end if;

  select id into v_application from public.project100_operations_manager_applications
    where member_id = p_member and group_id = p_group and status = 'pending'
    order by created_at desc limit 1 for update;
  if found then
    update public.project100_operations_manager_applications
      set experience = btrim(p_experience), coordination_plan = btrim(p_coordination_plan),
          availability = btrim(p_availability), updated_at = now()
      where id = v_application;
    return v_application;
  end if;

  insert into public.project100_operations_manager_applications(member_id, group_id, experience, coordination_plan, availability)
    values (p_member, p_group, btrim(p_experience), btrim(p_coordination_plan), btrim(p_availability))
    returning id into v_application;
  return v_application;
end;
$$;
revoke all on function public.project100_submit_operations_manager_application(uuid,uuid,text,text,text) from public, anon, authenticated;
grant execute on function public.project100_submit_operations_manager_application(uuid,uuid,text,text,text) to service_role;

create function public.project100_decide_operations_manager(
  p_admin uuid,
  p_application uuid,
  p_decision text,
  p_whatsapp_url text default null
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_group uuid;
  v_application public.project100_operations_manager_applications%rowtype;
  v_group_name text;
  v_member_name text;
  v_email text;
begin
  if not exists (select 1 from public.profiles where id = p_admin and role in ('admin', 'superadmin')) then
    raise insufficient_privilege;
  end if;
  if p_decision not in ('approved', 'rejected') then raise exception 'Choose approve or reject.'; end if;
  if p_decision = 'approved' and coalesce(p_whatsapp_url, '') !~ '^https://chat[.]whatsapp[.]com/[A-Za-z0-9_-]{10,80}$' then
    raise exception 'Add a valid leaders WhatsApp invite link before approval.';
  end if;

  select group_id into v_group from public.project100_operations_manager_applications where id = p_application;
  if not found then raise exception 'Application not found.'; end if;
  perform 1 from public.project100_support_groups where id = v_group for update;
  select * into v_application from public.project100_operations_manager_applications where id = p_application for update;
  if v_application.status <> 'pending' then raise exception 'This application has already been reviewed.'; end if;

  if p_decision = 'approved' then
    if not exists (select 1 from public.project100_support_groups where id = v_group and active) then
      raise exception 'This community is no longer active.';
    end if;
    if not exists (
      select 1 from public.project100_support_memberships m
      join public.profiles p on p.id = m.member_id
      where m.member_id = v_application.member_id and m.group_id = v_group
        and public.project100_member_can_participate(p.id, p.role, p.membership_status)
    ) then raise exception 'The applicant is no longer a member of this community.'; end if;

    update public.project100_operations_manager_applications
      set status = 'replaced', decided_by = p_admin, decided_at = now(), updated_at = now()
      where group_id = v_group and status = 'approved';
    update public.project100_support_groups set operations_manager_member_id = v_application.member_id where id = v_group;
  end if;

  update public.project100_operations_manager_applications
    set status = p_decision,
        whatsapp_invite_url = case when p_decision = 'approved' then p_whatsapp_url else null end,
        decided_by = p_admin, decided_at = now(), updated_at = now(),
        approval_email_sent_at = null, approval_email_error = null, approval_email_attempts = 0
    where id = p_application;

  select g.name, p.full_name, coalesce(nullif(lower(trim(p.email)), ''), ga.email)
    into v_group_name, v_member_name, v_email
    from public.project100_support_groups g
    join public.profiles p on p.id = v_application.member_id
    left join public.project100_guest_accounts ga on ga.profile_id = p.id
    where g.id = v_group;

  return jsonb_build_object(
    'applicationId', p_application,
    'memberId', v_application.member_id,
    'groupId', v_group,
    'groupName', v_group_name,
    'memberName', v_member_name,
    'email', v_email,
    'decision', p_decision
  );
end;
$$;
revoke all on function public.project100_decide_operations_manager(uuid,uuid,text,text) from public, anon, authenticated;
grant execute on function public.project100_decide_operations_manager(uuid,uuid,text,text) to service_role;

create function public.project100_clear_operations_manager_on_move() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    update public.project100_support_groups set operations_manager_member_id = null
      where id = old.group_id and operations_manager_member_id = old.member_id;
    update public.project100_operations_manager_applications
      set status = 'replaced', updated_at = now()
      where member_id = old.member_id and group_id = old.group_id and status = 'approved';
    return old;
  elsif new.group_id is distinct from old.group_id then
    update public.project100_support_groups set operations_manager_member_id = null
      where id = old.group_id and operations_manager_member_id = old.member_id;
    update public.project100_operations_manager_applications
      set status = 'replaced', updated_at = now()
      where member_id = old.member_id and group_id = old.group_id and status = 'approved';
  end if;
  return new;
end;
$$;
create trigger project100_clear_operations_manager_on_move
  after update of group_id or delete on public.project100_support_memberships
  for each row execute function public.project100_clear_operations_manager_on_move();
revoke all on function public.project100_clear_operations_manager_on_move() from public, anon, authenticated;

notify pgrst, 'reload schema';

commit;
