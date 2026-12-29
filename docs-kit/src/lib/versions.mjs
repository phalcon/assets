/**
 * The versions of a site: the picker tags, the versions of llms.txt and the
 * banners. Each function takes the values of the site (src/lib/site.mjs of
 * the site): `SITE_TITLE`, `PRODUCT_NAME` (optional), `STABLE_VERSIONS` (the
 * stable releases, newest first), `PRERELEASES` (the versions that are not
 * stable yet, with their tag) and `DEPRECATED` (the versions that are no
 * longer maintained).
 */

/**
 * The name of the software that a version belongs to: the banners, the
 * changelog pages and the version markers use it. It is the title of the site,
 * or `PRODUCT_NAME` when the title names the documentation.
 *
 * @param {{ SITE_TITLE: string, PRODUCT_NAME?: string }} values
 * @returns {string}
 */
export function productName(values) {
  return values.PRODUCT_NAME || values.SITE_TITLE;
}

/**
 * The version that `/` and `/latest/` lead to: the first stable release.
 *
 * @param {{ STABLE_VERSIONS: string[] }} values
 * @returns {string}
 */
export function stableVersion(values) {
  return values.STABLE_VERSIONS[0];
}

/**
 * The picker tag of a version, or undefined.
 *
 * @param {string} version
 * @param {{ STABLE_VERSIONS: string[], PRERELEASES: Record<string, string> }} values
 * @returns {string | undefined}
 */
export function versionTag(version, values) {
  if (version === values.STABLE_VERSIONS[0]) return "latest";
  if (values.STABLE_VERSIONS.includes(version)) return "stable";
  return values.PRERELEASES[version];
}

/**
 * The versions that have a /<version>/llms.txt, in the order of `versions`:
 * each has a group of the kind "version" in `getIndexedTopLevel()` that is
 * not hidden ([...section]/llms.txt.ts skips the hidden groups).
 *
 * @param {string[]} versions - The published versions, newest first.
 * @param {{ slug: string, kind: string, hidden: boolean }[]} groups - The groups of getIndexedTopLevel().
 * @returns {string[]}
 */
export function indexedVersions(versions, groups) {
  const indexed = new Set(groups.filter((group) => group.kind === "version" && !group.hidden).map((group) => group.slug));
  return versions.filter((version) => indexed.has(version));
}

/**
 * The versions of the root /llms.txt, in its order: the first stable
 * version, then the others in the order of `versions` (the newest first).
 * The label has the picker tag of the version, or "deprecated".
 *
 * @param {string[]} versions - The versions that have a /<version>/llms.txt, newest first.
 * @param {{ STABLE_VERSIONS: string[], PRERELEASES: Record<string, string>, DEPRECATED: string[] }} values
 * @returns {{ version: string, label: string }[]}
 */
export function llmsVersions(versions, values) {
  const stable = values.STABLE_VERSIONS[0];
  const ordered = [...versions.filter((version) => version === stable), ...versions.filter((version) => version !== stable)];

  return ordered.map((version) => {
    const tag = values.DEPRECATED.includes(version) ? "deprecated" : versionTag(version, values);
    return { version, label: tag ? `${version} (${tag})` : version };
  });
}

/**
 * The banner of a page of `version`, or null for a stable or a deprecated
 * version.
 *
 * An older version points to the stable release of its own major line when
 * there is one (5.19 → 5.20), otherwise to the newest stable. A deprecated
 * version gets nimbus's own deprecation banner instead, which links the same
 * page of the current version.
 *
 * @param {string} version - The version of the page, e.g. `5.20`.
 * @param {{ SITE_TITLE: string, PRODUCT_NAME?: string, STABLE_VERSIONS: string[], PRERELEASES: Record<string, string>, DEPRECATED: string[] }} values
 * @returns {{ content: string, type: "caution" } | null}
 */
export function versionBanner(version, values) {
  const stable = values.STABLE_VERSIONS;
  if (stable.includes(version) || values.DEPRECATED.includes(version)) return null;
  const major = version.split(".")[0];
  const target = stable.find((candidate) => candidate.split(".")[0] === major) ?? stable[0];
  // Slashless, like every other URL the site hands out; the version root
  // redirects to that version's introduction (the version redirects).
  const link = `<a href="/${target}">${target}</a>`;
  const prerelease = values.PRERELEASES[version];
  if (prerelease) {
    return {
      content:
        `You are reading the documentation for ${productName(values)} <strong>${version}</strong> (${prerelease}). ` +
        `${link} remains the current stable release.`,
      type: "caution",
    };
  }
  return {
    content:
      `You are reading the documentation for ${productName(values)} <strong>${version}</strong>. ` +
      `The current stable release is ${link}.`,
    type: "caution",
  };
}
