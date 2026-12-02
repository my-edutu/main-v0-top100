create table public.project100_referral_codes (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  label text not null check (char_length(label) between 1 and 100),
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  max_uses integer not null check (max_uses between 1 and 250),
  use_count integer not null default 0 check (use_count between 0 and max_uses),
  revoked_at timestamptz
);

create table public.project100_guest_accounts (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  email text not null unique check (email = lower(trim(email))),
  referral_id uuid not null references public.project100_referral_codes(id) on delete restrict,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

create table public.project100_guest_links (
  token_hash text primary key check (token_hash ~ '^[a-f0-9]{64}$'),
  email text not null,
  name text,
  referral_id uuid references public.project100_referral_codes(id) on delete cascade,
  expires_at timestamptz not null default now() + interval '15 minutes'
);

create table public.project100_guest_sessions (
  token_hash text primary key check (token_hash ~ '^[a-f0-9]{64}$'),
  member_id uuid not null references public.project100_guest_accounts(profile_id) on delete cascade,
  expires_at timestamptz not null default now() + interval '30 days'
);

create index project100_guest_links_expiry on public.project100_guest_links(expires_at);
create index project100_guest_sessions_expiry on public.project100_guest_sessions(expires_at);
create index project100_guest_sessions_member on public.project100_guest_sessions(member_id);

alter table public.project100_referral_codes enable row level security;
alter table public.project100_guest_accounts enable row level security;
alter table public.project100_guest_links enable row level security;
alter table public.project100_guest_sessions enable row level security;
revoke all on public.project100_referral_codes, public.project100_guest_accounts, public.project100_guest_links,
  public.project100_guest_sessions from public, anon, authenticated;
grant select, insert, update on public.project100_referral_codes to service_role;
grant select, insert, update on public.project100_guest_accounts to service_role;
grant select, insert, delete on public.project100_guest_links, public.project100_guest_sessions to service_role;

create function public.project100_member_can_participate(p_member uuid, p_role text, p_status text)
returns boolean language sql stable security invoker set search_path = '' as $$
  select p_status = 'approved' or (p_role = 'guest' and p_status = 'pending' and exists (
    select 1 from public.project100_guest_accounts where profile_id = p_member and revoked_at is null
  ));
$$;

create function public.project100_begin_guest_link(p_link text, p_email text, p_name text, p_referral text)
returns text language plpgsql security invoker set search_path = '' as $$
declare
  referral uuid;
  account public.project100_guest_accounts%rowtype;
begin
  if p_referral is not null then
    select id into referral from public.project100_referral_codes
      where token_hash = p_referral and revoked_at is null and expires_at > now() and use_count < max_uses;
    if not found then return 'invalid_referral'; end if;
  end if;
  select * into account from public.project100_guest_accounts where email = p_email;
  if found then
    if account.revoked_at is not null or not exists (
      select 1 from public.profiles where id = account.profile_id and role = 'guest' and membership_status = 'pending'
    ) then return 'ignore'; end if;
    referral := null;
  else
    if referral is null then return 'ignore'; end if;
    if exists (select 1 from public.profiles where lower(trim(email)) = p_email) then return 'ignore'; end if;
  end if;
  delete from public.project100_guest_links where expires_at <= now();
  insert into public.project100_guest_links(token_hash, email, name, referral_id)
    values (p_link, p_email, p_name, referral);
  return 'send';
end;
$$;

create function public.project100_redeem_guest_link(p_link text, p_session text)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  link public.project100_guest_links%rowtype;
  account public.project100_guest_accounts%rowtype;
  member uuid;
begin
  delete from public.project100_guest_links where token_hash = p_link and expires_at > now()
    returning * into link;
  if not found then return null; end if;
  perform pg_advisory_xact_lock(hashtextextended('project100:' || link.email, 0));
  select * into account from public.project100_guest_accounts where email = link.email;
  if found then
    if account.revoked_at is not null or not exists (
      select 1 from public.profiles where id = account.profile_id and role = 'guest' and membership_status = 'pending'
    ) then return null; end if;
    member := account.profile_id;
  else
    if link.referral_id is null or nullif(trim(link.name), '') is null or exists (
      select 1 from public.profiles where lower(trim(email)) = link.email
    ) then return null; end if;
    update public.project100_referral_codes set use_count = use_count + 1
      where id = link.referral_id and revoked_at is null and expires_at > now() and use_count < max_uses;
    if not found then return null; end if;
    -- Guest profiles have no Supabase Auth identity and no public member email.
    insert into public.profiles(id, full_name, role, membership_status, is_public, notification_prefs)
      values (gen_random_uuid(), link.name, 'guest', 'pending', false,
        '{"showInDirectory":false,"recruiterVisible":false,"allowDirectMessages":false}'::jsonb)
      returning id into member;
    insert into public.project100_guest_accounts(profile_id, email, referral_id)
      values (member, link.email, link.referral_id);
  end if;
  delete from public.project100_guest_sessions where expires_at <= now();
  insert into public.project100_guest_sessions(token_hash, member_id) values (p_session, member);
  return member;
end;
$$;

create function public.project100_guest_profile(p_session text)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'email', a.email, 'full_name', p.full_name, 'membership_status', p.membership_status,
    'notification_prefs', p.notification_prefs, 'created_at', p.created_at
  )
  from public.project100_guest_sessions s join public.project100_guest_accounts a on a.profile_id = s.member_id
  join public.profiles p on p.id = a.profile_id
  where s.token_hash = p_session and s.expires_at > now() and a.revoked_at is null
    and p.role = 'guest' and p.membership_status = 'pending';
