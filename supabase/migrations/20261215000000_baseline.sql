


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE EXTENSION IF NOT EXISTS "pg_stat_statements" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "supabase_vault" WITH SCHEMA "vault";






CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA "extensions";






CREATE TYPE "public"."absence_reason" AS ENUM (
    'unexcused',
    'excused',
    'sick',
    'injury'
);


ALTER TYPE "public"."absence_reason" OWNER TO "postgres";


CREATE TYPE "public"."evaluation_score" AS ENUM (
    '-',
    '0',
    '+'
);


ALTER TYPE "public"."evaluation_score" OWNER TO "postgres";


CREATE TYPE "public"."evaluation_status" AS ENUM (
    'unrated',
    'partial',
    'completed'
);


ALTER TYPE "public"."evaluation_status" OWNER TO "postgres";


CREATE TYPE "public"."survey_recipient" AS ENUM (
    'player',
    'parent'
);


ALTER TYPE "public"."survey_recipient" OWNER TO "postgres";


CREATE TYPE "public"."survey_variant" AS ENUM (
    'kids_3',
    'kids_5',
    'standard'
);


ALTER TYPE "public"."survey_variant" OWNER TO "postgres";


CREATE TYPE "public"."survey_variant_mode" AS ENUM (
    'auto',
    'kids',
    'standard'
);


ALTER TYPE "public"."survey_variant_mode" OWNER TO "postgres";


CREATE TYPE "public"."training_status" AS ENUM (
    'scheduled',
    'completed',
    'cancelled'
);


ALTER TYPE "public"."training_status" OWNER TO "postgres";


CREATE TYPE "public"."user_role" AS ENUM (
    'master_admin',
    'club_admin',
    'coordinator',
    'coach'
);


ALTER TYPE "public"."user_role" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."audit_business_record_change"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  record_club_id uuid;
  record_id uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN
    record_club_id := OLD.club_id;
    record_id := OLD.id;
  ELSE
    record_club_id := NEW.club_id;
    record_id := NEW.id;
  END IF;

  INSERT INTO public.audit_logs (
    club_id,
    user_id,
    table_name,
    record_id,
    action,
    old_data,
    new_data,
    created_at
  )
  VALUES (
    record_club_id,
    auth.uid(),
    TG_TABLE_NAME,
    record_id,
    TG_OP,
    CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN to_jsonb(OLD) ELSE NULL END,
    CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN to_jsonb(NEW) ELSE NULL END,
    now()
  );

  RETURN COALESCE(NEW, OLD);
END;
$$;


ALTER FUNCTION "public"."audit_business_record_change"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_auth_club_id"() RETURNS "uuid"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    AS $$
    select club_id from profiles where id = auth.uid();
$$;


ALTER FUNCTION "public"."get_auth_club_id"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_auth_role"() RETURNS "public"."user_role"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    AS $$
    select role from profiles where id = auth.uid();
$$;


ALTER FUNCTION "public"."get_auth_role"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_current_user_club_id"() RETURNS "uuid"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT COALESCE(
    (SELECT club_id FROM profiles WHERE id = auth.uid() AND club_id IS NOT NULL LIMIT 1),
    (SELECT t.club_id FROM team_coaches tc JOIN teams t ON t.id = tc.team_id WHERE tc.coach_id = auth.uid() AND tc.revoked_at IS NULL LIMIT 1)
  );
$$;


ALTER FUNCTION "public"."get_current_user_club_id"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."handle_player_team_change"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
begin
    if (tg_op = 'INSERT') then
        insert into player_team_history (club_id, player_id, team_id, joined_at)
        values (new.club_id, new.id, new.current_team_id, now());
    elsif (tg_op = 'UPDATE' and old.current_team_id is distinct from new.current_team_id) then
        update player_team_history
        set left_at = now()
        where player_id = new.id and team_id = old.current_team_id and left_at is null;

        insert into player_team_history (club_id, player_id, team_id, joined_at)
        values (new.club_id, new.id, new.current_team_id, now());
    end if;
    return new;
end;
$$;


ALTER FUNCTION "public"."handle_player_team_change"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_coach_of_team"("check_team_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    AS $$
  SELECT EXISTS (
    SELECT 1 
    FROM public.team_coaches
    WHERE coach_id = auth.uid() 
      AND team_id = check_team_id
  );
$$;


