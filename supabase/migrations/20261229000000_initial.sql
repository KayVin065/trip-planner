-- Phase 3: trips, labels, itinerary items, travelers and trip membership.
-- A trip is visible to its members only. The owner is the first member.

create table public.trips (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  start_date date not null,
  end_date date not null,
  label_ids uuid[] not null default '{}',
  invite_token uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now(),
  check (end_date >= start_date)
);

create table public.trip_members (
  trip_id uuid not null references public.trips (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  primary key (trip_id, user_id)
);

create table public.labels (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  color text not null
);
create unique index labels_user_name on public.labels (user_id, lower(name));

-- A traveler with no user_id is a guest: on the trip, no account.
create table public.travelers (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  name text not null,
  created_at timestamptz not null default now()
);

create table public.itinerary_items (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  kind text not null check (kind in ('activity', 'travel', 'lodging')),
  title text not null,
  date date not null,
  start_time time,
  end_time time,
  nights int check (nights >= 1),
  location text,
  notes text,
  confirmation text,
  link text,
  created_at timestamptz not null default now()
);

-- security definer so policies can consult trip_members without recursing into its own policy
create function public.is_member(tid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from trip_members where trip_id = tid and user_id = auth.uid())
$$;

create function public.display_name() returns text
language sql stable as $$
  select coalesce(auth.jwt() -> 'user_metadata' ->> 'display_name', auth.jwt() ->> 'email', 'Traveler')
$$;

create function public.on_trip_created() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into trip_members (trip_id, user_id) values (new.id, new.owner_id);
  insert into travelers (trip_id, user_id, name) values (new.id, new.owner_id, display_name());
  return new;
end $$;
create trigger trip_created after insert on public.trips
  for each row execute function public.on_trip_created();

create function public.on_label_deleted() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update trips set label_ids = array_remove(label_ids, old.id) where old.id = any (label_ids);
  return old;
end $$;
create trigger label_deleted before delete on public.labels
  for each row execute function public.on_label_deleted();

-- Called from an invite link. Adds the signed-in user as a member and a traveler.
create function public.join_trip(token uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare tid uuid;
begin
  if auth.uid() is null then raise exception 'Sign in to join a trip'; end if;
  select id into tid from trips where invite_token = token;
  if tid is null then raise exception 'That invite link is not valid'; end if;
  insert into trip_members (trip_id, user_id) values (tid, auth.uid()) on conflict do nothing;
  insert into travelers (trip_id, user_id, name)
    select tid, auth.uid(), display_name()
    where not exists (select 1 from travelers where trip_id = tid and user_id = auth.uid());
  return tid;
end $$;

alter table public.trips enable row level security;
alter table public.trip_members enable row level security;
alter table public.labels enable row level security;
alter table public.travelers enable row level security;
alter table public.itinerary_items enable row level security;

create policy "members read trips" on public.trips for select using (is_member(id));
create policy "users create trips" on public.trips for insert with check (owner_id = auth.uid());
create policy "members edit trips" on public.trips for update using (is_member(id));
create policy "owner deletes trip" on public.trips for delete using (owner_id = auth.uid());

create policy "members see members" on public.trip_members for select using (is_member(trip_id));

create policy "read own or attached labels" on public.labels for select
  using (user_id = auth.uid() or exists (select 1 from trips where labels.id = any (trips.label_ids)));
create policy "create own labels" on public.labels for insert with check (user_id = auth.uid());
create policy "delete own labels" on public.labels for delete using (user_id = auth.uid());

create policy "members manage travelers" on public.travelers for all
  using (is_member(trip_id)) with check (is_member(trip_id));
create policy "members manage items" on public.itinerary_items for all
  using (is_member(trip_id)) with check (is_member(trip_id));
