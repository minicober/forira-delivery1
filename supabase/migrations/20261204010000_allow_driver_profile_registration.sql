-- Allow signed-in captains to submit their own registration profile.
-- Row-level security remains enabled; the existing INSERT policy must continue
-- to enforce (user_id = auth.uid()). This does not grant access to other rows.
begin;

grant insert (
  user_id,
  full_name,
  phone,
  national_id,
  vehicle_type,
  vehicle_plate,
  driver_type,
  verification_status,
  is_available
) on table public.driver_profiles to authenticated;

commit;
