/**
 * Sidebar tree of one documentation version, and its breadcrumbs.
 *
 * nimbus has one global `sidebar.items`; every version of these docs has
 * its own navigation (`src/sidebar/<version>.mjs`, generated from that
 * version's mkdocs.yml). This builds the tree that `Sidebar.astro` and
 * `getPrevNext()` consume from the version's items and the pages that the
 * version really has, so a page that does not exist in the version is not
 * listed.
 */

/**
 * @param {Array} items - Config items: bare slug, `{ label, link }`, or
 *   `{ label, items, collapsed }`.
 * @param {Array<{ entry: { id: string }, title: string, url: string }>} indexed -
 *   Indexed entries of the version's collection.
 * @param {string} currentSlug - Current path without trailing slash.
 * @returns {Array} nimbus `SidebarItem[]`.
 */
export function buildVersionSidebar(items, indexed, currentSlug) {
  const byId = new Map(indexed.map((item) => [item.entry.id, item]));
  const byUrl = new Map(indexed.map((item) => [routeKey(item.url), item]));
  const current = routeKey(currentSlug);
  let order = 0;

  const build = (configItems) => {
    const result = [];
    for (const item of configItems) {
      if (typeof item === "string") {
        const page = byId.get(item);
        if (!page) continue;
        result.push(link(page.title, page.url, current, order++));
      } else if ("items" in item) {
        const children = build(item.items);
        if (children.length === 0) continue;
        result.push({
          type: "group",
          label: item.label,
          order: order++,
          collapsed: item.collapsed,
          children,
        });
      } else if (/^[a-z]+:\/\//i.test(item.link)) {
        result.push({ type: "external", label: item.label, href: item.link, order: order++ });
      } else {
        if (!byUrl.has(routeKey(item.link))) continue;
        result.push(link(item.label, item.link, current, order++));
      }
    }
    return result;
  };

  return build(items);
}

/**
 * The one sidebar that nimbus gets: the items of all versions in one list.
 * nimbus finds a page in it by its address, which has the version. It uses it
 * for the breadcrumbs and for the order of `/<version>/llms.txt`.
 *
 * A bare slug has no version, and nimbus warns when another version does not
 * have the page. It becomes a link with the slug as its label:
 * `versionBreadcrumbs()` gives the title.
 *
 * @param {string[]} versions - The versions, newest first.
 * @param {Record<string, Array>} sidebars - The config items of each version.
 * @returns {Array} Config items.
 */
export function allSidebars(versions, sidebars) {
  const withVersion = (items, version) => items.map((item) => {
    if (typeof item === "string") return { label: item, link: `/${version}/${item}` };

    return "items" in item ? { ...item, items: withVersion(item.items, version) } : item;
  });

  return versions.flatMap((version) => withVersion(sidebars[version], version));
}

/**
 * The breadcrumbs of a page, from the ones that nimbus makes with
 * `allSidebars()`. They start at the introduction of the version (`/` leads to
 * the stable version). The version picker shows the version, so they do not. A
 * sidebar group with the name "Home" would show it two times.
 *
 * @param {{ label: string, href?: string }[]} trail - `getBreadcrumbs()`; a group has no `href`.
 * @param {string} version
 * @param {Array<{ entry: { id: string }, title: string, url: string }>} indexed -
 *   Indexed entries of the version's collection.
 * @returns {{ label: string, href?: string }[]}
 */
export function versionBreadcrumbs(trail, version, indexed) {
  const root = `/${version}`;
  const byUrl = new Map(indexed.map((item) => [routeKey(item.url), item]));
  const crumbs = trail
    .slice(1)
    .filter(({ label, href }) => (href === undefined ? label !== "Home" : routeKey(href) !== root))
    .map((crumb) => {
      const page = crumb.href === undefined ? undefined : byUrl.get(routeKey(crumb.href));

      return page?.entry.id === crumb.label ? { ...crumb, label: page.title } : crumb;
    });

  return [{ label: "Home", href: `${root}/introduction` }, ...crumbs];
}

// The rail links to the slashless form of a route (`trailingSlash: "never"`
// in astro.config.ts). The generated config and the indexed entries both
// still carry the MkDocs-era trailing slash, and `routeKey` is already the
// function that takes it off.
function link(label, href, current, order) {
  const key = routeKey(href);
  return { type: "link", label, href: key, isCurrent: key === current, order };
}

function routeKey(path) {
  return path.replace(/\/+$/, "") || "/";
}
