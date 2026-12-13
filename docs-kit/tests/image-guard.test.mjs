import assert from "node:assert/strict";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

import { kitIntegration } from "../config.mjs";
import { fixtureCopy } from "./support.mjs";

/** Runs the config hook of the kit integration, as a build or a dev run does first. */
function setup(site, values) {
  const hook = kitIntegration(pathToFileURL(`${site}/`), values).hooks["astro:config:setup"];

  hook({ injectRoute: () => {}, updateConfig: () => {} });
}

test("a build or a dev run stops when a copy of the nav or the footer is missing", () => {
  // With no copy, the nav and the footer show a broken image with no error (alt="").
  const site = fixtureCopy("guard-missing");
  rmSync(join(site, "public/falcon.svg"));

  assert.throws(() => setup(site, { SITE_MARK: "talon" }), /^Error: docs-kit: public\/falcon\.svg does not exist: run docs-kit tokens$/);
});

test("a build or a dev run stops when the mark value is not a package name", () => {
  const site = fixtureCopy("guard-bad-mark");

  assert.throws(() => setup(site, { SITE_MARK: "../x" }), /SITE_MARK "\.\.\/x" is not a package name/);
});

test("a build or a dev run with the copies goes on", () => {
  const site = fixtureCopy("guard-copies");

  assert.doesNotThrow(() => setup(site, { SITE_MARK: "talon" }));
  assert.doesNotThrow(() => setup(site, {}));
});
