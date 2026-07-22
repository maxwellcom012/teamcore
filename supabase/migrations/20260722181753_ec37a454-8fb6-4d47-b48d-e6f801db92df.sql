
DO $$
DECLARE
  names TEXT[][] := ARRAY[
    ARRAY['Ahmed','Hassan','GK','right'],
    ARRAY['Mohamed','Salah','RB','right'],
    ARRAY['Omar','Ali','CB','left'],
    ARRAY['Youssef','Ibrahim','CB','right'],
    ARRAY['Mahmoud','Fathi','LB','left'],
    ARRAY['Kareem','Nabil','CDM','right'],
    ARRAY['Hossam','Adel','CM','right'],
    ARRAY['Amr','Zaki','CAM','left'],
    ARRAY['Tarek','Said','RW','right'],
    ARRAY['Islam','Gamal','ST','right'],
    ARRAY['Ziad','Mostafa','LW','left']
  ];
  i INT;
  uid UUID;
  v_email TEXT;
  v_first TEXT;
  v_last TEXT;
  v_pos TEXT;
  v_foot TEXT;
BEGIN
  FOR i IN 1..11 LOOP
    v_first := names[i][1];
    v_last  := names[i][2];
    v_pos   := names[i][3];
    v_foot  := names[i][4];
    v_email := 'player' || i || '.shabana@example.test';

    IF EXISTS (SELECT 1 FROM auth.users u WHERE u.email = v_email) THEN
      CONTINUE;
    END IF;

    uid := gen_random_uuid();

    INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at, confirmation_token, email_change,
      email_change_token_new, recovery_token
    ) VALUES (
      '00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated',
      v_email, crypt('Player' || i || '!Shabana', gen_salt('bf')),
      now(), '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('full_name', v_first || ' ' || v_last),
      now(), now(), '', '', '', ''
    );

    INSERT INTO auth.identities (
      id, user_id, identity_data, provider, provider_id,
      last_sign_in_at, created_at, updated_at
    ) VALUES (
      gen_random_uuid(), uid,
      jsonb_build_object('sub', uid::text, 'email', v_email, 'email_verified', true),
      'email', uid::text, now(), now(), now()
    );

    INSERT INTO public.profiles (id, email, full_name, display_name, status)
    VALUES (uid, v_email, v_first || ' ' || v_last, v_first, 'active')
    ON CONFLICT (id) DO UPDATE SET
      full_name = EXCLUDED.full_name,
      display_name = EXCLUDED.display_name,
      status = 'active';

    INSERT INTO public.players (
      profile_id, first_name, last_name, display_name,
      jersey_number, primary_position, preferred_foot, status
    ) VALUES (
      uid, v_first, v_last, v_first, i,
      v_pos::public.player_position, v_foot::public.preferred_foot, 'active'
    )
    ON CONFLICT (profile_id) DO NOTHING;
  END LOOP;
END $$;
