-- Motion core schema: spots, circles, memberships, check-ins, audiences, responses.
-- No location columns by design: spots are named places, never coordinates.
-- Shared by the web client and the future SwiftUI client: all access rules live here (RLS).

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 60),
  created_at timestamptz not null default now()
);

create table public.spots (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  emoji text check (char_length(emoji) <= 8),
  created_at timestamptz not null default now()
);
create index on public.spots(owner_id);

create table public.circles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  emoji text check (char_length(emoji) <= 8),
  created_at timestamptz not null default now()
);
create index on public.circles(owner_id);

create table public.circle_members (
  circle_id uuid not null references public.circles(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (circle_id, user_id)
);
create index on public.circle_members(user_id);

create table public.check_ins (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  spot_id uuid not null references public.spots(id) on delete cascade,
  message text not null check (char_length(message) between 1 and 140),
  invite_note text check (char_length(invite_note) <= 200),
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  constraint sane_duration check (ends_at > starts_at and ends_at <= starts_at + interval '12 hours')
);
create index on public.check_ins(host_id);
create index on public.check_ins(spot_id);

create table public.check_in_audiences (
  check_in_id uuid not null references public.check_ins(id) on delete cascade,
  circle_id uuid not null references public.circles(id) on delete cascade,
  primary key (check_in_id, circle_id)
);
create index on public.check_in_audiences(circle_id);

create table public.check_in_responses (
  check_in_id uuid not null references public.check_ins(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  status text not null default 'coming' check (status in ('coming')),
  created_at timestamptz not null default now(),
  primary key (check_in_id, user_id)
);

-- ---------- helper functions (security definer, avoid RLS recursion) ----------
create or replace function public.is_check_in_active(ci public.check_ins)
returns boolean language sql stable set search_path = '' as $$
  select ci.ended_at is null and ci.ends_at > now() and ci.starts_at <= now() + interval '5 minutes';
$$;

-- True if the current user is a CURRENT member of a circle selected for an ACTIVE check-in.
create or replace function public.is_audience_of(p_check_in_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.check_ins ci
    join public.check_in_audiences a on a.check_in_id = ci.id
    join public.circle_members m on m.circle_id = a.circle_id
    join public.circles c on c.id = a.circle_id and c.owner_id = ci.host_id
    where ci.id = p_check_in_id
      and m.user_id = (select auth.uid())
      and ci.ended_at is null
      and ci.ends_at > now()
  );
$$;

create or replace function public.can_read_check_in(p_check_in_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.check_ins where id = p_check_in_id and host_id = (select auth.uid()))
      or public.is_audience_of(p_check_in_id);
$$;

create or replace function public.is_circle_owner(p_circle_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.circles where id = p_circle_id and owner_id = (select auth.uid()));
$$;

create or replace function public.is_circle_member(p_circle_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.circle_members where circle_id = p_circle_id and user_id = (select auth.uid()));
$$;

-- Spot visible to a friend only while an active check-in there is shared with them.
create or replace function public.can_see_spot(p_spot_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.check_ins ci
    where ci.spot_id = p_spot_id and public.is_audience_of(ci.id)
  );
$$;

-- Profiles: you, people in your circles, owners of circles you're in.
create or replace function public.shares_circle_with(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.circles c join public.circle_members m on m.circle_id = c.id
    where (c.owner_id = (select auth.uid()) and m.user_id = p_user)
       or (c.owner_id = p_user and m.user_id = (select auth.uid()))
  );
$$;

revoke all on function public.is_audience_of(uuid), public.can_read_check_in(uuid), public.is_circle_owner(uuid),
  public.is_circle_member(uuid), public.can_see_spot(uuid), public.shares_circle_with(uuid) from public, anon;
grant execute on function public.is_audience_of(uuid), public.can_read_check_in(uuid), public.is_circle_owner(uuid),
  public.is_circle_member(uuid), public.can_see_spot(uuid), public.shares_circle_with(uuid) to authenticated;

-- ---------- RLS ----------
alter table public.profiles enable row level security;
alter table public.spots enable row level security;
alter table public.circles enable row level security;
alter table public.circle_members enable row level security;
alter table public.check_ins enable row level security;
alter table public.check_in_audiences enable row level security;
alter table public.check_in_responses enable row level security;

-- No anon access at all.
revoke all on all tables in schema public from anon;

-- profiles
create policy profiles_read on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.shares_circle_with(id));
create policy profiles_insert_self on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- spots
create policy spots_read on public.spots for select to authenticated
  using (owner_id = (select auth.uid()) or public.can_see_spot(id));
create policy spots_insert on public.spots for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy spots_update on public.spots for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy spots_delete on public.spots for delete to authenticated
  using (owner_id = (select auth.uid()));

-- circles: owner manages; members may see the circle they're in.
create policy circles_read on public.circles for select to authenticated
  using (owner_id = (select auth.uid()) or public.is_circle_member(id));
create policy circles_insert on public.circles for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy circles_update on public.circles for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy circles_delete on public.circles for delete to authenticated
  using (owner_id = (select auth.uid()));

-- circle_members: owner manages and sees all; a member sees only their own row and can leave.
create policy members_read on public.circle_members for select to authenticated
  using (public.is_circle_owner(circle_id) or user_id = (select auth.uid()));
create policy members_insert on public.circle_members for insert to authenticated
  with check (public.is_circle_owner(circle_id));
create policy members_delete on public.circle_members for delete to authenticated
  using (public.is_circle_owner(circle_id) or user_id = (select auth.uid()));

-- check_ins
create policy check_ins_read on public.check_ins for select to authenticated
  using (host_id = (select auth.uid()) or public.is_audience_of(id));
create policy check_ins_insert on public.check_ins for insert to authenticated
  with check (
    host_id = (select auth.uid())
    and exists (select 1 from public.spots s where s.id = spot_id and s.owner_id = (select auth.uid()))
  );
create policy check_ins_update on public.check_ins for update to authenticated
  using (host_id = (select auth.uid())) with check (host_id = (select auth.uid()));
create policy check_ins_delete on public.check_ins for delete to authenticated
  using (host_id = (select auth.uid()));
-- Hosts may only change these columns (stop sharing / extend / edit text).
revoke update on public.check_ins from authenticated;
grant update (message, invite_note, ends_at, ended_at) on public.check_ins to authenticated;

-- check_in_audiences: only the host sees/manages, and only with their own circles.
create policy audiences_read on public.check_in_audiences for select to authenticated
  using (exists (select 1 from public.check_ins ci where ci.id = check_in_id and ci.host_id = (select auth.uid())));
create policy audiences_insert on public.check_in_audiences for insert to authenticated
  with check (
    exists (select 1 from public.check_ins ci where ci.id = check_in_id and ci.host_id = (select auth.uid()))
    and public.is_circle_owner(circle_id)
  );
create policy audiences_delete on public.check_in_audiences for delete to authenticated
  using (exists (select 1 from public.check_ins ci where ci.id = check_in_id and ci.host_id = (select auth.uid())));
revoke update on public.check_in_audiences from authenticated;

-- check_in_responses ("I'm coming"): visible to anyone who can read the check-in.
create policy responses_read on public.check_in_responses for select to authenticated
  using (public.can_read_check_in(check_in_id));
create policy responses_insert on public.check_in_responses for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_audience_of(check_in_id));
create policy responses_delete on public.check_in_responses for delete to authenticated
  using (user_id = (select auth.uid()));
revoke update on public.check_in_responses from authenticated;

-- Auto-create profile on signup.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(nullif(new.raw_user_meta_data->>'display_name',''), split_part(new.email,'@',1)))
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Atomic share. SECURITY INVOKER: every insert still goes through the RLS above.
create or replace function public.share_check_in(
  p_spot_id uuid, p_circle_ids uuid[], p_message text, p_invite_note text default null, p_minutes int default 45
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_id uuid;
begin
  if p_circle_ids is null or cardinality(p_circle_ids) = 0 then
    raise exception 'Pick at least one circle';
  end if;
  if p_minutes < 5 or p_minutes > 720 then raise exception 'Duration must be 5–720 minutes'; end if;
  insert into public.check_ins (spot_id, message, invite_note, ends_at)
  values (p_spot_id, p_message, nullif(trim(p_invite_note), ''), now() + make_interval(mins => p_minutes))
  returning id into v_id;
  insert into public.check_in_audiences (check_in_id, circle_id)
  select v_id, unnest(p_circle_ids);
  return v_id;
end $$;
revoke all on function public.share_check_in(uuid, uuid[], text, text, int) from public, anon;
grant execute on function public.share_check_in(uuid, uuid[], text, text, int) to authenticated;
