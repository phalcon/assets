/**
 * The files that are the same in every site on the kit: astro.config.ts,
 * tsconfig.json, pnpm-workspace.yaml and serve (starter/shared/ of the kit),
 * and nimbus.json (the record of the nimbus components and of the last
 * reviewed nimbus version, which `nimbus-docs check` reads in the site).
 *
 *   docs-kit sync
 *
 * A site keeps copies, because these files must exist before the kit is
 * installed, or tools read them in the site. `docs-kit test` fails when a copy
 * differs; the update of the kit pin runs `docs-kit sync`.
 */
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** The shared files: the path in the site, and the path in the kit. */
const SHARED = [
  ["astro.config.ts", "starter/shared/astro.config.ts"],
  ["nimbus.json", "nimbus.json"],
  ["pnpm-workspace.yaml", "starter/shared/pnpm-workspace.yaml"],
  ["serve", "starter/shared/serve"],
  ["tsconfig.json", "starter/shared/tsconfig.json"],
];

/** The programs among the shared files. */
const PROGRAMS = new Set(["serve"]);

/**
 * @param {string} kitRoot - The folder of the kit.
 * @returns {Map<string, string>} The path of each shared file in a site, and its text.
 */
export function syncFiles(kitRoot) {
  return new Map(SHARED.map(([path, source]) => [path, readFileSync(join(kitRoot, source), "utf8")]));
}

/**
 * Writes the shared files that differ.
 *
 * @param {string} siteRoot - The folder of the site (docs/).
 * @param {string} kitRoot - The folder of the kit.
 * @returns {string[]} The paths that changed.
 */
export function sync(siteRoot, kitRoot) {
  const changed = [];

  for (const [path, text] of syncFiles(kitRoot)) {
    const target = join(siteRoot, path);
    if (existsSync(target) && readFileSync(target, "utf8") === text) {
      continue;
    }
    writeFileSync(target, text, "utf8");
    if (PROGRAMS.has(path)) {
      chmodSync(target, 0o755);
    }
    changed.push(path);
  }

  return changed;
}
