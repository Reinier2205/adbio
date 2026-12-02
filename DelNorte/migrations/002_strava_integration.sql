-- DelNorte Camino Training Tracker
-- Strava Integration Schema (Phase 2)
--
-- New tables:
--   strava_connections   - Per-user OAuth tokens; service-role access only (Req 6.1, 8.4)
--   imported_activities  - Strava-sourced activities; anon read, service-role write (Req 2.3)
--
-- Requires: migrations/001_initial_schema.sql (travelers, update_updated_at_column)

-- ------------------------------------------------------------------ --
-- strava_connections                                                   --
-- Accessed ONLY via SUPABASE_SERVICE_KEY (service role). RLS is       --
-- enabled but no anon/authenticated policies are created, making      --
-- this table unreachable from the browser (Req 6.1, 8.4).             --
-- ------------------------------------------------------------------ --

CREATE TABLE strava_connections (
    id                 UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id            UUID        NOT NULL UNIQUE REFERENCES travelers(id) ON DELETE CASCADE,
    athlete_id         BIGINT      NOT NULL,
    access_token       TEXT        NOT NULL,
    refresh_token      TEXT        NOT NULL,
    token_expires_at   TIMESTAMPTZ NOT NULL,
    status             TEXT        NOT NULL DEFAULT 'active'
                                   CHECK (status IN ('active', 'revoked')),
    last_synced_at     TIMESTAMPTZ,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index to let the daily cron quickly find all active connections (Req 3.1).
CREATE INDEX idx_strava_connections_active
    ON strava_connections(status)
    WHERE status = 'active';

-- Keep updated_at current on every row write.
CREATE TRIGGER update_strava_connections_updated_at
    BEFORE UPDATE ON strava_connections
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Enable RLS. No policies are added, so the anon and authenticated roles
-- have zero access. The Worker reads/writes this table using the service
-- role key, which bypasses RLS (Req 6.1, 8.4).
ALTER TABLE strava_connections ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------------ --
-- imported_activities                                                  --
-- Strava-sourced activities, separate from manual `activities` rows.  --
-- Writes are via service role only; SELECTs are allowed for all       --
-- roles so the browser can read the unified activity list (Req 2.3).  --
-- ------------------------------------------------------------------ --

CREATE TABLE imported_activities (
    id                  UUID           PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             UUID           NOT NULL REFERENCES travelers(id) ON DELETE CASCADE,
    strava_activity_id  BIGINT         NOT NULL,
    activity_name       TEXT,
    activity_type       TEXT           NOT NULL,   -- 'walk' | 'hike' | 'run' | 'cycle' | 'gym' | 'other'
    distance_meters     DECIMAL(10,2)  NOT NULL CHECK (distance_meters >= 0),
    moving_time_seconds INTEGER        NOT NULL CHECK (moving_time_seconds > 0),
    elevation_gain      DECIMAL(8,2)              DEFAULT 0,
    start_date          DATE           NOT NULL,
    source              TEXT           NOT NULL DEFAULT 'strava',  -- Req 2.5: always 'strava'
    imported_at         TIMESTAMPTZ    NOT NULL DEFAULT NOW(),      -- Req 2.5: set at import time
    created_at          TIMESTAMPTZ    NOT NULL DEFAULT NOW(),

    -- Unique per user+activity prevents duplicate imports on idempotent upserts (Req 2.4).
    CONSTRAINT uq_strava_activity UNIQUE (user_id, strava_activity_id)
);

-- Index for user-scoped date-range queries (unified activity list, readiness score).
CREATE INDEX idx_imported_activities_user_date
    ON imported_activities(user_id, start_date DESC);

-- Enable RLS.
ALTER TABLE imported_activities ENABLE ROW LEVEL SECURITY;

-- Allow any role (anon, authenticated, service) to SELECT, so the browser
-- can read imported activities as part of the unified activity list.
CREATE POLICY "Allow read access to all imported activities"
    ON imported_activities
    FOR SELECT
    USING (true);

-- INSERT/UPDATE/DELETE are not covered by any anon policy, so only the
-- service role (which bypasses RLS) can write to this table (Req 6.1).

COMMENT ON TABLE strava_connections  IS 'Per-user Strava OAuth tokens; service-role access only — never exposed to the browser.';
COMMENT ON TABLE imported_activities IS 'Strava-sourced activities merged with manual activities in the unified API layer.';