ALTER FUNCTION "public"."is_coach_of_team"("check_team_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_coach_of_training"("check_training_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    AS $$
  SELECT EXISTS (
    SELECT 1 
    FROM public.trainings t
    INNER JOIN public.team_coaches tc ON tc.team_id = t.team_id
    WHERE t.id = check_training_id 
      AND tc.coach_id = auth.uid()
  );
$$;


ALTER FUNCTION "public"."is_coach_of_training"("check_training_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."log_evaluation_audit"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
begin
    if (tg_op = 'UPDATE') then
        insert into audit_logs (club_id, user_id, table_name, record_id, action, old_data, new_data)
        values (
            new.club_id,
            new.evaluator_id,
            'evaluations',
            new.id,
            'UPDATE',
            to_jsonb(old),
            to_jsonb(new)
        );
    elsif (tg_op = 'DELETE') then
        insert into audit_logs (club_id, user_id, table_name, record_id, action, old_data)
        values (
            old.club_id,
            old.evaluator_id,
            'evaluations',
            old.id,
            'DELETE',
            to_jsonb(old)
        );
    end if;
    return coalesce(new, old);
end;
$$;


ALTER FUNCTION "public"."log_evaluation_audit"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."sync_training_evaluation_status"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
declare
    v_training_id uuid;
    v_total_players int;
    v_evaluated_players int;
begin
    v_training_id := coalesce(new.training_id, old.training_id);

    -- Pobieramy liczbę aktywnych zawodników w zespole tego treningu
    select count(*)
    into v_total_players
    from players p
    join trainings t on t.team_id = p.current_team_id
    where t.id = v_training_id and p.is_active = true;

    -- Pobieramy liczbę ocenionych
    select count(*)
    into v_evaluated_players
    from evaluations
    where training_id = v_training_id;

    if v_evaluated_players = 0 then
        update trainings set evaluation_status = 'unrated' where id = v_training_id;
    elsif v_evaluated_players >= v_total_players then
        update trainings set evaluation_status = 'completed' where id = v_training_id;
    else
        update trainings set evaluation_status = 'partial' where id = v_training_id;
    end if;

    return coalesce(new, old);
end;
$$;


ALTER FUNCTION "public"."sync_training_evaluation_status"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."sync_user_metadata_to_jwt"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  UPDATE auth.users
  SET raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb) || 
    jsonb_build_object(
      'role', NEW.role,
      'club_id', NEW.club_id
    )
  WHERE id = NEW.id;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."sync_user_metadata_to_jwt"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."transfer_player_to_team"("p_club_id" "uuid", "p_player_id" "uuid", "p_team_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_current_team_id uuid;
  v_transferred_at timestamptz := now();
BEGIN
  SELECT current_team_id
  INTO v_current_team_id
  FROM public.players
  WHERE id = p_player_id
    AND club_id = p_club_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nie znaleziono zawodnika w klubie.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.teams
    WHERE id = p_team_id
      AND club_id = p_club_id
      AND is_active = true
  ) THEN
    RAISE EXCEPTION 'Wybrana drużyna nie istnieje lub jest nieaktywna.';
  END IF;

  IF v_current_team_id = p_team_id THEN
    RETURN;
  END IF;

  IF v_current_team_id IS NOT NULL THEN
    UPDATE public.player_team_history
    SET left_at = v_transferred_at
    WHERE club_id = p_club_id
      AND player_id = p_player_id
      AND team_id = v_current_team_id
      AND left_at IS NULL;
  END IF;

  UPDATE public.players
  SET current_team_id = p_team_id,
      updated_at = v_transferred_at
  WHERE id = p_player_id
    AND club_id = p_club_id;

  INSERT INTO public.player_team_history (club_id, player_id, team_id, joined_at)
  VALUES (p_club_id, p_player_id, p_team_id, v_transferred_at);
END;
$$;


ALTER FUNCTION "public"."transfer_player_to_team"("p_club_id" "uuid", "p_player_id" "uuid", "p_team_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_updated_at_column"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
begin
    new.updated_at = now();
    return new;
end;
$$;


ALTER FUNCTION "public"."update_updated_at_column"() OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."audit_logs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "club_id" "uuid" NOT NULL,
    "user_id" "uuid",
    "table_name" "text" NOT NULL,
    "record_id" "uuid" NOT NULL,
    "action" "text" NOT NULL,
    "old_data" "jsonb",
    "new_data" "jsonb",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "audit_logs_action_check" CHECK (("action" = ANY (ARRAY['INSERT'::"text", 'UPDATE'::"text", 'DELETE'::"text"])))
);


ALTER TABLE "public"."audit_logs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."bug_reports" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "club_id" "uuid",
    "title" "text" NOT NULL,
    "description" "text" NOT NULL,
    "category" "text" DEFAULT 'bug'::"text" NOT NULL,
    "priority" "text" DEFAULT 'normal'::"text" NOT NULL,
    "page_url" "text",
    "browser_info" "text",
    "screenshot_path" "text",
    "status" "text" DEFAULT 'new'::"text" NOT NULL,
    "admin_note" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "resolved_at" timestamp with time zone,
    "github_issue_number" integer,
    "github_issue_url" "text",
    CONSTRAINT "bug_reports_category_check" CHECK (("category" = ANY (ARRAY['bug'::"text", 'suggestion'::"text", 'login'::"text"]))),
    CONSTRAINT "bug_reports_priority_check" CHECK (("priority" = ANY (ARRAY['low'::"text", 'normal'::"text", 'high'::"text"]))),
    CONSTRAINT "bug_reports_status_check" CHECK (("status" = ANY (ARRAY['new'::"text", 'in_progress'::"text", 'resolved'::"text", 'rejected'::"text"])))
);


ALTER TABLE "public"."bug_reports" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."club_fields" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "club_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "club_fields_name_check" CHECK ((("name" = "btrim"("name")) AND ("length"("name") > 0)))
);


ALTER TABLE "public"."club_fields" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."clubs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "slug" "text" NOT NULL,
    "logo_url" "text",
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."clubs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."evaluation_reviews" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "club_id" "uuid" NOT NULL,
    "training_id" "uuid" NOT NULL,
    "player_id" "uuid" NOT NULL,
    "reviewer_id" "uuid" NOT NULL,
    "score" "public"."evaluation_score" NOT NULL,
    "comment" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "evaluation_reviews_comment_check" CHECK (("char_length"("comment") <= 2000))
);


ALTER TABLE "public"."evaluation_reviews" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."evaluations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "club_id" "uuid" NOT NULL,
    "training_id" "uuid" NOT NULL,
    "player_id" "uuid" NOT NULL,
    "evaluator_id" "uuid",
    "is_present" boolean NOT NULL,
    "score" "public"."evaluation_score",
    "absence_reason" "public"."absence_reason",
    "is_guest" boolean DEFAULT false NOT NULL,
    "comment" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "check_evaluation_integrity" CHECK (((("is_present" = true) AND ("absence_reason" IS NULL) AND (("score" IS NULL) OR ("score" = ANY (ARRAY['+'::"public"."evaluation_score", '0'::"public"."evaluation_score", '-'::"public"."evaluation_score"])))) OR (("is_present" = false) AND ("score" IS NULL) AND ("absence_reason" IS NOT NULL))))
);


ALTER TABLE "public"."evaluations" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."password_reset_requests" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "email_hash" "text" NOT NULL,
    "ip_hash" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."password_reset_requests" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."player_team_history" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "club_id" "uuid" NOT NULL,
    "player_id" "uuid" NOT NULL,
    "team_id" "uuid" NOT NULL,
    "joined_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "left_at" timestamp with time zone
);


ALTER TABLE "public"."player_team_history" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."players" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "club_id" "uuid" NOT NULL,
    "current_team_id" "uuid" NOT NULL,
    "first_name" "text" NOT NULL,
    "last_name" "text" NOT NULL,
    "birth_year" integer NOT NULL,
    "birth_date" "date",
    "jersey_number" integer,
    "avatar_url" "text",
    "parent_name" "text",
    "parent_email" "text",
    "parent_phone" "text",
    "preferred_survey_recipient" "public"."survey_recipient" DEFAULT 'player'::"public"."survey_recipient" NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "phone" "text",
    "email" "text"
);


ALTER TABLE "public"."players" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."post_training_surveys" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "club_id" "uuid" NOT NULL,
    "training_id" "uuid" NOT NULL,
    "player_id" "uuid" NOT NULL,
    "token" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "recipient" "public"."survey_recipient" NOT NULL,
    "fatigue" integer,
    "satisfaction" integer,
    "feedback_note" "text",
    "is_completed" boolean DEFAULT false NOT NULL,
    "completed_at" timestamp with time zone,
    "expires_at" timestamp with time zone DEFAULT ("now"() + '24:00:00'::interval) NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "survey_variant" "public"."survey_variant" DEFAULT 'standard'::"public"."survey_variant" NOT NULL,
    "mood" smallint,
    "enjoyment" smallint,
    "belonging" smallint,
    CONSTRAINT "post_training_surveys_belonging_check" CHECK ((("belonging" >= 1) AND ("belonging" <= 5))),
    CONSTRAINT "post_training_surveys_enjoyment_check" CHECK ((("enjoyment" >= 1) AND ("enjoyment" <= 5))),
    CONSTRAINT "post_training_surveys_fatigue_check" CHECK ((("fatigue" >= 1) AND ("fatigue" <= 5))),
    CONSTRAINT "post_training_surveys_mood_check" CHECK ((("mood" >= 1) AND ("mood" <= 5))),
    CONSTRAINT "post_training_surveys_satisfaction_check" CHECK ((("satisfaction" >= 1) AND ("satisfaction" <= 5)))
);


