// A win: {id, at (ISO), text, color, pic (true if it has a picture), song (a file name on the computer, or null), updated (ms, when it last changed)}
export const AUDIO = { mp3: "audio/mpeg", m4a: "audio/mp4", aac: "audio/aac", ogg: "audio/ogg", oga: "audio/ogg", opus: "audio/ogg", flac: "audio/flac", wav: "audio/wav", webm: "audio/webm" };
export const extOf = (n) => /\.([a-z0-9]+)$/i.exec(n)?.[1].toLowerCase();
export const isSong = (name) => typeof name === "string" && name.length <= 160 && !/[\/\\\0]/.test(name) && name[0] !== "." && !!AUDIO[extOf(name)];
export const songTitle = (name) => name.replace(/\.[^.]+$/, "");
export const okId = (id) => typeof id === "string" && /^[a-z0-9-]{6,60}$/.test(id);
export function clean(w) {
  if (!w || !okId(w.id) || typeof w.at !== "string" || isNaN(new Date(w.at))) return null;
  return { id: w.id, at: new Date(w.at).toISOString(), text: String(w.text || "").slice(0, 500), color: /^#[0-9a-f]{6}$/i.test(w.color) ? w.color : null,
           pic: !!w.pic, song: isSong(w.song) ? w.song : null, updated: Number.isSafeInteger(w.updated) && w.updated > 0 ? w.updated : 1 };
}
