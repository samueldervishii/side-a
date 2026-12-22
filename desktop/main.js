// Side A: the window, and the only code that touches the disk. Everything lives in <Documents>/Side A.
const { app, BrowserWindow, Menu, ipcMain, protocol, net, dialog, shell, globalShortcut, screen, safeStorage, session } = require("electron");
const path = require("path"), fs = require("fs/promises"), { existsSync } = require("fs"), { pathToFileURL } = require("url");
// The only places a link in the app may open, in the person's own browser.
const REPO = "samueldervishii/side-a", LINKS = [`https://github.com/${REPO}`, "https://samuelcodes.vercel.app"];
const UI = path.join(__dirname, "ui"), AUDIO = /\.(mp3|m4a|aac|ogg|oga|opus|flac|wav|webm)$/i, ID = /^[a-z0-9-]{6,60}$/;
let win, ROOT, SONGS;

if (!app.requestSingleInstanceLock()) app.quit();
protocol.registerSchemesAsPrivileged([{ scheme: "sidea", privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

const goodSong = (n) => typeof n === "string" && n.length <= 160 && path.basename(n) === n && !n.includes("\0") && n[0] !== "." && AUDIO.test(n);
const checkId = (id) => { if (!ID.test(id)) throw new Error("that is not a win"); return id; };
const file = (id, ext) => path.join(ROOT, checkId(id) + ext);
async function save(to, data, mode) { const tmp = to + ".tmp"; if (mode) await fs.rm(tmp, { force: true }); await fs.writeFile(tmp, data, { mode }); await fs.rename(tmp, to); }   // never leaves half a file
const own = (n) => path.join(app.getPath("userData"), n);
const readJson = (n) => fs.readFile(own(n), "utf8").then(JSON.parse).catch(() => null);
const stamp = () => { const d = new Date(), p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}.${p(d.getMinutes())}.${p(d.getSeconds())}`; };

async function setUpFolder() {
  const home = path.join(app.getPath("home"), "Documents"), xdg = app.getPath("documents"), docs = xdg === app.getPath("home") ? home : xdg;
  ROOT = path.join(existsSync(path.join(home, "Side A")) ? home : docs, "Side A");   // where the earlier version kept them
  SONGS = path.join(ROOT, "Songs");
  await fs.mkdir(SONGS, { recursive: true });
}

async function request(address, key, method, where, body) {
  const bytes = body instanceof Uint8Array;
  const r = await net.fetch(address + where, { method, headers: { authorization: "Bearer " + key, ...(body ? { "content-type": bytes ? "application/octet-stream" : "application/json" } : {}) }, body: body ? (bytes ? body : JSON.stringify(body)) : undefined, signal: AbortSignal.timeout(30000), redirect: "error" });
  if (r.ok) return { ok: true, ...((r.headers.get("content-type") || "").startsWith("image/") ? { bytes: new Uint8Array(await r.arrayBuffer()), type: r.headers.get("content-type") } : { json: await r.json() }) };
  return { ok: false, code: r.status, message: (await r.json().catch(() => null))?.error || `the server answered ${r.status}` };
}

const api = {
  async list() {
    const names = (await fs.readdir(ROOT)).filter((n) => n.endsWith(".json") && ID.test(n.slice(0, -5)));
    const all = await Promise.all(names.map(async (n) => { try { const w = JSON.parse(await fs.readFile(path.join(ROOT, n), "utf8")); return w.id === n.slice(0, -5) ? w : null; } catch { return null; } }));
    return all.filter(Boolean);
  },
  async put(w, picture) {
    if (picture) await save(file(w.id, ".webp"), picture);
    const { id, at, text, color, pic, song, updated } = w;
    await save(file(id, ".json"), JSON.stringify({ id, at, text, color, pic, song, updated }, null, 1));
  },
  picture: (id) => fs.readFile(file(id, ".webp")).catch((e) => { if (e.code === "ENOENT") return null; throw e; }),
  async remove(id) { await shell.trashItem(file(id, ".json")); if (existsSync(file(id, ".webp"))) await shell.trashItem(file(id, ".webp")); },
  // Sync: the key is kept encrypted by the system keyring and never reaches the page.
  loadNotes: () => readJson("sync-notes.json"),
  saveNotes: (n) => save(own("sync-notes.json"), JSON.stringify(n)),
  async linkGet() { const l = await readJson("sync.json"); return { address: l?.address || "", on: !!l?.key }; },
  async linkSet(address, key) {
    const u = new URL(address); if (u.protocol !== "https:" && u.hostname !== "127.0.0.1") throw new Error("the address must start with https://");
    if (!key) throw new Error("the key is empty");
    const r = await request(u.origin, key, "POST", "/api/sync", { changes: [] }); if (!r.ok) return r;   // tried before it is saved
    const safe = safeStorage.isEncryptionAvailable();
    await save(own("sync.json"), JSON.stringify({ address: u.origin, key: safe ? safeStorage.encryptString(key).toString("base64") : key, safe }), 0o600); return { ok: true };
  },
  linkClear: () => fs.rm(own("sync.json"), { force: true }),
  async ask(method, where, body) {
    const l = await readJson("sync.json"); if (!l?.key) throw new Error("sync is off");
    if (!/^\/api\/(sync|picture\?id=[a-z0-9-]{6,60})$/.test(where)) throw new Error("not allowed");
    const key = l.safe ? safeStorage.decryptString(Buffer.from(l.key, "base64")) : l.key;
    return request(l.address, key, method, where, body);
  },
  songs: async () => (await fs.readdir(SONGS, { withFileTypes: true })).filter((f) => f.isFile() && goodSong(f.name)).map((f) => f.name).sort((a, b) => a.localeCompare(b)),
  song: async (n) => goodSong(n) && existsSync(path.join(SONGS, n)) ? fs.readFile(path.join(SONGS, n)) : null,
  // Copies a song in. The same file again is reused, a different one with the same name gets a number.
  async addSong({ from, name, bytes }) {
    if (!AUDIO.test(name)) throw new Error("that kind of file will not play");
    const ext = path.extname(name), base = path.basename(name, ext).replace(/^\.+/, "").slice(0, 140) || "Song", size = from ? (await fs.stat(from)).size : bytes.length;
    if (from && path.dirname(from) === SONGS && goodSong(path.basename(from))) return path.basename(from);
    for (let i = 1; ; i++) {
      const n = `${base}${i > 1 ? " " + i : ""}${ext}`, to = path.join(SONGS, n);
      if (existsSync(to)) { if ((await fs.stat(to)).size === size) return n; continue; }
      from ? await fs.copyFile(from, to) : await save(to, bytes);
      return n;
    }
  },
  async openFolder() { const e = await shell.openPath(ROOT); if (e) throw new Error(e); },
  // A backup is a plain copy of the whole folder: wins, pictures and songs.
  async backup() {
    const r = await dialog.showOpenDialog(win, { title: "Where should the backup go?", buttonLabel: "Back up here", properties: ["openDirectory", "createDirectory"] });
    if (r.canceled) return null;
    if ((r.filePaths[0] + path.sep).startsWith(ROOT + path.sep)) throw new Error("choose a place outside the Side A folder");
    const to = path.join(r.filePaths[0], `Side A backup ${stamp()}`);
    await fs.cp(ROOT, to, { recursive: true }); return to;
  },
  async restore() {
    const { response } = await dialog.showMessageBox(win, { message: "Restore from what?", detail: "Wins you already have are left as they are.", buttons: ["Backup folder", "Backup file (.json)", "Cancel"], cancelId: 2, noLink: true });
    if (response === 2) return null; if (response === 1) return "file";
    const r = await dialog.showOpenDialog(win, { title: "Choose a Side A backup folder", properties: ["openDirectory"] });
    if (r.canceled) return null;
    return restoreFrom(r.filePaths[0]);
  },
  float(on) {
    win.setAlwaysOnTop(on);
    if (win.isMaximized()) win.unmaximize();
    const a = screen.getDisplayMatching(win.getBounds()).workArea, [w, h] = on ? [340, 470] : [Math.min(1080, a.width), Math.min(760, a.height)];
    win.setBounds(on ? { x: a.x + a.width - w - 24, y: a.y + a.height - h - 24, width: w, height: h }
      : { x: a.x + Math.round((a.width - w) / 2), y: a.y + Math.round((a.height - h) / 2), width: w, height: h });
  },
  // Asked only when the person presses the button. Nothing is downloaded or installed.
  async checkUpdate() {
    const r = await net.fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { accept: "application/vnd.github+json" }, signal: AbortSignal.timeout(15000), credentials: "omit" });
    if (r.status === 404) return "No versions are published yet.";
    if (!r.ok) throw new Error(`GitHub answered ${r.status}`);
    const latest = /^v?(\d+)\.(\d+)\.(\d+)$/.exec((await r.json()).tag_name)?.slice(1).map(Number), mine = app.getVersion().split(".").map(Number);
    if (!latest) throw new Error("the answer was not a version");
    const newer = latest.map((n, i) => n - mine[i]).find((d) => d) > 0;
    if (!newer) return "You have the latest version.";
    await shell.openExternal(`https://github.com/${REPO}/releases/latest`);
    return `Version ${latest.join(".")} is out. Its page is open in your browser.`;
  },
  shortcut(on) { globalShortcut.unregisterAll(); return on ? globalShortcut.register("Alt+Shift+W", write) : true; },
};
async function restoreFrom(dir) {
  const copy = async (from, to, keep) => { let n = 0; for (const f of await fs.readdir(from, { withFileTypes: true }).catch(() => [])) if (f.isFile() && keep(f.name) && !existsSync(path.join(to, f.name))) { await fs.copyFile(path.join(from, f.name), path.join(to, f.name)); n++; } return n; };
  await copy(dir, ROOT, (n) => n.endsWith(".webp") && ID.test(n.slice(0, -5)));
  await copy(path.join(dir, "Songs"), SONGS, goodSong);
  return copy(dir, ROOT, (n) => n.endsWith(".json") && ID.test(n.slice(0, -5)));
}
for (const [name, fn] of Object.entries(api)) ipcMain.handle(name, (e, ...a) => { if (!e.senderFrame?.url.startsWith("sidea://ui/")) throw new Error("not allowed"); return fn(...a); });

function front() { if (!win) return open(); if (win.isMinimized()) win.restore(); win.show(); win.focus(); }
function write() { front(); if (win.webContents.isLoading()) win.webContents.once("did-finish-load", () => win.webContents.send("write")); else win.webContents.send("write"); }
app.on("second-instance", (e, argv) => argv.includes("--write") ? write() : front());

function open() {
  win = new BrowserWindow({ width: 1080, height: 760, minWidth: 280, minHeight: 340, title: "Side A", backgroundColor: "#f4b41a", icon: path.join(__dirname, "icon.png"), show: false,
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, autoplayPolicy: "no-user-gesture-required" } });
  win.setMenuBarVisibility(false);
  win.once("ready-to-show", () => win.show());
  win.on("closed", () => { win = null; });
  win.webContents.setWindowOpenHandler(({ url }) => { if (LINKS.some((l) => url === l || url.startsWith(l + "/"))) shell.openExternal(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.loadURL("sidea://ui/index.html");
}
app.whenReady().then(async () => {
  Menu.setApplicationMenu(Menu.buildFromTemplate([{ label: "Side A", submenu: [{ role: "quit" }] }, { role: "editMenu" }, { label: "View", submenu: [{ role: "resetZoom" }, { role: "zoomIn" }, { role: "zoomOut" }, { role: "togglefullscreen" }, { role: "toggleDevTools" }] }]));
  // No camera, microphone, location or notifications: the app needs none of them.
  session.defaultSession.setPermissionRequestHandler((w, p, done) => done(false)); session.defaultSession.setPermissionCheckHandler(() => false);
  protocol.handle("sidea", (req) => { const f = path.normalize(path.join(UI, decodeURIComponent(new URL(req.url).pathname)));
    return f.startsWith(UI + path.sep) ? net.fetch(pathToFileURL(f).toString()) : new Response("", { status: 404 }); });
  try { await setUpFolder(); } catch (e) { dialog.showErrorBox("Side A cannot open its folder", `${ROOT}\n${e.message}`); return app.quit(); }
  process.argv.includes("--write") ? (open(), write()) : open();
});
app.on("window-all-closed", () => app.quit());
