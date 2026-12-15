BEGIN;

CREATE TYPE public.survey_variant AS ENUM ('kids_3', 'kids_5', 'standard');
CREATE TYPE public.survey_variant_mode AS ENUM ('auto', 'kids', 'standard');

ALTER TABLE public.post_training_surveys
  ADD COLUMN survey_variant public.survey_variant NOT NULL DEFAULT 'standard',
  ADD COLUMN mood smallint NULL CHECK (mood BETWEEN 1 AND 5),
  ADD COLUMN enjoyment smallint NULL CHECK (enjoyment BETWEEN 1 AND 5),
  ADD COLUMN belonging smallint NULL CHECK (belonging BETWEEN 1 AND 5);

ALTER TABLE public.teams
  ADD COLUMN survey_variant_mode public.survey_variant_mode NOT NULL DEFAULT 'auto';

COMMIT;
