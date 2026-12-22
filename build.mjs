// node build.mjs web      -> dist/       (what Vercel serves)
// node build.mjs desktop  -> desktop/app (what goes in the .deb)
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
const web = process.argv[2] === "web", ui = web ? "dist" : "desktop/app/ui";
rmSync(web ? "dist" : "desktop/app", { recursive: true, force: true }); mkdirSync(ui, { recursive: true });
cpSync("shared", ui, { recursive: true }); cpSync(`${web ? "web" : "desktop"}/platform.js`, `${ui}/platform.js`);
const version = JSON.parse(readFileSync("package.json")).version;
writeFileSync(`${ui}/version.js`, `export const VERSION = "${version}";\n`);
const csp = `default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src blob:${web ? " 'self'" : ""}; media-src blob:; form-action 'none'; base-uri 'none'${web ? "; connect-src 'self'; manifest-src 'self'; worker-src 'self'" : ""}`;
const head = `<meta http-equiv="Content-Security-Policy" content="${csp}">` + (web ? `
<meta name="theme-color" content="#f4b41a" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#6b1e1a" media="(prefers-color-scheme: dark)">
<meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Side A"><meta name="robots" content="noindex">
<link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="icon-180.png"><link rel="icon" href="icon-192.png">` : "");
writeFileSync(`${ui}/index.html`, readFileSync("shared/index.html", "utf8").replace("<!--HEAD-->", head));
if (web) {
  for (const f of readdirSync("web")) if (!["platform.js", "sw.js"].includes(f)) cpSync(`web/${f}`, `dist/${f}`);
  const files = readdirSync("dist", { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && f.name !== "LICENSE").map((f) => `${f.parentPath}/${f.name}`.slice(5)).sort();
  const build = createHash("sha256").update(files.map((f) => f + createHash("sha256").update(readFileSync("dist/" + f)).digest("hex")).join()).digest("hex").slice(0, 12);
  writeFileSync("dist/sw.js", readFileSync("web/sw.js", "utf8").replace("__VERSION__", build).replace("__FILES__", JSON.stringify(["/", ...files.filter((f) => f !== "index.html").map((f) => "/" + f)])));
} else {
  for (const f of ["main.js", "preload.js", "icon.png"]) cpSync(`desktop/${f}`, `desktop/app/${f}`);
  writeFileSync("desktop/app/package.json", JSON.stringify({ name: "side-a", productName: "Side A", version, main: "main.js", desktopName: "side-a.desktop" }));
}
