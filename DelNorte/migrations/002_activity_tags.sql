-- DelNorte Camino Training Tracker
-- Migration 002: add hill-walk and full-gear-walk flags to activities

-- Add is_hill_walk flag to activities table
-- Marks a walk as hill or varied-terrain training (e.g. dunes, hills, uneven paths).
-- Walk-only attribute; non-walk activities leave this FALSE.
ALTER TABLE activities
    ADD COLUMN is_hill_walk BOOLEAN NOT NULL DEFAULT FALSE;

-- Add is_full_gear_walk flag to activities table
-- Marks a walk as carrying the full Camino pack (backpack weight training).
-- Walk-only attribute; non-walk activities leave this FALSE.
ALTER TABLE activities
    ADD COLUMN is_full_gear_walk BOOLEAN NOT NULL DEFAULT FALSE;

-- Column-level documentation
COMMENT ON COLUMN activities.is_hill_walk     IS 'TRUE when the walk included hill or varied-terrain sections; FALSE for flat walks and all non-walk activities.';
COMMENT ON COLUMN activities.is_full_gear_walk IS 'TRUE when the walk was done carrying the full Camino backpack; FALSE otherwise and for all non-walk activities.';

-- RLS note: the existing UPDATE policy on activities uses USING (true) with no
-- column restriction, so it already covers is_hill_walk and is_full_gear_walk.
-- No policy changes are required.
