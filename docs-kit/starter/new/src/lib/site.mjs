/**
 * The values of the site. The docs kit reads them (the nimbus config, the
 * banners, the version picker, the web app manifest, the social cards and
 * their checks, the changelog pages). This file has values only.
 */

/** The name of the docs (the nimbus `title`). */
export const SITE_TITLE = "Phalcon TODO";

/** The package of the mark after the name in the nav (`talon`: talon-mark.svg of assets.phalcon.io), or empty for none. */
export const SITE_MARK = "";

/** The description of the docs (the nimbus `description`). A page can have its own. */
export const SITE_DESCRIPTION = "TODO: one sentence on the package.";

/** The name of the web app manifest: the site part only, so that a home screen does not cut it. */
export const SITE_SHORT_NAME = "TODO";

/** The address of the site. */
export const SITE_URL = "https://TODO.phalcon.io";

/** The repository of the site: the GitHub link of the nav and the address of the social cards. */
export const REPOSITORY = "https://github.com/phalcon/TODO";

/** The alternative text of the social image. */
export const SOCIAL_IMAGE_ALT = "Phalcon TODO documentation preview";

/** A GA4 measurement id, or empty for no analytics. */
export const GOOGLE_ANALYTICS_ID = "";

/** The texts of the social cards; the title and the tagline are the ones of the site card (og.png). */
export const CARD = {
  kicker: "Phalcon · TODO",
  pills: ["TODO.phalcon.io"],
  text: "The documentation of Phalcon TODO.",
  title: "TODO",
  tagline: "TODO: the tagline of the GitHub card.",
};

/** The stable releases, newest first. The first one is where `/` and `/latest/` lead. */
export const STABLE_VERSIONS = ["1.0"];

/** Versions that are published but not stable yet, with their tag. */
export const PRERELEASES = {};

/** Versions that are no longer maintained. */
export const DEPRECATED = [];

/** The changelog of the repository (paths from the repository root, newest first). */
export const CHANGELOG = {
  repository: "https://github.com/phalcon/TODO",
  branch: "master",
  files: ["CHANGELOG.md"],
};
