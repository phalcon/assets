/**
 * The design tokens that the sources of a site use: the sources of the kit and
 * the source files of the site. The token update (`docs-kit tokens`) and the
 * checks of `docs-kit test` use it: a tokens file must define all of them.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const KIT_ROOT = fileURLToPath(new URL("../", import.meta.url));

/** The files of src/ of a site that are not sources: the tokens file. */
const OUTSIDE = new Set(["src/styles/tokens.css"]);

/** The generated files of a site, and its sidebars. Their link anchors (#add) are not colors. */
const GENERATED = /^src\/(?:components\.ts|content\.config\.ts|versions\.generated\.mjs|sidebar\/|redirects\/|pages\/\d+(?:\.\d+)?\/)/;

/**
 * The source files of a folder that can use a token or type a color: the
 * stylesheets, components, layouts, pages and modules in src/. Tests, the
 * content, the generated files and the files in OUTSIDE are not sources.
 *
 * @param {string} root - A folder with a src/ folder: the kit or a site.
 * @returns {string[]} paths relative to the folder, sorted
 */
export function sourceFiles(root) {
  return readdirSync(join(root, "src"), { recursive: true })
    .filter((file) => /\.(astro|css|mjs|ts)$/.test(file))
    .filter((file) => !file.endsWith(".test.mjs") && !file.startsWith("content/"))
    .map((file) => `src/${file}`)
    .filter((file) => !OUTSIDE.has(file) && !GENERATED.test(file))
    .sort();
}

/**
 * Every --ph- token that a source file of the kit or of the site uses in
 * var(), or names in quotes (a component can read a token by its name).
 *
 * @param {string} siteRoot - The folder of the site (docs/).
 * @param {(css: string) => Iterable<string>} usedTokens - The function of the live design tools of the site.
 * @returns {Set<string>}
 */
export function usedBySite(siteRoot, usedTokens) {
  return new Set(
    [KIT_ROOT, siteRoot].flatMap((root) =>
      sourceFiles(root).flatMap((file) => {
        const text = readFileSync(join(root, file), "utf8");
        const named = [...text.matchAll(/['"](--ph-[a-z0-9-]+)['"]/g)].map((match) => match[1]);

        return [...usedTokens(text), ...named];
      }),
    ),
  );
}
