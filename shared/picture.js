// Redraws a picture at most `max` px long. WebP where the browser can write it (not Safari), otherwise JPEG.
async function redraw(bmp, max, q) {
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
  const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
  const to = (type) => new Promise((r) => c.toBlob(r, type, q));
  let b = await to("image/webp"); if (b?.type !== "image/webp") b = await to("image/jpeg");
  if (!b) throw new Error("that picture could not be read"); return b;
}
// A new picture, plus its liveliest colour for the groove.
export async function readPicture(file, max = 2000) {
  const bmp = await createImageBitmap(file), blob = await redraw(bmp, max, 0.88);
  const s = document.createElement("canvas"); s.width = s.height = 24;
  const g = s.getContext("2d", { willReadFrequently: true }); g.drawImage(bmp, 0, 0, 24, 24); bmp.close();
  const d = g.getImageData(0, 0, 24, 24).data; let r = 0, gr = 0, b = 0, sum = 0;
  for (let i = 0; i < d.length; i += 4) {               // colourful pixels count far more than grey ones
    const sat = Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]), w = 1 + sat * sat / 60;
    r += d[i] * w; gr += d[i + 1] * w; b += d[i + 2] * w; sum += w;
  }
  const lift = (v) => Math.round(Math.max(45, v / sum)).toString(16).padStart(2, "0");
  return { blob, color: "#" + lift(r) + lift(gr) + lift(b) };
}
export async function shrink(blob) { if (blob.size < 350_000) return blob; const bmp = await createImageBitmap(blob); try { return await redraw(bmp, 1600, 0.8); } finally { bmp.close(); } }
