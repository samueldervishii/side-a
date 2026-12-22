// The record, the arm and the sound.
const $ = (i) => document.getElementById(i), TAU = Math.PI * 2;
export const HUES = ["#4f8fd9", "#e2557f", "#59a85b", "#f08fb5", "#8cc152", "#ff9a3c", "#22a9b8", "#f2683c", "#a66bd4", "#d9772b", "#c14a4a", "#e8402a"];
export const hue = (ym) => HUES[+ym.slice(5) - 1];
export function seeded(str) { let h = 2166136261; for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; }
const OUT = 0.94, IN = 0.4, still = matchMedia("(prefers-reduced-motion:reduce)");
const cv = $("disc"), g = cv.getContext("2d"), R = 500;
let slots = 24, angle = 0, spin = false, raf = 0, last = 0, onTurn = null;

const width = () => (OUT - IN) / slots;
export const radius = (i) => OUT - (i + 0.5) * width();
export function grooveAt(x, y) {                        // which groove is under this point of the page?
  const b = $("well").getBoundingClientRect(), r = Math.hypot(x - b.x - b.width / 2, y - b.y - b.height / 2) / (cv.offsetWidth / 2);
  return r > OUT || r < IN ? -1 : Math.floor((OUT - r) / width());
}
function shade(hex, k) { return "#" + [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16);
  return Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)).toString(16).padStart(2, "0"); }).join(""); }
export function colorOf(w, ym) { return w.color || shade(ym, (seeded(w.id)() - 0.5) * 0.6); }

// One win is one groove: a coloured band with lines that wobble in a pattern of its own.
function groove(i, w, ym, a0, a1) {
  const w1 = width() * R, mid = radius(i) * R, rnd = seeded(w.id + w.text), color = colorOf(w, ym);
  const waves = [0, 1, 2].map(() => [3 + Math.floor(rnd() * 26), rnd() * TAU, 0.3 + rnd() * 0.7]);
  const lo = Math.min(a0, a1), hi = Math.max(a0, a1);
  g.lineCap = "butt"; g.strokeStyle = color; g.lineWidth = w1 * 0.8;
  g.beginPath(); g.arc(0, 0, mid, lo, hi); g.stroke();
  const lines = w1 > 14 ? 4 : 3;
  for (let l = 0; l < lines; l++) {
    const base = mid + ((l + 0.5) / lines - 0.5) * w1 * 0.72;
    g.strokeStyle = l % 2 ? "#ffffff66" : "#00000075"; g.lineWidth = Math.max(1, w1 * 0.06); g.beginPath();
    for (let a = lo; ; a = Math.min(hi, a + 0.012)) {
      const wob = waves.reduce((s, [f, p, k]) => s + Math.sin(a * f + p) * k, 0) * w1 * 0.035;
      g.lineTo(Math.cos(a) * (base + wob), Math.sin(a) * (base + wob));
      if (a >= hi) break;
    }
    g.stroke();
  }
}
export function draw(wins, key, title, upTo = wins.length) {
  const ym = hue(key); slots = Math.max(24, wins.length);
  g.setTransform(1, 0, 0, 1, R, R); g.clearRect(-R, -R, 1000, 1000);
  g.fillStyle = "#191613"; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill();
  g.strokeStyle = "#ffffff12"; g.lineWidth = 1;
  for (let r = IN * R; r <= OUT * R; r += 7) { g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); }
  for (let i = 0; i < upTo; i++) groove(i, wins[i], ym, 0, TAU);
  g.fillStyle = ym; g.beginPath(); g.arc(0, 0, 0.34 * R, 0, TAU); g.fill();
  g.strokeStyle = "#1d1a1655"; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 0.315 * R, 0, TAU); g.stroke();
  g.fillStyle = "#1d1a16"; g.textAlign = "center";
  const [m, y] = title.split(" "); g.font = "800 38px Unbounded, Figtree, sans-serif"; g.fillText(m, 0, -58, 270);
  g.font = "600 28px Figtree, sans-serif"; g.fillText(y, 0, 74); g.fillText("Side A", 0, 110);
  g.fillStyle = "#f3efe6"; g.beginPath(); g.arc(0, 0, 13, 0, TAU); g.fill();
}

