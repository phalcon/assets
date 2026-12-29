/**
 * The markers of the versions: `<Since v="6.1" />` and
 * `<Since v="6.1" type="changed" />` (src/components/Since.astro).
 *
 * A folder with only a major number (docs-6) covers all its minors. A text
 * with no marker is correct for all the minors of its folder.
 */

/** The text of each type of marker. */
const LABELS = {
  added: (v) => `${v}+`,
  changed: (v) => `Changed in ${v}`,
};

/**
 * @param {{ v?: string, type?: string }} props
 * @returns {string} The text of the marker, for example `6.1+`.
 */
export function sinceLabel({ v, type = "added" }) {
  if (!/^\d+\.\d+$/.test(v ?? "")) {
    throw new Error(`<Since>: "${v}" is not a version with a major and a minor, for example "6.1"`);
  }

  if (!Object.hasOwn(LABELS, type)) {
    throw new Error(`<Since>: "${type}" is not a type: ${Object.keys(LABELS).join(", ")}`);
  }

  return LABELS[type](v);
}

/**
 * The marker in the Markdown copy of a page. nimbus drops a component that
 * has no Markdown renderer.
 *
 * @param {{ attrs: Record<string, string | boolean>, children: string }} context
 * @returns {string}
 */
export function sinceMarkdown({ attrs }) {
  return `(${sinceLabel(attrs)})`;
}

/** The newest minor of a major in a list of releases, or -1. With no list, each minor is correct. */
function latestMinor(major, releases) {
  if (!releases) {
    return Infinity;
  }

  const minors = releases
    .filter(({ version, status }) => status !== "preview" && version.split(".")[0] === major)
    .map(({ version }) => Number(version.split(".")[1]));

  return Math.max(-1, ...minors);
}

/**
 * The markers of a page that its folder cannot have: a wrong version or type,
 * a version that is newer than the folder (docs-6.1), the version of another
 * major (docs-6), or a minor that is not released.
 *
 * @param {string} text the MDX text of the page
 * @param {string} folder the version of the folder, for example "6" or "6.1"
 * @param {{ releases?: { version: string, status?: string }[] }} [options] `releases`: the releases of the product, for
 *   a folder with only a major number
 * @returns {string[]}
 */
export function sinceProblems(text, folder, { releases } = {}) {
  const [major, folderMinor] = folder.split(".");
  const latest = latestMinor(major, releases);

  return [...text.matchAll(/<Since\b([^>]*)>/g)].flatMap(([marker, attributes]) => {
    const props = Object.fromEntries([...attributes.matchAll(/(\w+)="([^"]*)"/g)].map(([, name, value]) => [name, value]));

    try {
      sinceLabel(props);
    } catch (error) {
      return [error.message];
    }

    const [markerMajor, minor] = props.v.split(".");

    if (folderMinor !== undefined) {
      const newer = Number(markerMajor) - Number(major) || Number(minor) - Number(folderMinor);

      return newer > 0 ? [`${marker} is newer than the folder ${folder}`] : [];
    }

    if (markerMajor !== major) {
      return [`${marker} is not a version of v${major}`];
    }

    return Number(minor) > latest ? [`${marker} is not released`] : [];
  });
}
