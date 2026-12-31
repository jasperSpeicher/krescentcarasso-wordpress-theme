-- Each person's picks are their own list, kept under their email.
CREATE TABLE lists (
  gallery_id TEXT NOT NULL,
  email TEXT NOT NULL,
  sent_at TEXT,                     -- when they sent their picks
  created_at TEXT NOT NULL,
  PRIMARY KEY (gallery_id, email)
);
CREATE TABLE picks (
  gallery_id TEXT NOT NULL,
  photo_id TEXT NOT NULL,
  email TEXT NOT NULL,
  picked INTEGER NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (photo_id, email)
);
CREATE INDEX picks_by_list ON picks (gallery_id, email);

-- Picks from before this. Nobody can sign in to this list, as it isn't an email.
INSERT INTO picks (gallery_id, photo_id, email, picked, note)
  SELECT gallery_id, id, 'Earlier picks', picked, note FROM photos WHERE picked = 1 OR note <> '';
INSERT INTO lists (gallery_id, email, sent_at, created_at)
  SELECT id, 'Earlier picks', sent_at, created_at FROM galleries WHERE id IN (SELECT gallery_id FROM picks);
ALTER TABLE photos DROP COLUMN picked;
ALTER TABLE photos DROP COLUMN note;
ALTER TABLE galleries DROP COLUMN sent_at;
