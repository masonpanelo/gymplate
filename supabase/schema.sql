-- GymPlate database schema
-- Run once in Supabase: Dashboard → SQL Editor → New query → paste this file → Run.
-- Every table is protected by row-level security: a signed-in user can only read and write their own rows.

create extension if not exists pgcrypto;

-- Profile, goals and current targets (one row per user; id = auth user id)
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null default '',
  sex text not null check (sex in ('male','female')),
  age int not null check (age between 13 and 100),
  height_in numeric not null check (height_in > 0),
  activity text not null default 'moderate',
  training_days int not null default 4,
  phase text not null check (phase in ('bulk','cut','maintain')),
  target_rate numeric not null default 0,
  calorie_target int not null,
  protein_g int not null,
  carbs_g int not null,
  fat_g int not null,
  last_adjustment_at timestamptz,
  created_at timestamptz not null default now()
);

-- Bulk / cut / maintain phases (history, used to group progress photos)
create table if not exists public.phases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  type text not null check (type in ('bulk','cut','maintain')),
  start_date date not null,
  end_date date,
  target_rate numeric not null default 0
);

-- Custom foods the user created (macros per serving)
create table if not exists public.foods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  source text not null default 'custom',
  source_id text,
  name text not null,
  brand text,
  serving_label text not null,
  calories numeric not null default 0,
  protein numeric not null default 0,
  carbs numeric not null default 0,
  fat numeric not null default 0,
  created_at timestamptz not null default now()
);

-- Food diary entries (macros per serving copied from the food at log time)
create table if not exists public.food_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  log_date date not null,
  logged_at timestamptz not null default now(),
  meal text not null check (meal in ('breakfast','lunch','dinner','snacks')),
  source text not null,
  source_id text,
  name text not null,
  brand text,
  serving_label text not null,
  servings numeric not null default 1 check (servings > 0),
  calories numeric not null default 0,
  protein numeric not null default 0,
  carbs numeric not null default 0,
  fat numeric not null default 0
);
create index if not exists food_logs_user_date on public.food_logs (user_id, log_date);
create index if not exists food_logs_user_time on public.food_logs (user_id, logged_at);

-- Supplement checklist
create table if not exists public.supplements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  dose text not null default '',
  sort int not null default 0
);

create table if not exists public.supplement_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  supplement_id uuid not null references public.supplements on delete cascade,
  log_date date not null,
  taken_at timestamptz not null default now(),
  unique (supplement_id, log_date)
);

-- Workouts and their key-lift top sets
create table if not exists public.workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  workout_date date not null,
  start_time timestamptz not null,
  end_time timestamptz not null,
  split text not null default 'Other',
  notes text,
  calories_burned int not null default 0
);
create index if not exists workouts_user_date on public.workouts (user_id, workout_date);

create table if not exists public.lift_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  workout_id uuid not null references public.workouts on delete cascade,
  exercise text not null,
  weight numeric not null check (weight > 0),
  reps int not null check (reps > 0),
  e1rm numeric not null
);

-- Daily weigh-ins (one per day)
create table if not exists public.weigh_ins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  weigh_date date not null,
  weight numeric not null check (weight > 0),
  unique (user_id, weigh_date)
);

-- Progress photo metadata (image files live in the progress-photos storage bucket)
create table if not exists public.photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  taken_on date not null,
  pose text not null check (pose in ('front','side','back')),
  phase_id uuid references public.phases on delete set null,
  storage_path text not null
);

-- Row-level security
alter table public.profiles enable row level security;
drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles for all using (id = auth.uid()) with check (id = auth.uid());

do $$
declare t text;
begin
  foreach t in array array['phases','foods','food_logs','supplements','supplement_logs','workouts','lift_sets','weigh_ins','photos'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('create policy "own rows" on public.%I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;

-- Private storage bucket for photos; each user can only touch files under their own user-id folder
insert into storage.buckets (id, name, public, file_size_limit)
values ('progress-photos', 'progress-photos', false, 5242880)
on conflict (id) do nothing;

drop policy if exists "own photos read" on storage.objects;
drop policy if exists "own photos write" on storage.objects;
drop policy if exists "own photos delete" on storage.objects;
create policy "own photos read" on storage.objects for select
  using (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own photos write" on storage.objects for insert
  with check (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own photos delete" on storage.objects for delete
  using (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = auth.uid()::text);
