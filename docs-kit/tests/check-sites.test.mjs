import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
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
