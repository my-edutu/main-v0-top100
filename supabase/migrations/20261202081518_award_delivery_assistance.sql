-- A dispatch enquiry records a member's approved route separately from paid orders.
create table public.award_delivery_assistance (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.profiles(id) on delete cascade,
  recipient jsonb not null,
  status text not null default 'requested' check (status in ('requested','offered','accepted','closed')),
  route_description text,
  amount_minor bigint check (amount_minor between 1 and 100000000),
  handled_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status not in ('offered','accepted') or (amount_minor is not null and route_description is not null))
);
create unique index award_delivery_assistance_one_active on public.award_delivery_assistance(member_id) where status <> 'closed';
create index award_delivery_assistance_queue on public.award_delivery_assistance(status,created_at,id);
alter table public.award_delivery_assistance enable row level security;
revoke all on public.award_delivery_assistance from public, anon, authenticated;
grant select, insert, update on public.award_delivery_assistance to service_role;
notify pgrst, 'reload schema';
