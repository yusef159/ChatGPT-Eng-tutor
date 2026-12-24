create table public.coach_settings (
  owner_id text primary key check (owner_id = 'owner'),
  preferences jsonb not null default '{}'::jsonb check (jsonb_typeof(preferences) = 'object')
);

create table public.coach_achievements (
  owner_id text not null check (owner_id = 'owner'),
  achievement text not null check (char_length(achievement) between 1 and 80),
  earned_on date not null,
  primary key (owner_id, achievement)
);

create table public.coach_weekly_activity (
  owner_id text not null check (owner_id = 'owner'),
  kind text not null check (kind in ('grammar', 'pronunciation')),
  resource text not null check (char_length(resource) between 1 and 140),
  day date not null,
  recorded_at timestamptz not null default now(),
  primary key (owner_id, kind, resource, day)
);

create table public.coach_vocabulary_reviews (
  owner_id text not null check (owner_id = 'owner'),
  resource text not null check (resource ~ '^[a-f0-9]{64}$'),
  day date not null,
  status text not null check (status in ('new', 'learning', 'mastered')),
  completed boolean not null default false,
  recorded_at timestamptz not null default now(),
  primary key (owner_id, resource, day)
);

alter table public.coach_settings enable row level security;
alter table public.coach_achievements enable row level security;
alter table public.coach_weekly_activity enable row level security;
alter table public.coach_vocabulary_reviews enable row level security;

revoke all on public.coach_settings, public.coach_achievements, public.coach_weekly_activity, public.coach_vocabulary_reviews
  from public, anon, authenticated, service_role;
grant select, insert, update on public.coach_settings, public.coach_vocabulary_reviews to service_role;
grant select, insert on public.coach_achievements, public.coach_weekly_activity to service_role;

create function public.coach_patch_settings(profile text, patch jsonb)
returns jsonb language sql security invoker set search_path = ''
as $$
  insert into public.coach_settings as stored (owner_id, preferences)
  values (profile, patch)
  on conflict (owner_id) do update
    set preferences = stored.preferences || excluded.preferences
  returning preferences;
$$;

create function public.coach_record_vocabulary(profile text, item text, review_day date, next_status text, did_review boolean)
returns void language sql security invoker set search_path = ''
as $$
  insert into public.coach_vocabulary_reviews as stored (owner_id, resource, day, status, completed)
  values (profile, item, review_day, next_status, did_review)
  on conflict (owner_id, resource, day) do update set
    status = excluded.status, completed = stored.completed or excluded.completed, recorded_at = clock_timestamp();
$$;

revoke all on function public.coach_patch_settings(text, jsonb) from public, anon, authenticated;
revoke all on function public.coach_record_vocabulary(text, text, date, text, boolean) from public, anon, authenticated;
grant execute on function public.coach_patch_settings(text, jsonb) to service_role;
grant execute on function public.coach_record_vocabulary(text, text, date, text, boolean) to service_role;
