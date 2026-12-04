import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { newVersion } from "../scripts/new-version.mjs";
import { fixtureCopy } from "./support.mjs";

const read = (site, file) => readFileSync(join(site, file), "utf8");

test("new-version copies the pages and the sidebar of a version, with the links of the new version", () => {
  const site = fixtureCopy("new-version");

  newVersion(site, "1.0", "1.1");

  assert.match(read(site, "src/content/docs-1.1/introduction.mdx"), /\(\/1\.1\/components\)/);
  assert.doesNotMatch(read(site, "src/content/docs-1.1/introduction.mdx"), /\/1\.0\//);
  assert.match(read(site, "src/sidebar/1.1.mjs"), /"link": "\/1\.1\/introduction"/);
  assert.doesNotMatch(read(site, "src/sidebar/1.1.mjs"), /\/1\.0\//);
  assert.match(read(site, "src/content/docs-1.0/introduction.mdx"), /\(\/1\.0\/components\)/, "the old version does not change");
});

test("new-version stops when the new version exists", () => {
  const site = fixtureCopy("new-version-exists");

  assert.throws(() => newVersion(site, "1.0", "2.0"), /src\/content\/docs-2\.0 exists already/);
});

test("new-version stops when the version to copy does not exist", () => {
  const site = fixtureCopy("new-version-missing");

  assert.throws(() => newVersion(site, "7.0", "7.1"), /src\/content\/docs-7\.0 does not exist/);
});
