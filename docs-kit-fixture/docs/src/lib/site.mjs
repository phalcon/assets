/**
 * The values of the site. The docs kit reads them (the nimbus config, the
 * banners, the version picker, the web app manifest, the social cards and
 * their checks, the changelog pages). This file has values only.
 */

/** The name of the docs (the nimbus `title`). */
export const SITE_TITLE = "Phalcon Kit Fixture";

/** The package of the mark after the name in the nav: the fixture builds the nav with a mark. */
export const SITE_MARK = "talon";

/** The description of the docs (the nimbus `description`). A page can have its own. */
export const SITE_DESCRIPTION = "The fixture site of the Phalcon docs kit: each change of the kit builds and checks it.";

/** The name of the web app manifest: the site part only, so that a home screen does not cut it. */
export const SITE_SHORT_NAME = "Fixture";

/** The address of the site. */
export const SITE_URL = "https://fixture.example.invalid";

/** The repository of the site: the GitHub link of the nav and the address of the social cards. */
export const REPOSITORY = "https://github.com/phalcon/assets";

/** The alternative text of the social image. */
export const SOCIAL_IMAGE_ALT = "Phalcon Kit Fixture documentation preview";

/** A GA4 measurement id, or empty for no analytics. */
export const GOOGLE_ANALYTICS_ID = "";

/** The texts of the social cards; the title and the tagline are the ones of the site card (og.png). */
export const CARD = {
  kicker: "Phalcon · Fixture",
  pills: ["fixture.example.invalid"],
  text: "The fixture of the Phalcon docs kit.",
  title: "fixture",
  tagline: "the fixture of the docs kit.",
};

/** The stable releases, newest first. The first one is where `/` and `/latest/` lead. */
export const STABLE_VERSIONS = ["1.0"];

/** Versions that are published but not stable yet, with their tag. */
export const PRERELEASES = { "2.0": "RC" };

/** Versions that are no longer maintained. */
export const DEPRECATED = ["0.9", "0"];

/** The changelog of the repository (paths from the repository root, newest first). */
export const CHANGELOG = {
  repository: "https://github.com/phalcon/assets",
  branch: "master",
  files: ["CHANGELOG.md"],
};
