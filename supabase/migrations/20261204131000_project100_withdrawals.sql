create table public.project100_withdrawals (
  id uuid primary key, group_id uuid not null references public.project100_support_groups(id),
  amount_minor bigint not null check(amount_minor between 1 and 100000000000),
  currency text not null check(currency in ('NGN','USD')), purpose text not null check(length(trim(purpose)) between 5 and 500),
  payee text not null check(length(trim(payee)) between 2 and 150),
  bank text not null check(length(trim(bank)) between 2 and 150), last_four text not null,
  status text not null default 'voting' check(status in ('voting','authorized','processing','paid','delivered','cancelled')),
  created_by uuid not null references public.profiles(id), created_at timestamptz not null default now(),
  authorized_by uuid references public.profiles(id), authorized_at timestamptz,
  processing_by uuid references public.profiles(id), paid_by uuid references public.profiles(id), paid_at timestamptz, payment_reference text
);
create index on public.project100_withdrawals(group_id,created_at desc);
create unique index project100_withdrawal_reference on public.project100_withdrawals(currency,lower(trim(payment_reference))) where payment_reference is not null;
create table public.project100_withdrawal_voters (
  request_id uuid not null references public.project100_withdrawals(id), donor_id uuid not null references public.profiles(id),
  approved boolean, voted_at timestamptz, primary key(request_id,donor_id)
);
alter table public.project100_withdrawals enable row level security;
alter table public.project100_withdrawal_voters enable row level security;
revoke all on public.project100_withdrawals,public.project100_withdrawal_voters from public,anon,authenticated;
grant select,insert,update on public.project100_withdrawals,public.project100_withdrawal_voters to service_role;

-- Bank details never appear in list responses, notifications, emails or public reports.
create table public.project100_receiving_accounts(
  request_id uuid primary key references public.project100_withdrawals(id),
  account_number text not null check(account_number ~ '^[A-Z0-9]{6,34}$')
);
alter table public.project100_receiving_accounts enable row level security;
revoke all on public.project100_receiving_accounts from public,anon,authenticated;
grant select,insert on public.project100_receiving_accounts to service_role;

create function public.project100_is_group_head(p_actor uuid,p_group uuid)
returns boolean language plpgsql stable set search_path='' as $$
begin
  if not exists(select 1 from public.project100_support_memberships m join public.profiles p on p.id=m.member_id
    join public.project100_support_groups g on g.id=m.group_id and g.active
    where m.member_id=p_actor and m.group_id=p_group and public.project100_member_can_participate(p.id,p.role,p.membership_status))
  then return false; end if;
  return (with ranks as (
    select entry->>'id' as id,dense_rank() over(order by (entry->>'votes')::bigint desc) as place
    from jsonb_array_elements(public.project100_community_snapshot(p_actor,p_group)->'candidates') e(entry)
    where (entry->>'votes')::bigint>0
  ) select count(*)=1 and bool_and(id=p_actor::text) from ranks where place=1);
end;
$$;

create function public.project100_available_funds(p_group uuid,p_currency text) returns bigint language sql stable set search_path='' as $$
 select coalesce((select sum(amount_minor) from public.project100_support_contributions where group_id=p_group and currency=p_currency and status='paid' and paid_at is not null),0)
 -coalesce((select sum(amount_minor) from public.project100_support_spending where group_id=p_group and currency=p_currency),0)
 -coalesce((select sum(amount_minor) from public.project100_withdrawals where group_id=p_group and currency=p_currency and status in ('authorized','processing','paid')),0);
$$;
-- All existing delivery-record paths share the same reservation lock.
create function public.project100_check_delivery_funds() returns trigger language plpgsql set search_path='' as $$
begin
  perform 1 from public.project100_support_groups where id=new.group_id for update;
  if exists(select 1 from public.project100_withdrawals r where r.id=new.idempotency_key and r.status='delivered'
    and (r.group_id,r.currency,r.amount_minor)=(new.group_id,new.currency,new.amount_minor)) then return new; end if;
  if new.amount_minor>public.project100_available_funds(new.group_id,new.currency) then
    raise exception 'Not enough unreserved support in this currency.'; end if;
  return new;
