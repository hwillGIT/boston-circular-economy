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

-- A place in the directory that agreed to receive repair requests.
CREATE TABLE IF NOT EXISTS clinics (
    location_id text PRIMARY KEY,
    name        text NOT NULL,
    key_hash    text NOT NULL UNIQUE
);

-- `stage` holds a value of repairs.stages.Stage. The order of stages is defined there and nowhere else.
CREATE TABLE IF NOT EXISTS repair_requests (
    id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    submission_id  uuid NOT NULL UNIQUE,  -- a request sent twice is saved once
    tracking_code  text NOT NULL UNIQUE,
    clinic_id      text NOT NULL REFERENCES clinics,
    zipcode        text NOT NULL,
    item           text NOT NULL,
    problem        text NOT NULL,
    already_tried  text,
    brand          text,
    model          text,
    year_bought    int,
    photos_allowed boolean NOT NULL,
    stage          text NOT NULL,
    appointment_at timestamptz,
    weight_lb      numeric(6, 1)
);
CREATE INDEX IF NOT EXISTS repair_requests_by_clinic ON repair_requests (clinic_id, stage);

-- Personal details sit apart from the request, so they can be deleted while the request is kept.
CREATE TABLE IF NOT EXISTS repair_request_contacts (
    request_id bigint PRIMARY KEY REFERENCES repair_requests ON DELETE CASCADE,
    name       text NOT NULL,
    email      text NOT NULL,
    phone      text,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- One row for each change of stage, the first submission included. Rows are never updated.
CREATE TABLE IF NOT EXISTS repair_request_changes (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    request_id bigint NOT NULL REFERENCES repair_requests ON DELETE CASCADE,
    stage      text NOT NULL,
    changed_by text NOT NULL,
    note       text,
    changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS repair_request_changes_by_request ON repair_request_changes (request_id);

-- Anonymous answers to "Did it work out?". No name, account, device, or time of day.
CREATE TABLE IF NOT EXISTS visit_outcomes (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    zipcode     text NOT NULL,
    outcome     text NOT NULL,
    weight_lb   numeric(6, 1),
    reported_on date NOT NULL DEFAULT current_date
);
