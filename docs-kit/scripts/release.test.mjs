import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";

import { workFolder } from "../tests/support.mjs";
import { releaseAddress } from "./checks.mjs";
import { nextVersion, release } from "./release.mjs";
import { releaseNotes } from "./release-notes.mjs";

const CHANGELOG = [
  "# Changelog",
  "",
  "## [Unreleased]",
  "",
  "### Changed",
  "",
  "- `astro` from `~7.3.8` to `~7.4.14`.",
  "",
  "## [2.0.0](https://github.com/phalcon/assets/releases/tag/kit-v2.0.0) (2026-12-05)",
  "",
  "### Added",
  "",
  "- The release workflow.",
  "",
].join("\n");

const CALLER = "    uses: phalcon/assets/.github/workflows/docs-site.yml@TODO-the-commit-of-the-tag # kit-v2.0.0\n";

/** A kit folder with the four release files of version 2.0.0 in a new work folder. */
function kitCopy(name, { changelog = CHANGELOG, caller = CALLER } = {}) {
  const kit = workFolder(name);
  const files = {
    "package.json": '{\n  "name": "@phalcon/docs-kit",\n  "version": "2.0.0",\n  "dependencies": {\n    "astro": "~7.4.14"\n  }\n}\n',
    "CHANGELOG.md": changelog,
    "starter/new/package.json": `{\n  "dependencies": {\n    "@phalcon/docs-kit": "${releaseAddress("2.0.0")}"\n  }\n}\n`,
    "starter/new/docs.yml": caller,
  };
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(kit, file)), { recursive: true });
    writeFileSync(join(kit, file), text);
  }

  return kit;
}

/** The text of a file of the kit folder. */
function read(kit, file) {
  return readFileSync(join(kit, file), "utf8");
}

test("the next version from a kind or a version", () => {
  assert.equal(nextVersion("2.0.0", "minor"), "2.1.0");
  assert.equal(nextVersion("2.0.0", "patch"), "2.0.1");
  assert.equal(nextVersion("2.0.0", "major"), "3.0.0");
  assert.equal(nextVersion("2.0.0", "2.0.5"), "2.0.5");
  assert.throws(() => nextVersion("2.0.0", "2.0.0"), /must be greater than 2\.0\.0/);
  assert.throws(() => nextVersion("2.0.0", "1.9.9"), /must be greater than 2\.0\.0/);
  assert.throws(() => nextVersion("2.0.0", "next"), /X\.Y\.Z, major, minor or patch/);
});

test("the release writes the version, the changelog heading and the starter pins", () => {
  const kit = kitCopy("release-minor");
  const written = release(kit, "minor", "2026-12-09");

  assert.deepEqual(written, [
    "docs-kit/package.json",
    "docs-kit/CHANGELOG.md",
    "docs-kit/starter/new/package.json",
    "docs-kit/starter/new/docs.yml",
  ]);
  assert.equal(JSON.parse(read(kit, "package.json")).version, "2.1.0");
  assert.ok(read(kit, "CHANGELOG.md").includes("## [2.1.0](https://github.com/phalcon/assets/releases/tag/kit-v2.1.0) (2026-12-09)\n"));
  assert.ok(!read(kit, "CHANGELOG.md").includes("## [Unreleased]"));
  assert.equal(JSON.parse(read(kit, "starter/new/package.json")).dependencies["@phalcon/docs-kit"], releaseAddress("2.1.0"));
  assert.ok(read(kit, "starter/new/docs.yml").includes("# kit-v2.1.0\n"));
  assert.notEqual(releaseNotes(read(kit, "CHANGELOG.md"), "2.1.0"), null);
});

test("no release without unreleased entries, and nothing written", () => {
  const empty = "# Changelog\n\n## [Unreleased]\n\n## [2.0.0](https://github.com/phalcon/assets/releases/tag/kit-v2.0.0) (2026-12-05)\n\n- x\n";
  for (const [name, changelog] of [["release-empty", empty], ["release-none", empty.replace("## [Unreleased]\n\n", "")]]) {
    const kit = kitCopy(name, { changelog });

    assert.throws(() => release(kit, "minor", "2026-12-09"), /no unreleased entries in docs-kit\/CHANGELOG\.md/);
    assert.equal(JSON.parse(read(kit, "package.json")).version, "2.0.0");
    assert.equal(read(kit, "CHANGELOG.md"), changelog);
  }
});

test("an old pin that is not one time stops the release, and nothing is written", () => {
  const kit = kitCopy("release-pin", { caller: "    uses: phalcon/assets/.github/workflows/docs-site.yml@TODO # kit-v1.9.0\n" });

  assert.throws(() => release(kit, "minor", "2026-12-09"), /not one time in docs-kit\/starter\/new\/docs\.yml/);
  assert.equal(JSON.parse(read(kit, "package.json")).version, "2.0.0");
  assert.ok(read(kit, "CHANGELOG.md").includes("## [Unreleased]\n"));
});