end;
$$;
create trigger project100_delivery_funds before insert on public.project100_support_spending
for each row execute function public.project100_check_delivery_funds();

create function public.project100_withdrawal_action(p_actor uuid,p_group uuid,p_input jsonb)
returns void language plpgsql set search_path='' as $$
declare
  op text:=p_input->>'action'; rid uuid:=(p_input->>'id')::uuid;
  r public.project100_withdrawals%rowtype; voters integer; yes_votes integer; active_group boolean;
begin
  if op in ('claim','paid','delivered','cancel') and not exists(select 1 from public.profiles where id=p_actor and role in ('admin','superadmin')) then
    raise insufficient_privilege; end if;
  select active into active_group from public.project100_support_groups where id=p_group for update;
  if not found then raise exception 'Community unavailable.'; end if;
  select * into r from public.project100_withdrawals where id=rid for update;
  if op='request' then
    if not public.project100_is_group_head(p_actor,p_group) then
      raise exception using errcode='42501',message='Only the elected community head can request a withdrawal.'; end if;
    if r.id is not null then
      if (r.group_id,r.created_by,r.currency,r.amount_minor,r.purpose,r.payee,r.bank,(select account_number from public.project100_receiving_accounts where request_id=rid)) is distinct from
        (p_group,p_actor,p_input->>'currency',(p_input->>'amountMinor')::bigint,p_input->>'purpose',p_input->>'payee',p_input->>'bank',p_input->>'account') then
        raise exception 'Request already used.'; end if;
      return;
    end if;
    if not active_group then raise exception 'Community is closed.'; end if;
    if (p_input->>'amountMinor')::bigint>public.project100_available_funds(p_group,p_input->>'currency') then
      raise exception 'Amount exceeds available funds.'; end if;
    insert into public.project100_withdrawals(id,group_id,created_by,currency,amount_minor,purpose,payee,bank,last_four)
      values(rid,p_group,p_actor,p_input->>'currency',(p_input->>'amountMinor')::bigint,p_input->>'purpose',p_input->>'payee',p_input->>'bank',right(p_input->>'account',4));
    insert into public.project100_receiving_accounts values(rid,p_input->>'account');
    insert into public.project100_withdrawal_voters(request_id,donor_id)
      select distinct rid,member_id from public.project100_support_contributions
      where group_id=p_group and status='paid' and paid_at is not null;
    if not found then raise exception 'No confirmed donors can vote.'; end if;
    insert into public.user_notifications(user_id,title,body,category,cta_label,cta_url,delivered_at,metadata)
      select n.user_id,'A Project100 withdrawal needs your vote',p_input->>'purpose','project100','Review withdrawal',
      '/dashboard/me/project100-scholarship/groups/'||p_group||'/support',now(),jsonb_build_object('withdrawalId',rid,'project100GroupId',p_group)
      from public.project100_withdrawal_voters v cross join lateral jsonb_populate_record(null::public.user_notifications,
        jsonb_build_object('user_id',v.donor_id)) n where v.request_id=rid;
    insert into public.member_email_outbox(dedupe_key,kind,recipient_id,sender_name,metadata)
      select 'p100-vote:'||rid||':'||donor_id,'project100_withdrawal_vote',donor_id,'Project100',
        jsonb_build_object('withdrawalId',rid,'groupId',p_group)
      from public.project100_withdrawal_voters where request_id=rid;
    return;
  end if;
  if r.group_id is distinct from p_group then raise exception 'Withdrawal unavailable.'; end if;
  if op='vote' and r.status='voting' then
    update public.project100_withdrawal_voters set approved=(p_input->>'approve')::boolean,voted_at=now()
      where request_id=rid and donor_id=p_actor;
    if not found then raise insufficient_privilege; end if;
    select count(*),count(*) filter(where approved) into voters,yes_votes from public.project100_withdrawal_voters where request_id=rid;
    if voters=0 or yes_votes*10<7*voters then return; end if;
    if r.amount_minor>public.project100_available_funds(p_group,r.currency) then raise exception 'Amount exceeds available funds.'; end if;
    update public.project100_withdrawals set status='authorized',authorized_by=p_actor,authorized_at=now() where id=rid;
    insert into public.user_notifications(user_id,title,body,category,cta_label,cta_url,delivered_at,metadata)
      select n.user_id,'Project100 withdrawal approved','Donors approved a withdrawal for manual payment through Bachs.',
        'project100','Review payment','/admin/project100-scholarship/communities/'||p_group||'?task=withdrawals',now(),
        jsonb_build_object('withdrawalId',rid)
      from public.profiles p cross join lateral jsonb_populate_record(null::public.user_notifications,jsonb_build_object('user_id',p.id)) n
      where p.role in ('admin','superadmin');
    insert into public.member_email_outbox(dedupe_key,kind,recipient_id,sender_name,metadata)
      select 'p100-ready:'||rid||':'||id,'project100_withdrawal_ready',id,'Project100',jsonb_build_object('withdrawalId',rid,'groupId',p_group)
      from public.profiles where role in ('admin','superadmin');
  elsif op='cancel' and r.status='voting' then
    update public.project100_withdrawals set status='cancelled' where id=rid;
  elsif op='claim' and r.status='authorized' then
    update public.project100_withdrawals set status='processing',processing_by=p_actor where id=rid;
  elsif op='claim' and r.status='processing' and r.processing_by=p_actor then return;
  elsif op='paid' and r.status='processing' and r.processing_by=p_actor then
    if length(trim(coalesce(p_input->>'reference',''))) not between 5 and 200 then raise exception 'Enter the payment reference.'; end if;
    update public.project100_withdrawals set status='paid',paid_by=p_actor,paid_at=now(),payment_reference=trim(p_input->>'reference') where id=rid;
  elsif op='delivered' and r.status='paid' then
    if length(trim(coalesce(p_input->>'evidence',''))) not between 5 and 1000 then raise exception 'Enter delivery evidence.'; end if;
    update public.project100_withdrawals set status='delivered' where id=rid;
    insert into public.project100_support_spending(group_id,amount_minor,currency,description,evidence,created_by,idempotency_key)
      values(p_group,r.amount_minor,r.currency,r.purpose,p_input->>'evidence',p_actor,r.id);
  elsif op='delivered' and r.status='delivered' and exists(select 1 from public.project100_support_spending where
    idempotency_key=rid and evidence=p_input->>'evidence') then return;
  elsif op='paid' and r.status='paid' and r.payment_reference=trim(p_input->>'reference') then return;
  else raise exception 'This withdrawal has changed. Refresh before continuing.'; end if;
