CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('parent', 'garderie', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE children (
  id SERIAL PRIMARY KEY,
  parent_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  first_name TEXT NOT NULL,
  birth_date DATE NOT NULL
);

CREATE TABLE nurseries (
  id SERIAL PRIMARY KEY,
  owner_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  city TEXT NOT NULL,
  address TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  min_age_months INTEGER NOT NULL CHECK (min_age_months >= 0),
  max_age_months INTEGER NOT NULL,
  capacity INTEGER NOT NULL CHECK (capacity > 0),
  price_per_day INTEGER NOT NULL CHECK (price_per_day >= 0),
  CHECK (max_age_months >= min_age_months)
);

CREATE TABLE bookings (
  id SERIAL PRIMARY KEY,
  parent_id INTEGER NOT NULL REFERENCES users(id),
  nursery_id INTEGER NOT NULL REFERENCES nurseries(id),
  day DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'en_attente'
    CHECK (status IN ('en_attente', 'confirmee', 'refusee', 'annulee')),
  payment_status TEXT NOT NULL DEFAULT 'non_paye'
    CHECK (payment_status IN ('non_paye', 'paye', 'rembourse')),
  total_price INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX bookings_nursery_day ON bookings (nursery_id, day);

CREATE TABLE booking_children (
  booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  child_id INTEGER NOT NULL REFERENCES children(id),
  PRIMARY KEY (booking_id, child_id)
);
