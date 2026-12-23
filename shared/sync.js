// Keeps this device and the server the same. Each device has its own full copy; for each win the latest change is the one kept.
//   notes: what this device remembers between runs. synced[id] = the `updated` the server has seen; gone[id] = when it was deleted here; nopic[id] = its picture is still to come;
//          failed[id] = {n, at}: how often its picture failed, and when it last did
//   ask(method, path, body): a request to the server, giving JSON or, for a picture, a Blob
// One win or picture that fails is skipped and tried again next time. A broken connection, a wrong key or a server in trouble throws and ends the run.
import { clean } from "./win.js";
import { shrink } from "./picture.js";
export const emptyNotes = () => ({ synced: {}, gone: {}, nopic: {}, failed: {} });
const WAITS = [5, 30];                                   // minutes before a failed picture is tried again; after that, once each time the app starts

export async function sync({ wins, notes, store, ask, keepNotes, changed, started, force = false, now = Date.now }) {
  const send = wins().filter((w) => notes.synced[w.id] !== w.updated).map((w) => ({ id: w.id, ...clean(w) }));
  for (const [id, updated] of Object.entries(notes.gone)) send.push({ id, updated, deleted: true });
  let r, touched = false, stopped = false; const sent = [], skipped = new Set();
  // Only these answers are about the one thing that was sent. Anything else would happen to the next request too.
  const request = async (method, path, body) => { try { return await ask(method, path, body); } catch (e) { stopped = !(path === "/api/sync" ? [400] : [400, 404, 413]).includes(e.code); throw e; } };
  const skip = (id, e) => { console.warn("Skipped", id, e); skipped.add(id); };
  const attempt = async (id, fn) => { try { await fn(); return true; } catch (e) { if (stopped) throw e; skip(id, e); return false; } };
  // Pictures are big, so one that fails waits longer each time. Until then it is only counted.
  // force (the Sync now button) tries it anyway, and a failure then keeps the wait it had.
  const waiting = (id) => { const f = notes.failed[id], past = f && !force ? now() - f.at : -1; return past >= 0 && (f.n > WAITS.length ? f.at >= started : past < WAITS[f.n - 1] * 60000); };
  const picture = async (id, fn) => {
    if (waiting(id)) { skipped.add(id); return false; }
    if (await attempt(id, fn)) { delete notes.failed[id]; return true; }
    const n = notes.failed[id]?.n || 0; notes.failed[id] = { n: force && n ? n : Math.min(n + 1, WAITS.length + 1), at: now() }; return false;
  };
  // The server refuses a whole list for one bad change, so a refused list is halved until that one is alone.
  const push = async (list) => {
    try { r = await request("POST", "/api/sync", { changes: list }); sent.push(...list); }
    catch (e) { if (stopped || !list.length) throw e; if (list.length === 1) return skip(list[0].id, e); const half = list.length >> 1; await push(list.slice(0, half)); await push(list.slice(half)); }
  };
  for (let i = 0; i < send.length; i += 200) await push(send.slice(i, i + 200));
  if (!r) await push([]);
  for (const s of sent) if (s.deleted) { if (notes.gone[s.id] === s.updated) { delete notes.gone[s.id]; delete notes.synced[s.id]; delete notes.failed[s.id]; } } else notes.synced[s.id] = s.updated;

  const missing = new Set(r.missing), fetchPicture = (id) => request("GET", "/api/picture?id=" + id);
  for (const raw of r.wins) {
    const mine = wins().find((w) => w.id === raw.id);
    if (raw.deleted) { if (mine && raw.updated > mine.updated) await attempt(raw.id, async () => { await store.remove(mine); changed.remove(mine); touched = true; for (const n of ["synced", "nopic", "failed"]) delete notes[n][raw.id]; }); continue; }
    const w = clean(raw); if (!w || notes.gone[w.id] >= w.updated) continue;
    if (!mine) {
      const whole = w.pic && !missing.has(w.id) && await picture(w.id, async () => { const b = await fetchPicture(w.id); if (!notes.gone[w.id]) await store.put(w, b); });
      if (notes.gone[w.id]) continue;
      if (!whole && !await attempt(w.id, () => store.put(w, null))) continue;            // a picture that cannot be kept does not hold back the words
      if (w.pic && !whole) notes.nopic[w.id] = 1; else delete notes.nopic[w.id];
      changed.add(w); touched = true; notes.synced[w.id] = w.updated;
    } else if (w.updated > mine.updated) await attempt(w.id, async () => {
      const old = { ...mine }; Object.assign(mine, w);
      try { await store.put(mine); } catch (e) { if (mine.updated === w.updated) Object.assign(mine, old); throw e; }   // still the old one, so it is tried again, unless it was changed here meanwhile
      touched = true; notes.synced[w.id] = w.updated;
    });
  }
  for (const w of wins()) if (w.pic && !skipped.has(w.id)) {
    if (missing.has(w.id)) await picture(w.id, async () => { const b = await store.blob(w); if (b) await request("PUT", "/api/picture?id=" + w.id, await shrink(b)); });
    else if (notes.nopic[w.id]) await picture(w.id, async () => { await store.put(w, await fetchPicture(w.id)); delete notes.nopic[w.id]; touched = true; });
    else delete notes.failed[w.id];
  }
  await keepNotes(notes);
  return { touched, skipped: skipped.size };
}
