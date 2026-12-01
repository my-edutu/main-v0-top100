create or replace function public.project100_community_action(p_member uuid, p_group uuid, p_action text, p_input jsonb)
returns void language plpgsql set search_path = '' as $$
declare
  group_active boolean;
  candidate uuid;
begin
  if p_action = 'complete-welcome' and p_group is null then
    insert into public.project100_community_welcomes(member_id)
    values (p_member) on conflict do nothing;
    return;
  end if;

  -- Serialize goal creation and ballots within this group.
  select active into group_active from public.project100_support_groups where id = p_group for update;
  perform 1 from public.project100_support_memberships m
    join public.profiles p on p.id = m.member_id
    where m.member_id = p_member and m.group_id = p_group and p.membership_status = 'approved'
    for share of m, p;
  if not found then
    raise exception using errcode = '42501', message = 'Join this community to access its shared tools.';
  end if;
  if group_active is not true then
    raise exception using errcode = 'P0001', message = 'This community is closed to changes.';
  end if;

  case p_action
    when 'set-goal' then
      insert into public.project100_community_goals(group_id, children, cost_minor, currency, updated_by)
      values (p_group, (p_input->>'children')::integer, (p_input->>'costMinor')::bigint, p_input->>'currency', p_member)
      on conflict (group_id) do nothing;
      if not found then
        raise exception using errcode = 'P0001', message = 'This goal has already been set. Contact Project100 to request a change.';
      end if;
    when 'stand' then
      insert into public.project100_community_candidates(group_id, member_id)
      values (p_group, p_member) on conflict do nothing;
    when 'withdraw' then
      delete from public.project100_community_candidates where group_id = p_group and member_id = p_member;
    when 'vote' then
      candidate := (p_input->>'candidateId')::uuid;
      if not exists (
        select 1 from public.project100_community_candidates c
        join public.project100_support_memberships m on m.member_id = c.member_id and m.group_id = c.group_id
        join public.profiles p on p.id = m.member_id and p.membership_status = 'approved'
        where c.group_id = p_group and c.member_id = candidate
      ) then
        raise exception using errcode = 'P0001', message = 'Choose an active candidate from your community.';
      end if;
      insert into public.project100_community_votes(group_id, voter_id, candidate_id)
      values (p_group, p_member, candidate)
      on conflict (group_id, voter_id) do update set candidate_id = excluded.candidate_id;
    else
      raise exception using errcode = '22023', message = 'Invalid community action.';
  end case;
end;
$$;

create function public.project100_admin_update_community_goal(p_admin uuid, p_group uuid, p_input jsonb)
returns void language plpgsql set search_path = '' as $$
begin
  perform 1 from public.profiles where id = p_admin and role in ('admin', 'superadmin') for share;
  if not found then
    raise exception using errcode = '42501', message = 'Administrator access required.';
  end if;

  update public.project100_community_goals
  set children = (p_input->>'children')::integer,
      cost_minor = (p_input->>'costMinor')::bigint,
      currency = p_input->>'currency',
      revision = revision + 1,
      updated_by = p_admin,
      updated_at = now()
  where group_id = p_group and revision = (p_input->>'revision')::integer;

  if not found then
    raise exception using errcode = 'P0001', message = 'The saved goal changed. Refresh before making a correction.';
  end if;
end;
$$;

revoke all on function public.project100_admin_update_community_goal(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.project100_admin_update_community_goal(uuid, uuid, jsonb) to service_role;
