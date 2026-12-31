CREATE TABLE pintor_reviews (
  operation TEXT PRIMARY KEY NOT NULL,
  owner TEXT NOT NULL,
  revision TEXT NOT NULL,
  issued INTEGER NOT NULL,
  ticket TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('pending','approve','reject'))
);
