alter table public.project100_guest_links add column residence_country text;
alter table public.project100_guest_accounts add column residence_country text;

drop function public.project100_begin_guest_link(text,text,text,text);
create or replace function public.project100_begin_guest_link(p_link text, p_email text, p_name text, p_referral text, p_country text default null)
returns text language plpgsql security invoker set search_path = '' as $$
declare
  referral uuid;
  account public.project100_guest_accounts%rowtype;
begin
  if exists (select 1 from public.awardees where lower(trim(email)) = p_email)
    or exists (select 1 from public.profiles where lower(trim(email)) = p_email and role <> 'guest')
    then return 'awardee'; end if;
  if p_referral is not null then
    select id into referral from public.project100_referral_codes
      where token_hash = p_referral and revoked_at is null and expires_at > now();
    if not found then return 'invalid_referral'; end if;
  end if;
  select * into account from public.project100_guest_accounts where email = p_email;
  if found then
    if account.revoked_at is not null or not exists (
      select 1 from public.profiles where id = account.profile_id and role = 'guest' and membership_status = 'pending'
    ) then return 'ignore'; end if;
    referral := null;
    p_name := null;
  else
    -- A sign-in request has no name and can only reopen an existing account.
    if nullif(trim(p_name), '') is null then return 'ignore'; end if;
    if exists (select 1 from public.profiles where lower(trim(email)) = p_email) then return 'ignore'; end if;
  end if;
  delete from public.project100_guest_links where expires_at <= now();
  insert into public.project100_guest_links(token_hash, email, name, referral_id, residence_country)
    values (p_link, p_email, p_name, referral, p_country);
  return 'send';
end;
$$;

create or replace function public.project100_redeem_guest_link(p_link text, p_session text)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  link public.project100_guest_links%rowtype;
  account public.project100_guest_accounts%rowtype;
  member uuid;
  inviter uuid;
begin
  delete from public.project100_guest_links where token_hash = p_link and expires_at > now()
    returning * into link;
  if not found then return null; end if;
  perform pg_advisory_xact_lock(hashtextextended('project100:' || link.email, 0));
  if exists (select 1 from public.awardees where lower(trim(email)) = link.email)
    or exists (select 1 from public.profiles where lower(trim(email)) = link.email and role <> 'guest')
    then return null; end if;
  select * into account from public.project100_guest_accounts where email = link.email;
  if found then
    if account.revoked_at is not null or not exists (
      select 1 from public.profiles where id = account.profile_id and role = 'guest' and membership_status = 'pending'
    ) then return null; end if;
    member := account.profile_id;
  else
    if nullif(trim(link.name), '') is null or exists (
      select 1 from public.profiles where lower(trim(email)) = link.email
    ) then return null; end if;
    if link.referral_id is not null then
      update public.project100_referral_codes set use_count = use_count + 1
        where id = link.referral_id and revoked_at is null and expires_at > now()
        returning created_by into inviter;
      if not found then return null; end if;
    end if;
    -- Guest profiles have no Supabase Auth identity and no public member email.
    insert into public.profiles(id, full_name, role, membership_status, is_public, notification_prefs)
      values (gen_random_uuid(), link.name, 'guest', 'pending', false,
        '{"showInDirectory":false,"recruiterVisible":false,"allowDirectMessages":false}'::jsonb)
      returning id into member;
    insert into public.project100_guest_accounts(profile_id, email, referral_id, residence_country)
      values (member, link.email, link.referral_id, link.residence_country);
    if inviter is not null then
      insert into public.project100_support_memberships(member_id, group_id, residence_country)
        select member, g.id, coalesce(link.residence_country, 'Unspecified')
        from public.project100_support_memberships m
        join public.project100_support_groups g on g.id = m.group_id
        where m.member_id = inviter and g.active
          and ((g.country = 'Nigeria' and nullif(trim(g.state), '') is not null)
            or (g.country <> 'Nigeria' and g.state is null));
    end if;
  end if;
  delete from public.project100_guest_sessions where expires_at <= now();
  insert into public.project100_guest_sessions(token_hash, member_id) values (p_session, member);
  return member;
end;
$$;

revoke all on function public.project100_begin_guest_link(text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.project100_begin_guest_link(text,text,text,text,text) to service_role;
