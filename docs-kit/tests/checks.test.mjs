import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { siteChecks } from "../scripts/checks.mjs";
import { fixtureRepositoryCopy } from "./support.mjs";

const KIT = fileURLToPath(new URL("../", import.meta.url));
const COMMAND = join(KIT, "bin/docs-kit.mjs");

/** A copy of the fixture repository with the generated files of its site. Returns the folder of the site. */
function registeredSite(name) {
  const site = fixtureRepositoryCopy(name);
  const result = spawnSync(process.execPath, [COMMAND, "register"], { cwd: site, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);

  return site;
}

/** The problems of one check. */
async function problemsOf(site, name) {
  return (await siteChecks(site, KIT)).find((check) => check.name === name).problems;
}

test("a synced fixture has no problem", async () => {
  const site = registeredSite("checks-clean");

  assert.deepEqual(
    (await siteChecks(site, KIT)).filter((check) => check.problems.length > 0),
    [],
  );
});

test("a changed tsconfig.json is a starter problem", async () => {
  const site = registeredSite("checks-starter");
  writeFileSync(join(site, "tsconfig.json"), "{}\n");

  const problems = await problemsOf(site, "starter");

  assert.equal(problems.length, 1);
  assert.match(problems[0], /tsconfig\.json/);
  assert.match(problems[0], /run docs-kit sync/);
});

test("the pin check skips a kit from a folder", async () => {
  const site = registeredSite("checks-pin-folder");
  const pin = (await siteChecks(site, KIT)).find((check) => check.name === "pin");

  assert.deepEqual(pin.problems, []);
  assert.deepEqual(pin.notes, ["the workflow pin is not checked: the kit comes from a folder"]);
});

test("a pin that does not match is a problem", async () => {
  const site = registeredSite("checks-pin");
  const manifest = JSON.parse(readFileSync(join(site, "package.json"), "utf8"));
  manifest.dependencies["@phalcon/docs-kit"] = "github:phalcon/assets#kit-v1.0.0&path:/docs-kit";
  writeFileSync(join(site, "package.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  const caller = join(site, "../.github/workflows/docs.yml");
  writeFileSync(caller, readFileSync(caller, "utf8").replace("# kit-v1.0.0", "# kit-v0.9.0"));

  const problems = await problemsOf(site, "pin");

  assert.equal(problems.length, 1);
  assert.match(problems[0], /kit-v0\.9\.0/);
  assert.match(problems[0], /kit-v1\.0\.0/);
});

test("a token used by the kit and missing in tokens.css is a problem", async () => {
  const site = registeredSite("checks-tokens");
  const tokens = join(site, "src/styles/tokens.css");
  writeFileSync(tokens, readFileSync(tokens, "utf8").replace(/^\s*--ph-night-950:[^;]*;$/m, ""));

  const problems = await problemsOf(site, "tokens");

  assert.ok(problems.some((problem) => problem.includes("--ph-night-950")), problems.join("\n"));
});

test("a version whose sidebar does not end with the changelog is a problem", async () => {
  const site = registeredSite("checks-changelog");
  const sidebar = join(site, "src/sidebar/1.0.mjs");
  writeFileSync(sidebar, readFileSync(sidebar, "utf8").replace(/,\s*\{\s*"label": "Changelog",\s*"link": "\/1\.0\/changelog"\s*\}/, ""));

  const problems = await problemsOf(site, "changelog");

  assert.deepEqual(problems, ["1.0: the last link of the sidebar is not the changelog page (/1.0/changelog)"]);
});

test("a repository .gitignore without the generated files is a problem", async () => {
  const site = registeredSite("checks-gitignore");
  writeFileSync(join(site, "../.gitignore"), "docs/node_modules/\n");

  const problems = await problemsOf(site, "gitignore");

  assert.ok(problems.some((problem) => problem.includes("docs/src/pages/")), problems.join("\n"));
});
