// GET or PUT ?id=<win>: its picture, as WebP or JPEG bytes.
import { Binary } from "mongodb";
import { locked, json } from "./_lib.js";
import { okId } from "../shared/win.js";
const typeOf = (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? "image/jpeg" : b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP" ? "image/webp" : null;
const idOf = (request) => { const id = new URL(request.url).searchParams.get("id"); return okId(id) ? id : null; };
export const GET = locked(async (request, db) => {
  const id = idOf(request), p = id && await db.collection("pictures").findOne({ _id: id });
  if (!p) return json({ error: "no such picture" }, 404);
  return new Response(p.data.buffer, { headers: { "content-type": p.type, "cache-control": "no-store", "x-content-type-options": "nosniff" } });
});
export const PUT = locked(async (request, db) => {
  const id = idOf(request), data = Buffer.from(await request.arrayBuffer()), type = typeOf(data);
  if (!id || !type || data.length > 4_000_000) return json({ error: "that is not a picture this can keep" }, 400);
  if (!await db.collection("wins").findOne({ _id: id, deleted: false })) return json({ error: "no such win" }, 404);
  await db.collection("pictures").replaceOne({ _id: id }, { type, data: new Binary(data) }, { upsert: true });
  return json({ ok: true });
});
