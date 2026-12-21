CREATE TABLE IF NOT EXISTS users (
 id uuid PRIMARY KEY, email text UNIQUE NOT NULL CHECK(email=lower(email)),
 password_hash text NOT NULL, role text NOT NULL DEFAULT 'customer' CHECK(role IN ('customer','admin'))
);
CREATE TABLE IF NOT EXISTS sessions (
 token_hash text PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS venues (id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, name text NOT NULL UNIQUE);
CREATE TABLE IF NOT EXISTS seats (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, venue_id int NOT NULL REFERENCES venues(id),
 label text NOT NULL, UNIQUE(venue_id,label), UNIQUE(venue_id,id)
);
CREATE TABLE IF NOT EXISTS events (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, venue_id int NOT NULL REFERENCES venues(id),
 name text NOT NULL, starts_at timestamptz NOT NULL, price_cents int NOT NULL CHECK(price_cents>=0),
 UNIQUE(id,venue_id)
);
CREATE TABLE IF NOT EXISTS bookings (
 id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id), event_id int NOT NULL REFERENCES events(id),
 status text NOT NULL CHECK(status IN ('held','confirmed','cancelled')),
 expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(event_id,id)
);
CREATE TABLE IF NOT EXISTS inventory (
 event_id int NOT NULL, venue_id int NOT NULL, seat_id int NOT NULL,
 booking_id uuid, state text NOT NULL DEFAULT 'available' CHECK(state IN ('available','held','confirmed')),
 expires_at timestamptz, version int NOT NULL DEFAULT 0 CHECK(version>=0),
 PRIMARY KEY(event_id,seat_id),
 FOREIGN KEY(event_id,venue_id) REFERENCES events(id,venue_id),
 FOREIGN KEY(venue_id,seat_id) REFERENCES seats(venue_id,id),
 FOREIGN KEY(event_id,booking_id) REFERENCES bookings(event_id,id),
 CHECK ((state='available' AND booking_id IS NULL AND expires_at IS NULL) OR
 (state='held' AND booking_id IS NOT NULL AND expires_at IS NOT NULL) OR
 (state='confirmed' AND booking_id IS NOT NULL AND expires_at IS NULL))
);
CREATE TABLE IF NOT EXISTS booking_seats (
 booking_id uuid NOT NULL, event_id int NOT NULL, seat_id int NOT NULL, price_cents int NOT NULL CHECK(price_cents>=0),
 PRIMARY KEY(booking_id,seat_id), FOREIGN KEY(event_id,booking_id) REFERENCES bookings(event_id,id),
 FOREIGN KEY(event_id,seat_id) REFERENCES inventory(event_id,seat_id)
);
CREATE TABLE IF NOT EXISTS idempotency (
 user_id uuid NOT NULL REFERENCES users(id), operation text NOT NULL, key text NOT NULL,
 fingerprint text NOT NULL, response jsonb, PRIMARY KEY(user_id,operation,key)
);
CREATE INDEX IF NOT EXISTS bookings_user_created ON bookings(user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS inventory_booking ON inventory(booking_id);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS events_start ON events(starts_at);
