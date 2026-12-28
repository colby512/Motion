-- Game links: let a friend with no account take an open spot in a live check-in.
--
-- The one exception to "no public check-in links", and a narrow one:
--   * Off until the host turns it on for one check-in. Stop sharing or expiry ends it.
--   * Anyone holding the link sees the host's first name, how many spots are left and
--     when it ends. The place, message and note stay hidden until they take a spot.
--   * Spots are counted. Guests and signed-in "I'm coming" replies share the same count,
--     and the link closes itself when the last one goes.
--   * Guests never read a table. They go through three SECURITY DEFINER functions, and
--     a random guest token kept in their browser is what lets them see the place later.
--   * Guest names are readable by the host only, only while the check-in is live, and
--     are deleted when it ends.

create table public.game_links (
  check_in_id uuid primary key references public.check_ins(id) on delete cascade,
  code text not null unique default translate(encode(extensions.gen_random_bytes(16), 'base64'), '+/=', '-_'),
  spots int not null check (spots between 1 and 50),
  taken int not null default 0,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint never_overbooked check (taken between 0 and spots)
);

create table public.game_guests (
  id uuid primary key default gen_random_uuid(),
  check_in_id uuid not null references public.game_links(check_in_id) on delete cascade,
  guest_token uuid not null,
  name text not null check (char_length(name) between 1 and 40),
  arrives_at timestamptz not null,
  -- 'in' holds a spot. 'left' may take one again. 'removed' (by the host) may not.
  status text not null default 'in' check (status in ('in', 'left', 'removed')),
  created_at timestamptz not null default now(),
  unique (check_in_id, guest_token)
);

alter table public.game_links enable row level security;
alter table public.game_guests enable row level security;
revoke all on public.game_links, public.game_guests from public, anon, authenticated;
-- The code and the guest tokens are secrets, so nobody can select them.
grant select (check_in_id, spots, taken, closed_at) on public.game_links to authenticated;
grant select (id, check_in_id, name, arrives_at) on public.game_guests to authenticated;

create function private.is_live_host(p_check_in_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.check_ins
    where id = p_check_in_id and host_id = (select auth.uid()) and ended_at is null and ends_at > now()
  );
$$;
revoke all on function private.is_live_host(uuid) from public, anon;
grant execute on function private.is_live_host(uuid) to authenticated;

create policy game_links_read on public.game_links for select to authenticated
  using (private.can_read_check_in(check_in_id));
create policy game_guests_read on public.game_guests for select to authenticated
  using (status = 'in' and private.is_live_host(check_in_id));

-- ---------- Counting ----------
-- taken is always recounted from the rows, never added to or subtracted from.
create function private.count_game_spots(p_check_in_id uuid)
returns int language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.game_guests where check_in_id = p_check_in_id and status = 'in')::int
       + (select count(*) from public.check_in_responses where check_in_id = p_check_in_id)::int;
$$;

create function private.on_game_spot_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_id uuid := coalesce(new.check_in_id, old.check_in_id);
begin
  update public.game_links set taken = private.count_game_spots(v_id) where check_in_id = v_id;
  return null;
end $$;

-- A signed-in friend's "I'm coming" takes a spot too, so it has to stop when the game is full.
create function private.enforce_game_spots()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_link public.game_links;
begin
  select * into v_link from public.game_links where check_in_id = new.check_in_id for update;
  if found and private.count_game_spots(new.check_in_id) >= v_link.spots then
    raise exception 'This game is full' using errcode = 'P0001';
  end if;
  return new;
end $$;

create function private.on_game_link_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.ping_check_in(new.check_in_id);
  return null;
end $$;

-- Ending a check-in deletes the guests' names straight away.
create function private.forget_game_guests()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.game_guests where check_in_id = new.id;
  return null;
end $$;

revoke all on function private.count_game_spots(uuid), private.on_game_spot_change(),
  private.enforce_game_spots(), private.on_game_link_change(), private.forget_game_guests()
  from public, anon, authenticated;

