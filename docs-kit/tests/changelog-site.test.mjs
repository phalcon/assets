import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { writeChangelog } from "../scripts/changelog-site.mjs";
import { SiteError } from "../scripts/site.mjs";
import { fixtureRepositoryCopy } from "./support.mjs";

const COMMAND = fileURLToPath(new URL("../bin/docs-kit.mjs", import.meta.url));
const ADDRESS = "https://raw.githubusercontent.com/phalcon/one/master/CHANGELOG-1.md";

/** The changelog of another repository: the second form of CHANGELOG, a list with one entry for each major. */
const LIST = '[{ major: "1", repository: "https://github.com/phalcon/one", branch: "master", file: "CHANGELOG-1.md" }]';

const UNRELEASED = "## [Unreleased](https://github.com/phalcon/one) (2026-xx-xx)\n\n- Later.\n";
const ok = async () => ({ ok: true, status: 200, text: async () => `${UNRELEASED}\n## [1.0.0](https://github.com/phalcon/one) (2026-01-01)\n\n- One.\n` });
const notFound = async () => ({ ok: false, status: 404, text: async () => "" });
const noRelease = async () => ({ ok: true, status: 200, text: async () => UNRELEASED });
const noNetwork = async () => {
  throw new TypeError("fetch failed");
};

/** A registered fixture site with this CHANGELOG (or its own) and no changelog page. */
function siteWith(name, changelog) {
  const site = fixtureRepositoryCopy(`changelog-site-${name}`);
  const values = join(site, "src/lib/site.mjs");
  if (changelog) {
    writeFileSync(values, readFileSync(values, "utf8").replace(/export const CHANGELOG = \{[^}]*\};/, `export const CHANGELOG = ${changelog};`));
  }
  assert.equal(spawnSync(process.execPath, [COMMAND, "register"], { cwd: site }).status, 0);
  for (const version of ["2.0", "1.0", "0.9", "0"]) {
    rmSync(pageOf(site, version), { force: true });
  }

  return site;
}

const pageOf = (site, version) => join(site, `src/content/docs-${version}/changelog.md`);

test("the files of the repository give a page to each version", async () => {
  const site = siteWith("files");

  await writeChangelog(site);

  for (const version of ["2.0", "1.0", "0.9", "0"]) {
    assert.match(readFileSync(pageOf(site, version), "utf8"), /^title: "Changelog"$/m, version);
  }
});

test("a list of files gives a page to each version of its major, and to no other version", async () => {
  const site = siteWith("list", LIST);

  await writeChangelog(site, { fetchImpl: ok });

  const page = readFileSync(pageOf(site, "1.0"), "utf8");
  assert.match(page, /^## \[1\.0\.0\]/m);
  assert.doesNotMatch(page, /Later/);
  assert.equal(existsSync(pageOf(site, "2.0")), false);
});

test("a failed download with no earlier page stops, and names the address", async () => {
  const site = siteWith("stop", LIST);
  const stops = (fetchImpl, message) =>
    assert.rejects(writeChangelog(site, { fetchImpl }), (error) => error instanceof SiteError && error.message.includes(message));

  await stops(notFound, `Cannot get ${ADDRESS}: HTTP 404`);
  await stops(noRelease, `No release in ${ADDRESS}`);
  await stops(noNetwork, `Cannot get ${ADDRESS}: fetch failed`);
  assert.equal(existsSync(pageOf(site, "1.0")), false);
});

test("a failed download, or a file with no release, keeps the earlier pages and gives a warning", async () => {
  const site = siteWith("keep", LIST);
  const warnings = [];
  writeFileSync(pageOf(site, "1.0"), "earlier");

  for (const fetchImpl of [notFound, noRelease, noNetwork]) {
    await writeChangelog(site, { fetchImpl, warn: (message) => warnings.push(message) });
  }

  assert.equal(readFileSync(pageOf(site, "1.0"), "utf8"), "earlier");
  assert.equal(warnings.length, 3);
  assert.ok(warnings.every((message) => message.includes(ADDRESS)));
});
