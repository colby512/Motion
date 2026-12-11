-- Synthetic demo data only. Password for all demo users: motion-demo-2026
-- host@motion.demo (Hana), sports@motion.demo (Sam, in Sports), games@motion.demo (Gia, in Game Night), outsider@motion.demo (Oz)
do $$
declare
  u record;
  host uuid := '11111111-1111-4111-8111-111111111111';
  sports uuid := '22222222-2222-4222-8222-222222222222';
  games uuid := '33333333-3333-4333-8333-333333333333';
  outsider uuid := '44444444-4444-4444-8444-444444444444';
  c_sports uuid := 'aaaaaaaa-0000-4000-8000-000000000001';
  c_games uuid := 'aaaaaaaa-0000-4000-8000-000000000002';
begin
  for u in select * from (values
    (host, 'host@motion.demo', 'Hana (host)'),
    (sports, 'sports@motion.demo', 'Sam (Sports)'),
    (games, 'games@motion.demo', 'Gia (Game Night)'),
    (outsider, 'outsider@motion.demo', 'Oz (outsider)')) as t(id, email, name)
  loop
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current, reauthentication_token, phone_change, phone_change_token)
    values ('00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
      extensions.crypt('motion-demo-2026', extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}', jsonb_build_object('display_name', u.name), now(), now(),
      '', '', '', '', '', '', '', '');
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), u.id, u.id::text, jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
      'email', now(), now(), now());
  end loop;

  insert into public.spots (id, owner_id, name, emoji) values
    ('bbbbbbbb-0000-4000-8000-000000000001', host, 'Pickleball courts', '🏓'),
    ('bbbbbbbb-0000-4000-8000-000000000002', host, 'Mahjong night @ Corner Café', '🀄'),
    ('bbbbbbbb-0000-4000-8000-000000000003', host, 'Riverside run loop', '🏃');
  insert into public.circles (id, owner_id, name, emoji) values
    (c_sports, host, 'Sports', '🏓'),
    (c_games, host, 'Game Night', '🎲');
  insert into public.circle_members (circle_id, user_id) values (c_sports, sports), (c_games, games);
  insert into public.spots (id, owner_id, name, emoji) values ('bbbbbbbb-0000-4000-8000-000000000009', outsider, 'Oz''s climbing gym', '🧗');
  insert into public.circles (id, owner_id, name, emoji) values ('aaaaaaaa-0000-4000-8000-000000000009', outsider, 'Climbers', '🧗');
end $$;
