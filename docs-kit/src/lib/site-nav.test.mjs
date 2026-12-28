import assert from "node:assert/strict";
import { test } from "node:test";

import { navTitle, siteImages, siteMark } from "./site-nav.mjs";

test("the name in the nav is SITE_NAV_TITLE, or the title of the site", () => {
  assert.equal(navTitle({ SITE_TITLE: "Phalcon Crest" }), "Phalcon Crest");
  assert.equal(navTitle({ SITE_TITLE: "Phalcon Crest", SITE_NAV_TITLE: "" }), "Phalcon Crest");
  assert.equal(navTitle({ SITE_TITLE: "Phalcon Documentation", SITE_NAV_TITLE: "Phalcon Docs" }), "Phalcon Docs");
});

test("the mark of a site is the copy of the mark of its package in the site", () => {
  // docs-kit tokens copies the mark into public/ of the site: the browser does not load it from assets.phalcon.io.
  assert.equal(siteMark({ SITE_MARK: "talon" }), "/talon-mark.svg");
});

test("a site with no mark value, or an empty one, has no mark", () => {
  assert.equal(siteMark({}), null);
  assert.equal(siteMark({ SITE_MARK: "" }), null);
});

test("a mark value that is not a package name has no mark", () => {
  // A package name: lowercase letters, digits and hyphens. "../x" would put the copy outside public/.
  for (const value of ["../x", "a/b", "Talon", "tal on", "-x"]) {
    assert.equal(siteMark({ SITE_MARK: value }), null, value);
  }
});

test("the copies of a site are the falcon and the file of the mark that the nav shows", () => {
  const values = { SITE_MARK: "talon" };

  assert.deepEqual(siteImages(values), ["falcon.svg", "talon-mark.svg"]);
  assert.ok(siteImages(values).map((file) => `/${file}`).includes(siteMark(values)));
  assert.deepEqual(siteImages({}), ["falcon.svg"]);
  assert.deepEqual(siteImages({ SITE_MARK: "../x" }), ["falcon.svg"]);
});