create trigger game_spots_limit before insert on public.check_in_responses
  for each row execute function private.enforce_game_spots();
create trigger game_spots_responses after insert or delete on public.check_in_responses
  for each row execute function private.on_game_spot_change();
create trigger game_spots_guests after insert or update of status or delete on public.game_guests
  for each row execute function private.on_game_spot_change();
create trigger ping_game_links after insert or update on public.game_links
  for each row execute function private.on_game_link_change();
create trigger forget_game_guests after update of ended_at on public.check_ins
  for each row when (new.ended_at is not null) execute function private.forget_game_guests();

-- ---------- Host ----------
-- Turn the link on, or change how many more people are needed. Returns the code.
create function public.open_game_link(p_check_in_id uuid, p_more int)
returns text language plpgsql security definer set search_path = '' as $$
declare v_code text; v_taken int;
begin
  if not private.is_live_host(p_check_in_id) then
    raise exception 'Only the host of a live check-in can do this' using errcode = '42501';
  end if;
  if p_more is null or p_more < 1 or p_more > 20 then
    raise exception 'Ask for 1 to 20 people' using errcode = '22023';
  end if;
  -- Check-ins that ran out on their own leave names behind: clear this host's here.
  delete from public.game_guests g using public.check_ins c
    where c.id = g.check_in_id and c.host_id = (select auth.uid()) and (c.ended_at is not null or c.ends_at <= now());
  -- Holds off "I'm coming" replies while the first count is taken.
  perform 1 from public.check_ins where id = p_check_in_id for update;
  perform 1 from public.game_links where check_in_id = p_check_in_id for update;
  v_taken := private.count_game_spots(p_check_in_id);
  insert into public.game_links (check_in_id, spots, taken)
    values (p_check_in_id, v_taken + p_more, v_taken)
  on conflict (check_in_id) do update
    set spots = excluded.spots, taken = excluded.taken, closed_at = null
  returning code into v_code;
  return v_code;
end $$;

-- The code again, for example after the host reloads.
create function public.game_link_code(p_check_in_id uuid)
returns text language sql stable security definer set search_path = '' as $$
  select l.code from public.game_links l
  where l.check_in_id = p_check_in_id and private.is_live_host(p_check_in_id);
$$;

