// Client galleries: what's in the database and the private photo bucket. Shared by
// the client pages (this Worker) and Krescent's pages and chat (the editor Worker).

const hex = bytes => [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
const random = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const now = () => new Date().toISOString();

// One gallery's own signature on some text.
export async function sign(gallery, ...parts) {
  const algorithm = { name: 'HMAC', hash: 'SHA-256' };
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(gallery.key), algorithm, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(JSON.stringify(parts))));
}

export const photoKey = (galleryId, photoId, size) => `${galleryId}/${photoId}/${size}`;

// The site's own day, so a gallery lasts through its last evening in California.
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date());
export const isExpired = g => !!g.expires_on && g.expires_on < today();

export const getGallery = (db, id) => db.prepare('SELECT * FROM galleries WHERE id = ?').bind(id).first();

// Leaves out photos whose original hasn't finished uploading, unless asked.
export const getPhotos = async (db, id, unfinished = false) =>
  (await db.prepare(`SELECT * FROM photos WHERE gallery_id = ? ${unfinished ? '' : 'AND size IS NOT NULL'} ORDER BY position`).bind(id).all()).results;

export const getPhoto = (db, galleryId, id) =>
  db.prepare('SELECT * FROM photos WHERE gallery_id = ? AND id = ?').bind(galleryId, id).first();

export const listGalleries = async db => (await db.prepare(
  `SELECT g.*, COUNT(p.id) AS photos, (SELECT COUNT(*) FROM lists WHERE gallery_id = g.id) AS lists,
     (SELECT COUNT(sent_at) FROM lists WHERE gallery_id = g.id) AS sent FROM galleries g
   LEFT JOIN photos p ON p.gallery_id = g.id AND p.size IS NOT NULL GROUP BY g.id ORDER BY g.created_at DESC`).all()).results;

