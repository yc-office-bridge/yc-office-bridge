import { readFileSync, writeFileSync } from "node:fs";

const files = ["server.mjs", "service.mjs", "direct.js", "app.js"];
const placeholder = "https://office.example.invalid";
const supplied = process.argv[2];
let target;
try { target = new URL(supplied); } catch { throw new Error("Supply the new site's HTTPS origin."); }
if (target.origin !== supplied || target.protocol !== "https:" || supplied === placeholder) {
  throw new Error("Use the exact HTTPS origin, without a trailing slash.");
}
const changes = files.map(file => {
  const path = new URL(`bridge/${file}`, import.meta.url);
  const contents = readFileSync(path, "utf8");
  if (!contents.includes(placeholder) && !contents.includes(supplied)) {
    throw new Error(`Restore the template before configuring another origin in ${file}.`);
  }
  return [path, contents.replaceAll(placeholder, supplied)];
});
for (const [path, contents] of changes) writeFileSync(path, contents);
