-- Circles management, invite links, and per-spot usual circles.
-- Invite codes are 128-bit random, single-use, expire after 7 days, and can be revoked.
-- Invitees never read the invites table: they go through two narrow SECURITY DEFINER RPCs.

create table public.circle_invites (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circles(id) on delete cascade,
  code text not null unique default translate(encode(extensions.gen_random_bytes(16), 'base64'), '+/=', '-_'),
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  revoked_at timestamptz,
  used_by uuid references public.profiles(id) on delete set null,
  used_at timestamptz
);
create index on public.circle_invites(circle_id);

alter table public.circle_invites enable row level security;
revoke all on public.circle_invites from anon;

create policy invites_read on public.circle_invites for select to authenticated
  using (private.is_circle_owner(circle_id));
create policy invites_insert on public.circle_invites for insert to authenticated
  with check (private.is_circle_owner(circle_id) and created_by = (select auth.uid()));
create policy invites_update on public.circle_invites for update to authenticated
  using (private.is_circle_owner(circle_id)) with check (private.is_circle_owner(circle_id));
create policy invites_delete on public.circle_invites for delete to authenticated
  using (private.is_circle_owner(circle_id));
-- Owners may only revoke; codes, expiry and use are server-controlled.
revoke insert, update on public.circle_invites from authenticated;
grant insert (circle_id) on public.circle_invites to authenticated;
grant update (revoked_at) on public.circle_invites to authenticated;

-- Circles: owners may rename only (owner_id is immutable).
revoke update on public.circles from authenticated;
grant update (name, emoji) on public.circles to authenticated;

-- What an invitee sees before accepting: circle name and inviter name, nothing else.
create or replace function public.preview_circle_invite(p_code text)
returns table (circle_name text, inviter_name text, status text)
language sql stable security definer set search_path = '' as $$
  select c.name, p.display_name,
    case
      when i.revoked_at is not null or i.expires_at <= now() then 'expired'
      when i.used_at is not null then 'used'
      when c.owner_id = (select auth.uid()) then 'own'
      when exists (select 1 from public.circle_members m where m.circle_id = c.id and m.user_id = (select auth.uid())) then 'member'
      else 'ok'
    end
  from public.circle_invites i
  join public.circles c on c.id = i.circle_id
  join public.profiles p on p.id = c.owner_id
  where i.code = p_code;
$$;

create or replace function public.accept_circle_invite(p_code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_inv public.circle_invites; v_owner uuid; v_me uuid := (select auth.uid());
begin
  if v_me is null then raise exception 'Sign in first'; end if;
  select * into v_inv from public.circle_invites where code = p_code for update;
  if not found then raise exception 'This invite link is not valid'; end if;
  if v_inv.revoked_at is not null or v_inv.expires_at <= now() then raise exception 'This invite has expired'; end if;
  if v_inv.used_at is not null then raise exception 'This invite was already used'; end if;
  select owner_id into v_owner from public.circles where id = v_inv.circle_id;
  if v_owner = v_me then raise exception 'You own this circle'; end if;
  insert into public.circle_members (circle_id, user_id) values (v_inv.circle_id, v_me)
    on conflict do nothing;
  update public.circle_invites set used_by = v_me, used_at = now() where id = v_inv.id;
  return v_inv.circle_id;
end $$;

revoke all on function public.preview_circle_invite(text), public.accept_circle_invite(text) from public, anon;
grant execute on function public.preview_circle_invite(text), public.accept_circle_invite(text) to authenticated;

-- Per-spot usual circles. Used only to SUGGEST in the check-in flow; never preselected.
create table public.spot_usual_circles (
  spot_id uuid not null references public.spots(id) on delete cascade,
  circle_id uuid not null references public.circles(id) on delete cascade,
  primary key (spot_id, circle_id)
);
create index on public.spot_usual_circles(circle_id);
alter table public.spot_usual_circles enable row level security;
revoke all on public.spot_usual_circles from anon;
create policy usual_read on public.spot_usual_circles for select to authenticated
  using (exists (select 1 from public.spots s where s.id = spot_id and s.owner_id = (select auth.uid())));
create policy usual_insert on public.spot_usual_circles for insert to authenticated
  with check (
    exists (select 1 from public.spots s where s.id = spot_id and s.owner_id = (select auth.uid()))
    and private.is_circle_owner(circle_id)
  );
create policy usual_delete on public.spot_usual_circles for delete to authenticated
  using (exists (select 1 from public.spots s where s.id = spot_id and s.owner_id = (select auth.uid())));
revoke update on public.spot_usual_circles from authenticated;
