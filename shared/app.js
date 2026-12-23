// The whole app, the same on the computer and the phone. What differs is in platform.js:
//   store (where wins are kept), ask (requests to the server), link (how sync is connected), desktop (window, folder and songs, or null on the web)
import { clean, isSong, songTitle } from "./win.js";
import { readPicture } from "./picture.js";
import { sync, emptyNotes } from "./sync.js";
import { store, ask, link, desktop } from "./platform.js";
import { VERSION } from "./version.js";
import * as rec from "./record.js";
const $ = (i) => document.getElementById(i), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const pref = { get(k, d) { try { return JSON.parse(localStorage.getItem("side-a:" + k)) ?? d; } catch { return d; } },
               set(k, v) { try { localStorage.setItem("side-a:" + k, JSON.stringify(v)); } catch { /* not kept */ } } };
const p2 = (n) => String(n).padStart(2, "0");
const dayOf = (d) => { d = new Date(d); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
const keyOf = (w) => dayOf(w.at).slice(0, 7);
const nameOf = (key, month = "long") => new Date(+key.slice(0, 4), +key.slice(5) - 1, 1).toLocaleDateString("en-GB", { month, year: "numeric" });
const thisMonth = () => dayOf(new Date()).slice(0, 7);
const newId = () => `${dayOf(new Date())}-${Math.random().toString(36).slice(2, 8).padEnd(6, "0")}`;
const byAt = (a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0);

const S = { store, wins: [], key: thisMonth(), now: null, run: 0, playing: false, busy: Promise.resolve() };
const urls = new Map();
const labelOf = (w) => w.text || (w.song ? songTitle(w.song) : "Picture");
const month = () => S.wins.filter((w) => keyOf(w) === S.key);
let sayT; function say(t, ms = 5000) { clearTimeout(sayT); $("say").textContent = t; if (ms) sayT = setTimeout(() => $("say").textContent = "", ms); }
const fail = (what) => (e) => { console.error(e); say(`${what}: ${e.message || e}`, 9000); };

// Every change made here goes through these two, so it is stamped and then synced.
async function keep(w, blob) { w.updated = Math.max(Date.now(), (w.updated || 0) + 1); delete notes.gone[w.id]; await S.store.put(w, blob); syncSoon(); }
async function drop(w) { await S.store.remove(w); notes.gone[w.id] = Math.max(Date.now(), w.updated + 1); delete notes.nopic[w.id]; await keepNotes(); syncSoon(); }

// ---------------------------------------------------------------- drawing the page
function render(upTo) {
  const wins = month(), title = nameOf(S.key), q = $("find").value.trim().toLowerCase();
  rec.draw(wins, S.key, title, upTo);
  $("month").textContent = q ? "Search" : title;
  $("blank").hidden = !!wins.length || !!q;
  const rows = q ? S.wins.filter((w) => w.text.toLowerCase().includes(q)).reverse() : wins;
  $("count").textContent = q ? `${rows.length} found` : wins.length === 1 ? "1 win on this record" : wins.length ? `${wins.length} wins on this record` : "No wins yet";
  $("tracks").replaceChildren(...rows.map((w) => {
    const li = document.createElement("li"), b = document.createElement("button"), i = document.createElement("i"), s = document.createElement("span"), t = document.createElement("time");
    i.style.background = rec.colorOf(w, rec.hue(keyOf(w))); s.textContent = labelOf(w);
    if (w.song && w.text) { const m = document.createElement("small"); m.textContent = songTitle(w.song); s.append(m); }
    t.textContent = new Date(w.at).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
    if (w.id === S.now) b.setAttribute("aria-current", "true");
    b.append(i, s, t); b.onclick = () => { if (q) { $("find").value = ""; S.key = keyOf(w); render(); } play(month().indexOf(w)); };
    li.append(b); return li;
  }));
  const months = [...new Set([thisMonth(), S.key, ...S.wins.map(keyOf)])].sort().reverse();
  $("crate").replaceChildren(...months.map((k) => {
    const b = document.createElement("button"), n = S.wins.filter((w) => keyOf(w) === k).length, s = document.createElement("small");
    b.style.background = rec.hue(k); b.textContent = nameOf(k, "short"); s.textContent = n === 1 ? "1 win" : `${n} wins`; b.append(s);
    b.setAttribute("aria-pressed", k === S.key); b.onclick = () => { stop(); $("find").value = ""; S.key = k; hideNow(); render(); };
    return b;
  }));
}
const urlOf = async (w) => { if (!urls.has(w.id)) { const b = await S.store.blob(w); if (b) urls.set(w.id, URL.createObjectURL(b)); } return urls.get(w.id); };
let textT = 0;                                          // set while the note on the card has typing that is not saved yet
function hideNow() { keepText(); S.now = null; $("now").hidden = true; }
async function showNow(w) {
  keepText();
  S.now = w.id; $("now").hidden = false; $("text").value = w.text; $("date").value = dayOf(w.at); $("date").max = dayOf(new Date());
  $("shot").hidden = !w.pic; $("img").removeAttribute("src");
  say(w.text || (w.song ? songTitle(w.song) : "A picture from " + dayOf(w.at)), 0); fillSongs(w);
  const i = month().indexOf(w); [...$("tracks").querySelectorAll("button")].forEach((b, n) => n === i ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current"));
  if (w.pic) { const u = await urlOf(w).catch(() => null); if (S.now === w.id && u) $("img").src = u; }
}

// ---------------------------------------------------------------- playing it back
function playing(on) { S.playing = on; $("playI").setAttribute("d", on ? "M6 5h4v14H6zM14 5h4v14h-4z" : "M8 5v14l11-7z"); $("play").setAttribute("aria-label", on ? "Stop" : "Play this record"); }
// The song on a win. If its file is missing or cannot be played, the generated tune plays instead.
let au = null, auUrl;
function stopSong() { if (!au) return; au.pause(); URL.revokeObjectURL(auUrl); au = null; }
async function startSong(w, id) {
  try {
    const b = desktop && await S.store.song(w.song); if (id !== S.run) return false;
    if (!b) throw new Error("the file is not in your songs");
    const a = au = new Audio(auUrl = URL.createObjectURL(b)); a.muted = !pref.get("sound", true);
    await a.play(); return id === S.run;
  } catch (e) { if (id === S.run) { stopSong(); fail(`Could not play ${songTitle(w.song)}`)(e); } return false; }
}
async function fillSongs(w) {
  $("song").hidden = !desktop; $("songNote").hidden = !!desktop || !w.song; $("songNote").textContent = w.song ? `${songTitle(w.song)} plays on your computer` : "";
  if (!desktop) return;
  const names = await S.store.songs(); if (S.now !== w.id) return;
  const opt = (v, t) => new Option(t, v), all = names.map((n) => opt("s:" + n, songTitle(n)));
  if (w.song && !names.includes(w.song)) all.unshift(opt("s:" + w.song, songTitle(w.song) + " (file missing)"));
  $("song").replaceChildren(opt("", "No song"), opt("add", "Add a song file\u2026"), ...all); $("song").value = w.song ? "s:" + w.song : "";
}
function stop() { S.run++; stopSong(); playing(false); rec.turn(false); rec.hush(); rec.crackle(false); rec.armTo(null); say("", 1); if (redraw) setTimeout(() => redraw && refresh(), 50); }
const editing = () => $("now").contains(document.activeElement) && /TEXTAREA|INPUT/.test(document.activeElement.tagName) || $("big").open;
async function play(from = 0) {
  if (S.cutting) return;
  if (!month().length) return say("No wins this month yet. Add one first, then press play.");
  const id = ++S.run; rec.wake(); rec.hush(); stopSong(); playing(true); rec.turn(true); rec.crackle(true);
  let w = month()[from];
  while (w && id === S.run) {
    const i = month().indexOf(w); if (i < 0) break;
    showNow(w);
    await rec.armTo(rec.radius(i)); if (id !== S.run) return;
    const song = desktop && w.song && await startSong(w, id); if (id !== S.run) return;
    if (song) { const a = au; while (!a.ended && !a.error) { await wait(100); if (id !== S.run) return; } stopSong(); }
    else { rec.tune(w, S.key);
    for (let t = 0; t < 62 || editing(); t++) { await wait(100); if (id !== S.run) return; } }
    w = month()[month().indexOf(w) + 1];
  }
  if (id === S.run) stop();
}
$("play").onclick = () => S.playing ? stop() : play();
$("next").onclick = () => { const n = month().length, i = month().findIndex((w) => w.id === S.now); play(n ? (i + 1) % n : 0); };
$("disc").onclick = (e) => { const i = rec.grooveAt(e.clientX, e.clientY); i >= 0 && i < month().length ? play(i) : S.playing ? stop() : $("field").focus(); };
const mute = (on) => { rec.sound(on); if (au) au.muted = !on; $("mute").textContent = on ? "Sound on" : "Sound off"; $("mute").setAttribute("aria-pressed", on); pref.set("sound", on); };
$("mute").onclick = () => mute(!pref.get("sound", true)); mute(pref.get("sound", true));

// ---------------------------------------------------------------- cutting a new win
function add(text, blob, color, at, song) { return S.busy = S.busy.then(async () => {
  const w = { id: newId(), at: at || new Date().toISOString(), text: text.trim().slice(0, 500), color: color || null, pic: !!blob, song: song || null };
  await keep(w, blob);                                  // saved first, animated after
  S.wins.push(w); S.wins.sort(byAt); $("find").value = "";
  stop(); S.key = keyOf(w); const i = month().indexOf(w), atEnd = i === month().length - 1;
  S.cutting = true;
  try {
    render(atEnd ? i : undefined); rec.wake(); rec.turn(true); rec.crackle(true);
    await rec.armTo(rec.radius(i)); showNow(w);
    if (atEnd) await rec.cutGroove(i, w, S.key); else await wait(700);
  } finally { S.cutting = false; stop(); render(); }
  say("Added to the record.");
}).catch(fail("Could not keep that")); }
$("field").value = pref.get("draft", ""); $("field").oninput = () => pref.set("draft", $("field").value);
$("cut").onsubmit = (e) => { e.preventDefault(); const t = $("field").value; if (!t.trim()) return $("field").focus(); $("field").value = ""; pref.set("draft", ""); if (!desktop) document.activeElement.blur(); add(t); };
// On a phone: Cancel, or a tap on an empty part of the page, puts the keyboard away. What was typed stays.
$("cancel").onclick = () => document.activeElement.blur();
if (!desktop) { let from = null; const typing = () => document.activeElement?.matches("textarea,input");
  addEventListener("pointerdown", (e) => { from = typing() && !e.target.closest("textarea,input,select,button,a,label,canvas,dialog") ? e : null; });
  addEventListener("pointerup", (e) => { if (from && Math.hypot(e.clientX - from.clientX, e.clientY - from.clientY) < 10) document.activeElement.blur(); from = null; }); }
$("field").onkeydown = (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); $("cut").requestSubmit(); } };
// A song goes on the win that is open; with none open it makes a new win.
async function addSong(file) {
  if (!isSong(file.name)) return say("That kind of file will not play. Use MP3, M4A, FLAC, OGG or WAV.");
  try {
    const w = cur(), name = await S.store.addSong(file);
    if (w) { await setSong(w, name); return say(`${songTitle(name)} is on this win`); }
    const typed = $("field").value; $("field").value = ""; pref.set("draft", ""); await add(typed, null, null, null, name);
  } catch (e) { fail("Could not keep that song")(e); }
}
async function setSong(w, name) { w.song = name; await keep(w); const on = S.playing && S.now === w.id; render(); if (on) play(month().indexOf(w)); else fillSongs(w); }
$("song").onchange = () => { const w = cur(), v = $("song").value; if (!w) return;
  if (v === "add") { $("song").value = w.song ? "s:" + w.song : ""; $("songFile").value = ""; $("songFile").click(); } else setSong(w, v ? v.slice(2) : null).catch(fail("Could not change the song")); };
