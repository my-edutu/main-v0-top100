create table public.project100_community_welcomes (
  member_id uuid primary key references public.profiles(id) on delete cascade
);

create table public.project100_community_goals (
  group_id uuid primary key references public.project100_support_groups(id) on delete cascade,
  children integer not null check (children between 1 and 1000),
  cost_minor bigint not null check (cost_minor between 1 and 100000000000),
  currency text not null check (currency in ('NGN', 'USD')),
  target_minor bigint generated always as (children * cost_minor) stored
    check (target_minor between 1 and 100000000000),
  revision integer not null default 1 check (revision > 0),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table public.project100_community_candidates (
  group_id uuid references public.project100_support_groups(id) on delete cascade,
  member_id uuid references public.profiles(id) on delete cascade,
  primary key (group_id, member_id)
);

create table public.project100_community_votes (
  group_id uuid not null,
  voter_id uuid references public.profiles(id) on delete cascade,
  candidate_id uuid not null,
  primary key (group_id, voter_id),
  foreign key (group_id, candidate_id) references public.project100_community_candidates(group_id, member_id) on delete cascade
);
create index on public.project100_community_votes(group_id, candidate_id);
create index on public.project100_community_votes(voter_id);
create index on public.project100_community_candidates(member_id);

alter table public.project100_community_welcomes enable row level security;
alter table public.project100_community_goals enable row level security;
alter table public.project100_community_candidates enable row level security;
alter table public.project100_community_votes enable row level security;
revoke all on public.project100_community_welcomes, public.project100_community_goals,
  public.project100_community_candidates, public.project100_community_votes from public, anon, authenticated;
grant select, insert on public.project100_community_welcomes to service_role;
grant select, insert, update on public.project100_community_goals, public.project100_community_votes to service_role;
grant select, insert, delete on public.project100_community_candidates to service_role;

create function public.project100_community_snapshot(p_member uuid, p_group uuid)
returns jsonb language plpgsql stable set search_path = '' as $$
declare
  result jsonb;
begin
  if p_group is null then
    return jsonb_build_object('completed', exists (
      select 1 from public.project100_community_welcomes where member_id = p_member
    ));
  end if;

  if not exists (
    select 1 from public.project100_support_memberships m
    join public.profiles p on p.id = m.member_id
    where m.member_id = p_member and m.group_id = p_group and p.membership_status = 'approved'
  ) then
    raise exception using errcode = '42501', message = 'Join this community to access its shared tools.';
  end if;

  with eligible as (
    select m.member_id, coalesce(nullif(trim(p.full_name), ''), 'Community member') as name
    from public.project100_support_memberships m
    join public.profiles p on p.id = m.member_id
    where m.group_id = p_group and p.membership_status = 'approved'
  ), tally as (
    select c.member_id, e.name, count(voter.member_id) as votes
    from public.project100_community_candidates c
    join eligible e on e.member_id = c.member_id
    left join public.project100_community_votes v on v.group_id = c.group_id and v.candidate_id = c.member_id
    left join eligible voter on voter.member_id = v.voter_id
    where c.group_id = p_group
    group by c.member_id, e.name
  )
  select jsonb_build_object(
    'active', g.active,
    'goal', (select jsonb_build_object(
      'children', goal.children, 'costMinor', goal.cost_minor, 'currency', goal.currency,
      'targetMinor', goal.target_minor, 'revision', goal.revision
    ) from public.project100_community_goals goal where goal.group_id = g.id),
    'candidates', coalesce((select jsonb_agg(
      jsonb_build_object('id', member_id, 'name', name, 'votes', votes) order by name, member_id
    ) from tally), '[]'::jsonb),
    'myVote', (select v.candidate_id from public.project100_community_votes v
      join tally t on t.member_id = v.candidate_id
      where v.group_id = g.id and v.voter_id = p_member)
  ) into result from public.project100_support_groups g where g.id = p_group;
  return result;
end;
$$;

create function public.project100_community_action(p_member uuid, p_group uuid, p_action text, p_input jsonb)
returns void language plpgsql set search_path = '' as $$
declare
  group_active boolean;
  candidate uuid;
  goal_revision integer;
begin
  if p_action = 'complete-welcome' and p_group is null then
    insert into public.project100_community_welcomes(member_id)
    values (p_member) on conflict do nothing;
    return;
  end if;

  -- Serialize goal revisions and ballots within this group.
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
      select revision into goal_revision from public.project100_community_goals where group_id = p_group;
      if coalesce(goal_revision, 0) is distinct from (p_input->>'revision')::integer then
        raise exception using errcode = 'P0001', message = 'The group goal changed. Refresh before editing it.';
      end if;
      insert into public.project100_community_goals(group_id, children, cost_minor, currency, updated_by)
      values (p_group, (p_input->>'children')::integer, (p_input->>'costMinor')::bigint, p_input->>'currency', p_member)
      on conflict (group_id) do update set children = excluded.children, cost_minor = excluded.cost_minor,
        currency = excluded.currency, updated_by = excluded.updated_by, updated_at = now(),
        revision = project100_community_goals.revision + 1;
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

revoke all on function public.project100_community_snapshot(uuid, uuid) from public, anon, authenticated;
revoke all on function public.project100_community_action(uuid, uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.project100_community_snapshot(uuid, uuid) to service_role;
grant execute on function public.project100_community_action(uuid, uuid, text, jsonb) to service_role;
