-- Phase 5: packing lists. An item with owner_user_id is on that person's private list; otherwise it is on the shared group list.

create table public.packing_items (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  owner_user_id uuid references auth.users (id) on delete cascade, -- null = shared group list
  traveler_id uuid references public.travelers (id) on delete set null, -- who is bringing it (shared list only)
  name text not null,
  quantity int not null default 1 check (quantity >= 1),
  packed boolean not null default false,
  created_at timestamptz not null default now()
);

grant select, insert, update, delete on public.packing_items to anon, authenticated, service_role;
alter table public.packing_items enable row level security;

-- Members see the shared list and only their own private items.
create policy "members manage packing" on public.packing_items for all
  using (is_member(trip_id) and (owner_user_id is null or owner_user_id = auth.uid()))
  with check (is_member(trip_id) and (owner_user_id is null or owner_user_id = auth.uid()));
