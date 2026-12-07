-- Preserve existing group IDs, slugs, ordering, memberships and funding history.
-- Older admin clients can still open countries through this function.
create or replace function public.configure_project100_countries(p_countries text[])
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if coalesce(cardinality(p_countries), 0) = 0 or exists (
    select 1 from unnest(p_countries) as requested(country)
    where country is null or btrim(country) = '' or country = 'Nigeria'
  ) or (select count(distinct country) from unnest(p_countries) as requested(country)) <> cardinality(p_countries) then
    raise exception 'Choose distinct country destinations outside Nigeria';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('project100-country-configuration', 0));

  insert into public.project100_support_groups as existing (slug, name, country)
  select 'country-' || trim(both '-' from regexp_replace(
    translate(lower(country), 'ãéôí', 'aeoi'), '[^a-z0-9]+', '-', 'g'
  )), country || ' impact group', country
  from unnest(p_countries) as requested(country)
  on conflict (country, (coalesce(state, ''))) do update
    set active = true
    where not existing.active;
end;
$$;

revoke all on function public.configure_project100_countries(text[]) from public, anon, authenticated;
grant execute on function public.configure_project100_countries(text[]) to service_role;

-- UN African Group members. Nigeria is represented by its existing 36 states and FCT.
-- https://www.un.org/dgacm/en/content/regional-groups
select public.configure_project100_countries(array[
  'Algeria',
  'Angola',
  'Benin',
  'Botswana',
  'Burkina Faso',
  'Burundi',
  'Cabo Verde',
  'Cameroon',
  'Central African Republic',
  'Chad',
  'Comoros',
  'Côte d''Ivoire',
  'Democratic Republic of the Congo',
  'Djibouti',
  'Egypt',
  'Equatorial Guinea',
  'Eritrea',
  'Eswatini',
  'Ethiopia',
  'Gabon',
  'Gambia',
  'Ghana',
  'Guinea',
  'Guinea-Bissau',
  'Kenya',
  'Lesotho',
  'Liberia',
  'Libya',
  'Madagascar',
  'Malawi',
  'Mali',
  'Mauritania',
  'Mauritius',
  'Morocco',
  'Mozambique',
  'Namibia',
  'Niger',
  'Republic of the Congo',
  'Rwanda',
  'Senegal',
  'Seychelles',
  'Sierra Leone',
  'Somalia',
  'South Africa',
  'South Sudan',
  'Sudan',
  'São Tomé and Príncipe',
  'Tanzania',
  'Togo',
  'Tunisia',
  'Uganda',
  'Zambia',
  'Zimbabwe'
]);
