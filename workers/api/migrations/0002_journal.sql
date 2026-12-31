ALTER TABLE photos ADD COLUMN album TEXT NOT NULL DEFAULT 'reference' CHECK(album IN ('reference','detail','progress','final'));
ALTER TABLE photos ADD COLUMN added INTEGER NOT NULL DEFAULT 0;
CREATE INDEX photos_album ON photos(miniature_id, album, added);
CREATE TABLE journals (
  miniature_id TEXT PRIMARY KEY NOT NULL REFERENCES ownership(miniature_id) ON DELETE CASCADE,
  guide TEXT NOT NULL DEFAULT '{"zones":[]}' CHECK(json_valid(guide)),
  cover TEXT REFERENCES photos(id) ON DELETE SET NULL,
  marks TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(marks))
);
INSERT INTO journals(miniature_id) SELECT miniature_id FROM ownership;
CREATE TRIGGER init_journal AFTER INSERT ON ownership BEGIN
  INSERT INTO journals(miniature_id) VALUES (NEW.miniature_id);
END;
