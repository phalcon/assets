/**
 * Updates the design files of a site from phalcon/assets: src/styles/tokens.css
 * (from phalcon/css/tokens.css), src/styles/code-theme.json (from
 * phalcon/css/code-theme.json), src/styles/common.css (the shared nav and
 * footer, from phalcon/css/common.css), src/footer.json (the footer links,
 * from phalcon/footer.json) and src/repositories.json (the GitHub stars of the
 * nav, from phalcon/repositories.json), and the icons public/favicon.ico,
 * public/favicon.svg, public/apple-touch-icon.png,
 * public/android-chrome-192x192.png and public/android-chrome-512x512.png
 * (from phalcon/favicons/, as bytes), and the images of the nav and the footer
 * public/falcon.svg and public/<SITE_MARK>-mark.svg (from phalcon/images/svg/,
 * as bytes; siteImages). The pages show the copies: the browser loads no file
 * from assets.phalcon.io. The docs workflow runs it before the
 * tests and the build. It does not commit: the committed copies are the
 * default.
 *
 *   docs-kit tokens             download the files from assets.phalcon.io
 *   docs-kit tokens --from DIR  read them from DIR (the phalcon folder of phalcon/assets)
 *
 * The checks, the refresh and the star count are the shared design tools of
 * phalcon/assets: src/lib/design-checks.mjs, src/lib/design-refresh.mjs and
 * src/lib/stars.mjs of the site are copies that `docs-kit tools` gets again
 * first. A file that cannot be read, or that has a problem, keeps its
 * committed copy, with a warning.
 */
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { loadSite } from "./site.mjs";
import { usedBySite } from "./token-sources.mjs";

const KIT_ROOT = fileURLToPath(new URL("../", import.meta.url));
const SOURCE = "https://assets.phalcon.io/phalcon";

/**
 * The images of phalcon/images/svg/ that the nav and the footer show: the
 * falcon, and the mark of the package when the site has `SITE_MARK`. The site
 * has a copy of each at the root of public/.
 *
 * @param {{ SITE_MARK?: string }} values the values of the site
 * @returns {string[]}
 */
export function siteImages(values) {
  return ["falcon.svg", ...(values.SITE_MARK ? [`${values.SITE_MARK}-mark.svg`] : [])];
}

/**
 * @param {string} siteRoot - The folder of the site (docs/).
 * @param {{ args?: string[], log?: (line: string) => void, source?: string }} [options]
 *   `args`: the arguments of the command (`--from DIR`); `source`: the address of the files.
 * @returns {Promise<{ copy: string, problems: string[], result: string }[]>} The result of each file.
 */
export async function updateTokens(siteRoot, { args = [], log = console.log, source = SOURCE } = {}) {
  const tool = (file) => import(pathToFileURL(join(siteRoot, "src/lib", file)).href);
  const checks = await tool("design-checks.mjs");
  const { fromArgument, refresh } = await tool("design-refresh.mjs");
  const { cphalconStars } = await tool("stars.mjs");
  const site = (path) => join(siteRoot, path);
  const { values } = await loadSite(siteRoot, { generated: false });
  const used = usedBySite(siteRoot, checks.usedTokens);
  const roles = checks.definedCodeRoles(readFileSync(join(KIT_ROOT, "src/styles/globals.css"), "utf8"));

  const options = {
    files: [
      {
        copy: site("src/styles/tokens.css"),
        name: "css/tokens.css",
        problems: (text) => checks.tokensProblems(text, used),
      },
      {
        copy: site("src/styles/code-theme.json"),
        name: "css/code-theme.json",
        problems: (text) => checks.codeThemeProblems(text, roles),
      },
      {
        copy: site("src/styles/common.css"),
        name: "css/common.css",
        problems: (text) => checks.commonCssProblems(text, readFileSync(site("src/styles/tokens.css"), "utf8")),
      },
      {
        copy: site("src/footer.json"),
        name: "footer.json",
        problems: checks.footerProblems,
      },
      {
        copy: site("src/repositories.json"),
        name: "repositories.json",
        problems: (text) => (cphalconStars(text) === null ? ["the file has no star count for phalcon/cphalcon"] : []),
      },
      {
        binary: true,
        copy: site("public/favicon.ico"),
        name: "favicons/favicon.ico",
        problems: checks.icoProblems,
      },
      {
        binary: true,
        copy: site("public/favicon.svg"),
        name: "favicons/favicon.svg",
        problems: checks.svgProblems,
      },
      {
        binary: true,
        copy: site("public/apple-touch-icon.png"),
        name: "favicons/apple-touch-icon.png",
        problems: (bytes) => checks.pngProblems(bytes, 180),
      },
      {
        binary: true,
        copy: site("public/android-chrome-192x192.png"),
        name: "favicons/android-chrome-192x192.png",
        problems: (bytes) => checks.pngProblems(bytes, 192),
      },
      {
        binary: true,
        copy: site("public/android-chrome-512x512.png"),
        name: "favicons/android-chrome-512x512.png",
        problems: (bytes) => checks.pngProblems(bytes, 512),
      },
      ...siteImages(values).map((file) => ({
        binary: true,
        copy: site(`public/${file}`),
        name: `images/svg/${file}`,
        problems: checks.svgProblems,
      })),
    ],
    from: fromArgument(args),
    log,
    source,
  };

  // A new site has no src/styles/ and no public/ before its first copies.
  options.files.forEach(({ copy }) => mkdirSync(dirname(copy), { recursive: true }));

  return refresh(options);
}
