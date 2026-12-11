-- Gang roles: co-leaders, handing off the leader role, and a leader leaving
-- without deleting the gang. The leader stays circles.owner_id; co-leaders are
-- members with role 'co_leader'. All changes to roles and ownership go through
-- the functions below, which check the caller.

alter table public.circle_members
  add column role text not null default 'member' check (role in ('member', 'co_leader'));

-- Leader or co-leader of a gang.
create or replace function private.is_circle_lead(p_circle_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.circles where id = p_circle_id and owner_id = (select auth.uid()))
      or exists (select 1 from public.circle_members where circle_id = p_circle_id
                 and user_id = (select auth.uid()) and role = 'co_leader');
$$;
revoke all on function private.is_circle_lead(uuid) from public, anon;
grant execute on function private.is_circle_lead(uuid) to authenticated;

-- Members: leads see everyone in the gang; members still see only their own row.
drop policy members_read on public.circle_members;
create policy members_read on public.circle_members for select to authenticated
  using (private.is_circle_lead(circle_id) or user_id = (select auth.uid()));

-- Removing: the leader removes anyone, a co-leader removes plain members only,
-- and everyone can remove themselves (leaders use leave_gang, which hands off first).
drop policy members_delete on public.circle_members;
create policy members_delete on public.circle_members for delete to authenticated
  using (
    private.is_circle_owner(circle_id)
    or user_id = (select auth.uid())
    or (role = 'member' and private.is_circle_lead(circle_id))
  );

-- Nobody changes a role or the leader directly.
revoke update on public.circle_members from authenticated;

-- Invites: co-leaders can create, see and revoke invite links too.
drop policy invites_read on public.circle_invites;
drop policy invites_insert on public.circle_invites;
drop policy invites_update on public.circle_invites;
create policy invites_read on public.circle_invites for select to authenticated
  using (private.is_circle_lead(circle_id));
create policy invites_insert on public.circle_invites for insert to authenticated
  with check (private.is_circle_lead(circle_id) and created_by = (select auth.uid()));
create policy invites_update on public.circle_invites for update to authenticated
  using (private.is_circle_lead(circle_id)) with check (private.is_circle_lead(circle_id));

-- Leader makes a member a co-leader, or back to a member.
create function public.set_gang_role(p_circle_id uuid, p_user_id uuid, p_role text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_role not in ('member', 'co_leader') then raise exception 'Unknown role' using errcode = '22023'; end if;
  if not exists (select 1 from public.circles where id = p_circle_id and owner_id = (select auth.uid())) then
    raise exception 'Only the gang leader can change roles' using errcode = '42501';
  end if;
  update public.circle_members set role = p_role where circle_id = p_circle_id and user_id = p_user_id;
  if not found then raise exception 'That person is not in this gang' using errcode = '22023'; end if;
end $$;

-- Internal: move the leader role. The old leader stays in the gang as a co-leader.
create function private.hand_off(p_circle_id uuid, p_from uuid, p_to uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.circle_members where circle_id = p_circle_id and user_id = p_to;
  update public.circles set owner_id = p_to where id = p_circle_id and owner_id = p_from;
  insert into public.circle_members (circle_id, user_id, role) values (p_circle_id, p_from, 'co_leader')
    on conflict (circle_id, user_id) do update set role = 'co_leader';
end $$;
revoke all on function private.hand_off(uuid, uuid, uuid) from public, anon, authenticated;

-- Leader hands the leader role to a member of the gang.
create function public.transfer_gang(p_circle_id uuid, p_user_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if not exists (select 1 from public.circles where id = p_circle_id and owner_id = v_me for update) then
    raise exception 'Only the gang leader can hand off the role' using errcode = '42501';
  end if;
  if not exists (select 1 from public.circle_members where circle_id = p_circle_id and user_id = p_user_id) then
    raise exception 'Hand off to someone already in the gang' using errcode = '22023';
  end if;
  perform private.hand_off(p_circle_id, v_me, p_user_id);
end $$;

-- Leave a gang. A leader's role passes to the longest-standing co-leader, else the
-- longest-standing member. The gang, its invites, and anything shared with it stay.
-- Returns the new leader's id when the caller was the leader.
create function public.leave_gang(p_circle_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_next uuid;
begin
  if exists (select 1 from public.circles where id = p_circle_id and owner_id = v_me for update) then
    select user_id into v_next from public.circle_members where circle_id = p_circle_id
      order by (role = 'co_leader') desc, added_at, user_id limit 1;
    if v_next is null then
      raise exception 'You are the only one in this gang. Delete it instead.' using errcode = '22023';
    end if;
    perform private.hand_off(p_circle_id, v_me, v_next);
    delete from public.circle_members where circle_id = p_circle_id and user_id = v_me;
    return v_next;
  end if;
  delete from public.circle_members where circle_id = p_circle_id and user_id = v_me;
  if not found then raise exception 'You are not in this gang' using errcode = '22023'; end if;
  return null;
end $$;

revoke all on function public.set_gang_role(uuid, uuid, text), public.transfer_gang(uuid, uuid),
  public.leave_gang(uuid) from public, anon;
grant execute on function public.set_gang_role(uuid, uuid, text), public.transfer_gang(uuid, uuid),
  public.leave_gang(uuid) to authenticated;
