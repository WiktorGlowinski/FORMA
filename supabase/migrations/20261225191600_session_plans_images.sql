-- Grafiki ćwiczeń w bibliotece, konspektach i szablonach (Storage: session-plan-images).

ALTER TABLE public.exercises
  ADD COLUMN IF NOT EXISTS image_path text
    CHECK (image_path IS NULL OR char_length(image_path) <= 300);

ALTER TABLE public.session_plan_blocks
  ADD COLUMN IF NOT EXISTS image_path text
    CHECK (image_path IS NULL OR char_length(image_path) <= 300);

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'session-plan-images',
  'session-plan-images',
  false,
  2097152,
  ARRAY['image/webp', 'image/jpeg', 'image/png']
)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Club staff read session plan images"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'session-plan-images'
    AND (storage.foldername(name))[1] = public.get_auth_club_id()::text
    AND public.get_auth_role() IN ('coach', 'coordinator', 'club_admin')
  );

CREATE POLICY "Club staff upload session plan images"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'session-plan-images'
    AND (storage.foldername(name))[1] = public.get_auth_club_id()::text
    AND public.get_auth_role() IN ('coach', 'coordinator', 'club_admin')
  );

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

  INSERT INTO public.session_plans (
    club_id,
    training_id,
    author_id,
    goal,
    equipment,
    notes,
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
    'draft',
    NULL
  )
  ON CONFLICT (training_id) DO UPDATE
  SET goal = EXCLUDED.goal,
      equipment = EXCLUDED.equipment,
      notes = EXCLUDED.notes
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

  IF NULLIF(p_plan ->> 'id', '') IS NOT NULL THEN
    template_id := (p_plan ->> 'id')::uuid;

    UPDATE public.session_plans
    SET template_name = p_plan ->> 'template_name',
        goal = p_plan ->> 'goal',
        equipment = p_plan ->> 'equipment',
        notes = p_plan ->> 'notes'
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
      notes
    )
    VALUES (
      v_club_id,
      auth.uid(),
      p_plan ->> 'template_name',
      p_plan ->> 'goal',
      p_plan ->> 'equipment',
      p_plan ->> 'notes'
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
