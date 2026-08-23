import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";

const root = process.cwd();
const unpacked = path.join(root, "build-temp", "win-unpacked");
const sourceModules = path.join(root, ".next", "standalone", "node_modules");
const packagedModules = path.join(unpacked, "resources", "standalone", "node_modules");

// Runnable app folder (easy to find at project root)
const openScannerDir = path.join(root, "Open-Scanner");
const desktopCopyDir = path.join(os.homedir(), "Desktop", "StockScanner");

if (!existsSync(path.join(unpacked, "StockScanner.exe"))) {
  console.error("Missing build-temp/win-unpacked/StockScanner.exe");
  process.exit(1);
}

if (!existsSync(packagedModules)) {
  if (!existsSync(sourceModules)) {
    console.error("Missing .next/standalone/node_modules");
    process.exit(1);
  }
  console.log("Repairing packaged standalone node_modules...");
  cpSync(sourceModules, packagedModules, { recursive: true });
}

const packagedPublic = path.join(unpacked, "resources", "standalone", "public");
const sourcePublic = path.join(root, ".next", "standalone", "public");
if (!existsSync(packagedPublic) && existsSync(sourcePublic)) {
  cpSync(sourcePublic, packagedPublic, { recursive: true });
}

const resourcesNode = path.join(unpacked, "resources", "node.exe");
if (!existsSync(resourcesNode)) {
  try {
    const nodePath = execFileSync("where.exe", ["node"], { encoding: "utf8" })
      .split(/\r?\n/)
      .map((s) => s.trim())
      .find((s) => s.toLowerCase().endsWith("node.exe"));
    if (!nodePath || !existsSync(nodePath)) throw new Error("node.exe not found on PATH");
    console.log(`Copying node.exe from ${nodePath}`);
    cpSync(nodePath, resourcesNode);
  } catch (err) {
    console.warn("Could not bundle node.exe:", err instanceof Error ? err.message : err);
  }
}

function publishTo(dest) {
  rmSync(dest, { recursive: true, force: true });
  mkdirSync(path.dirname(dest), { recursive: true });
  cpSync(unpacked, dest, { recursive: true });
  writeFileSync(
    path.join(dest, "Open Stock Scanner.bat"),
    ["@echo off", 'cd /d "%~dp0"', 'start "Stock Scanner" "%~dp0StockScanner.exe"', ""].join("\r\n"),
    "utf8"
  );
  writeFileSync(
    path.join(dest, "START HERE.txt"),
    [
      "STOCK SCANNER",
      "=============",
      "",
      "Double-click:  StockScanner.exe",
      "Or:            Open Stock Scanner.bat",
      "",
    ].join("\r\n"),
    "utf8"
  );
  console.log(`Published: ${dest}`);
}

publishTo(openScannerDir);
publishTo(desktopCopyDir);

console.log("");
console.log("Open the app from:");
console.log(`  ${path.join(openScannerDir, "StockScanner.exe")}`);