ALTER TABLE "public"."post_training_surveys" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."profiles" (
    "id" "uuid" NOT NULL,
    "club_id" "uuid",
    "email" "text" NOT NULL,
    "full_name" "text" NOT NULL,
    "role" "public"."user_role" DEFAULT 'coach'::"public"."user_role" NOT NULL,
    "avatar_url" "text",
    "phone" "text",
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."profiles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."seasons" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "club_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "start_date" "date" NOT NULL,
    "end_date" "date" NOT NULL,
    "is_current" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "check_season_dates" CHECK (("end_date" > "start_date"))
);


ALTER TABLE "public"."seasons" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."team_coaches" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "club_id" "uuid" NOT NULL,
    "team_id" "uuid" NOT NULL,
    "coach_id" "uuid" NOT NULL,
    "is_primary" boolean DEFAULT false NOT NULL,
    "assigned_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "revoked_at" timestamp with time zone
);


ALTER TABLE "public"."team_coaches" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."teams" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "club_id" "uuid" NOT NULL,
    "season_id" "uuid",
    "name" "text" NOT NULL,
    "age_group" "text",
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "survey_variant_mode" "public"."survey_variant_mode" DEFAULT 'auto'::"public"."survey_variant_mode" NOT NULL
);


ALTER TABLE "public"."teams" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."training_reviewers" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "club_id" "uuid" NOT NULL,
    "training_id" "uuid" NOT NULL,
    "reviewer_id" "uuid" NOT NULL,
    "completed_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."training_reviewers" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."trainings" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "club_id" "uuid" NOT NULL,
    "team_id" "uuid" NOT NULL,
    "lead_coach_id" "uuid",
    "date" "date" NOT NULL,
    "start_time" time without time zone NOT NULL,
    "end_time" time without time zone,
    "topic" "text",
    "main_goal" "text",
    "location" "text",
    "training_type" "text",
    "organizational_note" "text",
    "status" "public"."training_status" DEFAULT 'scheduled'::"public"."training_status" NOT NULL,
    "evaluation_status" "public"."evaluation_status" DEFAULT 'unrated'::"public"."evaluation_status" NOT NULL,
    "survey_enabled" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "planned_rpe" smallint,
    CONSTRAINT "trainings_planned_rpe_check" CHECK ((("planned_rpe" IS NULL) OR (("planned_rpe" >= 1) AND ("planned_rpe" <= 5))))
);


ALTER TABLE "public"."trainings" OWNER TO "postgres";


COMMENT ON COLUMN "public"."trainings"."planned_rpe" IS 'Planowane obciążenie jednostki w skali RPE 1-5.';



CREATE OR REPLACE VIEW "public"."v_player_analytics" AS
 SELECT "e"."club_id",
    "e"."player_id",
    "p"."current_team_id",
    "p"."first_name",
    "p"."last_name",
    "count"("e"."id") AS "total_trainings",
    "count"("e"."id") FILTER (WHERE ("e"."is_present" = true)) AS "attendances_count",
    "count"("e"."id") FILTER (WHERE ("e"."is_present" = false)) AS "absences_count",
    "round"(((("count"("e"."id") FILTER (WHERE ("e"."is_present" = true)))::numeric / (NULLIF("count"("e"."id"), 0))::numeric) * (100)::numeric), 1) AS "attendance_rate",
    "count"("e"."id") FILTER (WHERE ("e"."score" = '-'::"public"."evaluation_score")) AS "minus_count",
    "count"("e"."id") FILTER (WHERE ("e"."score" = '0'::"public"."evaluation_score")) AS "zero_count",
    "count"("e"."id") FILTER (WHERE ("e"."score" = '+'::"public"."evaluation_score")) AS "plus_count",
    "count"("e"."id") FILTER (WHERE ("e"."absence_reason" = 'injury'::"public"."absence_reason")) AS "injury_count",
    "count"("e"."id") FILTER (WHERE ("e"."absence_reason" = 'sick'::"public"."absence_reason")) AS "sick_count",
    "round"("avg"("s"."fatigue"), 2) AS "avg_fatigue",
    "round"("avg"("s"."satisfaction"), 2) AS "avg_satisfaction"
   FROM (("public"."evaluations" "e"
     JOIN "public"."players" "p" ON (("p"."id" = "e"."player_id")))
     LEFT JOIN "public"."post_training_surveys" "s" ON ((("s"."training_id" = "e"."training_id") AND ("s"."player_id" = "e"."player_id") AND ("s"."is_completed" = true))))
  GROUP BY "e"."club_id", "e"."player_id", "p"."current_team_id", "p"."first_name", "p"."last_name";


ALTER VIEW "public"."v_player_analytics" OWNER TO "postgres";


ALTER TABLE ONLY "public"."audit_logs"
    ADD CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."bug_reports"
    ADD CONSTRAINT "bug_reports_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."club_fields"
    ADD CONSTRAINT "club_fields_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."clubs"
    ADD CONSTRAINT "clubs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."clubs"
    ADD CONSTRAINT "clubs_slug_key" UNIQUE ("slug");



ALTER TABLE ONLY "public"."evaluation_reviews"
    ADD CONSTRAINT "evaluation_reviews_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."evaluation_reviews"
    ADD CONSTRAINT "evaluation_reviews_training_id_player_id_reviewer_id_key" UNIQUE ("training_id", "player_id", "reviewer_id");



ALTER TABLE ONLY "public"."evaluations"
    ADD CONSTRAINT "evaluations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."evaluations"
    ADD CONSTRAINT "evaluations_training_player_unique" UNIQUE ("training_id", "player_id");



ALTER TABLE ONLY "public"."password_reset_requests"
    ADD CONSTRAINT "password_reset_requests_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."player_team_history"
    ADD CONSTRAINT "player_team_history_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."players"
    ADD CONSTRAINT "players_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."post_training_surveys"
    ADD CONSTRAINT "post_training_surveys_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."post_training_surveys"
    ADD CONSTRAINT "post_training_surveys_token_key" UNIQUE ("token");



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_email_key" UNIQUE ("email");



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."seasons"
    ADD CONSTRAINT "seasons_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."team_coaches"
    ADD CONSTRAINT "team_coaches_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."teams"
    ADD CONSTRAINT "teams_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."training_reviewers"
    ADD CONSTRAINT "training_reviewers_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."training_reviewers"
    ADD CONSTRAINT "training_reviewers_training_id_reviewer_id_key" UNIQUE ("training_id", "reviewer_id");



