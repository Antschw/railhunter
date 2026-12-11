-- Initial schema of the railhunter application module.
-- The version range V6000-V6999 is reserved for this module; table names start with railhunter_.

CREATE TABLE railhunter_trips (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_railhunter_trips_user_id ON railhunter_trips (user_id);