// ---- turning
function frame(t) {
  const dt = Math.min(50, t - last); last = t;
  if (!still.matches) { angle += dt * 0.0035; cv.style.transform = `rotate(${angle}rad)`; }
  onTurn?.(dt);
  raf = spin ? requestAnimationFrame(frame) : 0;
}
export function turn(on) { spin = on; if (on && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }

// ---- the arm: pivot (88,16), 48 long; the record's centre is (42,50), radius 38, on a 100 x 100 plinth
let arm = 90, armRun = 0;
const DX = -46, DY = 34, D = Math.hypot(DX, DY), L = 48;
const armFor = (r) => r == null ? 90 : (Math.atan2(DY, DX) - Math.acos((D * D + L * L - (r * 38) ** 2) / (2 * D * L))) * 180 / Math.PI;
export function armTo(r, ms = 700) {
  const from = arm, to = armFor(r), id = ++armRun, t0 = performance.now();
  if (still.matches) ms = 1;
  return new Promise((ok) => { const step = (t) => {
    if (id !== armRun) return ok(false);
    const k = Math.min(1, Math.max(0, t - t0) / ms), e = k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2;
    arm = from + (to - from) * e; $("armG").setAttribute("transform", `rotate(${arm - 90} 88 16)`);
    k < 1 ? requestAnimationFrame(step) : ok(true);
  }; requestAnimationFrame(step); });
}
// The needle stays still and the record turns under it, so the groove appears where the needle is.
export function cutGroove(i, w, key) {
  const ym = hue(key);
  if (still.matches) { groove(i, w, ym, 0, TAU); return Promise.resolve(); }
  const th = armFor(radius(i)) * Math.PI / 180, needle = Math.atan2(16 + L * Math.sin(th) - 50, 88 + L * Math.cos(th) - 42);
  const start = needle - angle; let done = start;
  turn(true);
  return new Promise((ok) => { onTurn = () => {
    const now = Math.max(start - TAU, needle - angle);
    groove(i, w, ym, now, done + 0.006); done = now;
    if (now <= start - TAU) { onTurn = null; ok(); }
  }; });
}

// ---- sound: crackle, and a short tune made from the words of each win
let ac, out, noise, quiet = false;
export function sound(on) { quiet = !on; if (out) out.gain.value = on ? 0.5 : 0; }
export function wake() {
  try {
    if (!ac) {
      ac = new AudioContext(); out = ac.createGain(); out.gain.value = quiet ? 0 : 0.5; out.connect(ac.destination);
      const n = ac.sampleRate * 3, buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() - 0.5) * 0.012 + (Math.random() < 0.00012 ? (Math.random() - 0.5) * 0.7 : 0);
      noise = buf;
    }
    ac.resume();
  } catch { ac = null; }
}
let hiss;
export function crackle(on) {
  if (!ac) return;
  try { hiss?.stop(); } catch { /* already stopped */ } hiss = null;
  if (on) { hiss = ac.createBufferSource(); hiss.buffer = noise; hiss.loop = true; const v = ac.createGain(); v.gain.value = 0.35; hiss.connect(v).connect(out); hiss.start(); }
}
let bus;
export function hush() { if (bus) { bus.gain.setTargetAtTime(0, ac.currentTime, 0.05); bus = null; } }
export function tune(w, key) {
  if (!ac) return;
  hush(); const my = bus = ac.createGain(); my.connect(out);
  const rnd = seeded(w.text + w.id), scale = [0, 2, 4, 7, 9, 12, 14, 16], root = 196 * 2 ** ((+key.slice(5) - 1) / 12), t0 = ac.currentTime + 0.1;
  const note = (semi, t, len, vol, type) => {
    const o = ac.createOscillator(), v = ac.createGain(); o.type = type; o.frequency.value = root * 2 ** (semi / 12);
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(vol, t + 0.02); v.gain.exponentialRampToValueAtTime(0.001, t + len);
    o.connect(v).connect(my); o.start(t); o.stop(t + len + 0.05);
  };
  let p = Math.floor(rnd() * 5);
  for (let i = 0; i < 16; i++) {
    if (i % 4 === 0) note(scale[[0, 3, 4, 0][i / 4]] - 12, t0 + i * 0.34, 1.5, 0.25, "sine");
    p = Math.max(0, Math.min(7, p + Math.floor(rnd() * 5) - 2));
    if (i % 4 === 0 || rnd() < 0.68) note(i === 15 ? 12 : scale[p], t0 + i * 0.34, 0.9, 0.22, "triangle");
  }
}
