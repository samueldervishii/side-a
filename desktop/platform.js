// The computer: files through window.side (preload.js, main.js).
import { clean, AUDIO, extOf } from "./win.js";
import { readPicture } from "./picture.js";
const side = window.side;
export const desktop = side;
export const store = {
  list: async () => (await side.list()).map(clean).filter(Boolean),
  async put(w, blob) { if (blob && blob.type !== "image/webp") blob = (await readPicture(blob)).blob; await side.put(clean(w), blob ? new Uint8Array(await blob.arrayBuffer()) : null); },
  async blob(w) { const b = w.pic && await side.picture(w.id); return b ? new Blob([b], { type: "image/webp" }) : null; },
  remove: (w) => side.remove(w.id),
  songs: () => side.songs(),
  async song(n) { const b = await side.song(n); return b ? new Blob([b], { type: AUDIO[extOf(n)] }) : null; },
  addSong: (file) => side.addSong(file),
  loadNotes: () => side.loadNotes(), saveNotes: (n) => side.saveNotes(n),
};
export const link = { get: () => side.linkGet(), set: async (a, k) => { const r = await side.linkSet(a, k); if (!r.ok) throw Object.assign(new Error(r.message), { code: r.code }); }, clear: () => side.linkClear(), on: async () => (await side.linkGet()).on };
export async function ask(method, path, body) {
  const r = await side.ask(method, path, body instanceof Blob ? new Uint8Array(await body.arrayBuffer()) : body);
  if (!r.ok) throw Object.assign(new Error(r.message), { code: r.code });
  return r.bytes ? new Blob([r.bytes], { type: r.type }) : r.json;
}
