#!/usr/bin/env node
// Draws icon-192.png and icon-512.png from icon.svg with headless Chromium (always --mute-audio).
// Run: node tools/make-icons.mjs
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = join(dirname(fileURLToPath(import.meta.url)), "..");
const CHROME = process.env.CHROMIUM || "/usr/bin/chromium";
const profile = join(here, "work", "profile-icons");
for (const size of [192, 512]) {
  rmSync(profile, { recursive: true, force: true });
  mkdirSync(profile, { recursive: true });
  const frame = join(here, "work", `icon-${size}.html`);
  writeFileSync(frame, `<!doctype html><style>html,body{margin:0;background:#141a2e}img{display:block;width:${size}px;height:${size}px}</style><img src="${pathToFileURL(join(here, "icon.svg"))}">`);
  execFileSync(CHROME, ["--headless", "--mute-audio", "--no-first-run", "--disable-extensions", "--hide-scrollbars",
    "--force-device-scale-factor=1", `--user-data-dir=${profile}`, `--window-size=${size},${size}`,
    `--screenshot=${join(here, `icon-${size}.png`)}`, pathToFileURL(frame).href], { stdio: "ignore" });
  console.log(`icon-${size}.png`);
}
