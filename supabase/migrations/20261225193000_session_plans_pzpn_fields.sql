-- Pola modelu szkolenia PZPN i ustrukturyzowana lista przyborów dla konspektów i szablonów.

CREATE OR REPLACE FUNCTION public.is_valid_equipment_items(p_items jsonb)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT
    jsonb_typeof(p_items) = 'array'
    AND jsonb_array_length(p_items) <= 20
    AND NOT EXISTS (
      SELECT 1
      FROM jsonb_array_elements(p_items) AS item
      WHERE jsonb_typeof(item) IS DISTINCT FROM 'object'
        OR jsonb_typeof(item -> 'name') IS DISTINCT FROM 'string'
        OR char_length(btrim(item ->> 'name')) NOT BETWEEN 1 AND 60
        OR (
          item ? 'qty'
          AND jsonb_typeof(item -> 'qty') NOT IN ('null', 'number')
        )
        OR (
          jsonb_typeof(item -> 'qty') = 'number'
          AND (
            (item ->> 'qty') !~ '^[0-9]+$'
            OR (item ->> 'qty')::int NOT BETWEEN 1 AND 999
          )
        )
    );
$$;

ALTER TABLE public.session_plans
  ADD COLUMN IF NOT EXISTS game_objective text
    CHECK (game_objective IS NULL OR char_length(game_objective) <= 500),
  ADD COLUMN IF NOT EXISTS game_principles text
    CHECK (game_principles IS NULL OR char_length(game_principles) <= 500),
  ADD COLUMN IF NOT EXISTS actions text
    CHECK (actions IS NULL OR char_length(actions) <= 500),
  ADD COLUMN IF NOT EXISTS session_number int
    CHECK (session_number IS NULL OR session_number BETWEEN 1 AND 999),
  ADD COLUMN IF NOT EXISTS player_count int
    CHECK (player_count IS NULL OR player_count BETWEEN 1 AND 60),
  ADD COLUMN IF NOT EXISTS equipment_items jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.session_plans
  DROP CONSTRAINT IF EXISTS session_plans_equipment_items_check;

ALTER TABLE public.session_plans
  ADD CONSTRAINT session_plans_equipment_items_check
  CHECK (public.is_valid_equipment_items(equipment_items));