export async function createGallery(db, { name, kind, message = '', pick_limit = null, expires_on = null }) {
  const id = random(16);
  await db.prepare('INSERT INTO galleries (id, key, name, kind, message, pick_limit, expires_on, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, random(32), name, kind, message, pick_limit, expires_on, now()).run();
  return id;
}

const SETTINGS = ['name', 'message', 'pick_limit', 'expires_on', 'password', 'pin', 'is_open'];
export async function updateGallery(db, id, changes) {
  const names = Object.keys(changes);
  if (names.some(n => !SETTINGS.includes(n))) throw new Error('unknown setting');
  await db.prepare(`UPDATE galleries SET ${names.map(n => `${n} = ?`).join(', ')} WHERE id = ?`).bind(...names.map(n => changes[n]), id).run();
}

export async function addPhoto(db, galleryId, { filename, width, height, crc, size }) {
  const id = random(8);
  await db.prepare(`INSERT INTO photos (id, gallery_id, position, filename, width, height, crc, size)
    SELECT ?, ?, COALESCE(MAX(position), 0) + 1, ?, ?, ?, ?, ? FROM photos WHERE gallery_id = ?`)
    .bind(id, galleryId, filename, width, height, crc, size, galleryId).run();
  return id;
}

export const originalArrived = (db, id, size) => db.prepare('UPDATE photos SET size = ? WHERE id = ?').bind(size, id).run();

export async function removePhoto(db, bucket, galleryId, id) {
  await db.batch([
    db.prepare('DELETE FROM photos WHERE gallery_id = ? AND id = ?').bind(galleryId, id),
    db.prepare('DELETE FROM picks WHERE gallery_id = ? AND photo_id = ?').bind(galleryId, id),
  ]);
  await bucket.delete(['small', 'large', 'original'].map(size => photoKey(galleryId, id, size)));
}

export async function deleteGallery(db, bucket, id) {
  if (!/^[0-9a-f]{32}$/.test(id)) throw new Error('bad gallery id'); // an empty one would match every photo
  await updateGallery(db, id, { is_open: 0 });
  for (;;) {
    const { objects } = await bucket.list({ prefix: `${id}/` });
    if (!objects.length) break;
    await bucket.delete(objects.map(o => o.key));
  }
  await db.batch(['photos', 'picks', 'lists', 'downloads', 'wrong_guesses'].map(t => db.prepare(`DELETE FROM ${t} WHERE gallery_id = ?`).bind(id))
    .concat(db.prepare('DELETE FROM galleries WHERE id = ?').bind(id)));
}

// ---- Picks. Each person has their own list, kept under their email.

export const startList = (db, id, email) =>
  db.prepare('INSERT OR IGNORE INTO lists (gallery_id, email, created_at) VALUES (?, ?, ?)').bind(id, email, now()).run();

export const getList = (db, id, email) =>
  db.prepare('SELECT * FROM lists WHERE gallery_id = ? AND email = ?').bind(id, email).first();

// Every list, each with all the photos and that person's picks and notes on them.
export async function getLists(db, id, photos) {
  const [lists, picks] = await Promise.all(['lists', 'picks'].map(async t =>
    (await db.prepare(`SELECT * FROM ${t} WHERE gallery_id = ?${t === 'lists' ? ' ORDER BY created_at' : ''}`).bind(id).all()).results));
  return lists.map(l => ({ ...l, photos: withPicks(photos, picks.filter(k => k.email === l.email)) }));
}

export async function getPicks(db, id, email, photos) {
  return withPicks(photos, (await db.prepare('SELECT * FROM picks WHERE gallery_id = ? AND email = ?').bind(id, email).all()).results);
}

function withPicks(photos, picks) {
  const byPhoto = new Map(picks.map(k => [k.photo_id, k]));
  return photos.map(p => ({ ...p, picked: byPhoto.get(p.id)?.picked ?? 0, note: byPhoto.get(p.id)?.note ?? '' }));
}

// Checks the limit and the change in one statement, so two windows can't go past it together.
export async function pick(db, gallery, email, photoId, picked) {
  const { meta } = await db.prepare(`INSERT INTO picks (gallery_id, photo_id, email, picked)
    SELECT gallery_id, id, ?, ? FROM photos WHERE gallery_id = ? AND id = ?
    AND (? = 0 OR ? IS NULL OR (SELECT COUNT(*) FROM picks WHERE gallery_id = ? AND email = ? AND picked = 1 AND photo_id <> ?) < ?)
    ON CONFLICT (photo_id, email) DO UPDATE SET picked = excluded.picked`)
    .bind(email, picked ? 1 : 0, gallery.id, photoId, picked ? 1 : 0, gallery.pick_limit, gallery.id, email, photoId, gallery.pick_limit).run();
  return meta.changes > 0;
}

export const setNote = (db, galleryId, email, photoId, note) =>
  db.prepare(`INSERT INTO picks (gallery_id, photo_id, email, note) SELECT gallery_id, id, ?, ? FROM photos WHERE gallery_id = ? AND id = ?
    ON CONFLICT (photo_id, email) DO UPDATE SET note = excluded.note`).bind(email, note, galleryId, photoId).run();

export const markSent = (db, id, email, sent = true) =>
  db.prepare('UPDATE lists SET sent_at = ? WHERE gallery_id = ? AND email = ?').bind(sent ? now() : null, id, email).run();

// Lightroom's "Filename contains" search takes a list like this. No extensions, so
// that it finds the RAW files too.
export const lightroomList = photos => photos.filter(p => p.picked).map(p => p.filename.replace(/\.[^.]*$/, '')).join(', ');

// ---- Downloads and guesses

export const logDownload = (db, id, email, what) =>
  db.prepare('INSERT INTO downloads (gallery_id, email, what, at) VALUES (?, ?, ?, ?)').bind(id, email, what, now()).run();

export const getDownloads = async (db, id) =>
  (await db.prepare('SELECT * FROM downloads WHERE gallery_id = ? ORDER BY at DESC LIMIT 100').bind(id).all()).results;

// Ten wrong passwords or PINs lock a gallery's forms for 15 minutes.
export async function tooManyGuesses(db, id) {
  const since = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  return (await db.prepare('SELECT COUNT(*) AS n FROM wrong_guesses WHERE gallery_id = ? AND at > ?').bind(id, since).first()).n >= 10;
}
export const wrongGuess = (db, id) => db.prepare('INSERT INTO wrong_guesses (gallery_id, at) VALUES (?, ?)').bind(id, now()).run();
