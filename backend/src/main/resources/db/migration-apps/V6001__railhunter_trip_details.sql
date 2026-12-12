-- What a recorded journey holds. The table is still empty: no screen of the previous version writes to it.
ALTER TABLE railhunter_trips
    ADD COLUMN network VARCHAR(10) NOT NULL,
    ADD COLUMN from_id VARCHAR(80) NOT NULL,
    ADD COLUMN from_name VARCHAR(200) NOT NULL,
    ADD COLUMN to_id VARCHAR(80) NOT NULL,
    ADD COLUMN to_name VARCHAR(200) NOT NULL,
    ADD COLUMN trip_date DATE,
    ADD COLUMN train_type VARCHAR(20) NOT NULL,
    ADD COLUMN line_code VARCHAR(20),
    ADD COLUMN distance_km DOUBLE PRECISION NOT NULL CHECK (distance_km >= 0),
    ADD COLUMN path JSONB NOT NULL,
    ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    ADD CONSTRAINT railhunter_trips_network_check CHECK (network IN ('NATIONAL', 'IDF')),
    ADD CONSTRAINT railhunter_trips_train_type_check CHECK (train_type IN
        ('TGV', 'TER', 'NIGHT_TRAIN', 'INTERCITES', 'METRO', 'RER', 'TRANSILIEN', 'TRAMWAY'));

CREATE INDEX idx_railhunter_trips_network ON railhunter_trips (network);
