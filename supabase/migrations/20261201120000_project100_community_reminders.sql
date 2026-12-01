-- Project100 community reminder jobs use the existing durable member email queue.
-- The server-authored metadata identifies the community for delivery checks.

alter table public.member_email_outbox
  add column if not exists metadata jsonb not null default '{}'::jsonb;

alter table public.member_email_outbox
  drop constraint if exists member_email_outbox_kind_check;

alter table public.member_email_outbox
  add constraint member_email_outbox_kind_check
  check (kind in ('welcome', 'direct_message', 'project100_community_reminder'));

alter table public.member_email_outbox
  drop constraint if exists member_email_outbox_dm_conversation_check;

alter table public.member_email_outbox
  add constraint member_email_outbox_dm_conversation_check
  check (
    (kind = 'direct_message' and conversation_id is not null)
    or (kind in ('welcome', 'project100_community_reminder') and conversation_id is null)
  );

create index member_email_outbox_project100_cooldown
  on public.member_email_outbox (recipient_id, (metadata->>'groupId'), created_at desc)
  where kind = 'project100_community_reminder';

create function public.enqueue_project100_community_reminders(p_actor uuid, p_group uuid)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  group_active boolean;
  actor_name text;
  eligible_count integer;
  queued_count integer;
begin
  -- The group lock makes the rolling cooldown safe under simultaneous requests.
  select active into group_active
  from public.project100_support_groups where id = p_group for update;

  select coalesce(nullif(trim(p.full_name), ''), 'A group member') into actor_name
  from public.project100_support_memberships m
  join public.profiles p on p.id = m.member_id
  where m.member_id = p_actor and m.group_id = p_group and p.membership_status = 'approved'
  for share of m, p;

  if not found then
    raise exception using errcode = '42501', message = 'Join this community before sending reminders.';
  end if;
  if group_active is not true then
    raise exception using errcode = 'P0001', message = 'This community is closed to reminders.';
  end if;

  with eligible as materialized (
    select p.id from public.project100_support_memberships m
    join public.profiles p on p.id = m.member_id
    where m.group_id = p_group and m.member_id <> p_actor
      and p.membership_status = 'approved' and nullif(trim(p.email), '') is not null
      and p.notification_prefs->'project100CommunityReminders' = 'true'::jsonb
  ), queued as (
    insert into public.member_email_outbox (dedupe_key, kind, recipient_id, sender_name, metadata)
    select 'project100-community:' || gen_random_uuid(), 'project100_community_reminder', e.id, actor_name,
      jsonb_build_object('groupId', p_group)
    from eligible e
    where not exists (
      select 1 from public.member_email_outbox o
      where o.kind = 'project100_community_reminder' and o.recipient_id = e.id
        and o.metadata->>'groupId' = p_group::text and o.created_at > now() - interval '7 days'
    )
    returning id
  )
  select (select count(*) from eligible), (select count(*) from queued) into eligible_count, queued_count;

  return jsonb_build_object('queued', queued_count, 'onCooldown', eligible_count > 0 and queued_count = 0);
end;
$$;

revoke all on function public.enqueue_project100_community_reminders(uuid, uuid) from public, anon, authenticated;
grant execute on function public.enqueue_project100_community_reminders(uuid, uuid) to service_role;
