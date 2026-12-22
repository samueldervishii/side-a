// Serves dist/ and the API on this computer. MONGODB_URI and SIDE_A_KEY as on Vercel. node test/server.mjs [port]
import http from "node:http"; import { readFile } from "node:fs/promises"; import path from "node:path";
const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" }, port = +process.argv[2] || 3000;
http.createServer(async (q, s) => {
  const u = new URL(q.url, "http://127.0.0.1:" + port);
  try {
    if (/^\/api\/(sync|picture)$/.test(u.pathname)) {
      const mod = await import(`..${u.pathname}.js`), chunks = []; for await (const c of q) chunks.push(c);
      if (!mod[q.method]) { s.writeHead(405); return s.end(); }
      const r = await mod[q.method](new Request(u, { method: q.method, headers: q.headers, body: chunks.length ? Buffer.concat(chunks) : undefined }));
      s.writeHead(r.status, Object.fromEntries(r.headers)); return s.end(Buffer.from(await r.arrayBuffer()));
    }
    const f = path.normalize(u.pathname === "/" ? "/index.html" : u.pathname), b = await readFile("dist" + f); s.writeHead(200, { "content-type": T[path.extname(f)] || "text/plain" }); s.end(b);
  } catch (e) { const gone = e.code === "ENOENT"; if (!gone) console.error(e); s.writeHead(gone ? 404 : 500); s.end(gone ? "not found" : "something went wrong, see the terminal"); }
}).listen(port, "127.0.0.1");