$$;

revoke all on function public.project100_member_can_participate(uuid,text,text),
  public.project100_begin_guest_link(text,text,text,text), public.project100_redeem_guest_link(text,text),
  public.project100_guest_profile(text) from public, anon, authenticated;
grant execute on function public.project100_member_can_participate(uuid,text,text),
  public.project100_begin_guest_link(text,text,text,text), public.project100_redeem_guest_link(text,text),
  public.project100_guest_profile(text) to service_role;

-- Keep the existing governance and notification rules for both kinds of participant.

create or replace function public.project100_community_snapshot(p_member uuid, p_group uuid)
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
    where m.member_id = p_member and m.group_id = p_group and public.project100_member_can_participate(p.id, p.role, p.membership_status)
  ) then
    raise exception using errcode = '42501', message = 'Join this community to access its shared tools.';
  end if;

  with eligible as (
    select m.member_id, coalesce(nullif(trim(p.full_name), ''), 'Community member') as name
    from public.project100_support_memberships m
    join public.profiles p on p.id = m.member_id
    where m.group_id = p_group and public.project100_member_can_participate(p.id, p.role, p.membership_status)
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

create or replace function public.project100_community_action(p_member uuid, p_group uuid, p_action text, p_input jsonb)
returns void language plpgsql set search_path = '' as $$
declare
  group_active boolean;
  candidate uuid;
  elected_leader boolean;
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
    where m.member_id = p_member and m.group_id = p_group and public.project100_member_can_participate(p.id, p.role, p.membership_status)
    for share of m, p;
  if not found then
    raise exception using errcode = '42501', message = 'Join this community to access its shared tools.';
  end if;
  if group_active is not true then
    raise exception using errcode = 'P0001', message = 'This community is closed to changes.';
  end if;

  case p_action
    when 'set-goal' then
      -- Use the same eligible-member tally shown on the ballot while holding the group lock.
      with ranked_candidates as (
        select entry->>'id' as member_id,
               dense_rank() over (order by (entry->>'votes')::bigint desc) as position
        from jsonb_array_elements(public.project100_community_snapshot(p_member, p_group)->'candidates') as entries(entry)
        where (entry->>'votes')::bigint > 0
      )
      select count(*) = 1 and bool_and(member_id = p_member::text)
      into elected_leader
      from ranked_candidates where position = 1;

      if elected_leader is not true then
        raise exception using errcode = '42501', message = 'Only the elected community leader can set the goal.';
      end if;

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
        join public.profiles p on p.id = m.member_id and public.project100_member_can_participate(p.id, p.role, p.membership_status)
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

create or replace function public.project100_community_announcement(
  p_actor uuid, p_group uuid, p_input jsonb, p_preview boolean
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_group_active boolean;
  v_group_name text;
  v_id uuid;
  v_subject text := btrim(p_input->>'subject');
  v_body text := btrim(p_input->>'message');
  v_in_app boolean := p_input->'inApp' = 'true'::jsonb;
  v_email boolean := p_input->'email' = 'true'::jsonb;
  v_members uuid[];
  v_opted_in uuid[];
  v_notified integer;
  v_queued integer;
  v_existing public.project100_community_announcements%rowtype;
  v_path text := '/dashboard/me/project100-scholarship/groups/' || p_group::text || '/reminders';
begin
  perform 1 from public.profiles where id = p_actor and role in ('admin', 'superadmin') for share;
  if not found then
    raise exception using errcode = '42501', message = 'Administrator access required.';
  end if;
  select active, name into v_group_active, v_group_name from public.project100_support_groups where id = p_group for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Community not found.';
  end if;
  if p_preview is not true then
    v_id := (p_input->>'requestId')::uuid;
    select * into v_existing from public.project100_community_announcements where id = v_id;
    if found then
      if (v_existing.group_id, v_existing.author_id, v_existing.subject, v_existing.body, v_existing.use_in_app, v_existing.use_email)
         is distinct from (p_group, p_actor, v_subject, v_body, v_in_app, v_email) then
        raise exception using errcode = 'P0001', message = 'This announcement was already used for different details.';
      end if;
      return jsonb_build_object('notified', v_existing.notified_count, 'queued', v_existing.email_count);
    end if;
  end if;
  if v_group_active is not true then
    raise exception using errcode = 'P0001', message = 'This community is closed to new announcements.';
  end if;

  select coalesce(array_agg(p.id order by p.id), '{}'::uuid[]),
         coalesce(array_agg(p.id order by p.id) filter (
           where nullif(btrim(coalesce(p.email, guest.email)), '') is not null
             and p.notification_prefs->'project100CommunityReminders' = 'true'::jsonb
         ), '{}'::uuid[])
  into v_members, v_opted_in
  from public.project100_support_memberships m
  join public.profiles p on p.id = m.member_id
  left join public.project100_guest_accounts guest on guest.profile_id = p.id and guest.revoked_at is null
  where m.group_id = p_group and public.project100_member_can_participate(p.id, p.role, p.membership_status);

  if p_preview is true then
    return jsonb_build_object('groupName', v_group_name, 'members', cardinality(v_members), 'emailOptIns', cardinality(v_opted_in),
      'audienceVersion', md5(v_members::text || ':' || v_opted_in::text));
  end if;
  if v_id is null or v_in_app is null or v_email is null or not (v_in_app or v_email) then
    raise exception using errcode = '22023', message = 'Choose at least one delivery channel.';
  end if;
  if p_input->>'audienceVersion' is distinct from md5(v_members::text || ':' || v_opted_in::text) then
    raise exception using errcode = 'P0001', message = 'The audience changed. Review the recipient counts again.';
  end if;
  v_notified := case when v_in_app then cardinality(v_members) else 0 end;
  v_queued := case when v_email then cardinality(v_opted_in) else 0 end;
  if v_notified + v_queued = 0 then
    raise exception using errcode = 'P0001', message = 'There are no recipients for these delivery channels.';
  end if;

  insert into public.project100_community_announcements
    (id, group_id, author_id, subject, body, use_in_app, use_email, notified_count, email_count)
  values (v_id, p_group, p_actor, v_subject, v_body, v_in_app, v_email, v_notified, v_queued);
  if v_in_app then
    -- The dashboard accepts both UUID and legacy text user_id columns.
    insert into public.user_notifications (user_id, title, body, category, cta_label, cta_url, delivered_at, metadata)
    select n.user_id, v_subject, v_body, 'project100', 'Open community updates', v_path, now(),
           jsonb_build_object('project100GroupId', p_group, 'announcementId', v_id)
    from unnest(v_members) as members(member_id)
    cross join lateral jsonb_populate_record(null::public.user_notifications,
      jsonb_build_object('user_id', members.member_id)) as n;
  end if;
  if v_email then
    insert into public.member_email_outbox (dedupe_key, kind, recipient_id, sender_name, metadata)
    select 'project100-announcement:' || v_id || ':' || recipient_id,
           'project100_community_reminder', recipient_id, 'Project100 team',
           jsonb_build_object('groupId', p_group, 'announcementId', v_id, 'subject', v_subject, 'message', v_body)
    from unnest(v_opted_in) as recipients(recipient_id);
  end if;
  return jsonb_build_object('notified', v_notified, 'queued', v_queued);
end;
$$;
