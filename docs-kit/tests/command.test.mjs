import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const COMMAND = fileURLToPath(new URL("../bin/docs-kit.mjs", import.meta.url));
const REGISTER_FIXTURE = fileURLToPath(new URL("../scripts/fixtures/register/", import.meta.url));
// The work folder of the tests: .tmp/work/ of the assets repository (ignored by git).
const WORK = fileURLToPath(new URL("../../.tmp/work/docs-kit-tests/", import.meta.url));

/** Runs the command in `cwd`. */
function run(args, cwd) {
  return spawnSync(process.execPath, [COMMAND, ...args], { cwd, encoding: "utf8" });
}

/** A new, empty work folder for one test. */
function workFolder(name) {
  const folder = join(WORK, name);
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });

  return folder;
}

test("the command stops with a message outside a site", () => {
  const folder = workFolder("no-site");
  const result = run(["register"], folder);

  assert.equal(result.status, 2);
  assert.equal(result.stderr, `docs-kit: no site in ${folder} (src/lib/site.mjs not found)\n`);
  assert.doesNotMatch(result.stderr, /^\s+at /m, "no stack trace");
});

test("an unknown command prints the usage and exits 2", () => {
  const result = run(["no-such-command"], workFolder("unknown"));

  assert.equal(result.status, 2);
  assert.match(result.stderr, /^Usage: docs-kit <command>/);
});

test("register removes the routes of a removed version", () => {
  const site = workFolder("register");
  cpSync(REGISTER_FIXTURE, site, { recursive: true });
  mkdirSync(join(site, "src/lib"), { recursive: true });
  writeFileSync(join(site, "src/lib/site.mjs"), 'export const SITE_TITLE = "Register Test";\n');
  mkdirSync(join(site, "src/pages/9.9"), { recursive: true });
  writeFileSync(join(site, "src/pages/9.9/[...slug].astro"), "---\n---\n");

  const result = run(["register"], site);

  assert.equal(result.status, 0, result.stderr);
  assert.equal(existsSync(join(site, "src/pages/9.9")), false, "the routes of 9.9 are gone");
  assert.equal(existsSync(join(site, "src/pages/6.0/[...slug].astro")), true, "the routes of 6.0 are written");
  assert.equal(existsSync(join(site, "src/components.ts")), true, "the component list is written");
});
