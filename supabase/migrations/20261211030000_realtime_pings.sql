-- Live updates without leaking data.
-- Database triggers send an EMPTY broadcast ("changed") to private Realtime topics:
--   circle:<circle_id>  heard by that circle's owner and current members
--   user:<user_id>      heard only by that user
-- Clients re-read through RLS on every ping, so a ping never reveals content, and
-- access decisions stay in the existing policies. Joining a topic is authorized by RLS on realtime.messages.

create or replace function private.can_listen(p_topic text)
returns boolean language sql stable security definer set search_path = '' as $$
  select case
    when p_topic = 'user:' || (select auth.uid())::text then true
    when p_topic ~ '^circle:[0-9a-f-]{36}$' then
      private.is_circle_owner(substr(p_topic, 8)::uuid) or private.is_circle_member(substr(p_topic, 8)::uuid)
    else false
  end;
$$;
grant execute on function private.can_listen(text) to authenticated;

create policy motion_listen on realtime.messages for select to authenticated
  using (realtime.messages.extension = 'broadcast' and private.can_listen((select realtime.topic())));

create or replace function private.ping(p_topic text)
returns void language sql security definer set search_path = '' as $$
  select realtime.send('{}'::jsonb, 'changed', p_topic, true);
$$;

create or replace function private.ping_check_in(p_check_in_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select a.circle_id from public.check_in_audiences a where a.check_in_id = p_check_in_id loop
    perform private.ping('circle:' || r.circle_id);
  end loop;
  perform private.ping('user:' || host_id) from public.check_ins where id = p_check_in_id;
end $$;

create or replace function private.on_check_in_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'check_ins' then
    perform private.ping_check_in(coalesce(new.id, old.id));
  elsif tg_table_name = 'check_in_audiences' then
    perform private.ping('circle:' || coalesce(new.circle_id, old.circle_id));
  elsif tg_table_name = 'check_in_responses' then
    perform private.ping_check_in(coalesce(new.check_in_id, old.check_in_id));
  elsif tg_table_name = 'circle_members' then
    perform private.ping('circle:' || coalesce(new.circle_id, old.circle_id));
    perform private.ping('user:' || coalesce(new.user_id, old.user_id));
  end if;
  return null;
end $$;

create trigger ping_check_ins after insert or update on public.check_ins
  for each row execute function private.on_check_in_change();
create trigger ping_audiences after insert or delete on public.check_in_audiences
  for each row execute function private.on_check_in_change();
create trigger ping_responses after insert or delete on public.check_in_responses
  for each row execute function private.on_check_in_change();
create trigger ping_members after insert or delete on public.circle_members
  for each row execute function private.on_check_in_change();
