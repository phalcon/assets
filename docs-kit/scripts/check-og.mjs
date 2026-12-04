/**
 * Checks that every page of the build has its social card: each og:image and
 * twitter:image of each HTML page of dist/ is a file of dist/. Prints the count,
 * then each missing card, and fails when a card is missing. The docs
 * workflow runs it after "Render the social cards".
 *
 *   docs-kit check-og
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

/**
 * The image addresses of a page (og:image, twitter:image) as paths of the site,
 * each once, with no query and no fragment (a card can have a version, ?v=2).
 * The attributes of a meta tag can come in any order. An image on another host
 * is left out.
 *
 * @param {string} html
 * @param {string} site The address of the site (SITE_URL): an image there is a file of dist/.
 * @returns {string[]}
 */
export function cardPaths(html, site) {
  const paths = new Set();

  for (const [tag] of html.matchAll(/<meta\b[^>]*>/g)) {
    const image = /\b(?:property|name)="(?:og:image|twitter:image)"/.test(tag);
    const address = /\bcontent="([^"]*)"/.exec(tag)?.[1] ?? "";
    const path = address.startsWith(`${site}/`) ? address.slice(site.length) : address;

    if (image && path.startsWith("/")) {
      paths.add(path.replace(/[?#].*$/, ""));
    }
  }

  return [...paths];
}

/**
 * The cards of the pages that are not files.
 *
 * @param {{ html: string, page: string }[]} pages
 * @param {(path: string) => boolean} exists
 * @param {string} site The address of the site (SITE_URL).
 * @returns {{ page: string, path: string }[]}
 */
export function missingCards(pages, exists, site) {
  return pages.flatMap(({ html, page }) => cardPaths(html, site).filter((path) => !exists(path)).map((path) => ({ page, path })));
}

/**
 * The result of the check: the count of the different cards, the missing ones,
 * and whether the build passes. A build with no card at all fails: then the
 * check read nothing (for example, a new form of the meta tags), and must not
 * pass in silence.
 *
 * @param {{ html: string, page: string }[]} pages
 * @param {(path: string) => boolean} exists
 * @param {string} site The address of the site (SITE_URL).
 * @returns {{ cards: number, missing: { page: string, path: string }[], ok: boolean }}
 */
export function checkSummary(pages, exists, site) {
  const cards = new Set(pages.flatMap(({ html }) => cardPaths(html, site))).size;
  const missing = missingCards(pages, exists, site);

  return { cards, missing, ok: cards > 0 && missing.length === 0 };
}

/**
 * Runs the check on dist/ of a site, and prints the result.
 *
 * @param {string} siteRoot - The folder of the site (docs/).
 * @param {{ SITE_URL: string }} values - The values of the site.
 * @returns {number} The exit code: 0 when the check passes.
 */
export function checkOg(siteRoot, values) {
  const dist = join(siteRoot, "dist");
  const files = readdirSync(dist, { recursive: true }).filter((file) => file.endsWith(".html"));
  const pages = files.map((file) => ({ html: readFileSync(join(dist, file), "utf8"), page: relative(dist, join(dist, file)) }));
  const { cards, missing, ok } = checkSummary(pages, (path) => existsSync(join(dist, decodeURIComponent(path))), values.SITE_URL);

  console.log(`pages ${pages.length}, cards ${cards}, missing ${missing.length}`);

  if (cards === 0) {
    console.log("no card: no page has an og:image or a twitter:image that the check can read");
  }

  for (const { page, path } of missing.slice(0, 20)) {
    console.log(`missing ${path} (${page})`);
  }

  return ok ? 0 : 1;
}
