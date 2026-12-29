/**
 * Writes the changelog pages of a site (`docs-kit changelog`). `CHANGELOG` in
 * src/lib/site.mjs of the site has one of two forms:
 *
 * - an object, `{ repository, branch, files }`: the files of the repository of
 *   the site. Each version has a page;
 * - a list, `[{ major, repository, branch, file }]`: the files of other
 *   repositories, one for each major, from GitHub. A version of a major that
 *   the list does not have has no page.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { productName } from "../src/lib/versions.mjs";
import { changelogPages, remoteSources, sourcePages } from "./changelog.mjs";
import { loadSite, SiteError } from "./site.mjs";

/** In GitHub Actions the run shows the warning. */
const WARNING = process.env.GITHUB_ACTIONS === "true" ? "::warning title=docs-kit changelog::" : "docs-kit changelog: ";

/** The path of the changelog page of a version. */
const pageFile = (siteRoot, version) => join(siteRoot, `src/content/docs-${version}/changelog.md`);

/** The versions that have a changelog page, for a `CHANGELOG` that is a list. */
export const versionsWithChangelog = (list, versions) => versions.filter((version) => list.some(({ major }) => major === version.split(".")[0]));

/**
 * The pages from the files of other repositories. When a file does not come, the pages of an earlier run stay: a
 * computer with no network can serve the site. A CI run has no earlier page (git ignores them), so a deploy stops.
 */
async function remotePages(siteRoot, { values, versions }, fetchImpl, warn) {
  try {
    return sourcePages(await remoteSources(values.CHANGELOG, fetchImpl), versions, productName(values));
  } catch (error) {
    if (!versionsWithChangelog(values.CHANGELOG, versions).every((version) => existsSync(pageFile(siteRoot, version)))) {
      throw new SiteError(`docs-kit: ${error.message}`);
    }
    warn(`${error.message}. The changelog pages of the earlier run stay.`);

    return new Map();
  }
}

/** The pages from the files of the repository, the parent folder of the site. */
function repositoryPages(siteRoot, { values, versions }) {
  const { CHANGELOG } = values;
  const sources = CHANGELOG.files.map((file) => ({ file, text: readFileSync(join(siteRoot, "..", file), "utf8") }));

  return changelogPages(sources, versions, { ...CHANGELOG, name: productName(values) });
}

/**
 * @param {string} siteRoot - The folder of the site (docs/).
 * @param {{ fetchImpl?: typeof fetch, warn?: (message: string) => void }} [options]
 * @throws {SiteError} When a file of another repository does not come and a page of an earlier run is missing.
 */
export async function writeChangelog(siteRoot, { fetchImpl = fetch, warn = (message) => console.log(`${WARNING}${message}`) } = {}) {
  const site = await loadSite(siteRoot);
  const pages = Array.isArray(site.values.CHANGELOG)
    ? await remotePages(siteRoot, site, fetchImpl, warn)
    : repositoryPages(siteRoot, site);

  for (const [version, page] of pages) {
    writeFileSync(pageFile(siteRoot, version), page, "utf8");
  }
}
