import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { fixtureCopy, fixtureRepositoryCopy, workFolder } from "./support.mjs";

const COMMAND = fileURLToPath(new URL("../bin/docs-kit.mjs", import.meta.url));
/** The phalcon folder of phalcon/assets: the files that assets.phalcon.io serves. */
const PHALCON = fileURLToPath(new URL("../../public/phalcon/", import.meta.url));
const REGISTER_FIXTURE = fileURLToPath(new URL("../scripts/fixtures/register/", import.meta.url));

/** Runs the command in `cwd`. */
function run(args, cwd) {
  return spawnSync(process.execPath, [COMMAND, ...args], { cwd, encoding: "utf8" });
}

test("the command stops with a message outside a site", () => {
  const folder = workFolder("no-site");
  const result = run(["register"], folder);

  assert.equal(result.status, 2);
  assert.equal(result.stderr, `docs-kit: no site in ${folder} (src/lib/site.mjs not found)\n`);
  assert.doesNotMatch(result.stderr, /^\s+at /m, "no stack trace");
});

test("a site.mjs that does not load stops the command with a message", () => {
  const site = fixtureCopy("site-load-error");
  writeFileSync(join(site, "src/lib/site.mjs"), "export const SITE_TITLE = ;\n");

  const result = run(["tokens", "--from", PHALCON], site);

  assert.equal(result.status, 2);
  assert.match(result.stderr, /^docs-kit: src\/lib\/site\.mjs of .+ does not load: /);
  assert.doesNotMatch(result.stderr, /^\s+at /m, "no stack trace");
});

test("in GitHub Actions, docs-kit test prints a note of a check as a warning", () => {
  // The image copies of the fixture copy are not committed (the work folder is ignored by git): a note.
  const site = fixtureRepositoryCopy("test-notes");
  assert.equal(run(["register"], site).status, 0);

  const result = spawnSync(process.execPath, [COMMAND, "test"], { cwd: site, encoding: "utf8", env: { ...process.env, GITHUB_ACTIONS: "true" } });

  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /^::warning title=docs-kit test::images: public\/falcon\.svg is not committed: /m);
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

test("a command that needs the generated files stops with a message before register", () => {
  const site = workFolder("no-register");
  cpSync(REGISTER_FIXTURE, site, { recursive: true });
  mkdirSync(join(site, "src/lib"), { recursive: true });
  writeFileSync(join(site, "src/lib/site.mjs"), 'export const SITE_TITLE = "Register Test";\n');

  const result = run(["changelog"], site);

  assert.equal(result.status, 2);
  assert.equal(result.stderr, `docs-kit: no generated files in ${site} (src/versions.generated.mjs not found): run docs-kit register first\n`);
  assert.doesNotMatch(result.stderr, /^\s+at /m, "no stack trace");
});