$("songFile").onchange = () => { const f = $("songFile").files[0]; if (f) addSong(f); };
const isAudio = (f) => f.type.startsWith("audio/") || isSong(f.name);
async function addFiles(files, dated) { files = [...files]; const songs = desktop ? files.filter(isAudio) : [], rest = files.filter((f) => !isAudio(f)); for (const f of songs) await addSong(f); if (rest.length) await addPictures(rest, dated); }
// The day a screenshot was taken: from its file name ("Screenshot from 2026-12-22 15-04-10.png"), else the file's own date.
function taken(f) {
  const m = /(20\d\d)-(\d\d)-(\d\d)(?:\D{1,3}(\d\d)[-.:](\d\d))?/.exec(f.name || ""), d = m ? new Date(+m[1], m[2] - 1, +m[3], +(m[4] ?? 12), +(m[5] ?? 0)) : new Date(f.lastModified || Date.now());
  return (isNaN(d) || d > new Date() ? new Date() : d).toISOString();
}
async function addPictures(files, dated = true) {
  const pics = [...files].filter((f) => f.type.startsWith("image/")); if (!pics.length) return say(desktop ? "Only text, pictures and songs can go on a record." : "Only text and pictures can go on a record here. Songs are added on the computer.");
  const typed = pics.length === 1 ? $("field").value : ""; if (typed) { $("field").value = ""; pref.set("draft", ""); }
  for (const f of pics) try { const { blob, color } = await readPicture(f, desktop ? 2000 : 1600); await add(typed, blob, color, dated ? taken(f) : null); } catch (e) { if (typed) $("field").value = typed; fail("Could not read that picture")(e); }
}
$("pick").onclick = () => { $("pics").value = ""; $("pics").click(); }; $("pics").onchange = () => addPictures($("pics").files);
addEventListener("paste", (e) => {
  const files = [...(e.clipboardData?.files || [])];
  if (files.length) { e.preventDefault(); addFiles(files, false); }
  else if (!e.target.closest?.("input,textarea")) { const t = e.clipboardData?.getData("text/plain"); if (t?.trim()) { e.preventDefault(); $("field").value = t.trim().slice(0, 500); $("field").focus(); } }
});
addEventListener("dragover", (e) => { e.preventDefault(); document.body.classList.add("over"); });
addEventListener("dragleave", (e) => { if (!e.relatedTarget) document.body.classList.remove("over"); });
addEventListener("drop", (e) => { e.preventDefault(); document.body.classList.remove("over"); const d = e.dataTransfer, t = d.getData("text/plain"); d.files.length ? addFiles(d.files) : t.trim() && add(t); });

