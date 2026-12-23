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
  const d = { wins: [], pictures: new Map(), saved: new Map(), notes: emptyNotes(), asked: [], breaks: () => {}, cut: () => {}, time: Date.now(), started: Date.now() };   // breaks and cut may throw: a disk and a network that fail
  const store = { put: async (w, b) => { d.breaks("put", w, b); d.saved.set(w.id, w.text); if (b) d.pictures.set(w.id, b); }, blob: async (w) => d.pictures.get(w.id) || null, remove: async (w) => { d.breaks("remove", w); d.saved.delete(w.id); d.pictures.delete(w.id); } };
  const ask = async (m, p, b) => { d.asked.push(m + " " + p); d.cut(m, p); const r = await call(m, p, b); if (!r.ok) throw Object.assign(new Error((await r.json()).error), { code: r.status }); return r.headers.get("content-type").startsWith("image/") ? r.blob() : r.json(); };
  d.sync = (more) => sync({ ...more, wins: () => d.wins, notes: d.notes, store, ask, now: () => d.time, started: d.started, keepNotes: async () => {}, changed: { add: (w) => d.wins.push(w), remove: (w) => { d.wins = d.wins.filter((x) => x !== w); } } });
  d.drop = (id, at) => { d.wins = d.wins.filter((w) => w.id !== id); d.pictures.delete(id); d.notes.gone[id] = at; };
  d.later = (minutes) => { d.time += minutes * 60000; }; d.restart = () => { d.later(1); d.started = d.time; d.notes = JSON.parse(JSON.stringify(d.notes)); };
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

