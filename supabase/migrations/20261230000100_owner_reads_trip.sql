-- INSERT ... RETURNING checks the select policy before the after-insert trigger
-- has made the owner a member, so the owner must be readable in their own right.
drop policy "members read trips" on public.trips;
create policy "members read trips" on public.trips for select
  using (owner_id = auth.uid() or is_member(id));
