import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const standalone = path.join(root, ".next", "standalone");
const staticDir = path.join(root, ".next", "static");
const publicDir = path.join(root, "public");

if (!existsSync(path.join(standalone, "server.js"))) {
  console.error("Missing .next/standalone/server.js — run `next build` first.");
  process.exit(1);
}
if (!existsSync(path.join(standalone, "node_modules"))) {
  console.error("Missing .next/standalone/node_modules — Next standalone build incomplete.");
  process.exit(1);
}

const destStatic = path.join(standalone, ".next", "static");
rmSync(destStatic, { recursive: true, force: true });
mkdirSync(path.dirname(destStatic), { recursive: true });
cpSync(staticDir, destStatic, { recursive: true });

if (existsSync(publicDir)) {
  cpSync(publicDir, path.join(standalone, "public"), { recursive: true });
} else {
  mkdirSync(path.join(standalone, "public"), { recursive: true });
}

console.log("Desktop standalone assets prepared.");