end;
$$;
create function public.project100_withdrawal_list(p_actor uuid,p_group uuid) returns jsonb language sql stable set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc),'[]') from (
   select r.id,r.purpose,r.payee,r.bank,r.last_four,r.amount_minor,r.currency,r.status,r.created_at, r.processing_by=p_actor as handling,
     count(*) as donors,count(*) filter(where v.approved) as approvals,
     bool_or(v.donor_id=p_actor) as eligible,bool_or(v.approved) filter(where v.donor_id=p_actor) as vote
   from public.project100_withdrawals r join public.project100_withdrawal_voters v on v.request_id=r.id
   where r.group_id=p_group and (r.created_by=p_actor or exists(select 1 from public.profiles where id=p_actor and role in ('admin','superadmin'))
     or exists(select 1 from public.project100_withdrawal_voters mine where mine.request_id=r.id and mine.donor_id=p_actor))
   group by r.id
 ) q;
$$;
revoke all on function public.project100_available_funds(uuid,text),public.project100_check_delivery_funds(),
 public.project100_withdrawal_action(uuid,uuid,jsonb),public.project100_withdrawal_list(uuid,uuid) from public,anon,authenticated;
grant execute on function public.project100_available_funds(uuid,text),public.project100_withdrawal_action(uuid,uuid,jsonb),
 public.project100_withdrawal_list(uuid,uuid) to service_role;

revoke all on function public.project100_is_group_head(uuid,uuid) from public,anon,authenticated;
grant execute on function public.project100_is_group_head(uuid,uuid) to service_role;
