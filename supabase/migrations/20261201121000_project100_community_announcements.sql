-- Reuse the dashboard inbox and the member email outbox for scoped announcements.
create table public.project100_community_announcements (
  id uuid primary key,
  group_id uuid not null references public.project100_support_groups(id) on delete restrict,
  author_id uuid not null references public.profiles(id) on delete restrict,
  subject text not null check (length(btrim(subject)) between 1 and 120 and subject !~ '[[:cntrl:]]'),
  body text not null check (length(btrim(body)) between 1 and 2000),
  use_in_app boolean not null,
  use_email boolean not null,
  notified_count integer not null default 0,
  email_count integer not null default 0,
  created_at timestamptz not null default now(),
  check (use_in_app or use_email)
);
create index on public.project100_community_announcements(group_id, created_at desc);
alter table public.project100_community_announcements enable row level security;
revoke all on table public.project100_community_announcements from public, anon, authenticated;
grant select, insert, update on table public.project100_community_announcements to service_role;

create function public.project100_community_announcement(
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
           where nullif(btrim(p.email), '') is not null
             and p.notification_prefs->'project100CommunityReminders' = 'true'::jsonb
         ), '{}'::uuid[])
  into v_members, v_opted_in
  from public.project100_support_memberships m
  join public.profiles p on p.id = m.member_id
  where m.group_id = p_group and p.membership_status = 'approved';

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
revoke all on function public.project100_community_announcement(uuid, uuid, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.project100_community_announcement(uuid, uuid, jsonb, boolean) to service_role;

-- Photos uploaded from the member journey stay inside that community.
alter table public.project100_support_updates add column members_only boolean not null default false;

create or replace function public.project100_impact_snapshot(p_member uuid,p_group uuid default null,p_admin boolean default false)
returns jsonb language sql stable set search_path = public as $$
with raised as (select group_id,currency,sum(amount_minor) amount from project100_support_contributions where status='paid' group by group_id,currency),
spent as (select group_id,currency,sum(amount_minor) amount from project100_support_spending group by group_id,currency)
select jsonb_build_object(
 'groups',coalesce((select jsonb_agg(to_jsonb(g)||jsonb_build_object(
   'raised',jsonb_build_object('NGN',coalesce((select amount from raised where group_id=g.id and currency='NGN'),0),'USD',coalesce((select amount from raised where group_id=g.id and currency='USD'),0)),
   'spent',jsonb_build_object('NGN',coalesce((select amount from spent where group_id=g.id and currency='NGN'),0),'USD',coalesce((select amount from spent where group_id=g.id and currency='USD'),0)),
   'members',(select count(*) from project100_support_memberships where group_id=g.id)) order by sort_order,name) from project100_support_groups g),'[]'::jsonb),
 'membership',(select jsonb_build_object('group_id',group_id,'residence_country',residence_country,'residence_state',residence_state) from project100_support_memberships where member_id=p_member),
 'projects',coalesce((select jsonb_agg(to_jsonb(p) order by created_at desc) from project100_support_projects p where group_id=p_group),'[]'::jsonb),
 'supporters',coalesce((select jsonb_agg(to_jsonb(c) order by paid_at desc) from (select id,group_id,case when anonymous then 'Anonymous supporter' else display_name end display_name,amount_minor,currency,paid_at from project100_support_contributions where group_id=p_group and status='paid' order by paid_at desc limit 100) c),'[]'::jsonb),
 'updates',coalesce((select jsonb_agg(to_jsonb(u) order by created_at desc) from (select id,group_id,author_id,author_name,caption,image_path,created_at from project100_support_updates where group_id=p_group and (not members_only or p_admin or exists (
    select 1 from project100_support_memberships m where m.member_id=p_member and m.group_id=p_group
   )) order by created_at desc limit 100) u),'[]'::jsonb),
 'spending',coalesce((select jsonb_agg(to_jsonb(s) order by created_at desc) from (select id,group_id,project_id,amount_minor,currency,description,case when p_admin then evidence else null end evidence,created_at from project100_support_spending where group_id=p_group order by created_at desc limit 100) s),'[]'::jsonb),
 'contributions',coalesce((select jsonb_agg(to_jsonb(c) order by created_at desc) from (select id,group_id,amount_minor,currency,status,display_name,case when p_admin then donor_name else null end donor_name,case when p_admin then reference else null end reference,case when p_admin then charge_id else null end charge_id,created_at,paid_at from project100_support_contributions where (p_admin and group_id=p_group) or (not p_admin and member_id=p_member) order by created_at desc limit 100) c),'[]'::jsonb),
 'totals',jsonb_build_object('raised',jsonb_build_object('NGN',coalesce((select sum(amount) from raised where currency='NGN'),0),'USD',coalesce((select sum(amount) from raised where currency='USD'),0)),
 'spent',jsonb_build_object('NGN',coalesce((select sum(amount) from spent where currency='NGN'),0),'USD',coalesce((select sum(amount) from spent where currency='USD'),0)))
);
$$;
