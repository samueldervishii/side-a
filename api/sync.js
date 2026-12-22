// POST {changes: [win or {id, updated, deleted: true}]} -> {wins: every win, missing: ids whose picture has not arrived}
import { locked, json } from "./_lib.js";
import { clean, okId } from "../shared/win.js";
export const POST = locked(async (request, db) => {
  const body = await request.json().catch(() => null), changes = body?.changes;
  if (!Array.isArray(changes) || changes.length > 200) return json({ error: "changes must be a list of up to 200" }, 400);
  const wins = db.collection("wins"), pictures = db.collection("pictures"), soonest = Date.now() + 60000;
  for (const c of changes) {
    const w = c?.deleted === true ? (okId(c.id) && Number.isSafeInteger(c.updated) ? { id: c.id, updated: c.updated } : null) : clean(c);
    if (!w) return json({ error: "one of the changes is not a win" }, 400);
    const { id, ...rest } = w; rest.updated = Math.min(rest.updated, soonest);          // a clock that runs ahead cannot win for ever
    const doc = c.deleted === true ? { updated: rest.updated, deleted: true } : { ...rest, deleted: false };
    // Only ever replaces an older version. If a newer one is there the filter misses and the insert hits its id: nothing to do.
    try { const r = await wins.replaceOne({ _id: id, updated: { $lt: doc.updated } }, doc, { upsert: true }); if (doc.deleted && (r.matchedCount || r.upsertedCount)) await pictures.deleteOne({ _id: id }); }
    catch (e) { if (e.code !== 11000) throw e; }
  }
  const all = await wins.find().toArray(), have = new Set((await pictures.find({}, { projection: { _id: 1 } }).toArray()).map((p) => p._id));
  return json({ wins: all.map(({ _id, ...w }) => ({ id: _id, ...w })), missing: all.filter((w) => w.pic && !w.deleted && !have.has(w._id)).map((w) => w._id) });
});
