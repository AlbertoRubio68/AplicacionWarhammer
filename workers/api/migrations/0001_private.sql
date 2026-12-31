-- Sin asignación explícita, una fila preexistente permanece invisible.
CREATE TABLE IF NOT EXISTS ownership (
  miniature_id TEXT PRIMARY KEY NOT NULL REFERENCES miniatures(id) ON DELETE CASCADE,
  owner TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS photos (
  id TEXT PRIMARY KEY NOT NULL,
  miniature_id TEXT NOT NULL REFERENCES ownership(miniature_id) ON DELETE CASCADE
);