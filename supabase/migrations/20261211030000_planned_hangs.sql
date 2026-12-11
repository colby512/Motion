create table public.events (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  circle_id uuid not null references public.circles(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 80),
  place_name text not null check (char_length(trim(place_name)) between 1 and 80),
  starts_at timestamptz not null,
  rsvp_token uuid unique
);
create index on public.events (host_id);
create index on public.events (circle_id);

create table public.event_rsvps (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid default auth.uid() references public.profiles(id) on delete cascade,
  guest_name text,
  guest_token uuid,
  status text not null check (status in ('going', 'not_going')),
  unique (event_id, user_id),
  unique (event_id, guest_token),
  check (
    (user_id is not null and guest_name is null and guest_token is null)
    or (user_id is null and guest_name is not null and guest_token is not null
        and char_length(trim(guest_name)) between 1 and 60)
  )
);

alter table public.events enable row level security;
alter table public.event_rsvps enable row level security;

revoke all on public.events, public.event_rsvps from public, anon, authenticated;
grant select (id, host_id, circle_id, title, place_name, starts_at),
  insert (circle_id, title, place_name, starts_at),
  update (title, place_name, starts_at), delete on public.events to authenticated;
grant select (id, event_id, user_id, guest_name, status),
  insert (event_id, status), update (status), delete on public.event_rsvps to authenticated;

create policy events_read on public.events for select to authenticated
  using (host_id = (select auth.uid()) or private.is_circle_member(circle_id));
create policy events_insert on public.events for insert to authenticated
  with check (host_id = (select auth.uid()) and private.is_circle_owner(circle_id));
create policy events_update on public.events for update to authenticated
  using (host_id = (select auth.uid())) with check (host_id = (select auth.uid()));
create policy events_delete on public.events for delete to authenticated
  using (host_id = (select auth.uid()));

create policy event_rsvps_read on public.event_rsvps for select to authenticated
  using (exists (
    select 1 from public.events e
    where e.id = event_id and (e.host_id = (select auth.uid()) or user_id = (select auth.uid()))
  ));
create policy event_rsvps_insert on public.event_rsvps for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (
    select 1 from public.events e where e.id = event_id
  ));
create policy event_rsvps_update on public.event_rsvps for update to authenticated
  using (user_id = (select auth.uid()) and exists (
    select 1 from public.events e where e.id = event_id
  ))
  with check (user_id = (select auth.uid()));
create policy event_rsvps_delete on public.event_rsvps for delete to authenticated
  using (user_id = (select auth.uid()) and exists (
    select 1 from public.events e where e.id = event_id
  ));

create function public.event_rsvp_link(p_event_id uuid, p_enable boolean default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_token uuid;
begin
  if p_enable is null then
    select rsvp_token into v_token from public.events
    where id = p_event_id and host_id = (select auth.uid());
  else
    update public.events
    set rsvp_token = case when p_enable then coalesce(rsvp_token, pg_catalog.gen_random_uuid()) end
    where id = p_event_id and host_id = (select auth.uid())
    returning rsvp_token into v_token;
  end if;
  return v_token;
end $$;
revoke all on function public.event_rsvp_link(uuid, boolean) from public, anon, authenticated;
grant execute on function public.event_rsvp_link(uuid, boolean) to authenticated;

create function public.get_public_event(p_token uuid)
returns table (title text, place_name text, starts_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select e.title, e.place_name, e.starts_at from public.events e where e.rsvp_token = p_token;
$$;
revoke all on function public.get_public_event(uuid) from public, anon, authenticated;
grant execute on function public.get_public_event(uuid) to anon, authenticated;

create function public.submit_public_event_rsvp(
  p_token uuid, p_guest_token uuid, p_guest_name text, p_status text
) returns boolean language plpgsql security definer set search_path = '' as $$
declare v_event_id uuid;
begin
  select id into v_event_id from public.events where rsvp_token = p_token for share;
  if not found then return false; end if;
  insert into public.event_rsvps (event_id, user_id, guest_token, guest_name, status)
    values (v_event_id, null, p_guest_token, trim(p_guest_name), p_status)
  on conflict (event_id, guest_token) do update
    set guest_name = excluded.guest_name, status = excluded.status;
  return true;
end $$;
revoke all on function public.submit_public_event_rsvp(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.submit_public_event_rsvp(uuid, uuid, text, text) to anon, authenticated;