ALTER TABLE ONLY "public"."trainings"
    ADD CONSTRAINT "trainings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."team_coaches"
    ADD CONSTRAINT "unique_active_coach_assignment" UNIQUE ("team_id", "coach_id", "revoked_at");



ALTER TABLE ONLY "public"."evaluations"
    ADD CONSTRAINT "unique_evaluation_per_player_training" UNIQUE ("training_id", "player_id");



ALTER TABLE ONLY "public"."post_training_surveys"
    ADD CONSTRAINT "unique_survey_token_player_training" UNIQUE ("training_id", "player_id");



CREATE UNIQUE INDEX "club_fields_club_name_unique" ON "public"."club_fields" USING "btree" ("club_id", "lower"("btrim"("name")));



CREATE INDEX "idx_audit_record" ON "public"."audit_logs" USING "btree" ("table_name", "record_id");



CREATE INDEX "idx_evaluation_reviews_training_id" ON "public"."evaluation_reviews" USING "btree" ("training_id");



CREATE INDEX "idx_evaluations_club_absence" ON "public"."evaluations" USING "btree" ("club_id", "absence_reason");



CREATE INDEX "idx_evaluations_club_score" ON "public"."evaluations" USING "btree" ("club_id", "score");



CREATE INDEX "idx_evaluations_injuries" ON "public"."evaluations" USING "btree" ("club_id", "created_at" DESC) WHERE ("absence_reason" = 'injury'::"public"."absence_reason");



CREATE INDEX "idx_evaluations_player_history" ON "public"."evaluations" USING "btree" ("player_id", "created_at" DESC);



CREATE INDEX "idx_evaluations_player_id" ON "public"."evaluations" USING "btree" ("player_id");



CREATE INDEX "idx_evaluations_training" ON "public"."evaluations" USING "btree" ("training_id");



CREATE INDEX "idx_evaluations_training_id" ON "public"."evaluations" USING "btree" ("training_id");



CREATE INDEX "idx_password_reset_requests_email_created" ON "public"."password_reset_requests" USING "btree" ("email_hash", "created_at" DESC);



CREATE INDEX "idx_password_reset_requests_ip_created" ON "public"."password_reset_requests" USING "btree" ("ip_hash", "created_at" DESC);



CREATE INDEX "idx_players_club" ON "public"."players" USING "btree" ("club_id");



CREATE INDEX "idx_players_club_search" ON "public"."players" USING "btree" ("club_id", "last_name", "first_name");



CREATE INDEX "idx_players_current_team" ON "public"."players" USING "btree" ("current_team_id");



CREATE INDEX "idx_players_team_active" ON "public"."players" USING "btree" ("current_team_id", "is_active");



CREATE INDEX "idx_players_team_id" ON "public"."players" USING "btree" ("current_team_id");



CREATE INDEX "idx_profiles_club_id" ON "public"."profiles" USING "btree" ("club_id");



CREATE INDEX "idx_profiles_club_role" ON "public"."profiles" USING "btree" ("club_id", "role");



CREATE INDEX "idx_profiles_role" ON "public"."profiles" USING "btree" ("role");



CREATE INDEX "idx_seasons_club_current" ON "public"."seasons" USING "btree" ("club_id") WHERE ("is_current" = true);



CREATE INDEX "idx_surveys_pending" ON "public"."post_training_surveys" USING "btree" ("training_id", "is_completed") WHERE ("is_completed" = false);



CREATE INDEX "idx_surveys_player" ON "public"."post_training_surveys" USING "btree" ("player_id");



CREATE INDEX "idx_surveys_player_analytics" ON "public"."post_training_surveys" USING "btree" ("player_id", "completed_at" DESC) WHERE ("is_completed" = true);



CREATE INDEX "idx_surveys_token" ON "public"."post_training_surveys" USING "btree" ("token");



CREATE INDEX "idx_surveys_training" ON "public"."post_training_surveys" USING "btree" ("training_id");



CREATE INDEX "idx_surveys_training_id" ON "public"."post_training_surveys" USING "btree" ("training_id");



CREATE INDEX "idx_team_coaches_coach_id" ON "public"."team_coaches" USING "btree" ("coach_id");



CREATE INDEX "idx_team_coaches_lookup" ON "public"."team_coaches" USING "btree" ("coach_id", "team_id");



CREATE INDEX "idx_team_coaches_team_id" ON "public"."team_coaches" USING "btree" ("team_id");



CREATE INDEX "idx_teams_club_season" ON "public"."teams" USING "btree" ("club_id", "season_id") WHERE ("is_active" = true);



CREATE INDEX "idx_training_reviewers_training_id" ON "public"."training_reviewers" USING "btree" ("training_id");



CREATE INDEX "idx_trainings_club_date" ON "public"."trainings" USING "btree" ("club_id", "date");



CREATE INDEX "idx_trainings_date_desc" ON "public"."trainings" USING "btree" ("date" DESC);



CREATE INDEX "idx_trainings_date_team" ON "public"."trainings" USING "btree" ("team_id", "date" DESC);



CREATE INDEX "idx_trainings_lead_coach" ON "public"."trainings" USING "btree" ("lead_coach_id", "date" DESC);



CREATE INDEX "idx_trainings_team_date" ON "public"."trainings" USING "btree" ("team_id", "date");



CREATE OR REPLACE TRIGGER "audit_evaluation_reviews_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."evaluation_reviews" FOR EACH ROW EXECUTE FUNCTION "public"."audit_business_record_change"();



CREATE OR REPLACE TRIGGER "audit_evaluations_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."evaluations" FOR EACH ROW EXECUTE FUNCTION "public"."audit_business_record_change"();



CREATE OR REPLACE TRIGGER "audit_trainings_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."trainings" FOR EACH ROW EXECUTE FUNCTION "public"."audit_business_record_change"();



CREATE OR REPLACE TRIGGER "on_profile_role_update" AFTER INSERT OR UPDATE OF "role", "club_id" ON "public"."profiles" FOR EACH ROW EXECUTE FUNCTION "public"."sync_user_metadata_to_jwt"();



CREATE OR REPLACE TRIGGER "tr_clubs_updated_at" BEFORE UPDATE ON "public"."clubs" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "tr_evaluation_audit" AFTER DELETE OR UPDATE ON "public"."evaluations" FOR EACH ROW EXECUTE FUNCTION "public"."log_evaluation_audit"();



CREATE OR REPLACE TRIGGER "tr_evaluations_updated_at" BEFORE UPDATE ON "public"."evaluations" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "tr_player_team_change" AFTER INSERT OR UPDATE ON "public"."players" FOR EACH ROW EXECUTE FUNCTION "public"."handle_player_team_change"();



