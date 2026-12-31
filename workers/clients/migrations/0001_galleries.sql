CREATE TABLE galleries (
  id TEXT PRIMARY KEY,              -- the secret part of the client's link
  key TEXT NOT NULL,                -- signs this gallery's sign-ins and hashes its passwords
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('selects', 'final')),
  message TEXT NOT NULL DEFAULT '',
  pick_limit INTEGER,
  expires_on TEXT,                  -- YYYY-MM-DD, the last day it works
  password TEXT,
  pin TEXT,
  is_open INTEGER NOT NULL DEFAULT 0,
  sent_at TEXT,                     -- when the client sent their picks
  created_at TEXT NOT NULL
);
CREATE TABLE photos (
  id TEXT PRIMARY KEY,
  gallery_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  filename TEXT NOT NULL,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  crc INTEGER NOT NULL DEFAULT 0,   -- of the original, needed to put it in a zip
  size INTEGER,                     -- of the original; empty until it has arrived
  picked INTEGER NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT ''
);
CREATE INDEX photos_by_gallery ON photos (gallery_id, position);
CREATE TABLE downloads (gallery_id TEXT NOT NULL, email TEXT NOT NULL, what TEXT NOT NULL, at TEXT NOT NULL);
CREATE INDEX downloads_by_gallery ON downloads (gallery_id, at);
CREATE TABLE wrong_guesses (gallery_id TEXT NOT NULL, at TEXT NOT NULL);
CREATE INDEX wrong_guesses_by_gallery ON wrong_guesses (gallery_id, at);