-- Stop anyone new. People who are already in keep their page.
create function public.close_game_link(p_check_in_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_live_host(p_check_in_id) then
    raise exception 'Only the host of a live check-in can do this' using errcode = '42501';
  end if;
  update public.game_links set closed_at = now() where check_in_id = p_check_in_id and closed_at is null;
end $$;

-- Take a guest's spot back. That browser can't take another one in this game.
create function public.remove_game_guest(p_guest_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.game_guests set status = 'removed'
    where id = p_guest_id and status = 'in' and private.is_live_host(check_in_id);
  if not found then
    raise exception 'That guest isn''t in your game' using errcode = '42501';
  end if;
end $$;

-- ---------- Guest ----------
-- status: open, full, closed, over, in, removed, or member (signed in and already allowed to
-- see this check-in, so they answer in Motion instead). No row means the code is wrong.
-- place, note and arrives_at are filled only for 'in'; check_in_id only for 'member'.
create function public.preview_game_link(p_code text, p_guest_token uuid default null)
returns table (status text, host_name text, spots_left int, ends_at timestamptz,
               place text, note text, arrives_at timestamptz, check_in_id uuid)
language plpgsql stable security definer set search_path = '' as $$
declare v_link public.game_links; v_ci public.check_ins; v_guest public.game_guests; v_status text;
begin
  select * into v_link from public.game_links l where l.code = p_code;
  if not found then return; end if;
  select * into v_ci from public.check_ins c where c.id = v_link.check_in_id;
  if v_ci.ended_at is not null or v_ci.ends_at <= now() then
    return query select 'over'::text, null::text, null::int, null::timestamptz, null::text, null::text, null::timestamptz, null::uuid;
    return;
  end if;
  select * into v_guest from public.game_guests g where g.check_in_id = v_link.check_in_id and g.guest_token = p_guest_token;
  v_status := case
    when v_guest.status = 'in' then 'in'
    when v_guest.status = 'removed' then 'removed'
    when private.can_read_check_in(v_link.check_in_id) then 'member'
    when v_link.closed_at is not null then 'closed'
    when v_link.taken >= v_link.spots then 'full'
    else 'open' end;
  return query select v_status,
    (select split_part(trim(p.display_name), ' ', 1) from public.profiles p where p.id = v_ci.host_id),
    case when v_status in ('open', 'in') then v_link.spots - v_link.taken end,
    case when v_status in ('open', 'in') then v_ci.ends_at end,
    case when v_status = 'in' then (select s.name from public.spots s where s.id = v_ci.spot_id) end,
    case when v_status = 'in' then v_ci.invite_note end,
    case when v_status = 'in' then v_guest.arrives_at end,
    case when v_status = 'member' then v_link.check_in_id end;
end $$;

-- Returns in, full, closed, over, removed, member or unknown. First come, first served:
-- the link row is locked, so two taps at once can't both get the last spot.
create function public.take_game_spot(p_code text, p_guest_token uuid, p_name text, p_minutes int)
returns text language plpgsql security definer set search_path = '' as $$
declare v_link public.game_links; v_ends timestamptz; v_ended timestamptz; v_old text; v_name text := trim(p_name);
begin
  if p_guest_token is null then raise exception 'Missing guest token' using errcode = '22023'; end if;
  if v_name is null or char_length(v_name) not between 1 and 40 then
    raise exception 'Enter a name of up to 40 letters' using errcode = '22023';
  end if;
  if p_minutes is null or p_minutes not between 0 and 120 then
    raise exception 'Arrive within 2 hours' using errcode = '22023';
  end if;
  select * into v_link from public.game_links where code = p_code for update;
  if not found then return 'unknown'; end if;
  select ends_at, ended_at into v_ends, v_ended from public.check_ins where id = v_link.check_in_id;
  if v_ended is not null or v_ends <= now() then return 'over'; end if;
  select status into v_old from public.game_guests where check_in_id = v_link.check_in_id and guest_token = p_guest_token;
  if v_old in ('in', 'removed') then return v_old; end if;
  if private.can_read_check_in(v_link.check_in_id) then return 'member'; end if;
  if v_link.closed_at is not null then return 'closed'; end if;
  if private.count_game_spots(v_link.check_in_id) >= v_link.spots then return 'full'; end if;
  insert into public.game_guests (check_in_id, guest_token, name, arrives_at)
    values (v_link.check_in_id, p_guest_token, v_name, least(now() + make_interval(mins => p_minutes), v_ends))
  on conflict (check_in_id, guest_token) do update
    set name = excluded.name, arrives_at = excluded.arrives_at, status = 'in';
  return 'in';
end $$;

-- Give the spot back. It opens again for the next person.
create function public.leave_game_spot(p_code text, p_guest_token uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  select check_in_id into v_id from public.game_links where code = p_code for update;
  update public.game_guests set status = 'left'
    where check_in_id = v_id and guest_token = p_guest_token and status = 'in';
end $$;

revoke all on function public.open_game_link(uuid, int), public.game_link_code(uuid), public.close_game_link(uuid),
  public.remove_game_guest(uuid), public.preview_game_link(text, uuid),
  public.take_game_spot(text, uuid, text, int), public.leave_game_spot(text, uuid) from public, anon, authenticated;
grant execute on function public.open_game_link(uuid, int), public.game_link_code(uuid),
  public.close_game_link(uuid), public.remove_game_guest(uuid) to authenticated;
grant execute on function public.preview_game_link(text, uuid), public.take_game_spot(text, uuid, text, int),
  public.leave_game_spot(text, uuid) to anon, authenticated;