CREATE OR REPLACE TRIGGER "tr_players_updated_at" BEFORE UPDATE ON "public"."players" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "tr_profiles_updated_at" BEFORE UPDATE ON "public"."profiles" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "tr_surveys_updated_at" BEFORE UPDATE ON "public"."post_training_surveys" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "tr_sync_evaluation_status" AFTER INSERT OR DELETE OR UPDATE ON "public"."evaluations" FOR EACH ROW EXECUTE FUNCTION "public"."sync_training_evaluation_status"();



CREATE OR REPLACE TRIGGER "tr_teams_updated_at" BEFORE UPDATE ON "public"."teams" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "tr_trainings_updated_at" BEFORE UPDATE ON "public"."trainings" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



ALTER TABLE ONLY "public"."bug_reports"
    ADD CONSTRAINT "bug_reports_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "public"."clubs"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."bug_reports"
    ADD CONSTRAINT "bug_reports_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."club_fields"
    ADD CONSTRAINT "club_fields_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "public"."clubs"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."evaluation_reviews"
    ADD CONSTRAINT "evaluation_reviews_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "public"."clubs"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."evaluation_reviews"
    ADD CONSTRAINT "evaluation_reviews_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."evaluation_reviews"
    ADD CONSTRAINT "evaluation_reviews_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."evaluation_reviews"
    ADD CONSTRAINT "evaluation_reviews_training_id_fkey" FOREIGN KEY ("training_id") REFERENCES "public"."trainings"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."evaluations"
    ADD CONSTRAINT "evaluations_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "public"."clubs"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."evaluations"
    ADD CONSTRAINT "evaluations_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."evaluations"
    ADD CONSTRAINT "evaluations_training_id_fkey" FOREIGN KEY ("training_id") REFERENCES "public"."trainings"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."player_team_history"
    ADD CONSTRAINT "player_team_history_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "public"."clubs"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."player_team_history"
    ADD CONSTRAINT "player_team_history_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."player_team_history"
    ADD CONSTRAINT "player_team_history_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."players"
    ADD CONSTRAINT "players_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "public"."clubs"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."players"
    ADD CONSTRAINT "players_current_team_id_fkey" FOREIGN KEY ("current_team_id") REFERENCES "public"."teams"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."post_training_surveys"
    ADD CONSTRAINT "post_training_surveys_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "public"."clubs"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."post_training_surveys"
    ADD CONSTRAINT "post_training_surveys_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."post_training_surveys"
    ADD CONSTRAINT "post_training_surveys_training_id_fkey" FOREIGN KEY ("training_id") REFERENCES "public"."trainings"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "public"."clubs"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_id_fkey" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."seasons"
    ADD CONSTRAINT "seasons_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "public"."clubs"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."team_coaches"
    ADD CONSTRAINT "team_coaches_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "public"."clubs"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."team_coaches"
    ADD CONSTRAINT "team_coaches_coach_id_fkey" FOREIGN KEY ("coach_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."team_coaches"
    ADD CONSTRAINT "team_coaches_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."teams"
    ADD CONSTRAINT "teams_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "public"."clubs"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."teams"
    ADD CONSTRAINT "teams_season_id_fkey" FOREIGN KEY ("season_id") REFERENCES "public"."seasons"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."training_reviewers"
    ADD CONSTRAINT "training_reviewers_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "public"."clubs"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."training_reviewers"
    ADD CONSTRAINT "training_reviewers_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."training_reviewers"
    ADD CONSTRAINT "training_reviewers_training_id_fkey" FOREIGN KEY ("training_id") REFERENCES "public"."trainings"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."trainings"
    ADD CONSTRAINT "trainings_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "public"."clubs"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."trainings"
    ADD CONSTRAINT "trainings_lead_coach_id_fkey" FOREIGN KEY ("lead_coach_id") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."trainings"
    ADD CONSTRAINT "trainings_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE RESTRICT;



CREATE POLICY "Admin klubu aktualizuje logo swojego klubu" ON "public"."clubs" FOR UPDATE TO "authenticated" USING ((("id" = "public"."get_auth_club_id"()) AND ("public"."get_auth_role"() = 'club_admin'::"public"."user_role"))) WITH CHECK ((("id" = "public"."get_auth_club_id"()) AND ("public"."get_auth_role"() = 'club_admin'::"public"."user_role")));



CREATE POLICY "Club admins add club fields" ON "public"."club_fields" FOR INSERT TO "authenticated" WITH CHECK ((("public"."get_auth_role"() = 'master_admin'::"public"."user_role") OR (("club_id" = "public"."get_auth_club_id"()) AND ("public"."get_auth_role"() = 'club_admin'::"public"."user_role"))));



CREATE POLICY "Club admins create teams in own club" ON "public"."teams" FOR INSERT TO "authenticated" WITH CHECK ((("public"."get_auth_role"() = ANY (ARRAY['club_admin'::"public"."user_role", 'master_admin'::"public"."user_role"])) AND ("club_id" = "public"."get_auth_club_id"()) AND (("season_id" IS NULL) OR (EXISTS ( SELECT 1
   FROM "public"."seasons"
  WHERE (("seasons"."id" = "teams"."season_id") AND ("seasons"."club_id" = "teams"."club_id")))))));



CREATE POLICY "Club admins manage player history" ON "public"."player_team_history" TO "authenticated" USING ((("public"."get_auth_role"() = 'master_admin'::"public"."user_role") OR (("club_id" = "public"."get_auth_club_id"()) AND ("public"."get_auth_role"() = ANY (ARRAY['club_admin'::"public"."user_role", 'coordinator'::"public"."user_role"]))))) WITH CHECK ((("public"."get_auth_role"() = 'master_admin'::"public"."user_role") OR (("club_id" = "public"."get_auth_club_id"()) AND ("public"."get_auth_role"() = ANY (ARRAY['club_admin'::"public"."user_role", 'coordinator'::"public"."user_role"])))));



CREATE POLICY "Club admins manage seasons" ON "public"."seasons" TO "authenticated" USING ((("public"."get_auth_role"() = 'master_admin'::"public"."user_role") OR (("club_id" = "public"."get_auth_club_id"()) AND ("public"."get_auth_role"() = ANY (ARRAY['club_admin'::"public"."user_role", 'coordinator'::"public"."user_role"]))))) WITH CHECK ((("public"."get_auth_role"() = 'master_admin'::"public"."user_role") OR (("club_id" = "public"."get_auth_club_id"()) AND ("public"."get_auth_role"() = ANY (ARRAY['club_admin'::"public"."user_role", 'coordinator'::"public"."user_role"])))));



CREATE POLICY "Club admins manage team assignments" ON "public"."team_coaches" TO "authenticated" USING ((("public"."get_auth_role"() = 'master_admin'::"public"."user_role") OR (("club_id" = "public"."get_auth_club_id"()) AND ("public"."get_auth_role"() = ANY (ARRAY['club_admin'::"public"."user_role", 'coordinator'::"public"."user_role"]))))) WITH CHECK ((("public"."get_auth_role"() = 'master_admin'::"public"."user_role") OR (("club_id" = "public"."get_auth_club_id"()) AND ("public"."get_auth_role"() = ANY (ARRAY['club_admin'::"public"."user_role", 'coordinator'::"public"."user_role"])))));



CREATE POLICY "Club members read club fields" ON "public"."club_fields" FOR SELECT TO "authenticated" USING ((("public"."get_auth_role"() = 'master_admin'::"public"."user_role") OR (("club_id" = "public"."get_auth_club_id"()) AND ("public"."get_auth_role"() = ANY (ARRAY['club_admin'::"public"."user_role", 'coordinator'::"public"."user_role", 'coach'::"public"."user_role"])))));



CREATE POLICY "Coordinators read assigned evaluation reviews" ON "public"."evaluation_reviews" FOR SELECT TO "authenticated" USING ((("club_id" = "public"."get_auth_club_id"()) AND ("public"."get_auth_role"() = 'coordinator'::"public"."user_role") AND (EXISTS ( SELECT 1
   FROM ("public"."trainings" "training"
     JOIN "public"."team_coaches" "assignment" ON ((("assignment"."team_id" = "training"."team_id") AND ("assignment"."club_id" = "training"."club_id"))))
  WHERE (("training"."id" = "evaluation_reviews"."training_id") AND ("training"."club_id" = "evaluation_reviews"."club_id") AND ("assignment"."coach_id" = "auth"."uid"()) AND ("assignment"."revoked_at" IS NULL))))));



CREATE POLICY "Coordinators read assigned training reviewers" ON "public"."training_reviewers" FOR SELECT TO "authenticated" USING ((("club_id" = "public"."get_auth_club_id"()) AND ("public"."get_auth_role"() = 'coordinator'::"public"."user_role") AND (EXISTS ( SELECT 1
   FROM ("public"."trainings" "training"
     JOIN "public"."team_coaches" "assignment" ON ((("assignment"."team_id" = "training"."team_id") AND ("assignment"."club_id" = "training"."club_id"))))
  WHERE (("training"."id" = "training_reviewers"."training_id") AND ("training"."club_id" = "training_reviewers"."club_id") AND ("assignment"."coach_id" = "auth"."uid"()) AND ("assignment"."revoked_at" IS NULL))))));



CREATE POLICY "Członkowie klubu widzą swój klub" ON "public"."clubs" FOR SELECT TO "authenticated" USING (("id" = "public"."get_auth_club_id"()));



CREATE POLICY "Dostęp do audytu" ON "public"."audit_logs" FOR SELECT TO "authenticated" USING ((("public"."get_auth_role"() = 'master_admin'::"public"."user_role") OR (("club_id" = "public"."get_auth_club_id"()) AND ("public"."get_auth_role"() = ANY (ARRAY['club_admin'::"public"."user_role", 'coordinator'::"public"."user_role"])))));



CREATE POLICY "Master admin widzi wszystkie kluby" ON "public"."clubs" TO "authenticated" USING (("public"."get_auth_role"() = 'master_admin'::"public"."user_role")) WITH CHECK (("public"."get_auth_role"() = 'master_admin'::"public"."user_role"));



CREATE POLICY "Master admin widzi wszystkie profile" ON "public"."profiles" FOR SELECT TO "authenticated" USING (("public"."get_auth_role"() = 'master_admin'::"public"."user_role"));



CREATE POLICY "Members read club seasons" ON "public"."seasons" FOR SELECT TO "authenticated" USING ((("public"."get_auth_role"() = 'master_admin'::"public"."user_role") OR ("club_id" = "public"."get_auth_club_id"())));



CREATE POLICY "Staff and assigned coaches create trainings" ON "public"."trainings" FOR INSERT TO "authenticated" WITH CHECK ((("public"."get_auth_role"() = 'master_admin'::"public"."user_role") OR (("club_id" = "public"."get_auth_club_id"()) AND ("public"."get_auth_role"() = ANY (ARRAY['club_admin'::"public"."user_role", 'coordinator'::"public"."user_role"]))) OR (("club_id" = "public"."get_auth_club_id"()) AND "public"."is_coach_of_team"("team_id") AND (("lead_coach_id" IS NULL) OR ("lead_coach_id" = "auth"."uid"())))));



CREATE POLICY "Staff and assigned coaches delete evaluations" ON "public"."evaluations" FOR DELETE TO "authenticated" USING ((("public"."get_auth_role"() = 'master_admin'::"public"."user_role") OR (("club_id" = "public"."get_auth_club_id"()) AND (("public"."get_auth_role"() = 'club_admin'::"public"."user_role") OR (("club_id" = "public"."get_auth_club_id"()) AND "public"."is_coach_of_training"("training_id"))))));



CREATE POLICY "Staff and assigned coaches delete surveys" ON "public"."post_training_surveys" FOR DELETE TO "authenticated" USING ((("public"."get_auth_role"() = 'master_admin'::"public"."user_role") OR (("club_id" = "public"."get_auth_club_id"()) AND ("public"."get_auth_role"() = 'club_admin'::"public"."user_role")) OR (("club_id" = "public"."get_auth_club_id"()) AND "public"."is_coach_of_training"("training_id"))));



CREATE POLICY "Staff and assigned coaches insert evaluations" ON "public"."evaluations" FOR INSERT TO "authenticated" WITH CHECK ((("public"."get_auth_role"() = 'master_admin'::"public"."user_role") OR (("club_id" = "public"."get_auth_club_id"()) AND (("public"."get_auth_role"() = 'club_admin'::"public"."user_role") OR (("club_id" = "public"."get_auth_club_id"()) AND "public"."is_coach_of_training"("training_id") AND ("evaluator_id" = "auth"."uid"()))))));



CREATE POLICY "Staff and assigned coaches insert surveys" ON "public"."post_training_surveys" FOR INSERT TO "authenticated" WITH CHECK ((("public"."get_auth_role"() = 'master_admin'::"public"."user_role") OR (("club_id" = "public"."get_auth_club_id"()) AND ("public"."get_auth_role"() = 'club_admin'::"public"."user_role")) OR (("club_id" = "public"."get_auth_club_id"()) AND "public"."is_coach_of_training"("training_id"))));



CREATE POLICY "Staff and assigned coaches read evaluation reviews" ON "public"."evaluation_reviews" FOR SELECT TO "authenticated" USING ((("public"."get_auth_role"() = 'master_admin'::"public"."user_role") OR (("club_id" = "public"."get_auth_club_id"()) AND ("public"."get_auth_role"() = 'club_admin'::"public"."user_role")) OR (("club_id" = "public"."get_auth_club_id"()) AND ("reviewer_id" = "auth"."uid"()))));



CREATE POLICY "Staff and assigned coaches read evaluations" ON "public"."evaluations" FOR SELECT TO "authenticated" USING ((("public"."get_auth_role"() = 'master_admin'::"public"."user_role") OR (("club_id" = "public"."get_auth_club_id"()) AND ("public"."get_auth_role"() = ANY (ARRAY['club_admin'::"public"."user_role", 'coordinator'::"public"."user_role"]))) OR (("club_id" = "public"."get_auth_club_id"()) AND "public"."is_coach_of_training"("training_id"))));



CREATE POLICY "Staff and assigned coaches read surveys" ON "public"."post_training_surveys" FOR SELECT TO "authenticated" USING ((("public"."get_auth_role"() = 'master_admin'::"public"."user_role") OR (("club_id" = "public"."get_auth_club_id"()) AND ("public"."get_auth_role"() = ANY (ARRAY['club_admin'::"public"."user_role", 'coordinator'::"public"."user_role"]))) OR (("club_id" = "public"."get_auth_club_id"()) AND "public"."is_coach_of_training"("training_id"))));



CREATE POLICY "Staff and assigned coaches read training reviewers" ON "public"."training_reviewers" FOR SELECT TO "authenticated" USING ((("public"."get_auth_role"() = 'master_admin'::"public"."user_role") OR (("club_id" = "public"."get_auth_club_id"()) AND ("public"."get_auth_role"() = 'club_admin'::"public"."user_role")) OR (("club_id" = "public"."get_auth_club_id"()) AND ("reviewer_id" = "auth"."uid"()))));



CREATE POLICY "Staff and assigned coaches update evaluations" ON "public"."evaluations" FOR UPDATE TO "authenticated" USING ((("public"."get_auth_role"() = 'master_admin'::"public"."user_role") OR (("club_id" = "public"."get_auth_club_id"()) AND (("public"."get_auth_role"() = 'club_admin'::"public"."user_role") OR (("club_id" = "public"."get_auth_club_id"()) AND "public"."is_coach_of_training"("training_id") AND ("evaluator_id" = "auth"."uid"())))))) WITH CHECK ((("public"."get_auth_role"() = 'master_admin'::"public"."user_role") OR (("club_id" = "public"."get_auth_club_id"()) AND (("public"."get_auth_role"() = 'club_admin'::"public"."user_role") OR (("club_id" = "public"."get_auth_club_id"()) AND "public"."is_coach_of_training"("training_id") AND ("evaluator_id" = "auth"."uid"()))))));



CREATE POLICY "Staff and assigned coaches update surveys" ON "public"."post_training_surveys" FOR UPDATE TO "authenticated" USING ((("public"."get_auth_role"() = 'master_admin'::"public"."user_role") OR (("club_id" = "public"."get_auth_club_id"()) AND ("public"."get_auth_role"() = 'club_admin'::"public"."user_role")) OR (("club_id" = "public"."get_auth_club_id"()) AND "public"."is_coach_of_training"("training_id")))) WITH CHECK ((("public"."get_auth_role"() = 'master_admin'::"public"."user_role") OR (("club_id" = "public"."get_auth_club_id"()) AND ("public"."get_auth_role"() = 'club_admin'::"public"."user_role")) OR (("club_id" = "public"."get_auth_club_id"()) AND "public"."is_coach_of_training"("training_id"))));



CREATE POLICY "Staff and assigned coaches update trainings" ON "public"."trainings" FOR UPDATE TO "authenticated" USING ((("public"."get_auth_role"() = 'master_admin'::"public"."user_role") OR (("club_id" = "public"."get_auth_club_id"()) AND ("public"."get_auth_role"() = ANY (ARRAY['club_admin'::"public"."user_role", 'coordinator'::"public"."user_role"]))) OR (("club_id" = "public"."get_auth_club_id"()) AND "public"."is_coach_of_training"("id")))) WITH CHECK ((("public"."get_auth_role"() = 'master_admin'::"public"."user_role") OR (("club_id" = "public"."get_auth_club_id"()) AND ("public"."get_auth_role"() = ANY (ARRAY['club_admin'::"public"."user_role", 'coordinator'::"public"."user_role"]))) OR (("club_id" = "public"."get_auth_club_id"()) AND "public"."is_coach_of_training"("id"))));



CREATE POLICY "Staff and coaches read team assignments" ON "public"."team_coaches" FOR SELECT TO "authenticated" USING ((("public"."get_auth_role"() = 'master_admin'::"public"."user_role") OR (("club_id" = "public"."get_auth_club_id"()) AND ("coach_id" = "auth"."uid"())) OR (("club_id" = "public"."get_auth_club_id"()) AND ("public"."get_auth_role"() = ANY (ARRAY['club_admin'::"public"."user_role", 'coordinator'::"public"."user_role"])))));



CREATE POLICY "Staff and coaches read trainings" ON "public"."trainings" FOR SELECT TO "authenticated" USING ((("public"."get_auth_role"() = 'master_admin'::"public"."user_role") OR (("club_id" = "public"."get_auth_club_id"()) AND ("public"."get_auth_role"() = ANY (ARRAY['club_admin'::"public"."user_role", 'coordinator'::"public"."user_role"]))) OR (("club_id" = "public"."get_auth_club_id"()) AND "public"."is_coach_of_team"("team_id"))));



CREATE POLICY "Staff can view club players" ON "public"."players" FOR SELECT TO "authenticated" USING ((("club_id" = "public"."get_current_user_club_id"()) OR ("current_team_id" IN ( SELECT "teams"."id"
   FROM "public"."teams"
  WHERE ("teams"."club_id" = "public"."get_current_user_club_id"())))));



CREATE POLICY "Staff can view club teams" ON "public"."teams" FOR SELECT TO "authenticated" USING (("club_id" = "public"."get_current_user_club_id"()));



CREATE POLICY "Staff read club player history" ON "public"."player_team_history" FOR SELECT TO "authenticated" USING ((("public"."get_auth_role"() = 'master_admin'::"public"."user_role") OR (("club_id" = "public"."get_auth_club_id"()) AND (("public"."get_auth_role"() = ANY (ARRAY['club_admin'::"public"."user_role", 'coordinator'::"public"."user_role"])) OR (("club_id" = "public"."get_auth_club_id"()) AND "public"."is_coach_of_team"("team_id"))))));



CREATE POLICY "Users read own bug reports" ON "public"."bug_reports" FOR SELECT TO "authenticated" USING (("user_id" = "auth"."uid"()));



CREATE POLICY "Użytkownicy widzą profile ze swojego klubu" ON "public"."profiles" FOR SELECT TO "authenticated" USING (("club_id" = "public"."get_auth_club_id"()));



ALTER TABLE "public"."audit_logs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."bug_reports" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."club_fields" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."clubs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."evaluation_reviews" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."evaluations" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."password_reset_requests" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."player_team_history" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."players" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."post_training_surveys" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."profiles" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."seasons" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."team_coaches" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."teams" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."training_reviewers" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."trainings" ENABLE ROW LEVEL SECURITY;




ALTER PUBLICATION "supabase_realtime" OWNER TO "postgres";


GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";






















































































































































REVOKE ALL ON FUNCTION "public"."audit_business_record_change"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."audit_business_record_change"() TO "anon";
GRANT ALL ON FUNCTION "public"."audit_business_record_change"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."audit_business_record_change"() TO "service_role";



GRANT ALL ON FUNCTION "public"."get_auth_club_id"() TO "anon";
GRANT ALL ON FUNCTION "public"."get_auth_club_id"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_auth_club_id"() TO "service_role";



GRANT ALL ON FUNCTION "public"."get_auth_role"() TO "anon";
GRANT ALL ON FUNCTION "public"."get_auth_role"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_auth_role"() TO "service_role";



GRANT ALL ON FUNCTION "public"."get_current_user_club_id"() TO "anon";
GRANT ALL ON FUNCTION "public"."get_current_user_club_id"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_current_user_club_id"() TO "service_role";



GRANT ALL ON FUNCTION "public"."handle_player_team_change"() TO "anon";
GRANT ALL ON FUNCTION "public"."handle_player_team_change"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."handle_player_team_change"() TO "service_role";



GRANT ALL ON FUNCTION "public"."is_coach_of_team"("check_team_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."is_coach_of_team"("check_team_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_coach_of_team"("check_team_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."is_coach_of_training"("check_training_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."is_coach_of_training"("check_training_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_coach_of_training"("check_training_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."log_evaluation_audit"() TO "anon";
GRANT ALL ON FUNCTION "public"."log_evaluation_audit"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."log_evaluation_audit"() TO "service_role";



GRANT ALL ON FUNCTION "public"."sync_training_evaluation_status"() TO "anon";
GRANT ALL ON FUNCTION "public"."sync_training_evaluation_status"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."sync_training_evaluation_status"() TO "service_role";



GRANT ALL ON FUNCTION "public"."sync_user_metadata_to_jwt"() TO "anon";
GRANT ALL ON FUNCTION "public"."sync_user_metadata_to_jwt"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."sync_user_metadata_to_jwt"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."transfer_player_to_team"("p_club_id" "uuid", "p_player_id" "uuid", "p_team_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."transfer_player_to_team"("p_club_id" "uuid", "p_player_id" "uuid", "p_team_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "service_role";


















GRANT ALL ON TABLE "public"."audit_logs" TO "anon";
GRANT ALL ON TABLE "public"."audit_logs" TO "authenticated";
GRANT ALL ON TABLE "public"."audit_logs" TO "service_role";



GRANT SELECT,REFERENCES,DELETE,TRIGGER,TRUNCATE,MAINTAIN,UPDATE ON TABLE "public"."bug_reports" TO "anon";
GRANT SELECT,REFERENCES,DELETE,TRIGGER,TRUNCATE,MAINTAIN,UPDATE ON TABLE "public"."bug_reports" TO "authenticated";
GRANT ALL ON TABLE "public"."bug_reports" TO "service_role";



GRANT ALL ON TABLE "public"."club_fields" TO "authenticated";
GRANT ALL ON TABLE "public"."club_fields" TO "service_role";



GRANT SELECT,INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."clubs" TO "anon";
GRANT SELECT,INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."clubs" TO "authenticated";
GRANT ALL ON TABLE "public"."clubs" TO "service_role";



GRANT UPDATE("logo_url") ON TABLE "public"."clubs" TO "authenticated";



GRANT UPDATE("updated_at") ON TABLE "public"."clubs" TO "authenticated";



GRANT ALL ON TABLE "public"."evaluation_reviews" TO "anon";
GRANT ALL ON TABLE "public"."evaluation_reviews" TO "authenticated";
GRANT ALL ON TABLE "public"."evaluation_reviews" TO "service_role";



GRANT ALL ON TABLE "public"."evaluations" TO "anon";
GRANT ALL ON TABLE "public"."evaluations" TO "authenticated";
GRANT ALL ON TABLE "public"."evaluations" TO "service_role";



GRANT ALL ON TABLE "public"."password_reset_requests" TO "anon";
GRANT ALL ON TABLE "public"."password_reset_requests" TO "authenticated";
GRANT ALL ON TABLE "public"."password_reset_requests" TO "service_role";



GRANT ALL ON TABLE "public"."player_team_history" TO "anon";
GRANT ALL ON TABLE "public"."player_team_history" TO "authenticated";
GRANT ALL ON TABLE "public"."player_team_history" TO "service_role";



GRANT ALL ON TABLE "public"."players" TO "anon";
GRANT ALL ON TABLE "public"."players" TO "authenticated";
GRANT ALL ON TABLE "public"."players" TO "service_role";



GRANT ALL ON TABLE "public"."post_training_surveys" TO "authenticated";
GRANT ALL ON TABLE "public"."post_training_surveys" TO "service_role";



GRANT SELECT,REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."profiles" TO "anon";
GRANT SELECT,REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."profiles" TO "service_role";



GRANT ALL ON TABLE "public"."seasons" TO "anon";
GRANT ALL ON TABLE "public"."seasons" TO "authenticated";
GRANT ALL ON TABLE "public"."seasons" TO "service_role";



GRANT ALL ON TABLE "public"."team_coaches" TO "anon";
GRANT ALL ON TABLE "public"."team_coaches" TO "authenticated";
GRANT ALL ON TABLE "public"."team_coaches" TO "service_role";



GRANT ALL ON TABLE "public"."teams" TO "anon";
GRANT ALL ON TABLE "public"."teams" TO "authenticated";
GRANT ALL ON TABLE "public"."teams" TO "service_role";



GRANT ALL ON TABLE "public"."training_reviewers" TO "anon";
GRANT ALL ON TABLE "public"."training_reviewers" TO "authenticated";
GRANT ALL ON TABLE "public"."training_reviewers" TO "service_role";



GRANT ALL ON TABLE "public"."trainings" TO "anon";
GRANT ALL ON TABLE "public"."trainings" TO "authenticated";
GRANT ALL ON TABLE "public"."trainings" TO "service_role";



GRANT ALL ON TABLE "public"."v_player_analytics" TO "anon";
GRANT ALL ON TABLE "public"."v_player_analytics" TO "authenticated";
GRANT ALL ON TABLE "public"."v_player_analytics" TO "service_role";









ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";































