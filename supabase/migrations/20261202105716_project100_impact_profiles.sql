alter table public.project100_support_memberships add column share_key uuid unique;
alter table public.project100_support_updates add column public_story boolean not null default false,
  add constraint project100_story_visibility check (not (public_story and members_only));

create function public.project100_shared_profile(p_key uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'name', coalesce(nullif(trim(p.full_name), ''), 'Project100 member'),
    'avatar', p.avatar_url, 'community', coalesce(g.state, g.country),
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
revoke all on function public.project100_shared_profile(uuid) from public, anon, authenticated;
grant execute on function public.project100_shared_profile(uuid) to service_role;
