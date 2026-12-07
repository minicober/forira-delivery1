-- Allow a signed-in captain to publish only their own GPS coordinates.
-- Column-level grants and the row policy prevent edits to other driver data.
begin;

grant update (current_lat, current_lng, location_updated_at)
on table public.driver_profiles
to authenticated;

drop policy if exists "drivers_update_own_live_location" on public.driver_profiles;
create policy "drivers_update_own_live_location"
on public.driver_profiles
for update
to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

commit;
