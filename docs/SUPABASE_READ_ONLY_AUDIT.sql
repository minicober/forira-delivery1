-- FORIRA read-only Supabase audit
-- Safe to run in Supabase SQL Editor. This file contains SELECT statements only.
-- Run before writing migrations or enabling real order creation.

-- 1) Exact columns and data types for the four existing application tables.
select
  table_name,
  ordinal_position,
  column_name,
  data_type,
  udt_name,
  is_nullable,
  column_default
from information_schema.columns
where table_schema = 'public'
  and table_name in (
    'profiles',
    'driver_profiles',
    'pricing_settings',
    'delivery_orders'
  )
order by table_name, ordinal_position;

-- 2) Primary keys, foreign keys, unique/check constraints and their definitions.
select
  tc.table_name,
  tc.constraint_name,
  tc.constraint_type,
  pg_get_constraintdef(c.oid) as definition
from information_schema.table_constraints tc
join pg_constraint c
  on c.conname = tc.constraint_name
 and c.conrelid = format('%I.%I', tc.table_schema, tc.table_name)::regclass
where tc.table_schema = 'public'
  and tc.table_name in (
    'profiles',
    'driver_profiles',
    'pricing_settings',
    'delivery_orders'
  )
order by tc.table_name, tc.constraint_type, tc.constraint_name;

-- 3) RLS enabled/forced state for the application tables.
select
  n.nspname as schema_name,
  c.relname as table_name,
  c.relrowsecurity as rls_enabled,
  c.relforcerowsecurity as rls_forced
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in (
    'profiles',
    'driver_profiles',
    'pricing_settings',
    'delivery_orders'
  )
order by c.relname;

-- 4) Existing policies, including command, USING and WITH CHECK expressions.
select
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual as using_expression,
  with_check as with_check_expression
from pg_policies
where schemaname = 'public'
  and tablename in (
    'profiles',
    'driver_profiles',
    'pricing_settings',
    'delivery_orders'
  )
order by tablename, policyname;

-- 5) Public functions that may be involved in authorization or order creation.
-- Definitions are included for review; do not expose secrets in function source.
select
  n.nspname as schema_name,
  p.proname as function_name,
  pg_get_function_identity_arguments(p.oid) as arguments,
  pg_get_function_result(p.oid) as result_type,
  p.prosecdef as security_definer,
  pg_get_functiondef(p.oid) as definition
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('is_forira_admin')
order by p.proname;

-- Do not paste credentials, API keys, access tokens, or service_role values
-- into GitHub issues, chat messages, or this repository.
