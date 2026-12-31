-- Migración inicial del cuaderno (solo datos ficticios).
CREATE TABLE IF NOT EXISTS miniatures (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  game TEXT NOT NULL,
  status TEXT NOT NULL,
  tone TEXT NOT NULL,
  color TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
