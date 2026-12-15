-- DelNorte Camino Training Tracker
-- Migration 003: make 'bowling' a first-class activity type
--
-- IMPORTANT: this migration is NOT applied automatically by any deploy step.
-- It must be executed by hand in the Supabase SQL editor (Dashboard → SQL Editor).
-- Run the statements below in order, exactly as written.

-- 1. Replace the activity_type CHECK constraint so it allows 'bowling'.
--    The original constraint name is auto-generated, so drop whatever
--    activity_type check exists, then add a named one.
DO $$
DECLARE
    c text;
BEGIN
    FOR c IN
        SELECT conname
          FROM pg_constraint
         WHERE conrelid = 'activities'::regclass
           AND contype = 'c'
           AND pg_get_constraintdef(oid) ILIKE '%activity_type%'
    LOOP
        EXECUTE format('ALTER TABLE activities DROP CONSTRAINT %I', c);
    END LOOP;
END $$;

ALTER TABLE activities
    ADD CONSTRAINT activities_activity_type_check
    CHECK (activity_type IN ('walk', 'pilates', 'cycle', 'swim', 'hike', 'dance', 'sauna', 'bowling'));

-- 2. Backfill: convert legacy Lawn Bowls sessions that were saved as
--    activity_type = 'hike' with a 'Lawn Bowls' note marker.
--
--    Decision on the note: the note was only ever a type marker written by the
--    front-end, not real user content, so it is cleared (set to NULL) when it
--    is exactly 'Lawn Bowls'. If a note contains anything else, it is kept.
UPDATE activities
   SET activity_type = 'bowling',
       notes = CASE WHEN btrim(notes) = 'Lawn Bowls' THEN NULL ELSE notes END
 WHERE activity_type = 'hike'
   AND notes LIKE '%Lawn Bowls%';

-- Column-level documentation
COMMENT ON COLUMN activities.activity_type IS 'Activity type: walk, pilates, cycle, swim, hike, dance, sauna or bowling (lawn bowls).';
