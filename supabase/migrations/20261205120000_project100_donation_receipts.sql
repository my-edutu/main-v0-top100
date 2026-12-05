alter table public.member_email_outbox drop constraint member_email_outbox_kind_check,
  add constraint member_email_outbox_kind_check check(kind in ('welcome','direct_message','project100_community_reminder','project100_group_welcome','project100_withdrawal_vote','project100_withdrawal_ready','project100_donation_receipt'));

create function public.claim_member_email_outbox(p_limit integer, p_group_welcome boolean, p_receipts boolean)
returns setof public.member_email_outbox language sql set search_path='' as $$
  with picked as (
    select id from public.member_email_outbox
    where (kind in ('welcome','direct_message','project100_community_reminder') or (p_group_welcome and kind <> 'project100_donation_receipt') or (p_receipts and kind='project100_donation_receipt'))
      and ((status='pending' and available_at<=now()) or (status='processing' and processing_at<now()-interval '5 minutes'))
    order by available_at, created_at for update skip locked limit least(greatest(coalesce(p_limit,25),1),100)
  )
  update public.member_email_outbox j set status='processing', processing_at=now(), attempts=j.attempts+1
  from picked where j.id=picked.id returning j.*;
$$;
revoke all on function public.claim_member_email_outbox(integer,boolean,boolean) from public,anon,authenticated;
grant execute on function public.claim_member_email_outbox(integer,boolean,boolean) to service_role;

-- Workers send only the message types their deployed version understands.
create or replace function public.claim_member_email_outbox(p_limit integer, p_group_welcome boolean)
returns setof public.member_email_outbox language sql set search_path='' as $$
  select * from public.claim_member_email_outbox(p_limit,p_group_welcome,false);
$$;

create function public.project100_queue_donation_receipt() returns trigger language plpgsql set search_path='' as $$
begin
  insert into public.member_email_outbox(dedupe_key,kind,recipient_id,sender_name,metadata)
    values ('project100-receipt:'||new.id,'project100_donation_receipt',new.member_id,'Project100',jsonb_build_object('contributionId',new.id))
    on conflict(dedupe_key) do nothing;
  return new;
end;
$$;
revoke all on function public.project100_queue_donation_receipt() from public,anon,authenticated;
create trigger project100_queue_donation_receipt after update of status on public.project100_support_contributions
for each row when (new.status='paid' and old.status is distinct from new.status)
execute function public.project100_queue_donation_receipt();
