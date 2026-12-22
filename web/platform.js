// The phone: wins are kept in the browser's own database, so the app also works with no signal.
import { clean } from "./win.js";
export const desktop = null;
let dbp; const db = () => dbp ||= new Promise((ok, no) => { const r = indexedDB.open("side-a", 1);
  r.onupgradeneeded = () => { r.result.createObjectStore("wins", { keyPath: "id" }); r.result.createObjectStore("pictures"); r.result.createObjectStore("notes"); };
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function tx(stores, mode, fn) { const d = await db(); return new Promise((ok, no) => { const t = d.transaction(stores, mode), q = fn(...[].concat(stores).map((s) => t.objectStore(s)));
  t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error || new Error("the phone's storage is full")); }); }
// Pictures are kept as bytes: Safari can lose the contents of a stored Blob.
export const store = {
  list: async () => (await tx("wins", "readonly", (s) => s.getAll())).map(clean).filter(Boolean),
  async put(w, blob) { const p = blob && { type: blob.type, bytes: await blob.arrayBuffer() }; await tx(["wins", "pictures"], "readwrite", (s, q) => { if (p) q.put(p, w.id); s.put(clean(w)); }); navigator.storage?.persist?.().catch(() => {}); },
  async blob(w) { const p = await tx("pictures", "readonly", (s) => s.get(w.id)); return p ? new Blob([p.bytes], { type: p.type }) : null; },
  remove: (w) => tx(["wins", "pictures"], "readwrite", (s, q) => { q.delete(w.id); s.delete(w.id); }),
  loadNotes: () => tx("notes", "readonly", (s) => s.get("sync")), saveNotes: (n) => tx("notes", "readwrite", (s) => s.put(n, "sync")),
};
const key = () => { try { return localStorage.getItem("side-a:key"); } catch { return null; } };
export const link = { get: async () => ({}), async set(_, k) { if (!k) throw new Error("the key is empty"); await ask("POST", "/api/sync", { changes: [] }, k); localStorage.setItem("side-a:key", k); }, async clear() { localStorage.removeItem("side-a:key"); }, on: async () => !!key() };
export async function ask(method, path, body, k = key()) {
  const blob = body instanceof Blob;
  const r = await fetch(path, { method, cache: "no-store", headers: { authorization: "Bearer " + k, ...(body ? { "content-type": blob ? "application/octet-stream" : "application/json" } : {}) }, body: body && (blob ? body : JSON.stringify(body)), signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw Object.assign(new Error((await r.json().catch(() => null))?.error || `the server answered ${r.status}`), { code: r.status });
  return (r.headers.get("content-type") || "").startsWith("image/") ? r.blob() : r.json();
}
navigator.serviceWorker?.register("sw.js").catch(console.warn);