// ---------------------------------------------------------------- changing one
const cur = () => S.wins.find((w) => w.id === S.now);
const keepText = () => { if (!textT) return; clearTimeout(textT); textT = 0; const w = cur(); if (w && w.text !== $("text").value) { w.text = $("text").value; keep(w).catch(fail("Could not save the note")); } };
$("text").oninput = () => { clearTimeout(textT); textT = setTimeout(keepText, 400); }; $("text").onchange = () => { keepText(); render(); };
$("date").onchange = async () => {
  const w = cur(), v = $("date").value; if (!w || !v || v > dayOf(new Date())) return;
  const [y, m, d] = v.split("-").map(Number), n = new Date(w.at); n.setFullYear(y, m - 1, d); w.at = n.toISOString();
  await keep(w).catch(fail("Could not change the day")); stop(); S.wins.sort(byAt); S.key = keyOf(w); render(); showNow(w);
};
let gone, toastT;
$("del").onclick = async () => {
  const w = cur(); if (!w) return;
  try { const blob = await S.store.blob(w); await drop(w); gone = { w, blob }; } catch (e) { return fail("Could not delete that")(e); }
  stop(); S.wins = S.wins.filter((x) => x !== w); hideNow(); render();
  $("toastT").textContent = "Win deleted"; $("toast").hidden = false; clearTimeout(toastT); toastT = setTimeout(() => $("toast").hidden = true, 8000);
};
$("undo").onclick = async () => { $("toast").hidden = true; if (!gone) return; const { w, blob } = gone; gone = null;
  try { await keep(w, blob); S.wins.push(w); S.wins.sort(byAt); S.key = keyOf(w); render(); showNow(w); } catch (e) { fail("Could not bring it back")(e); } };
