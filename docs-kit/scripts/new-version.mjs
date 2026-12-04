/**
 * Starts a new documentation version from an existing one: copies the content
 * and the sidebar of the source version, and changes the version prefix of the
 * internal links. `docs-kit new-version <from> <to>` then writes the generated
 * files (`docs-kit register`).
 *
 * Afterwards: edit the new content, and set PRERELEASES and STABLE_VERSIONS in
 * src/lib/site.mjs.
 */
import { cpSync, existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/**
 * @param {string} siteRoot - The folder of the site (docs/).
 * @param {string} from - The version to copy, for example `6.0`.
 * @param {string} to - The new version, for example `6.1`.
 * @throws {Error} When `from` does not exist or `to` exists already.
 */
export function newVersion(siteRoot, from, to) {
  const source = join(siteRoot, `src/content/docs-${from}`);
  const target = join(siteRoot, `src/content/docs-${to}`);

  if (!existsSync(source)) {
    throw new Error(`src/content/docs-${from} does not exist`);
  }
  if (existsSync(target)) {
    throw new Error(`src/content/docs-${to} exists already`);
  }

  cpSync(source, target, { recursive: true });
  cpSync(join(siteRoot, `src/sidebar/${from}.mjs`), join(siteRoot, `src/sidebar/${to}.mjs`));

  // Internal links carry the version as URL prefix.
  const files = [
    ...readdirSync(target, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name)),
    join(siteRoot, `src/sidebar/${to}.mjs`),
  ];
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    const changed = text.replaceAll(`/${from}/`, `/${to}/`);
    if (changed !== text) {
      writeFileSync(file, changed, "utf8");
    }
  }
}
