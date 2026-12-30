-- Phase 4: expenses with splits, settle-up payments, budget caps, Venmo usernames, receipt photos.

alter table public.trips
  add column preferred_budget numeric(12, 2) check (preferred_budget >= 0),
  add column max_budget numeric(12, 2) check (max_budget >= 0),
  add constraint trips_budget_order check (preferred_budget is null or max_budget is null or max_budget >= preferred_budget);

alter table public.travelers add column venmo text;

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  title text not null,
  amount numeric(12, 2) check (amount >= 0), -- null means not priced yet
  date date,
  paid_by uuid references public.travelers (id) on delete set null,
  paid boolean not null default false, -- paid to the vendor already
  split text not null default 'equal' check (split in ('equal', 'custom')),
  note text,
  receipt_path text,
  created_at timestamptz not null default now()
);

-- Who an expense is split among. amount is null for equal splits.
create table public.expense_shares (
  expense_id uuid not null references public.expenses (id) on delete cascade,
  traveler_id uuid not null references public.travelers (id) on delete cascade,
  amount numeric(12, 2) check (amount >= 0),
  primary key (expense_id, traveler_id)
);

-- A payment one traveler made to another to settle up, recorded by hand.
create table public.settlements (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  from_traveler uuid not null references public.travelers (id) on delete cascade,
  to_traveler uuid not null references public.travelers (id) on delete cascade,
  amount numeric(12, 2) not null check (amount > 0),
  created_at timestamptz not null default now()
);

grant select, insert, update, delete on public.expenses, public.expense_shares, public.settlements to anon, authenticated, service_role;

alter table public.expenses enable row level security;
alter table public.expense_shares enable row level security;
alter table public.settlements enable row level security;

create policy "members manage expenses" on public.expenses for all
  using (is_member(trip_id)) with check (is_member(trip_id));
create policy "members manage shares" on public.expense_shares for all
  using (is_member((select trip_id from expenses where id = expense_id)))
  with check (is_member((select trip_id from expenses where id = expense_id)));
create policy "members manage settlements" on public.settlements for all
  using (is_member(trip_id)) with check (is_member(trip_id));

-- New traveler rows pick up the Venmo username saved on the profile.
create function public.venmo_name() returns text
language sql stable as $$
  select nullif(auth.jwt() -> 'user_metadata' ->> 'venmo', '')
$$;

create or replace function public.on_trip_created() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into trip_members (trip_id, user_id) values (new.id, new.owner_id);
  insert into travelers (trip_id, user_id, name, venmo) values (new.id, new.owner_id, display_name(), venmo_name());
  return new;
end $$;

create or replace function public.join_trip(token uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare tid uuid;
begin
  if auth.uid() is null then raise exception 'Sign in to join a trip'; end if;
  select id into tid from trips where invite_token = token;
  if tid is null then raise exception 'That invite link is not valid'; end if;
  insert into trip_members (trip_id, user_id) values (tid, auth.uid()) on conflict do nothing;
  insert into travelers (trip_id, user_id, name, venmo)
    select tid, auth.uid(), display_name(), venmo_name()
    where not exists (select 1 from travelers where trip_id = tid and user_id = auth.uid());
  return tid;
end $$;

-- Receipt photos live in the private "receipts" bucket at <trip_id>/<file>; trip members only.
create policy "members read receipts" on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and is_member(((storage.foldername(name))[1])::uuid));
create policy "members add receipts" on storage.objects for insert to authenticated
  with check (bucket_id = 'receipts' and is_member(((storage.foldername(name))[1])::uuid));
create policy "members delete receipts" on storage.objects for delete to authenticated
  using (bucket_id = 'receipts' and is_member(((storage.foldername(name))[1])::uuid));
