// Streams originals from the bucket as a zip. Photos are already compressed, so they
// go in as they are, and their checksums were worked out when they were uploaded:
// the Worker only passes bytes along, which costs it next to nothing.

const MAX_PART = 1.9e9; // older unzip tools stop at 2 GB, and phones prefer less

export function splitIntoParts(photos, max = MAX_PART) {
  const parts = [];
  let room = 0;
  for (const p of photos) {
    if (!parts.length || p.size > room) { parts.push([]); room = max; }
    parts.at(-1).push(p);
    room -= p.size;
  }
  return parts;
}

export const safeName = name => name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').replace(/^\.+/, '') || 'photo.jpg';

function uniqueNames(photos) {
  const used = new Set();
  return photos.map(p => {
    const name = safeName(p.filename);
    const [, stem, ext] = name.match(/^(.*?)(\.[^.]*)?$/);
    let out = name;
    for (let n = 2; used.has(out.toLowerCase()); n++) out = `${stem} (${n})${ext ?? ''}`;
    used.add(out.toLowerCase());
    return new TextEncoder().encode(out);
  });
}

function record(fields, ...tail) {
  const size = fields.reduce((n, [bytes]) => n + bytes, 0);
  const view = new DataView(new ArrayBuffer(size));
  let at = 0;
  for (const [bytes, value] of fields) {
    if (bytes === 2) view.setUint16(at, value, true); else view.setUint32(at, value, true);
    at += bytes;
  }
  const out = new Uint8Array(size + tail.reduce((n, t) => n + t.length, 0));
  out.set(new Uint8Array(view.buffer));
  for (const t of tail) { out.set(t, at); at += t.length; }
  return out;
}

const DATE = ((2026 - 1980) << 9) | (1 << 5) | 1;
// Shared by both kinds of header: version, UTF-8 names, stored, time, date, checksum, sizes, name length, no extras.
const about = (p, name) => [[2, 20], [2, 0x0800], [2, 0], [2, 0], [2, DATE], [4, p.crc], [4, p.size], [4, p.size], [2, name.length], [2, 0]];

// `open` gives the stored object for a photo.
export function zip(photos, open) {
  const names = uniqueNames(photos);
  const locals = photos.map((p, i) => record([[4, 0x04034b50], ...about(p, names[i])], names[i]));
  let offset = 0;
  const central = photos.map((p, i) => {
    const entry = record([[4, 0x02014b50], [2, 20], ...about(p, names[i]), [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]], names[i]);
    offset += locals[i].length + p.size;
    return entry;
  });
  const centralSize = central.reduce((n, c) => n + c.length, 0);
  const end = record([[4, 0x06054b50], [2, 0], [2, 0], [2, photos.length], [2, photos.length], [4, centralSize], [4, offset], [2, 0]]);
  const length = offset + centralSize + end.length;

  async function writeTo(writable) {
    const put = async bytes => { const w = writable.getWriter(); await w.write(bytes); w.releaseLock(); };
    try {
      for (const [i, p] of photos.entries()) {
        await put(locals[i]);
        const object = await open(p);
        if (!object || object.size !== p.size) throw new Error(`original missing: ${p.id}`);
        await object.body.pipeTo(writable, { preventClose: true });
      }
      for (const c of central) await put(c);
      await put(end);
      await writable.close();
    } catch (e) {
      await writable.abort(e).catch(() => {}); // a broken download, never a zip that looks whole
      throw e;
    }
  }
  return { length, writeTo };
}
