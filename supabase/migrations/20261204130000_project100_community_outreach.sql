-- Store invite links outside the public group snapshot.
create table public.project100_group_contacts (
  group_id uuid primary key references public.project100_support_groups(id),
  whatsapp_url text not null check (whatsapp_url ~ '^https://chat[.]whatsapp[.]com/[A-Za-z0-9_-]{10,80}$')
);
alter table public.project100_group_contacts enable row level security;
revoke all on public.project100_group_contacts from public,anon,authenticated;
grant select,insert,update,delete on public.project100_group_contacts to service_role;

alter table public.member_email_outbox drop constraint member_email_outbox_kind_check,
  drop constraint member_email_outbox_dm_conversation_check,
  add constraint member_email_outbox_kind_check check(kind in ('welcome','direct_message','project100_community_reminder','project100_group_welcome','project100_withdrawal_vote','project100_withdrawal_ready')),
  add constraint member_email_outbox_dm_conversation_check check ((kind='direct_message')=(conversation_id is not null));

-- Old workers can continue processing the kinds they understand during a rollout.
create function public.claim_member_email_outbox(p_limit integer, p_group_welcome boolean)
returns setof public.member_email_outbox language sql set search_path='' as $$
  with picked as (
    select id from public.member_email_outbox
    where (kind in ('welcome','direct_message','project100_community_reminder') or p_group_welcome)
      and ((status='pending' and available_at<=now()) or (status='processing' and processing_at<now()-interval '5 minutes'))
    order by available_at, created_at for update skip locked limit least(greatest(coalesce(p_limit,25),1),100)
  )
  update public.member_email_outbox j set status='processing', processing_at=now(), attempts=j.attempts+1
  from picked where j.id=picked.id returning j.*;
$$;
revoke all on function public.claim_member_email_outbox(integer,boolean) from public,anon,authenticated;
grant execute on function public.claim_member_email_outbox(integer,boolean) to service_role;
create or replace function public.claim_member_email_outbox(p_limit integer default 25)
returns setof public.member_email_outbox language sql set search_path='' as $$
  select * from public.claim_member_email_outbox(p_limit,false);
$$;

create function public.project100_queue_group_welcome() returns trigger language plpgsql set search_path='' as $$
begin
  if tg_op='UPDATE' and new.group_id=old.group_id then return new; end if;
  insert into public.member_email_outbox(dedupe_key,kind,recipient_id,sender_name,metadata)
    values ('p100-welcome:'||new.member_id||':'||new.group_id,'project100_group_welcome',new.member_id,'Project100',
      jsonb_build_object('groupId',new.group_id))
    on conflict(dedupe_key) do nothing;
  return new;
end;
$$;
revoke all on function public.project100_queue_group_welcome() from public,anon,authenticated;
create trigger project100_group_welcome after insert or update of group_id on public.project100_support_memberships
for each row execute function public.project100_queue_group_welcome();

-- Correct a participant's group without carrying their old group's public profile or elected office.
create function public.project100_assign_participant(p_actor uuid,p_member uuid,p_group uuid,p_previous uuid)
returns void language plpgsql set search_path='' as $$
begin
  if not exists(select 1 from public.profiles where id=p_actor and role in ('admin','superadmin')) then
    raise insufficient_privilege;
  end if;
  if not exists(select 1 from public.project100_support_groups where id=p_group and active
    and (state is not null or country<>'Nigeria')) then raise exception 'Choose an open community.'; end if;
  if not exists(select 1 from public.project100_admin_participants where id=p_member) then
    raise exception 'Participant not found.'; end if;
  perform 1 from public.profiles where id=p_member for update;
  if (select group_id from public.project100_support_memberships where member_id=p_member) is distinct from p_previous then
    raise exception 'Membership changed. Reload the participant.'; end if;
  if p_previous=p_group then return; end if;
  if p_previous is not null then
    delete from public.project100_community_votes where group_id=p_previous and (voter_id=p_member or candidate_id=p_member);
    delete from public.project100_community_candidates where group_id=p_previous and member_id=p_member;
  end if;
  insert into public.project100_support_memberships(member_id,group_id,residence_country) values(p_member,p_group,'Unspecified')
    on conflict(member_id) do update set group_id=excluded.group_id,joined_at=now(),share_key=null,impact_bio='';
end;
$$;
revoke all on function public.project100_assign_participant(uuid,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.project100_assign_participant(uuid,uuid,uuid,uuid) to service_role;
