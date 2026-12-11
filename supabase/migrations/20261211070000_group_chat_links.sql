-- Group-chat gang links: one invite link a leader or co-leader can post in a WhatsApp or
-- iMessage group. It works for up to max_uses people (1-50), expires like any invite
-- (7 days) and can be revoked. Existing single-use invites keep max_uses null.
-- Joining still goes through accept_circle_invite; nobody reads the invites table directly.

alter table public.circle_invites
  add column max_uses int check (max_uses between 1 and 50),
  add column use_count int not null default 0;

grant insert (max_uses) on public.circle_invites to authenticated;
grant select (max_uses, use_count) on public.circle_invites to authenticated;

create or replace function public.preview_circle_invite(p_code text)
returns table (circle_name text, inviter_name text, status text)
language sql stable security definer set search_path = '' as $$
  select c.name, p.display_name,
    case
      when i.revoked_at is not null or i.expires_at <= now() then 'expired'
      when c.owner_id = (select auth.uid()) then 'own'
      when exists (select 1 from public.circle_members m where m.circle_id = c.id and m.user_id = (select auth.uid())) then 'member'
      when i.max_uses is null and i.used_at is not null then 'used'
      when i.max_uses is not null and i.use_count >= i.max_uses then 'used'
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
  select owner_id into v_owner from public.circles where id = v_inv.circle_id;
  if v_owner = v_me then raise exception 'You own this circle'; end if;
  if exists (select 1 from public.circle_members where circle_id = v_inv.circle_id and user_id = v_me) then
    return v_inv.circle_id; -- already in: joining again uses nothing up
  end if;
  if v_inv.max_uses is null then
    if v_inv.used_at is not null then raise exception 'This invite was already used'; end if;
    update public.circle_invites set used_by = v_me, used_at = now() where id = v_inv.id;
  else
    if v_inv.use_count >= v_inv.max_uses then raise exception 'This group link is full'; end if;
    update public.circle_invites set use_count = use_count + 1 where id = v_inv.id;
  end if;
  insert into public.circle_members (circle_id, user_id) values (v_inv.circle_id, v_me);
  return v_inv.circle_id;
end $$;

revoke all on function public.preview_circle_invite(text), public.accept_circle_invite(text) from public, anon;
grant execute on function public.preview_circle_invite(text), public.accept_circle_invite(text) to authenticated;
