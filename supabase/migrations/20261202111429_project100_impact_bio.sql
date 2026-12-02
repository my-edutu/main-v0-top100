alter table public.project100_support_memberships
  add column impact_bio text not null default '' check (char_length(impact_bio) <= 400);

create or replace function public.project100_shared_profile(p_key uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'name', coalesce(nullif(trim(p.full_name), ''), 'Project100 member'),
    'bio', m.impact_bio, 'avatar', p.avatar_url, 'community', coalesce(g.state, g.country),
    'children', goal.children,
    'stories', coalesce((
      select jsonb_agg(to_jsonb(story) order by story.created_at desc, story.id)
      from (select u.id,u.caption,u.image_path,u.created_at from public.project100_support_updates u
        where u.group_id=m.group_id and u.public_story and not u.members_only
        order by u.created_at desc, u.id limit 24) story
    ), '[]'::jsonb)
  )
  from public.project100_support_memberships m
  join public.profiles p on p.id=m.member_id
  join public.project100_support_groups g on g.id=m.group_id
  left join public.project100_community_goals goal on goal.group_id=m.group_id
  where m.share_key=p_key and
    (p.role in ('admin','superadmin') or public.project100_member_can_participate(p.id,p.role,p.membership_status));
$$;

create or replace function public.project100_guest_profile(p_session text)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'email', a.email, 'full_name', p.full_name, 'avatar_url', p.avatar_url, 'membership_status', p.membership_status,
    'notification_prefs', p.notification_prefs, 'created_at', p.created_at
  )
  from public.project100_guest_sessions s join public.project100_guest_accounts a on a.profile_id = s.member_id
  join public.profiles p on p.id = a.profile_id
  where s.token_hash = p_session and s.expires_at > now() and a.revoked_at is null
    and p.role = 'guest' and p.membership_status = 'pending';
$$;
