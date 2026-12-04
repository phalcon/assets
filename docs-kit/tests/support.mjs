/**
 * The work folders of the kit tests: .tmp/work/docs-kit-tests/ of the assets
 * repository (ignored by git), and copies of the fixture site.
 */

import { cpSync, mkdirSync, rmSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";

export const WORK = fileURLToPath(new URL("../../.tmp/work/docs-kit-tests/", import.meta.url));
export const FIXTURE = fileURLToPath(new URL("../../docs-kit-fixture/docs/", import.meta.url));

/** The folders of a site that a copy leaves out: the install and the build. */
const SKIP = new Set(["node_modules", "dist", ".astro", ".nimbus"]);

/** A new, empty work folder. */
export function workFolder(name) {
  const folder = join(WORK, name);
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });

  return folder;
}

/** A copy of the fixture site in a new work folder, with no install and no build. */
export function fixtureCopy(name) {
  const folder = workFolder(name);
  cpSync(FIXTURE, folder, { recursive: true, filter: (source) => !SKIP.has(basename(source)) });

  return folder;
}

/**
 * A copy of the fixture repository (the changelog, the caller workflow, the
 * .gitignore and the site) in a new work folder. Returns the folder of the site.
 */
export function fixtureRepositoryCopy(name) {
  const folder = workFolder(name);
  cpSync(join(FIXTURE, ".."), folder, { recursive: true, filter: (source) => !SKIP.has(basename(source)) });

  return join(folder, "docs");
}
