insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
) values
  (
    '00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000001',
    'authenticated', 'authenticated', 'test-family@weeklytable.test', '', now(),
    '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''
  ),
  (
    '00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000002',
    'authenticated', 'authenticated', 'other-family@weeklytable.test', '', now(),
    '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''
  );

insert into auth.identities (
  id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at
) values
  (
    gen_random_uuid(), 'aaaaaaaa-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'email',
    '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","email":"test-family@weeklytable.test","email_verified":true}',
    now(), now(), now()
  ),
  (
    gen_random_uuid(), 'aaaaaaaa-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000002', 'email',
    '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","email":"other-family@weeklytable.test","email_verified":true}',
    now(), now(), now()
  );

insert into public.households (
  id, name, weekly_budget, cuisines, stores, shop_day, weekend_prep, setup_completed_at
) values
  (
    'bbbbbbbb-0000-4000-8000-000000000001', 'Test family', 250,
    '{Chinese,Italian,Mexican}', '{supermarket,asian_grocer}', 6, true, now()
  ),
  (
    'bbbbbbbb-0000-4000-8000-000000000002', 'Other family', 180,
    '{Japanese,Indian}', '{supermarket}', 7, false, now()
  );

insert into public.household_users (user_id, household_id, role) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000001', 'owner'),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'bbbbbbbb-0000-4000-8000-000000000002', 'owner');

insert into public.dinner_settings (household_id, weekday, mode, max_minutes) values
  ('bbbbbbbb-0000-4000-8000-000000000001', 1, 'cook', 30),
  ('bbbbbbbb-0000-4000-8000-000000000001', 2, 'cook', 15),
  ('bbbbbbbb-0000-4000-8000-000000000001', 3, 'cook', 30),
  ('bbbbbbbb-0000-4000-8000-000000000001', 4, 'leftovers', null),
  ('bbbbbbbb-0000-4000-8000-000000000001', 5, 'cook', 45),
  ('bbbbbbbb-0000-4000-8000-000000000001', 6, 'cook', 60),
  ('bbbbbbbb-0000-4000-8000-000000000001', 7, 'cook', 60),
  ('bbbbbbbb-0000-4000-8000-000000000002', 1, 'cook', 30),
  ('bbbbbbbb-0000-4000-8000-000000000002', 2, 'cook', 30),
  ('bbbbbbbb-0000-4000-8000-000000000002', 3, 'cook', 30),
  ('bbbbbbbb-0000-4000-8000-000000000002', 4, 'cook', 30),
  ('bbbbbbbb-0000-4000-8000-000000000002', 5, 'cook', 30),
  ('bbbbbbbb-0000-4000-8000-000000000002', 6, 'cook', 60),
  ('bbbbbbbb-0000-4000-8000-000000000002', 7, 'cook', 60);

insert into public.members (
  id, household_id, name, birth_year, portion_factor, kids_version, usually_cooks, created_at
) values
  ('cccccccc-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000001', 'Alex', null, 1, false, true, now()),
  ('cccccccc-0000-4000-8000-000000000002', 'bbbbbbbb-0000-4000-8000-000000000001', 'Sam', null, 1, false, false, now() + interval '1 second'),
  ('cccccccc-0000-4000-8000-000000000003', 'bbbbbbbb-0000-4000-8000-000000000001', 'Mia', 2018, 0.75, false, false, now() + interval '2 seconds'),
  ('cccccccc-0000-4000-8000-000000000004', 'bbbbbbbb-0000-4000-8000-000000000001', 'Leo', 2021, 0.5, true, false, now() + interval '3 seconds'),
  ('cccccccc-0000-4000-8000-000000000011', 'bbbbbbbb-0000-4000-8000-000000000002', 'Robin', null, 1, false, true, now()),
  ('cccccccc-0000-4000-8000-000000000012', 'bbbbbbbb-0000-4000-8000-000000000002', 'Kit', 2015, 0.75, false, false, now() + interval '1 second');

insert into public.dietary_rules (id, household_id, member_id, kind, tag, label, is_hard) values
  (
    'dddddddd-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000001',
    'cccccccc-0000-4000-8000-000000000004', 'allergy', 'peanut', 'peanut', true
  ),
  (
    'dddddddd-0000-4000-8000-000000000002', 'bbbbbbbb-0000-4000-8000-000000000001',
    null, 'religious', 'pork', 'pork', true
  ),
  (
    'dddddddd-0000-4000-8000-000000000011', 'bbbbbbbb-0000-4000-8000-000000000002',
    null, 'medical', 'gluten', 'gluten', true
  );
