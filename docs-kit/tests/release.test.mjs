// The release of a kit version: a new site pins the release file of the kit
// version, and the kit changelog has the notes of the release.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { releaseAddress } from "../scripts/checks.mjs";
import { releaseNotes } from "../scripts/release-notes.mjs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("a new site pins the release of the kit version", () => {
  const version = JSON.parse(read("../package.json")).version;
  const starter = JSON.parse(read("../starter/new/package.json"));

  assert.equal(starter.dependencies["@phalcon/docs-kit"], releaseAddress(version));
  assert.ok(read("../starter/new/docs.yml").includes(`# kit-v${version}\n`), "the caller comment");
});

test("the kit changelog has a section for the kit version", () => {
  const version = JSON.parse(read("../package.json")).version;

  assert.notEqual(releaseNotes(read("../CHANGELOG.md"), version), null);
});