$("shot").onclick = () => { $("bigI").src = $("img").src; $("big").showModal(); }; $("bigX").onclick = () => $("big").close();
$("find").oninput = () => { if (S.playing) stop(); render(); };

async function loadAll() { S.wins = (await S.store.list()).sort(byAt); render(); }

// ---------------------------------------------------------------- back up and restore
$("save").onclick = async () => { try { const to = await desktop.backup(); if (to) say("Backed up to " + to, 9000); } catch (e) { fail("Could not back up")(e); } };
$("load").onclick = async () => { try { const had = new Set(S.wins.map((w) => w.id)), r = await desktop.restore(); if (r === "file") { $("json").value = ""; $("json").click(); } else if (r != null) { stop(); hideNow(); await loadAll(); for (const w of S.wins) if (!had.has(w.id)) await keep(w); say(r ? `Restored ${r} wins` : "Those wins are already here"); } } catch (e) { fail("Could not restore")(e); } };
$("json").onchange = async () => { try {
  const d = JSON.parse(await $("json").files[0].text()); if (!["side-a", "fitore"].includes(d?.app) || !Array.isArray(d.wins)) throw new Error("that is not a Side A backup");
  let n = 0;
  for (const raw of d.wins) { const w = clean(raw); if (!w || S.wins.some((x) => x.id === w.id)) continue;
    let blob = null; if (typeof raw.image === "string" && raw.image.startsWith("data:image/")) { const bin = atob(raw.image.split(",")[1]); blob = new Blob([Uint8Array.from(bin, (c) => c.charCodeAt(0))], { type: "image/webp" }); }
    w.pic = !!blob; await keep(w, blob); n++; }
  await loadAll(); say(n ? `Restored ${n} wins` : "Those wins are already here");
} catch (e) { fail("Could not restore")(e); } };

