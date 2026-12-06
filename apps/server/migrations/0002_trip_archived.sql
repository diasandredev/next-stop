-- Add archived flag to trips
ALTER TABLE trips ADD COLUMN archived INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_trips_archived ON trips(archived);
