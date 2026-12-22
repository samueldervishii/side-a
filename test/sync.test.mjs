// The API against a real MongoDB, and two devices syncing through it. Needs MONGODB_URI; uses a database of its own and drops it.
import test, { before, after } from "node:test"; import assert from "node:assert/strict";
import { MongoClient } from "mongodb";
import { sync, emptyNotes } from "../shared/sync.js"; import { clean, isSong } from "../shared/win.js";
const KEY = process.env.SIDE_A_KEY = "test-only-key-0123456789abcdef"; process.env.MONGODB_DB = "side_a_test_" + process.pid;
const routes = { "/api/sync": await import("../api/sync.js"), "/api/picture": await import("../api/picture.js") };
const call = (method, path, body, key = KEY) => routes[path.split("?")[0]][method](new Request("http://x" + path, { method, headers: { authorization: "Bearer " + key }, body: body && (body instanceof Blob ? body : JSON.stringify(body)) }));
const win = (id, updated, more) => ({ id: "2026-12-22-" + id, at: "2026-12-22T10:00:00.000Z", text: id, color: null, pic: false, song: null, updated, ...more });
const JPEG = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])], { type: "image/jpeg" });
let mongo, db;
before(async () => { mongo = await new MongoClient(process.env.MONGODB_URI).connect(); db = mongo.db(process.env.MONGODB_DB); });
after(async () => { await db.dropDatabase(); await mongo.close(); setTimeout(() => process.exit(), 200).unref(); });
const reset = () => Promise.all(["wins", "pictures"].map((c) => db.collection(c).deleteMany({})));

function device() {                                      // a phone or computer, without the screen
  const d = { wins: [], pictures: new Map(), notes: emptyNotes() };
  const store = { put: async (w, b) => { if (b) d.pictures.set(w.id, b); }, blob: async (w) => d.pictures.get(w.id) || null, remove: async (w) => { d.pictures.delete(w.id); } };
  const ask = async (m, p, b) => { const r = await call(m, p, b); if (!r.ok) throw new Error((await r.json()).error); return r.headers.get("content-type").startsWith("image/") ? r.blob() : r.json(); };
  d.sync = () => sync({ wins: () => d.wins, notes: d.notes, store, ask, keepNotes: async () => {}, changed: { add: (w) => d.wins.push(w), remove: (w) => { d.wins = d.wins.filter((x) => x !== w); } } });
  d.drop = (id, at) => { d.wins = d.wins.filter((w) => w.id !== id); d.pictures.delete(id); d.notes.gone[id] = at; };
  d.texts = () => d.wins.map((w) => w.text).sort(); return d;
}

test("nothing works without the key", async () => {
  for (const key of ["", "wrong", KEY + "x"]) for (const [m, p] of [["POST", "/api/sync"], ["GET", "/api/picture?id=2026-12-22-aaaaaa"], ["PUT", "/api/picture?id=2026-12-22-aaaaaa"]])
    assert.equal((await call(m, p, m === "GET" ? undefined : { changes: [] }, key)).status, 401);
});
test("a short key turns the API off", async () => { process.env.SIDE_A_KEY = "short"; try { assert.equal((await call("POST", "/api/sync", { changes: [] }, "short")).status, 503); } finally { process.env.SIDE_A_KEY = KEY; } });
test("only wins get in", async () => {
  for (const c of [null, {}, { id: { $gt: "" }, updated: 1, deleted: true }, { id: "../../etc", at: "2026-01-01", updated: 1 }, win("a", 1, { at: { $gt: "" } })]) assert.equal((await call("POST", "/api/sync", { changes: [c] })).status, 400);
  assert.equal((await call("POST", "/api/sync", { changes: Array(201).fill(win("aaaaaa", 1)) })).status, 400);
  assert.equal(clean({ ...win("aaaaaa", 1), color: "red;}", song: "../x.mp3", extra: 1 }).color, null); assert.equal(isSong("../x.mp3"), false); assert.equal(isSong("a b.mp3"), true);
});
test("only pictures are kept, and only for a win", async () => {
  await reset(); await call("POST", "/api/sync", { changes: [win("aaaaaa", 5, { pic: true })] });
  assert.equal((await call("PUT", "/api/picture?id=2026-12-22-aaaaaa", new Blob(["<script>"]))).status, 400);
  assert.equal((await call("PUT", "/api/picture?id=2026-12-22-bbbbbb", JPEG)).status, 404);
  assert.equal((await call("PUT", "/api/picture?id=2026-12-22-aaaaaa", JPEG)).status, 200);
  assert.equal((await call("GET", "/api/picture?id=2026-12-22-aaaaaa")).headers.get("content-type"), "image/jpeg");
});
test("a clock that runs ahead cannot win for ever", async () => {
  await reset(); const r = await (await call("POST", "/api/sync", { changes: [win("aaaaaa", Date.now() + 9e9)] })).json(); assert.ok(r.wins[0].updated <= Date.now() + 61000);
});
test("two devices end up the same", async () => {
  await reset(); const pc = device(), phone = device();
  pc.wins.push(win("frompc", 10, { pic: true })); pc.pictures.set("2026-12-22-frompc", JPEG); phone.wins.push(win("phone1", 11));
  await pc.sync(); await phone.sync(); await pc.sync();
  assert.deepEqual(pc.texts(), ["frompc", "phone1"]); assert.deepEqual(phone.texts(), pc.texts()); assert.equal(phone.pictures.get("2026-12-22-frompc").size, JPEG.size);
});
test("the latest change is kept, whoever syncs first", async () => {
  for (const order of [0, 1]) {
    await reset(); const a = device(), b = device(); a.wins.push(win("aaaaaa", 10)); await a.sync(); await b.sync();
    Object.assign(a.wins[0], { text: "older", updated: 20 }); Object.assign(b.wins[0], { text: "newer", updated: 30 });
    for (const d of order ? [a, b, a] : [b, a, b]) await d.sync();
    assert.deepEqual([a.texts(), b.texts()], [["newer"], ["newer"]]);
  }
});
test("a deleted win stays deleted, leaves nothing behind, and can be undone", async () => {
  await reset(); const a = device(), b = device(); a.wins.push(win("aaaaaa", 10, { pic: true })); a.pictures.set("2026-12-22-aaaaaa", JPEG); await a.sync(); await b.sync();
  a.drop("2026-12-22-aaaaaa", 20); await a.sync(); await b.sync(); await a.sync(); assert.deepEqual([a.texts(), b.texts()], [[], []]);
  assert.deepEqual(await db.collection("wins").findOne(), { _id: "2026-12-22-aaaaaa", updated: 20, deleted: true }); assert.equal(await db.collection("pictures").countDocuments(), 0);
  a.wins.push(win("aaaaaa", 30, { pic: true })); a.pictures.set("2026-12-22-aaaaaa", JPEG); await a.sync(); await b.sync(); assert.deepEqual(b.texts(), ["aaaaaa"]); assert.ok(b.pictures.size);
});
