-- Hisably initial schema.
-- Private multi-user expense ledger for at most 3 users.
-- Accounts are created only by the admin API (Vercel function, service role);
-- public signup must also be disabled in Supabase Auth settings.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- profiles
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique
    check (username ~ '^[a-z0-9._-]{3,32}$'),
  display_name text not null,
  is_disabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- expenses
create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  amount_paise bigint not null check (amount_paise > 0),
  description text check (description is null or char_length(description) <= 500),
  -- Server-assigned: today in Asia/Kolkata. Enforced again by trigger below.
  expense_date date not null default ((now() at time zone 'Asia/Kolkata')::date),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index expenses_user_date_idx
  on public.expenses (user_id, expense_date desc, created_at desc);

-- ------------------------------------------------- historical monthly sums
create table public.historical_monthly_summaries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  year integer not null,
  month integer not null check (month between 1 and 12),
  total_paise bigint not null check (total_paise >= 0),
  created_at timestamptz not null default now(),
  unique (user_id, year, month)
);

-- ------------------------------------------------------- push subscriptions
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth_key text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index push_subscriptions_user_idx
  on public.push_subscriptions (user_id);

-- ---------------------------------------------------- admin login attempts
-- Written only by the admin API (Vercel function, service role). No RLS policies,
-- so anon/authenticated clients cannot read or write it.
create table public.admin_access_attempts (
  id uuid primary key default gen_random_uuid(),
  ip_hash text not null,
  attempted_at timestamptz not null default now()
);

create index admin_access_attempts_ip_time_idx
  on public.admin_access_attempts (ip_hash, attempted_at desc);

-- ---------------------------------------------------------------- triggers
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create trigger push_subscriptions_set_updated_at
  before update on public.push_subscriptions
  for each row execute function public.set_updated_at();

-- Expense date is always today (IST) at insert and can never change after;
-- ownership can never change either.
create or replace function public.guard_expense()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' then
    new.user_id = coalesce(new.user_id, auth.uid());
    new.expense_date = (now() at time zone 'Asia/Kolkata')::date;
  elsif tg_op = 'UPDATE' then
    new.user_id = old.user_id;
    new.expense_date = old.expense_date;
    new.created_at = old.created_at;
    new.updated_at = now();
  end if;
  return new;
end;
$$;

create trigger expenses_guard
  before insert or update on public.expenses
  for each row execute function public.guard_expense();

-- Create a profile for every auth user (admin supplies username/display_name
-- in user metadata) and hard-cap Hisably at 3 user accounts.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (select count(*) from public.profiles) >= 3 then
    raise exception 'Hisably is limited to 3 user accounts';
  end if;
  insert into public.profiles (id, username, display_name)
  values (
    new.id,
    lower(coalesce(new.raw_user_meta_data ->> 'username', split_part(new.email, '@', 1))),
    coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1))
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- --------------------------------------------------------------------- RLS
alter table public.profiles enable row level security;
alter table public.expenses enable row level security;
alter table public.historical_monthly_summaries enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.admin_access_attempts enable row level security;

-- Profiles: a user can read only their own. No insert/update/delete policies:
-- account management happens through the admin API (Vercel function, service role).
create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using (id = auth.uid());

-- Expenses: full CRUD on own rows only.
create policy "expenses_select_own"
  on public.expenses for select
  to authenticated
  using (user_id = auth.uid());

create policy "expenses_insert_own"
  on public.expenses for insert
  to authenticated
  with check (user_id = auth.uid());

create policy "expenses_update_own"
  on public.expenses for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "expenses_delete_own"
  on public.expenses for delete
  to authenticated
  using (user_id = auth.uid());

-- Historical summaries: read own only.
create policy "summaries_select_own"
  on public.historical_monthly_summaries for select
  to authenticated
  using (user_id = auth.uid());

-- Push subscriptions: full CRUD on own rows only.
create policy "push_select_own"
  on public.push_subscriptions for select
  to authenticated
  using (user_id = auth.uid());

create policy "push_insert_own"
  on public.push_subscriptions for insert
  to authenticated
  with check (user_id = auth.uid());

create policy "push_update_own"
  on public.push_subscriptions for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "push_delete_own"
  on public.push_subscriptions for delete
  to authenticated
  using (user_id = auth.uid());

-- admin_access_attempts intentionally has no policies (service role only).
