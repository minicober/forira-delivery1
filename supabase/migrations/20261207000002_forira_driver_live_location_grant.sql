-- Keep the live-location policy limited to approved captains and the
-- Alexandria service boundary. The production project already uses this policy.
begin;

grant update (current_lat, current_lng, location_updated_at)
on table public.driver_profiles
to authenticated;

drop policy if exists "drivers_update_own_live_location" on public.driver_profiles;
drop policy if exists "Drivers update own live location" on public.driver_profiles;
create policy "Drivers update own live location"
on public.driver_profiles
for update
to authenticated
using (
  user_id = (select auth.uid())
  and verification_status = 'approved'
)
with check (
  user_id = (select auth.uid())
  and verification_status = 'approved'
  and (current_lat is null or current_lat between 30.9 and 31.4)
  and (current_lng is null or current_lng between 29.7 and 30.2)
);

commit;
