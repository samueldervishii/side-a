// The built phone app lists real files to keep for offline use, and carries its version.
import test from "node:test"; import assert from "node:assert/strict"; import { execFileSync } from "node:child_process"; import { readFileSync, existsSync } from "node:fs";
test("the phone app can keep itself offline", () => {
  execFileSync("node", ["build.mjs", "web"]);
  const files = JSON.parse(/FILES = (\[.*\]);/.exec(readFileSync("dist/sw.js", "utf8"))[1]);
  assert.ok(files.includes("/") && files.includes("/app.js") && files.includes("/version.js"));
  for (const f of files.slice(1)) assert.ok(existsSync("dist" + f), f);
  assert.ok(readFileSync("dist/version.js", "utf8").includes(JSON.parse(readFileSync("package.json")).version));
});
