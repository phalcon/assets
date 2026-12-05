import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { releaseNotes } from "../scripts/release-notes.mjs";

const SCRIPT = fileURLToPath(new URL("../scripts/release-notes.mjs", import.meta.url));

const CHANGELOG = [
  "# Changelog", "", "Intro [keep][keep].", "",
  "## [2.0.0](https://example.com/kit-v2.0.0) (unreleased)", "", "### Changed", "", "- The new form. [#1](https://example.com/1)", "",
  "## [1.0.0](https://example.com/kit-v1.0.0) (2026-12-05)", "", "### Added", "", "- The kit.", "",
  "[keep]: https://keepachangelog.com/en/1.1.0/", "",
].join("\n");

test("the notes of a version are its section without the heading", () => {
  const notes = releaseNotes(CHANGELOG, "2.0.0");

  assert.match(notes, /^### Changed\n\n- The new form\. \[#1\]\(https:\/\/example\.com\/1\)\n/);
  assert.doesNotMatch(notes, /## \[2\.0\.0\]/);
  assert.doesNotMatch(notes, /The kit\./);
});

test("a version with no section has no notes", () => {
  assert.equal(releaseNotes(CHANGELOG, "3.0.0"), null);
});

test("the command prints the notes of a kit version, and fails for a version with no section", () => {
  const found = spawnSync(process.execPath, [SCRIPT, "1.0.0"], { encoding: "utf8" });
  const missing = spawnSync(process.execPath, [SCRIPT, "9.9.9"], { encoding: "utf8" });

  assert.equal(found.status, 0, found.stderr);
  assert.match(found.stdout, /The docs kit/);
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /no section for 9\.9\.9 in docs-kit\/CHANGELOG\.md/);
});
