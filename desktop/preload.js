const { contextBridge, ipcRenderer, webUtils } = require("electron");
const call = (name) => (...a) => ipcRenderer.invoke(name, ...a).catch((e) => { throw new Error(e.message.replace(/^Error invoking remote method '\w+': (\w*Error: )?/, "")); });
contextBridge.exposeInMainWorld("side", {
  ...Object.fromEntries(["list", "put", "picture", "remove", "songs", "song", "openFolder", "backup", "restore", "float", "shortcut", "loadNotes", "saveNotes", "checkUpdate", "linkGet", "linkSet", "linkClear", "ask"].map((n) => [n, call(n)])),
  async addSong(file) { const from = webUtils.getPathForFile(file); return call("addSong")(from ? { from, name: file.name } : { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) }); },
  onWrite(fn) { ipcRenderer.on("write", () => fn()); },
});
