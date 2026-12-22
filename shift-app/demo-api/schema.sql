-- Run this only inside the dedicated petrol_economics_demo database.
-- It intentionally has no dependency on Supabase auth, profiles, or production tables.

CREATE TABLE IF NOT EXISTS demo_sessions (
    id uuid PRIMARY KEY,
    token_hash char(64) NOT NULL UNIQUE,
    created_at timestamptz NOT NULL DEFAULT now(),
    last_seen_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_demo_sessions_expires_at
    ON demo_sessions (expires_at);

CREATE TABLE IF NOT EXISTS demo_shift_reconciliations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id uuid NOT NULL REFERENCES demo_sessions(id) ON DELETE CASCADE,
    shift_date date NOT NULL,
    shift_name text NOT NULL CHECK (shift_name IN ('Morning', 'Afternoon', 'Night')),
    fuels jsonb NOT NULL,
    money jsonb NOT NULL,
    total_fuel_sales numeric(12,2) NOT NULL,
    total_money numeric(12,2) NOT NULL,
    variance numeric(12,2) NOT NULL,
    is_checkpoint boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_demo_shifts_session_date
    ON demo_shift_reconciliations (session_id, shift_date DESC);

CREATE TABLE IF NOT EXISTS demo_lubes_lpg_sales (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id uuid NOT NULL REFERENCES demo_sessions(id) ON DELETE CASCADE,
    sale_date date NOT NULL,
    lubes jsonb NOT NULL DEFAULT '{}'::jsonb,
    lpg jsonb NOT NULL DEFAULT '{}'::jsonb,
    lubes_total numeric(12,2) NOT NULL DEFAULT 0,
    lpg_total numeric(12,2) NOT NULL DEFAULT 0,
    grand_total numeric(12,2) NOT NULL DEFAULT 0,
    is_checkpoint boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT demo_lubes_lpg_session_date_unique UNIQUE (session_id, sale_date)
);

CREATE INDEX IF NOT EXISTS idx_demo_lubes_lpg_session_date
    ON demo_lubes_lpg_sales (session_id, sale_date DESC);

CREATE OR REPLACE FUNCTION demo_set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_demo_shifts_updated_at ON demo_shift_reconciliations;
CREATE TRIGGER trg_demo_shifts_updated_at
    BEFORE UPDATE ON demo_shift_reconciliations
    FOR EACH ROW EXECUTE FUNCTION demo_set_updated_at();

DROP TRIGGER IF EXISTS trg_demo_lubes_lpg_updated_at ON demo_lubes_lpg_sales;
CREATE TRIGGER trg_demo_lubes_lpg_updated_at
    BEFORE UPDATE ON demo_lubes_lpg_sales
    FOR EACH ROW EXECUTE FUNCTION demo_set_updated_at();

-- The API connects with a dedicated role that has no access to production DBs.
-- Expired sessions are deleted by the API; ON DELETE CASCADE removes their demo records.
