/**
 * The problems of the image copies of the nav and the footer in public/ of a
 * site (siteImages): a SITE_MARK value that is not a package name, and a
 * missing copy. The `images` check of `docs-kit test` and the build (the kit
 * integration of config.mjs) read them: with no copy, the nav and the footer
 * show a broken image with no error.
 */
import { existsSync } from "node:fs";
import { join } from "node:path";

import { MARK_NAME, siteImages } from "../src/lib/site-nav.mjs";

/**
 * @param {string} siteRoot - The folder of the site (docs/).
 * @param {{ SITE_MARK?: string }} values - The values of the site.
 * @returns {string[]}
 */
export function imageCopyProblems(siteRoot, values) {
  const mark =
    values.SITE_MARK && !MARK_NAME.test(values.SITE_MARK)
      ? [`src/lib/site.mjs: SITE_MARK "${values.SITE_MARK}" is not a package name (lowercase letters, digits and hyphens)`]
      : [];
  const missing = siteImages(values)
    .filter((file) => !existsSync(join(siteRoot, "public", file)))
    .map((file) => `public/${file} does not exist: run docs-kit tokens`);

  return [...mark, ...missing];
}
