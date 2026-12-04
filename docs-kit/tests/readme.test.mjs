// The guides must let a person do the work from them alone: the order of the
// steps of a new site and of a move, the nimbus update and the release.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

/**
 * The text of a section: from its heading to the next heading of the same
 * level, or, for a part that starts with a bold label, to the next bold label
 * at the start of a line.
 */
function section(text, heading) {
  const start = text.indexOf(heading);
  assert.ok(start >= 0, `no section ${heading}`);
  const next = heading.startsWith("#") ? `\n${heading.match(/^#+/)[0]} ` : "\n**";
  const end = text.indexOf(next, start + heading.length);

  return text.slice(start, end < 0 ? undefined : end);
}

test("a new site and a move write the shared files before the first install", () => {
  // pnpm reads pnpm-workspace.yaml (the packages that it links into the site) only at install.
  const guide = read("../README.md");

  for (const heading of ["## A new site", "## Move a site to the kit"]) {
    const steps = section(guide, heading);
    const shared = steps.indexOf("starter/shared/");

    assert.ok(shared >= 0, `${heading}: the shared files`);
    assert.ok(shared < steps.indexOf("pnpm install"), `${heading}: the shared files come before the install`);
  }
});

test("the nimbus update refreshes and commits the lock files of the kit and of the fixture", () => {
  // The fixture lock records the dependencies of the kit; with an old lock, the fixture builds on the old nimbus.
  const update = section(read("../../README.md"), "**Update nimbus-docs.**");

  assert.ok(update.includes("docs-kit/run --in docs-kit-fixture/docs pnpm install"), "the install of the fixture");
  assert.ok(update.includes("docs-kit-fixture/docs/pnpm-lock.yaml"), "the fixture lock");
  assert.ok(update.includes("docs-kit/pnpm-lock.yaml"), "the kit lock");
});

test("the release names the commit of the tag, the pins of the starter and the date of the changelog", () => {
  const release = section(read("../../README.md"), "**Release a kit version.**");

  assert.ok(release.includes("git rev-parse kit-vX.Y.Z^{commit}"), "the commit of the tag");
  assert.ok(release.includes("starter/new/package.json"), "the pin of the starter package");
  assert.ok(release.includes("starter/new/docs.yml"), "the pin of the starter caller");
  assert.ok(release.includes("(unreleased)"), "the date of the changelog");
});
