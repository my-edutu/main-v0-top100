-- Private referrals. Candidate details never enter the community snapshot.
create table public.project100_candidate_referrals (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null,
  member_id uuid not null references public.profiles(id) on delete cascade,
  group_id uuid not null references public.project100_support_groups(id) on delete restrict,
  candidate_name text not null check (length(btrim(candidate_name)) between 1 and 120),
  country text not null check (length(btrim(country)) between 1 and 90),
  state text check (length(state) <= 90),
  community text not null check (length(btrim(community)) between 1 and 120),
  school text not null check (length(btrim(school)) between 1 and 160),
  stage text not null check (stage in ('planned', 'delivered')),
  support text[] not null check (
    cardinality(support) between 1 and 5 and
    support <@ array['fees','books','uniform','transport','other']::text[]
  ),
  story text check (length(story) <= 2000),
  consent_source text not null check (consent_source in ('school', 'organisation', 'guardian')),
  consent_signature text not null check (length(btrim(consent_signature)) between 2 and 120),
  consent_version integer not null check (consent_version = 1),
  consent_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  status text not null default 'submitted' check (status in ('submitted', 'approved', 'verified', 'declined')),
  reviewed_by uuid references public.profiles(id) on delete restrict,
  reviewed_at timestamptz,
  unique (member_id, submission_id),
  check ((status = 'submitted' and reviewed_by is null and reviewed_at is null) or
         (status <> 'submitted' and reviewed_by is not null and reviewed_at is not null))
);

create index project100_candidate_referrals_member_history
  on public.project100_candidate_referrals(member_id, created_at desc);
create index project100_candidate_referrals_review_queue
  on public.project100_candidate_referrals(status, created_at desc);

alter table public.project100_candidate_referrals enable row level security;
revoke all on table public.project100_candidate_referrals from public, anon, authenticated;
grant select, insert, update on table public.project100_candidate_referrals to service_role;
