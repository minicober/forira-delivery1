-- Allow admin users to review driver applications.
-- The existing FORIRA admin-only RLS policy remains the authorization boundary.
-- Non-admin authenticated users have no UPDATE policy on driver_profiles.
begin;

grant update (verification_status, is_available)
on table public.driver_profiles
to authenticated;

commit;