// ---------------------------------------------------------------- keeping the phone and the computer the same
const started = Date.now();
let notes = emptyNotes(), syncT, syncing = false, again = false, linked = false, redraw = false, byHand = false;
const keepNotes = () => S.store.saveNotes(notes);
const status = (t) => { $("sync").textContent = t; };
function syncSoon(ms = 1200) { if (!linked) return; clearTimeout(syncT); syncT = setTimeout(runSync, ms); }
// Changes from the other device are on disk at once; the page is redrawn when nothing is playing or being cut.
function refresh() { if (S.cutting || S.playing) { redraw = true; return; } redraw = false; S.wins.sort(byAt); render(); const w = cur(); if (!w) hideNow(); else if (!editing()) showNow(w).then(() => say("", 1)); }
async function runSync(pressed) {
  if (!linked) return; if (pressed) byHand = true; if (syncing) { again = true; return; }   // pressed during a run: the next one is the one by hand
  const force = byHand; byHand = false; syncing = true; status("Syncing\u2026"); clearTimeout(syncT); let next = 120000;
  try {
    const { touched, skipped } = await sync({ wins: () => S.wins, notes, store: S.store, ask, keepNotes, started, force,
      changed: { add: (w) => { S.wins.push(w); S.wins.sort(byAt); }, remove: (w) => { S.wins = S.wins.filter((x) => x !== w); urls.delete(w.id); } } });
    if (touched) refresh();
    const t = new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }); badKey = false; status(skipped ? `${skipped} not synced` : "Synced " + t);
    lastSync = `Last synced at ${t}.` + (skipped ? ` ${skipped === 1 ? "1 win" : skipped + " wins"} did not fully sync. It tries again by itself.` : "");
  } catch (e) { console.warn(e); badKey = e.code === 401; status(badKey ? "Sync: wrong key" : e.code ? "Sync problem" : "Offline"); lastSync = e.code ? "Could not sync: " + e.message : "No connection right now. It tries again by itself."; next = e.code === 401 ? 0 : 30000; await keepNotes().catch(() => {}); }
  syncing = false; $("syncLast").textContent = lastSync; if (again) { again = false; syncSoon(300); } else if (next) syncT = setTimeout(runSync, next);
}
// Connected: how it is going. Not connected, or the key stopped working: the form.
let lastSync = "", badKey = false;
function showSync(form) { $("syncOn").hidden = form; $("syncForm").hidden = !form; }
async function openForm() { $("syncAddress").value = (await link.get()).address || ""; $("syncKey").value = ""; $("syncState").textContent = badKey ? "The key on this device no longer works. Enter the new one." : ""; showSync(true); if (!$("syncD").open) $("syncD").showModal(); }
$("sync").onclick = () => { if (!linked || badKey) return openForm().catch(fail("Could not open sync")); $("syncLast").textContent = lastSync; showSync(false); $("syncD").showModal(); };
for (const b of ["syncX", "syncDone"]) $(b).onclick = () => $("syncD").close();
$("syncNow").onclick = () => { $("syncLast").textContent = "Syncing\u2026"; runSync(true); };
$("syncChange").onclick = () => openForm().catch(fail("Could not open sync"));
// The new key is tried first and only saved if it works, so a typing mistake never breaks a working connection.
$("syncForm").onsubmit = async (e) => { e.preventDefault(); $("syncState").textContent = "Connecting\u2026";
  try { await link.set($("syncAddress").value.trim(), $("syncKey").value.trim()); }
  catch (e) { $("syncState").textContent = e.code === 401 ? "That key is not right." : "Could not connect: " + e.message; return; }
  $("syncKey").value = ""; notes = { ...emptyNotes(), gone: notes.gone, nopic: notes.nopic }; linked = true; badKey = false; showSync(false); $("syncLast").textContent = "Syncing\u2026"; await runSync(); };
