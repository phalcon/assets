/**
 * Gets the live design tools of a site from phalcon/assets:
 * src/lib/design-checks.mjs, src/lib/design-refresh.mjs and src/lib/stars.mjs
 * are copies of phalcon/tools/ (the checks and the refresh of the design
 * files, and the star count of the nav, the same on every Phalcon site). A
 * download that fails, a file that is not valid JavaScript, or a file that
 * lacks an export of the committed copy keeps the committed copy, with a
 * warning. The design files and the tests that come next use the new tools.
 *
 *   docs-kit tools
 */
import { existsSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

/** The live tools, in src/lib/ of a site. */
export const TOOLS = ["design-checks.mjs", "design-refresh.mjs", "stars.mjs"];

const TOOLS_URL = "https://assets.phalcon.io/phalcon/tools/";

async function download(address) {
  const response = await fetch(address, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  return response.text();
}

/** The export names of a module file. A file that does not load throws. */
async function exportsOf(file) {
  return Object.keys(await import(pathToFileURL(file).href));
}

/**
 * @param {string} siteRoot - The folder of the site (docs/).
 * @param {{ baseUrl?: string, log?: (line: string) => void }} [options]
 * @returns {Promise<{ changed: string[], kept: string[] }>}
 */
export async function getTools(siteRoot, { baseUrl = TOOLS_URL, log = console.log } = {}) {
  const changed = [];
  const kept = [];

  for (const file of TOOLS) {
    const copy = join(siteRoot, "src/lib", file);
    const next = join(siteRoot, "src/lib", file.replace(/\.mjs$/, ".new.mjs"));

    try {
      writeFileSync(next, await download(`${baseUrl}${file}`));
      const offered = new Set(await exportsOf(next));
      // A new site has no copy yet: a new file that loads is enough.
      const wanted = existsSync(copy) ? await exportsOf(copy) : [];
      if (!wanted.every((name) => offered.has(name))) {
        throw new Error("an export of the committed copy is missing");
      }
      renameSync(next, copy);
      changed.push(file);
    } catch {
      rmSync(next, { force: true });
      log(`::warning title=Design tools::${file}: the committed copy is used`);
      kept.push(file);
    }
  }

  return { changed, kept };
}
