/**
 * The extension of a site: src/lib/extend.mjs, a file for the parts that only
 * this site has (README, "The extension of a site"). A site with no such part
 * has no file.
 *
 * `docs-kit register` writes the components, the styles and the scripts into
 * the generated files. The Astro config of the kit reads the other parts
 * (config.mjs), through src/versions.generated.mjs.
 */

import { existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { COMPONENT_NAMES } from "../src/component-names.mjs";
import { SiteError } from "./site.mjs";

/** The path of the extension in a site. */
const FILE = "src/lib/extend.mjs";

/** The names that the kit reads: each one is optional. */
export const EXTENSION_EXPORTS = ["components", "hastPlugins", "markdownComponents", "redirectRules", "redirects", "scripts", "styles"];

/** The problems of an extension: a wrong name, or a file that does not exist. */
function extensionProblems(siteRoot, extension) {
  const { components = {}, scripts = [], styles = [] } = extension;
  const unknown = Object.keys(extension).filter((name) => !EXTENSION_EXPORTS.includes(name));
  const missing = [...Object.values(components), ...styles, ...scripts].filter((file) => !existsSync(join(siteRoot, "src", file)));

  return [
    ...unknown.map((name) => `"${name}" is not an export that the kit reads (${EXTENSION_EXPORTS.join(", ")})`),
    ...Object.keys(components).flatMap((name) => {
      if (COMPONENT_NAMES.includes(name)) {
        return [`the component ${name}: the kit has a component with this name`];
      }

      return /^[A-Z][A-Za-z0-9]*$/.test(name) ? [] : [`the component ${name}: the name must start with an uppercase letter, or MDX reads it as an HTML tag`];
    }),
    ...missing.map((file) => `src/${file} does not exist`),
  ];
}

/**
 * @param {string} siteRoot - The folder of the site (docs/).
 * @throws {SiteError} When the file does not load, or has a wrong name or a path with no file.
 * @returns {Promise<import("../config.mjs").SiteExtension | null>} The module of the site, or null when the site has no extension.
 */
export async function loadExtension(siteRoot) {
  const file = join(siteRoot, FILE);
  if (!existsSync(file)) {
    return null;
  }

  let extension;
  try {
    extension = await import(pathToFileURL(file).href);
  } catch (error) {
    throw new SiteError(`docs-kit: ${FILE} does not load: ${error.message}`);
  }

  const problems = extensionProblems(siteRoot, extension);
  if (problems.length > 0) {
    throw new SiteError(`docs-kit: ${FILE}: ${problems.join("; ")}`);
  }

  return extension;
}
