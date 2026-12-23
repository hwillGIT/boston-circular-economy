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

-- A persona is one set of preferences and responses, never a person. Visitors who answer alike share a
-- row. The columns are the fields of personas.models.Persona.
CREATE TABLE IF NOT EXISTS personas (
    id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    goal            text,
    item_condition  text,
    intent          text,
    item_categories text[] NOT NULL,
    repair_mode     text,
    priority        text,
    travel_mode     text,
    willing_miles   int,
    UNIQUE NULLS NOT DISTINCT (
        goal, item_condition, intent, item_categories, repair_mode, priority, travel_mode, willing_miles
    )
);

-- One visit to the site. The id is a random number that the browser forgets when its tab closes, so a
-- person who comes back is a new visit. Nothing here points to a repair request, which has a name.
CREATE TABLE IF NOT EXISTS persona_visits (
    id         uuid PRIMARY KEY,
    persona_id bigint REFERENCES personas,  -- empty until the visitor answers
    zipcode    text,
    visited_on date NOT NULL DEFAULT current_date
);
CREATE INDEX IF NOT EXISTS persona_visits_by_persona ON persona_visits (persona_id);

-- Every answer of a visit, in the order it was given. Rows are only ever added: a visitor who changes
-- their mind gets a second row for the same question.
CREATE TABLE IF NOT EXISTS persona_choices (
    visit_id uuid NOT NULL REFERENCES persona_visits ON DELETE CASCADE,
    position int NOT NULL,
    question text NOT NULL,
    answer   text NOT NULL,
    PRIMARY KEY (visit_id, position)
);

-- What a visit did, and how many times. A search has no place.
CREATE TABLE IF NOT EXISTS persona_engagements (
    visit_id uuid NOT NULL REFERENCES persona_visits ON DELETE CASCADE,
    kind     text NOT NULL,
    place_id text REFERENCES places,
    times    int NOT NULL,
    UNIQUE NULLS NOT DISTINCT (visit_id, kind, place_id)
);
CREATE INDEX IF NOT EXISTS persona_engagements_by_place ON persona_engagements (place_id);

-- Anonymous answers to "Did it work out?". No name, account, device, or time of day.
CREATE TABLE IF NOT EXISTS visit_outcomes (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    visit_id    uuid REFERENCES persona_visits,
    place_id    text REFERENCES places,
    zipcode     text NOT NULL,
    outcome     text NOT NULL,
    weight_lb   numeric(6, 1),
    reported_on date NOT NULL DEFAULT current_date,
    UNIQUE (visit_id, place_id)  -- one answer about each place in a visit; the last one counts
);

-- What happened, for anyone who wants to act on it later. An event is saved in the same transaction as
-- the change it tells about, so neither can exist without the other. No names, email addresses, phone
-- numbers, or tracking codes.
CREATE TABLE IF NOT EXISTS events (
    id              uuid PRIMARY KEY,
    kind            text NOT NULL,
    about           text NOT NULL,
    details         jsonb NOT NULL,
    happened_at     timestamptz NOT NULL,
    delivered_to    text[] NOT NULL DEFAULT '{}',  -- the listeners that have it, while others still wait
    attempts        int NOT NULL DEFAULT 0,
    next_attempt_at timestamptz DEFAULT now(),  -- empty once it is delivered, or once we gave up
    delivered_at    timestamptz,                -- still empty when we gave up
    last_problem    text                        -- the kind of error, never its message
);
CREATE INDEX IF NOT EXISTS events_waiting ON events (happened_at) WHERE next_attempt_at IS NOT NULL;
