/**
 * The links of the shared nav of the Phalcon sites: the links of phalcon.io,
 * with absolute addresses. The nav (src/components/Header.astro) shows them
 * from 84rem. Below 84rem the drawer of the docs navigation shows them
 * (src/components/SiteLinks.astro): the docs have no burger. The nav also
 * shows the mark of the package of the site (siteMark).
 */

/** @type {{ label: string, href: string }[]} */
export const links = [
  { label: "Download", href: "https://phalcon.io/download" },
  { label: "Docs", href: "https://docs.phalcon.io" },
  { label: "Features", href: "https://phalcon.io/#features" },
];

/** @type {{ label: string, items: { label: string, href: string }[] }[]} */
export const menus = [
  {
    label: "Community",
    items: [
      { label: "Discord", href: "https://phalcon.io/discord" },
      { label: "Discussions (v5)", href: "https://github.com/phalcon/cphalcon/discussions" },
      { label: "Discussions (v6)", href: "https://github.com/phalcon/phalcon/discussions" },
      { label: "Stack Overflow", href: "https://phalcon.io/so" },
      { label: "Blog", href: "https://phalcon.io/blog" },
      { label: "Support", href: "https://phalcon.io/support" },
    ],
  },
  {
    label: "Project",
    items: [
      { label: "Contribute", href: "https://phalcon.io/contribute" },
      { label: "Team", href: "https://phalcon.io/team" },
      { label: "Testimonials", href: "https://phalcon.io/testimonials" },
      { label: "Built with Phalcon", href: "https://phalcon.io/built-with" },
      { label: "Sponsors", href: "https://phalcon.io/sponsors" },
      { label: "Hosting", href: "https://phalcon.io/hosting" },
    ],
  },
];

/** The "Get Phalcon" button. */
export const download = "https://phalcon.io/download";

/** The GitHub link, with the star count of cphalcon. */
export const github = "https://github.com/phalcon/cphalcon";

/**
 * The name of the site in the nav: the `SITE_NAV_TITLE` value of the site, or
 * its title. A long title does not fit on one line of a small screen.
 *
 * @param {{ SITE_TITLE: string, SITE_NAV_TITLE?: string }} values the values of the site
 * @returns {string}
 */
export function navTitle(values) {
  return values.SITE_NAV_TITLE || values.SITE_TITLE;
}

/** A package name, the only `SITE_MARK` value with a mark: lowercase letters, digits and hyphens. */
export const MARK_NAME = /^[a-z0-9][a-z0-9-]*$/;

/**
 * The mark of the package after the name in the nav: the `SITE_MARK` value of
 * the site (`talon` for /talon-mark.svg), or null when the site has none or the
 * value is not a package name (the `images` check of `docs-kit test` and the
 * build name it). The file is the copy in public/ of the site (siteImages).
 * The nav passes all the values of the site, so a site without the value needs
 * no change.
 *
 * @param {{ SITE_MARK?: string }} values the values of the site
 * @returns {string | null}
 */
export function siteMark(values) {
  return values.SITE_MARK && MARK_NAME.test(values.SITE_MARK) ? `/${values.SITE_MARK}-mark.svg` : null;
}

/**
 * The copies in public/ of the site that the nav and the footer show: the
 * falcon, and the mark of siteMark. `docs-kit tokens` copies them from
 * phalcon/images/svg/ of phalcon/assets: the browser loads no file from
 * assets.phalcon.io.
 *
 * @param {{ SITE_MARK?: string }} values the values of the site
 * @returns {string[]}
 */
export function siteImages(values) {
  const mark = siteMark(values);

  return ["falcon.svg", ...(mark ? [mark.slice(1)] : [])];
}
