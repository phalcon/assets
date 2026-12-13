/**
 * Load the site in a folder: its values (src/lib/site.mjs) and, after
 * `docs-kit register`, its versions and sidebars (src/versions.generated.mjs).
 * The scripts of the kit run in Node, with no Vite alias: they get the site
 * root from the command and load the site files with this function.
 */

import { existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

/** The folder is not a site. The command prints only the message. */
export class SiteError extends Error {}

/**
 * @param {string} siteRoot - The folder of the site (docs/).
 * @throws {SiteError} When the folder has no src/lib/site.mjs.
 */
export function ensureSite(siteRoot) {
  if (!existsSync(join(siteRoot, "src/lib/site.mjs"))) {
    throw new SiteError(`docs-kit: no site in ${siteRoot} (src/lib/site.mjs not found)`);
  }
}

/**
 * @param {string} siteRoot - The folder of the site (docs/).
 * @param {{ generated?: boolean }} [options] - `generated: false` before `docs-kit register`.
 * @throws {SiteError} When the folder is not a site, its src/lib/site.mjs does not load, or it has no generated
 *   files (`generated: true`).
 * @returns {Promise<{ root: string, values: Record<string, any>, versions: string[], sidebars: Record<string, unknown> }>}
 */
export async function loadSite(siteRoot, { generated = true } = {}) {
  ensureSite(siteRoot);

  let values;
  try {
    values = await import(pathToFileURL(join(siteRoot, "src/lib/site.mjs")).href);
  } catch (error) {
    throw new SiteError(`docs-kit: src/lib/site.mjs of ${siteRoot} does not load: ${error.message}`);
  }
  if (!generated) {
    return { root: siteRoot, values, versions: [], sidebars: {} };
  }

  const generatedFile = join(siteRoot, "src/versions.generated.mjs");
  if (!existsSync(generatedFile)) {
    throw new SiteError(`docs-kit: no generated files in ${siteRoot} (src/versions.generated.mjs not found): run docs-kit register first`);
  }

  const registry = await import(pathToFileURL(generatedFile).href);

  return { root: siteRoot, values, versions: registry.versions, sidebars: registry.sidebars };
}
