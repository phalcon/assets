import assert from "node:assert/strict";
import { test } from "node:test";

import { siteMark } from "./site-nav.mjs";

test("the mark of a site is the mark of its package on assets.phalcon.io", () => {
  assert.equal(siteMark({ SITE_MARK: "talon" }), "https://assets.phalcon.io/phalcon/images/svg/talon-mark.svg");
});

test("a site with no mark value, or an empty one, has no mark", () => {
  assert.equal(siteMark({}), null);
  assert.equal(siteMark({ SITE_MARK: "" }), null);
});
