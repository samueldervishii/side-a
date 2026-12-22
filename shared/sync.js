// Keeps this device and the server the same. Each device has its own full copy; for each win the latest change is the one kept.
//   notes: what this device remembers between runs. synced[id] = the `updated` the server has seen; gone[id] = when it was deleted here; nopic[id] = its picture is still to come
//   ask(method, path, body): a request to the server, giving JSON or, for a picture, a Blob
import { clean } from "./win.js";
import { shrink } from "./picture.js";
export const emptyNotes = () => ({ synced: {}, gone: {}, nopic: {} });

export async function sync({ wins, notes, store, ask, keepNotes, changed }) {
  const send = wins().filter((w) => notes.synced[w.id] !== w.updated).map((w) => ({ ...clean(w) }));
  for (const [id, updated] of Object.entries(notes.gone)) send.push({ id, updated, deleted: true });
  let r, touched = false;
  for (let i = 0; i === 0 || i < send.length; i += 200) r = await ask("POST", "/api/sync", { changes: send.slice(i, i + 200) });
  for (const s of send) if (s.deleted) { if (notes.gone[s.id] === s.updated) { delete notes.gone[s.id]; delete notes.synced[s.id]; } } else notes.synced[s.id] = s.updated;

  const missing = new Set(r.missing);
  const fetchPicture = async (id) => { const b = missing.has(id) ? null : await ask("GET", "/api/picture?id=" + id); if (b) delete notes.nopic[id]; else notes.nopic[id] = 1; return b; };
  for (const raw of r.wins) {
    const mine = wins().find((w) => w.id === raw.id);
    if (raw.deleted) { if (mine && raw.updated > mine.updated) { await store.remove(mine); changed.remove(mine); touched = true; delete notes.synced[raw.id]; delete notes.nopic[raw.id]; } continue; }
    const w = clean(raw); if (!w || notes.gone[w.id] >= w.updated) continue;
    if (!mine) { const b = w.pic ? await fetchPicture(w.id) : null; if (notes.gone[w.id]) continue; await store.put(w, b); changed.add(w); touched = true; notes.synced[w.id] = w.updated; }
    else if (w.updated > mine.updated) { Object.assign(mine, w); await store.put(mine); touched = true; notes.synced[w.id] = w.updated; }
  }
  for (const w of wins()) if (w.pic) {
    if (missing.has(w.id)) { const b = await store.blob(w); if (b) await ask("PUT", "/api/picture?id=" + w.id, await shrink(b)); }
    else if (notes.nopic[w.id]) { const b = await fetchPicture(w.id); if (b) { await store.put(w, b); touched = true; } }
  }
  await keepNotes(notes);
  return touched;
}
