/**
 * The redirects of a site: the rules of `_redirects` (Cloudflare Pages) and
 * the page redirects of Astro. The kit has the root, `/latest` and the root of
 * each version. A site adds its own with `redirectRules` and `redirects` of
 * its extension (src/lib/extend.mjs).
 */
import { slashlessHref } from "./slashless-href.mjs";

/**
 * The rules of `_redirects` with no `*` in their "from" part, then the others, each group in its present order.
 * Cloudflare Pages counts each rule after the first rule with a `*` as dynamic, and it reads only 100 dynamic rules.
 *
 * @param {string[]} rules lines of `_redirects`
 * @returns {string[]}
 */
export function staticFirst(rules) {
  const dynamic = (rule) => rule.split(/\s+/)[0].includes("*");

  return [...rules.filter((rule) => !dynamic(rule)), ...rules.filter(dynamic)];
}

/**
 * The lines of `_redirects`, in the order of the file. The first rule that matches wins, so the exact paths are before
 * the wildcards. Bare `/latest` needs its own line, and `/latest/` too, or the wildcard sends it to `/<stable>/`, which
 * is only a meta-refresh stub and costs an extra hop.
 *
 * @param {string} stable the stable version
 * @param {string[]} versions the published versions, newest first
 * @param {(versions: string[]) => string[]} [redirectRules] the rules of the site
 * @returns {string[]}
 */
export function redirectLines(stable, versions, redirectRules = () => []) {
  return staticFirst([
    `/          /${stable}/introduction  301`,
    `/latest    /${stable}/introduction  301`,
    `/latest/   /${stable}/introduction  301`,
    `/latest/*  /${stable}/:splat        301`,
    ...redirectRules(versions),
  ]);
}

/**
 * The page redirects of Astro. The root and the root of each version belong to the kit: a redirect of the site with
 * the same address, with or without an end slash, is left out, so that one address has one rule.
 *
 * @param {string} stable the stable version
 * @param {Record<string, string>} versionRoots the root of each version and its introduction
 * @param {Record<string, string>} [siteRedirects] the redirects of the site: the old address and the new one
 * @returns {Record<string, string>}
 */
export function pageRedirects(stable, versionRoots, siteRedirects = {}) {
  const kit = { "/": `/${stable}/introduction`, ...versionRoots };
  const own = Object.entries(siteRedirects).filter(([from]) => !Object.hasOwn(kit, slashlessHref(from)));

  return { ...Object.fromEntries(own), ...kit };
}
