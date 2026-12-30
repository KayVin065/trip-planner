-- Phase 6: places saved while researching a trip (parks, campgrounds, pasted links).

create table public.saved_places (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  kind text not null check (kind in ('park', 'campground', 'link')),
  name text not null,
  url text,
  external_id text, -- NPS parkCode or RIDB FacilityID, for live lookups
  note text,
  created_at timestamptz not null default now()
);

grant select, insert, update, delete on public.saved_places to anon, authenticated, service_role;
alter table public.saved_places enable row level security;
create policy "members manage saved places" on public.saved_places for all
  using (is_member(trip_id)) with check (is_member(trip_id));
