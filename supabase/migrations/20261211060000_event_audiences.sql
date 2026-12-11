-- Event audiences: who can see a planned hang. Chosen per event, never defaulted in the UI.
--   friends : the host, plus the leader and members of the event's gang (as before)
--   fof     : also people within 1-3 "shares a gang" steps of that gang, capped by rsvp_limit
--   public  : any signed-in person; anon still only through an RSVP link token
-- Check-ins are untouched: they stay visible to their chosen gangs only.

alter table public.events
  add column audience text not null default 'friends' check (audience in ('friends', 'fof', 'public')),
  add column fof_depth int check (fof_depth between 1 and 3),
  add column rsvp_limit int check (rsvp_limit between 1 and 500),
  add constraint events_fof_needs_depth_and_limit
    check (audience <> 'fof' or (fof_depth is not null and rsvp_limit is not null));
alter table public.events alter column audience drop default;

grant select (audience, fof_depth, rsvp_limit) on public.events to authenticated;
grant insert (audience, fof_depth, rsvp_limit), update (audience, fof_depth, rsvp_limit) on public.events to authenticated;

-- Is p_user within p_depth steps of the gang (its leader and members)?
-- One step = being in any gang (as leader or member) with someone already reached.
create function private.within_gang_steps(p_circle_id uuid, p_depth int, p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  with recursive people as (
    select c.id as circle_id, c.owner_id as user_id from public.circles c
    union
    select m.circle_id, m.user_id from public.circle_members m
  ),
  walk (user_id, depth) as (
    select user_id, 0 from people where circle_id = p_circle_id
    union
    select p2.user_id, w.depth + 1
    from walk w
    join people p1 on p1.user_id = w.user_id
    join people p2 on p2.circle_id = p1.circle_id
    where w.depth < p_depth
  )
  select exists (select 1 from walk where user_id = p_user);
$$;
revoke all on function private.within_gang_steps(uuid, int, uuid) from public, anon;
grant execute on function private.within_gang_steps(uuid, int, uuid) to authenticated;

drop policy events_read on public.events;
create policy events_read on public.events for select to authenticated
  using (
    host_id = (select auth.uid())
    or private.is_circle_owner(circle_id)
    or private.is_circle_member(circle_id)
    or audience = 'public'
    or (audience = 'fof' and private.within_gang_steps(circle_id, fof_depth, (select auth.uid())))
  );

-- RSVP limit: counts everyone going, members and link guests alike.
create function private.enforce_rsvp_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_limit int; v_going int;
begin
  if new.status <> 'going' then return new; end if;
  if tg_op = 'UPDATE' and old.status = 'going' then return new; end if;
  select rsvp_limit into v_limit from public.events where id = new.event_id for update;
  if v_limit is null then return new; end if;
  select count(*) into v_going from public.event_rsvps where event_id = new.event_id and status = 'going';
  if v_going >= v_limit then
    raise exception 'This hang is full' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function private.enforce_rsvp_limit() from public, anon, authenticated;
create trigger event_rsvp_limit before insert or update of status on public.event_rsvps
  for each row execute function private.enforce_rsvp_limit();