CREATE OR REPLACE FUNCTION public.save_session_plan(p_plan jsonb, p_blocks jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  plan_training_id uuid;
  saved_plan_id uuid;
  v_club_id uuid;
  v_equipment_items jsonb;
BEGIN
  v_club_id := public.get_auth_club_id();

  IF auth.uid() IS NULL OR v_club_id IS NULL THEN
    RAISE EXCEPTION 'Brak aktywnego profilu klubu'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF jsonb_typeof(p_plan) IS DISTINCT FROM 'object'
    OR jsonb_typeof(p_blocks) IS DISTINCT FROM 'array'
  THEN
    RAISE EXCEPTION 'Nieprawidłowy format konspektu lub bloków'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  IF jsonb_array_length(p_blocks) > 30 THEN
    RAISE EXCEPTION 'Konspekt może zawierać maksymalnie 30 bloków'
      USING ERRCODE = 'check_violation';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_blocks) AS block
    WHERE NULLIF(block ->> 'image_path', '') IS NOT NULL
      AND (block ->> 'image_path') NOT LIKE v_club_id::text || '/%'
  ) THEN
    RAISE EXCEPTION 'Ścieżka grafiki musi należeć do klubu konspektu'
      USING ERRCODE = 'check_violation';
  END IF;

  plan_training_id := (p_plan ->> 'training_id')::uuid;

  IF plan_training_id IS NULL THEN
    RAISE EXCEPTION 'Konspekt musi wskazywać trening'
      USING ERRCODE = 'not_null_violation';
  END IF;

  v_equipment_items := COALESCE(
    CASE
      WHEN jsonb_typeof(p_plan -> 'equipment_items') = 'null' THEN NULL
      ELSE p_plan -> 'equipment_items'
    END,
    '[]'::jsonb
  );

  INSERT INTO public.session_plans (
    club_id,
    training_id,
    author_id,
    goal,
    equipment,
    notes,
    game_objective,
    game_principles,
    actions,
    session_number,
    player_count,
    equipment_items,
    status,
    ready_at
  )
  VALUES (
    v_club_id,
    plan_training_id,
    auth.uid(),
    p_plan ->> 'goal',
    p_plan ->> 'equipment',
    p_plan ->> 'notes',
    p_plan ->> 'game_objective',
    p_plan ->> 'game_principles',
    p_plan ->> 'actions',
    NULLIF(p_plan ->> 'session_number', '')::int,
    NULLIF(p_plan ->> 'player_count', '')::int,
    v_equipment_items,
    'draft',
    NULL
  )
  ON CONFLICT (training_id) DO UPDATE
  SET goal = EXCLUDED.goal,
      equipment = EXCLUDED.equipment,
      notes = EXCLUDED.notes,
      game_objective = EXCLUDED.game_objective,
      game_principles = EXCLUDED.game_principles,
      actions = EXCLUDED.actions,
      session_number = EXCLUDED.session_number,
      player_count = EXCLUDED.player_count,
      equipment_items = EXCLUDED.equipment_items
  RETURNING id INTO saved_plan_id;

  DELETE FROM public.session_plan_blocks
  WHERE plan_id = saved_plan_id
    AND club_id = v_club_id;

  INSERT INTO public.session_plan_blocks (
    club_id,
    plan_id,
    part,
    position,
    exercise_id,
    title,
    duration_min,
    description,
    organization,
    coaching_points,
    image_path
  )
  SELECT
    v_club_id,
    saved_plan_id,
    (block ->> 'part')::public.session_plan_part,
    (block ->> 'position')::smallint,
    NULLIF(block ->> 'exercise_id', '')::uuid,
    block ->> 'title',
    NULLIF(block ->> 'duration_min', '')::smallint,
    block ->> 'description',
    block ->> 'organization',
    block ->> 'coaching_points',
    NULLIF(block ->> 'image_path', '')
  FROM jsonb_array_elements(p_blocks) AS block;

  RETURN saved_plan_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.save_session_plan_template(p_plan jsonb, p_blocks jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  template_id uuid;
  saved_template_id uuid;
  v_club_id uuid;
  v_equipment_items jsonb;
BEGIN
  v_club_id := public.get_auth_club_id();

  IF auth.uid() IS NULL OR v_club_id IS NULL THEN
    RAISE EXCEPTION 'Brak aktywnego profilu klubu'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF jsonb_typeof(p_plan) IS DISTINCT FROM 'object'
    OR jsonb_typeof(p_blocks) IS DISTINCT FROM 'array'
  THEN
    RAISE EXCEPTION 'Nieprawidłowy format szablonu lub bloków'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  IF jsonb_array_length(p_blocks) > 30 THEN
    RAISE EXCEPTION 'Szablon może zawierać maksymalnie 30 bloków'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NULLIF(p_plan ->> 'template_name', '') IS NULL THEN
    RAISE EXCEPTION 'Nazwa szablonu jest wymagana'
      USING ERRCODE = 'not_null_violation';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_blocks) AS block
    WHERE NULLIF(block ->> 'image_path', '') IS NOT NULL
      AND (block ->> 'image_path') NOT LIKE v_club_id::text || '/%'
  ) THEN
    RAISE EXCEPTION 'Ścieżka grafiki musi należeć do klubu szablonu'
      USING ERRCODE = 'check_violation';
  END IF;

  v_equipment_items := COALESCE(
    CASE
      WHEN jsonb_typeof(p_plan -> 'equipment_items') = 'null' THEN NULL
      ELSE p_plan -> 'equipment_items'
    END,
    '[]'::jsonb
  );

  IF NULLIF(p_plan ->> 'id', '') IS NOT NULL THEN
    template_id := (p_plan ->> 'id')::uuid;

    UPDATE public.session_plans
    SET template_name = p_plan ->> 'template_name',
        goal = p_plan ->> 'goal',
        equipment = p_plan ->> 'equipment',
        notes = p_plan ->> 'notes',
        game_objective = p_plan ->> 'game_objective',
        game_principles = p_plan ->> 'game_principles',
        actions = p_plan ->> 'actions',
        session_number = NULLIF(p_plan ->> 'session_number', '')::int,
        player_count = NULLIF(p_plan ->> 'player_count', '')::int,
        equipment_items = v_equipment_items
    WHERE id = template_id
      AND training_id IS NULL
      AND club_id = v_club_id
    RETURNING id INTO saved_template_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Nie znaleziono szablonu lub brak uprawnień'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  ELSE
    INSERT INTO public.session_plans (
      club_id,
      author_id,
      template_name,
      goal,
      equipment,
      notes,
      game_objective,
      game_principles,
      actions,
      session_number,
      player_count,
      equipment_items
    )
    VALUES (
      v_club_id,
      auth.uid(),
      p_plan ->> 'template_name',
      p_plan ->> 'goal',
      p_plan ->> 'equipment',
      p_plan ->> 'notes',
      p_plan ->> 'game_objective',
      p_plan ->> 'game_principles',
      p_plan ->> 'actions',
      NULLIF(p_plan ->> 'session_number', '')::int,
      NULLIF(p_plan ->> 'player_count', '')::int,
      v_equipment_items
    )
    RETURNING id INTO saved_template_id;
  END IF;

  DELETE FROM public.session_plan_blocks
  WHERE plan_id = saved_template_id
    AND club_id = v_club_id;

  INSERT INTO public.session_plan_blocks (
    club_id,
    plan_id,
    part,
    position,
    exercise_id,
    title,
    duration_min,
    description,
    organization,
    coaching_points,
    image_path
  )
  SELECT
    v_club_id,
    saved_template_id,
    (block ->> 'part')::public.session_plan_part,
    (block ->> 'position')::smallint,
    NULLIF(block ->> 'exercise_id', '')::uuid,
    block ->> 'title',
    NULLIF(block ->> 'duration_min', '')::smallint,
    block ->> 'description',
    block ->> 'organization',
    block ->> 'coaching_points',
    NULLIF(block ->> 'image_path', '')
  FROM jsonb_array_elements(p_blocks) AS block;

  RETURN saved_template_id;
END;
$$;
