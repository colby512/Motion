-- Hardening (Supabase advisors 0028/0029): RLS helper functions should not be callable as /rest/v1/rpc endpoints.
-- Move them to a schema PostgREST does not expose. Policies reference functions by OID, so they keep working.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

alter function public.is_audience_of(uuid) set schema private;
alter function public.can_read_check_in(uuid) set schema private;
alter function public.is_circle_owner(uuid) set schema private;
alter function public.is_circle_member(uuid) set schema private;
alter function public.can_see_spot(uuid) set schema private;
alter function public.shares_circle_with(uuid) set schema private;
alter function public.is_check_in_active(public.check_ins) set schema private;

-- Bodies that call other helpers by qualified name must point at the new schema.
create or replace function private.can_read_check_in(p_check_in_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.check_ins where id = p_check_in_id and host_id = (select auth.uid()))
      or private.is_audience_of(p_check_in_id);
$$;
create or replace function private.can_see_spot(p_spot_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.check_ins ci
    where ci.spot_id = p_spot_id and private.is_audience_of(ci.id)
  );
$$;

-- Trigger function: never callable directly.
revoke all on function public.handle_new_user() from public, anon, authenticated;
