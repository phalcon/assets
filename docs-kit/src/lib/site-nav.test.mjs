import assert from "node:assert/strict";
import { test } from "node:test";

import { siteMark } from "./site-nav.mjs";

test("the mark of a site is the copy of the mark of its package in the site", () => {
  // docs-kit tokens copies the mark into public/ of the site: the browser does not load it from assets.phalcon.io.
  assert.equal(siteMark({ SITE_MARK: "talon" }), "/talon-mark.svg");
});

test("a site with no mark value, or an empty one, has no mark", () => {
  assert.equal(siteMark({}), null);
  assert.equal(siteMark({ SITE_MARK: "" }), null);
});
