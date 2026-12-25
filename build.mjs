// Builds two things from the same source: the extension, and a site that runs it on an example page.
import { build } from "esbuild";
import { cp, mkdir, rm } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";

await rm("dist", { recursive: true, force: true });
await mkdir("dist/extension", { recursive: true });
await mkdir("dist/site", { recursive: true });
const common = { bundle: true, minify: true, target: "chrome116", format: "iife", logLevel: "warning" };
await build({ ...common, entryPoints: { background: "extension/background.ts", panel: "extension/panel.ts", inject: "src/audit/inject.ts" }, outdir: "dist/extension" });
await build({ ...common, target: "es2022", entryPoints: { site: "site/site.ts", inject: "src/audit/inject.ts" }, outdir: "dist/site" });

for (const f of ["manifest.json", "panel.html"]) await cp(`extension/${f}`, `dist/extension/${f}`);
for (const s of [16, 48, 128]) await cp(`extension/icons/icon-${s}.png`, `dist/extension/icon-${s}.png`);
for (const f of ["index.html", "site.css", "broken.html", "cup.svg", "loaf.svg", "leaf.svg", "icon.svg", "preview.png", "adsense.js"]) await cp(`site/${f}`, `dist/site/${f}`);
await cp("site/privacy", "dist/site/privacy", { recursive: true });
for (const d of ["extension", "site"]) await cp("src/panel.css", `dist/${d}/panel.css`);
execFileSync("zip", ["-qr", resolve("dist/site/plainsight.zip"), "."], { cwd: "dist/extension" });
console.log("Built dist/extension (load this in Chrome) and dist/site.");
