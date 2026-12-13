import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { workFolder } from "./support.mjs";

const SCRIPT = fileURLToPath(new URL("../scripts/check-sites.mjs", import.meta.url));

/** Runs the site checks with a site list of these entries. */
function checkSites(name, sites, args = []) {
  const folder = workFolder(name);
  const list = join(folder, "sites.json");
  writeFileSync(list, `${JSON.stringify(sites)}\n`);

  return spawnSync(process.execPath, [SCRIPT, "--sites", list, ...args], { encoding: "utf8", env: { ...process.env, GITHUB_STEP_SUMMARY: "" } });
}

test("an empty site list passes with no work", () => {
  const result = checkSites("check-sites-empty", []);

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^no site to check$/m);
});

test("an unknown name is an error", () => {
  const result = checkSites("check-sites-unknown", [{ name: "crest", repository: "phalcon/crest", folder: "docs" }], ["migrations"]);

  assert.equal(result.status, 2);
  assert.match(result.stderr, /unknown site: migrations/);
});

test("the gate writes the shared files of this kit and removes the pinned install before it installs this kit", async () => {
  // pnpm reads pnpm-workspace.yaml (the packages it links into the site) only at install, and a changed
  // setting makes it ask to remove node_modules, which it cannot do with no terminal.
  const { sitePlan } = await import("../scripts/check-sites.mjs");
  const labels = sitePlan({ name: "crest", repository: "phalcon/crest", folder: "docs" }).gate.map(([label]) => label);

  assert.ok(labels.indexOf("sync with this kit") >= 0, labels.join(", "));
  assert.ok(labels.indexOf("sync with this kit") < labels.indexOf("install with this kit"), labels.join(", "));
  assert.ok(labels.indexOf("remove the pinned install") < labels.indexOf("install with this kit"), labels.join(", "));
});

test("the gate gets the live copies from this work tree after the install and before the build", async () => {
  // The docs workflow runs docs-kit tokens before the test and the build: a new live copy of a kit version (as
  // public/falcon.svg of 2.5.1) is not in the site before that version.
  const { sitePlan } = await import("../scripts/check-sites.mjs");
  const gate = sitePlan({ name: "crest", repository: "phalcon/crest", folder: "docs" }, "/repo/docs-kit").gate;
  const labels = gate.map(([label]) => label);
  const tokens = gate.find(([label]) => label === "the live copies of this work tree");

  assert.deepEqual(tokens?.slice(1), ["pnpm", ["exec", "docs-kit", "tokens", "--from", "/repo/public/phalcon"]]);
  assert.ok(labels.indexOf("install with this kit") < labels.indexOf("the live copies of this work tree"), labels.join(", "));
  assert.ok(labels.indexOf("the live copies of this work tree") < labels.indexOf("build"), labels.join(", "));
});

test("the build on the pinned kit is kept outside the site, where Tailwind does not scan it", async () => {
  const { sitePlan } = await import("../scripts/check-sites.mjs");
  const plan = sitePlan({ name: "crest", repository: "phalcon/crest", folder: "docs" });

  assert.ok(!plan.pinnedDist.startsWith(`${plan.clone}/`), plan.pinnedDist);
});

test("packKit packs the files of the kit into one file", async () => {
  const { packKit } = await import("../scripts/check-sites.mjs");
  const folder = workFolder("check-sites-pack");
  const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

  const file = packKit(fileURLToPath(new URL("../", import.meta.url)), folder);
  const names = spawnSync("tar", ["-tzf", file], { encoding: "utf8" }).stdout.split("\n");

  assert.equal(file, join(folder, `phalcon-docs-kit-${version}.tgz`));
  assert.ok(names.includes("package/bin/docs-kit.mjs"), "the program");
  assert.ok(!names.some((name) => name.startsWith("package/tests/")), "no tests");
});
