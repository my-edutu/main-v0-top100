-- Some installations constrain profile roles. Preserve their existing role list
-- and permit Project100's private, pending guest profiles.
do $$
declare
  existing_rule text;
begin
  select pg_get_expr(conbin, conrelid) into existing_rule
    from pg_constraint where conrelid = 'public.profiles'::regclass
    and conname = 'profiles_role_allowed_values' and contype = 'c';
  if existing_rule is not null then
    alter table public.profiles drop constraint profiles_role_allowed_values;
    execute format(
      'alter table public.profiles add constraint profiles_role_allowed_values check ((%s) or (role = ''guest'' and membership_status is not distinct from ''pending'' and is_public is false))',
      existing_rule
    );
  end if;
end;
$$;