$("syncOff").onclick = async () => { await link.clear(); linked = false; clearTimeout(syncT); status("Sync"); $("syncD").close(); say("Sync is off. Your wins stay on this device."); };
for (const ev of ["focus", "online"]) addEventListener(ev, () => syncSoon(200));
document.addEventListener("visibilitychange", () => { if (!document.hidden) syncSoon(200); });

// ---------------------------------------------------------------- about
$("about").onclick = () => { $("aboutV").textContent = VERSION; $("updateState").textContent = "";
  $("aboutPrivacy").textContent = (desktop ? "Your wins are plain files in Documents/Side A on this computer." : "Your wins are kept in this browser on your phone.") + (linked ? " Text and pictures also sync through your own site." : " Nothing is sent anywhere unless you turn on Sync.");
  $("aboutD").showModal(); };
$("aboutX").onclick = () => $("aboutD").close();
$("update").onclick = async () => { $("updateState").textContent = "Checking\u2026"; $("updateState").textContent = await desktop.checkUpdate().catch((e) => "Could not check: " + e.message); };

// ---------------------------------------------------------------- the desktop
document.body.classList.add(desktop ? "desktop" : "web");
$("folder").onclick = () => desktop.openFolder().catch(fail("Could not open the folder"));
async function float(on) {
  keepText(); pref.set("float", on); document.body.classList.toggle("mini", on);
  $("float").textContent = on ? "Full size" : "Float on top"; $("field").placeholder = on ? "What went well?" : "Write it, or drop a screenshot or song anywhere";
  await desktop.float(on);
}
$("float").onclick = () => float(!pref.get("float", false)).catch(fail("Could not change the window"));
async function shortcut(on) {
  const ok = await desktop.shortcut(on); pref.set("keys", on && ok); $("keys").textContent = on && ok ? "Turn off Alt+Shift+W" : "Turn on Alt+Shift+W";
  if (!ok) { const t = "Your desktop refused the shortcut. Bind  side-a --write  in Settings, Keyboard."; if ($("aboutD").open) $("updateState").textContent = t; else say(t, 12000); }
}
$("keys").onclick = () => shortcut(!pref.get("keys", false)).catch(fail("Could not set the shortcut"));
desktop?.onWrite(() => $("field").focus());
// A new month starts a new record, also when the app was left open overnight.
let today = thisMonth();
function rollOver() { const m = thisMonth(); if (m === today || S.cutting) return; const old = today; today = m; if (S.key === old && !S.playing) { S.key = m; hideNow(); } render(); }
setInterval(rollOver, 30000); addEventListener("focus", rollOver);

rec.armTo(null, 1);
if (!desktop) $("field").placeholder = "Write it, or add a picture";
notes = { ...emptyNotes(), ...await S.store.loadNotes().catch(() => null) };
await loadAll().catch(fail("Could not read your wins"));
document.fonts?.ready.then(() => { if (!S.cutting) render(); });
if (desktop && pref.get("float", false)) await float(true).catch(console.error);
if (desktop && pref.get("keys", false)) await shortcut(true).catch(console.error);
linked = await link.on().catch(() => false);
if (linked) runSync();