// ---- one win or picture that fails is skipped and tried again; a broken connection stops the run
const ID = (id) => "2026-12-22-" + id, PNG = new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: "image/png" });
const withPictures = (...ids) => { const d = device(); for (const id of ids) { d.wins.push(win(id, 10, { pic: true })); d.pictures.set(ID(id), JPEG); } return d; };
test("a picture the server refuses does not hold back the others", async () => {
  await reset(); const a = withPictures("aaaaaa", "bbbbbb"), b = device(); a.pictures.set(ID("aaaaaa"), PNG);
  assert.equal((await a.sync()).skipped, 1); await b.sync();
  assert.deepEqual(b.texts(), ["aaaaaa", "bbbbbb"]); assert.ok(b.pictures.has(ID("bbbbbb")));
  a.pictures.set(ID("aaaaaa"), JPEG); a.later(5); assert.equal((await a.sync()).skipped, 0); await b.sync(); assert.ok(b.pictures.has(ID("aaaaaa")));
});
test("a win the server refuses does not hold back the others", async () => {
  await reset(); const a = device(), b = device(); a.wins.push(win("aaaaaa", 10), win("broken", 10, { at: "not a day" }), win("bbbbbb", 10), win("cccccc", 10));
  assert.equal((await a.sync()).skipped, 1); await b.sync(); assert.deepEqual(b.texts(), ["aaaaaa", "bbbbbb", "cccccc"]);
  a.wins[1].at = "2026-12-22T10:00:00.000Z"; assert.equal((await a.sync()).skipped, 0); await b.sync(); assert.equal(b.wins.length, 4);
  const c = device(); c.wins.push(win("broken", 20, { at: "not a day" })); assert.equal((await c.sync()).skipped, 1); assert.equal(c.wins.length, 4);   // also when it is the only change
});
test("a win this device cannot save is skipped, then tried again", async () => {
  await reset(); const a = device(), b = device(); a.wins.push(win("aaaaaa", 10), win("bbbbbb", 10)); await a.sync();
  const full = (op, w) => { if (w.id === ID("aaaaaa")) throw new Error("no space left"); };
  b.breaks = full; assert.equal((await b.sync()).skipped, 1); assert.deepEqual([...b.saved.values()], ["bbbbbb"]);
  b.breaks = () => {}; assert.equal((await b.sync()).skipped, 0); assert.equal(b.saved.size, 2);
  for (const w of a.wins) Object.assign(w, { text: "new " + w.text, updated: 20 }); await a.sync();                                              // a change to a win that is already here
  b.breaks = full; assert.equal((await b.sync()).skipped, 1); assert.deepEqual([...b.saved.values()].sort(), ["aaaaaa", "new bbbbbb"]);
  b.breaks = () => {}; assert.equal((await b.sync()).skipped, 0); assert.deepEqual([...b.saved.values()].sort(), ["new aaaaaa", "new bbbbbb"]);
  a.drop(ID("aaaaaa"), 30); a.drop(ID("bbbbbb"), 30); await a.sync();                                                                            // a delete
  b.breaks = full; assert.equal((await b.sync()).skipped, 1); assert.deepEqual(b.texts(), ["new aaaaaa"]);
  b.breaks = () => {}; assert.equal((await b.sync()).skipped, 0); assert.deepEqual(b.texts(), []);
});
test("a change made here while a save fails is not undone", async () => {
  await reset(); const a = device(), b = device(); a.wins.push(win("aaaaaa", 10)); await a.sync(); await b.sync();
  Object.assign(a.wins[0], { text: "theirs", updated: 20 }); await a.sync();
  b.breaks = () => { Object.assign(b.wins[0], { text: "mine", updated: 30 }); throw new Error("no space left"); }; await b.sync();
  assert.equal(b.wins[0].text, "mine"); assert.equal(b.wins[0].updated, 30);
});
test("a picture this device cannot keep does not hold back its words, and is tried again", async () => {
  await reset(); const a = withPictures("aaaaaa", "bbbbbb"), b = device(); await a.sync();
  b.breaks = (op, w, p) => { if (p && w.id === ID("aaaaaa")) throw new Error("that picture could not be read"); };
  assert.equal((await b.sync()).skipped, 1); assert.deepEqual(b.texts(), ["aaaaaa", "bbbbbb"]); assert.ok(b.pictures.has(ID("bbbbbb")));
  assert.equal(b.asked.filter((q) => q === "GET /api/picture?id=" + ID("aaaaaa")).length, 1);                                                     // once a run, not twice
  b.breaks = () => {}; b.later(5); assert.equal((await b.sync()).skipped, 0); assert.ok(b.pictures.has(ID("aaaaaa")));
});
test("a lost connection, a wrong key or a server in trouble stops the run", async () => {
  for (const code of [undefined, 23, 401, 403, 429, 500, 503]) {                                                                                   // 23: what a browser calls a timeout
    const broken = Object.assign(new Error("broken"), { code }), only = (m) => (q) => { if (q === m) throw broken; };
    await reset(); const a = withPictures("aaaaaa", "bbbbbb"), b = device();
    a.cut = only("PUT"); await assert.rejects(a.sync(), broken); assert.equal(a.asked.filter((q) => q.startsWith("PUT")).length, 1);
    a.cut = () => {}; await a.sync();
    b.cut = only("GET"); await assert.rejects(b.sync(), broken); assert.equal(b.asked.filter((q) => q.startsWith("GET")).length, 1); assert.equal(b.wins.length, 0);
    b.asked = []; b.cut = only("POST"); await assert.rejects(b.sync(), broken); assert.equal(b.asked.length, 1);
    b.cut = () => {}; assert.equal((await b.sync()).skipped, 0); assert.equal(b.pictures.size, 2);
  }
  const gone = Object.assign(new Error("not found"), { code: 404 }), c = device(); c.wins.push(win("aaaaaa", 10), win("bbbbbb", 10));                  // no API at that address
  c.cut = () => { throw gone; }; await assert.rejects(c.sync(), gone); assert.equal(c.asked.length, 1);
});
test("a picture that fails waits 5 minutes, then 30, then for the next start of the app", async () => {
  for (const way of ["GET", "PUT"]) {                                                                                                              // one that cannot be saved here, one the server refuses
    await reset(); const a = withPictures("aaaaaa"), b = way === "GET" ? device() : a, other = b === a ? device() : a;
    if (way === "GET") { await a.sync(); b.breaks = (op, w, p) => { if (p && w.id === ID("aaaaaa")) throw new Error("that picture could not be read"); }; } else a.pictures.set(ID("aaaaaa"), PNG);
    const after = async (minutes) => { b.later(minutes); b.asked = []; const { skipped } = await b.sync(); return [b.asked.filter((q) => q === `${way} /api/picture?id=${ID("aaaaaa")}`).length, skipped]; };
    const tried = [1, 1], waits = [0, 1];                                                                                                          // while it waits it still counts as not synced
    assert.deepEqual(await after(0), tried); assert.deepEqual(await after(2), waits); assert.deepEqual(await after(2), waits); assert.deepEqual(await after(1), tried);
    other.wins.push(win("cccccc", 10, { pic: true })); other.pictures.set(ID("cccccc"), JPEG); await other.sync();
    assert.deepEqual(await after(29), waits); assert.ok(b.pictures.has(ID("cccccc")));                                                            // the rest syncs as usual
    assert.deepEqual(await after(1), tried); assert.deepEqual(await after(2000), waits);
    for (let i = 0; i < 2; i++) { b.restart(); assert.deepEqual(await after(0), tried); assert.deepEqual(await after(31), waits); }
    b.time -= 1e9; assert.deepEqual(await after(0), tried); b.restart();                                                                           // a clock that was set back does not leave it waiting
    b.breaks = () => {}; if (b === a) a.pictures.set(ID("aaaaaa"), JPEG);
    assert.deepEqual(await after(0), [1, 0]); assert.deepEqual(await after(2), [0, 0]); assert.deepEqual(b.notes.failed, {});
  }
});
test("only the picture's own failures make it wait", async () => {
  await reset(); const a = withPictures("aaaaaa"), b = device(); await a.sync();
  b.cut = (m) => { if (m === "GET") throw new Error("no connection"); }; for (let i = 0; i < 4; i++) await assert.rejects(b.sync());
  b.cut = () => {}; assert.equal((await b.sync()).skipped, 0); assert.ok(b.pictures.has(ID("aaaaaa")));
  b.notes.failed[ID("aaaaaa")] = { n: 3, at: b.time }; a.drop(ID("aaaaaa"), 20); await a.sync(); await b.sync(); assert.deepEqual(b.notes.failed, {});   // a delete leaves nothing behind
});
test("Sync now tries a waiting picture straight away, and a failure keeps the wait it had", async () => {
  for (const way of ["GET", "PUT"]) {
    await reset(); const a = withPictures("aaaaaa"), b = way === "GET" ? device() : a, bad = () => { if (b === a) a.pictures.set(ID("aaaaaa"), PNG); else b.breaks = (op, w, p) => { if (p) throw new Error("that picture could not be read"); }; };
    if (way === "GET") await a.sync(); bad();
    const run = async (minutes, force) => { b.later(minutes); b.asked = []; const { skipped } = await b.sync({ force }); return [b.asked.filter((q) => q.startsWith(way)).length, skipped]; };
    const tried = [1, 1], waits = [0, 1];
    assert.deepEqual(await run(0, true), tried);                                                                                                   // a first failure by hand is still a first failure: 5 minutes
    assert.deepEqual(await run(1), waits); assert.deepEqual(await run(1, true), tried); assert.deepEqual(await run(4), waits); assert.deepEqual(await run(1), tried);
    assert.deepEqual(await run(1, true), tried); assert.deepEqual(await run(29), waits); assert.deepEqual(await run(1), tried);                     // still 30 minutes, not 5 and not the last step
    assert.deepEqual(await run(1, true), tried); assert.deepEqual(await run(2000), waits); b.restart(); assert.deepEqual(await run(0), tried);      // still once each start
    b.breaks = () => {}; if (b === a) a.pictures.set(ID("aaaaaa"), JPEG);
    assert.deepEqual(await run(1), waits); assert.deepEqual(await run(0, true), [1, 0]); assert.deepEqual(b.notes.failed, {});
  }
});
