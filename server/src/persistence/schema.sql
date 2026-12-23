-- Every statement can run again without changing existing data.
-- Set up or update a database with: uv run python scripts/set_up_database.py

-- The places the site lists. Load or update them with: uv run python scripts/load_places.py
CREATE TABLE IF NOT EXISTS places (
    id            text PRIMARY KEY,
    name          text NOT NULL,
    lat           double precision NOT NULL,
    lon           double precision NOT NULL,
    street        text,
    city          text,
    state         text,
    postcode      text,
    phone         text,
    email         text,
    website       text,
    social        text,
    opening_hours text,
    is_persistent boolean NOT NULL,
    last_verified text,
    -- False once a load no longer includes the place. The row stays, so its id is never reused.
    listed        boolean NOT NULL
);

CREATE TABLE IF NOT EXISTS place_services (
    place_id      text NOT NULL REFERENCES places ON DELETE CASCADE,
    activity      text NOT NULL,
    item_category text NOT NULL,
    PRIMARY KEY (place_id, activity, item_category)
);
CREATE INDEX IF NOT EXISTS place_services_by_use ON place_services (activity, item_category);

-- Which record of a data source each place came from. A later load finds the place again by this.
CREATE TABLE IF NOT EXISTS place_sources (
    data_source    text NOT NULL,
    data_source_id text NOT NULL,
    place_id       text NOT NULL REFERENCES places ON DELETE CASCADE,
    PRIMARY KEY (data_source, data_source_id)
);
