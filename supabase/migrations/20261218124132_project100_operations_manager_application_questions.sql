begin;

alter table public.project100_operations_manager_applications
  add column eligibility_plan text not null default ''
    check (char_length(btrim(eligibility_plan)) = 0 or char_length(btrim(eligibility_plan)) between 30 and 2500),
  add column impact_post text not null default ''
    check (char_length(btrim(impact_post)) = 0 or char_length(btrim(impact_post)) between 20 and 1200),
  add column commitments jsonb not null default '{}'::jsonb
    check (jsonb_typeof(commitments) = 'object');

drop function public.project100_submit_operations_manager_application(uuid, uuid, text, text, text);

create function public.project100_submit_operations_manager_application(
  p_member uuid,
  p_group uuid,
  p_experience text,
  p_coordination_plan text,
  p_eligibility_plan text,
  p_impact_post text,
  p_availability text,
  p_commitments jsonb
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  v_profile public.profiles%rowtype;
  v_application uuid;
  v_required_commitments jsonb := '{"fundraise":true,"fair_selection":true,"organise":true,"regular_updates":true,"tag_top100":true,"photo_story_permission":true,"monthly_report":true}'::jsonb;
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
      or char_length(btrim(p_coordination_plan)) not between 50 and 2500
      or char_length(btrim(p_eligibility_plan)) not between 30 and 2500
      or char_length(btrim(p_impact_post)) not between 20 and 1200
      or char_length(btrim(p_availability)) not between 5 and 300
      or coalesce(p_commitments, '{}'::jsonb) @> v_required_commitments is not true then
    raise exception 'Complete each application answer and agree to each responsibility.';
  end if;

  select id into v_application from public.project100_operations_manager_applications
    where member_id = p_member and group_id = p_group and status = 'pending'
    order by created_at desc limit 1 for update;
  if found then
    update public.project100_operations_manager_applications
      set experience = btrim(p_experience), coordination_plan = btrim(p_coordination_plan),
          eligibility_plan = btrim(p_eligibility_plan), impact_post = btrim(p_impact_post),
          availability = btrim(p_availability), commitments = p_commitments, updated_at = now()
      where id = v_application;
    return v_application;
  end if;

  insert into public.project100_operations_manager_applications(
    member_id, group_id, experience, coordination_plan, eligibility_plan, impact_post, availability, commitments
  ) values (
    p_member, p_group, btrim(p_experience), btrim(p_coordination_plan), btrim(p_eligibility_plan),
    btrim(p_impact_post), btrim(p_availability), p_commitments
  ) returning id into v_application;
  return v_application;
end;
$$;
revoke all on function public.project100_submit_operations_manager_application(uuid, uuid, text, text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.project100_submit_operations_manager_application(uuid, uuid, text, text, text, text, text, jsonb) to service_role;

notify pgrst, 'reload schema';

commit;
