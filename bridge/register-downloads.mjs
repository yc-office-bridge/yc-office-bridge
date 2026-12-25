import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
const root = new URL("../", import.meta.url);
const destination = new URL("public/downloads/bridge/", root);
mkdirSync(destination, { recursive: true });
mkdirSync(new URL("workspace/", root), { recursive: true });
const downloads = Object.fromEntries([["macOS", "pkg"], ["Windows", "exe"]].map(([os, extension]) => {
  const file = `YC-Office-Bridge-0.9.4.${extension}`;
  const bytes = readFileSync(new URL(`out/${file}`, import.meta.url));
  writeFileSync(new URL(file, destination), bytes);
  return [os, { file, size: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") }];
}));
copyFileSync(new URL("out/stable.json", import.meta.url), new URL("stable.json", destination));
writeFileSync(new URL("SHA256SUMS.txt", destination),
  Object.values(downloads).map(({ sha256, file }) => `${sha256}  ${file}\n`).join(""));
writeFileSync(new URL("workspace/bridge-downloads.json", root), JSON.stringify(downloads, null, 2)+"\n");
