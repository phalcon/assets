import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { releaseAddress, siteChecks } from "../scripts/checks.mjs";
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

/** Writes the kit specifier into package.json of the site. */
function setKit(site, specifier) {
  const manifest = JSON.parse(readFileSync(join(site, "package.json"), "utf8"));
  manifest.dependencies["@phalcon/docs-kit"] = specifier;
  writeFileSync(join(site, "package.json"), `${JSON.stringify(manifest, null, 2)}\n`);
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
  setKit(site, "https://github.com/phalcon/assets/releases/download/kit-v1.0.0/phalcon-docs-kit-1.0.0.tgz");
  const caller = join(site, "../.github/workflows/docs.yml");
  writeFileSync(caller, readFileSync(caller, "utf8").replace("# kit-v1.0.0", "# kit-v0.9.0"));

  const problems = await problemsOf(site, "pin");

  assert.equal(problems.length, 1);
  assert.match(problems[0], /kit-v0\.9\.0/);
  assert.match(problems[0], /kit-v1\.0\.0/);
});

test("a release address with the tag of the caller has no pin problem", async () => {
  const site = registeredSite("checks-pin-release");
  setKit(site, releaseAddress("1.0.0"));

  assert.deepEqual(await problemsOf(site, "pin"), []);
});

test("the github: form of the kit is a problem that names the release address", async () => {
  const site = registeredSite("checks-pin-github");
  setKit(site, "github:phalcon/assets#kit-v1.0.0&path:/docs-kit");

  const problems = await problemsOf(site, "pin");

  assert.equal(problems.length, 1);
  assert.match(problems[0], /releases\/download\/kit-vX\.Y\.Z\/phalcon-docs-kit-X\.Y\.Z\.tgz/);
});

test("a release address whose file is not the version of its tag is a problem", async () => {
  const site = registeredSite("checks-pin-file");
  setKit(site, "https://github.com/phalcon/assets/releases/download/kit-v1.0.0/phalcon-docs-kit-0.9.0.tgz");

  assert.equal((await problemsOf(site, "pin")).length, 1);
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

test("a changelog release heading that the pages cannot read is a changelog problem", async () => {
  const site = registeredSite("checks-changelog-format");
  const changelog = join(site, "../CHANGELOG.md");
  writeFileSync(
    changelog,
    readFileSync(changelog, "utf8").replace("## [1.0.0](https://github.com/phalcon/assets/releases/tag/v1.0.0) (2026-12-01)", "## Version 1.0.0"),
  );

  // The count check passes: the reader puts the release into [Unreleased].
  assert.deepEqual(await problemsOf(site, "changelog"), [
    'CHANGELOG.md:11: a second-level heading that is not "## [Unreleased]" or "## [X.Y.Z](https://github.com/phalcon/assets/releases/tag/vX.Y.Z) (YYYY-MM-DD)": ## Version 1.0.0',
  ]);
});

test("a missing copy of the falcon or of the mark is an images problem", async () => {
  const site = registeredSite("checks-images-missing");
  rmSync(join(site, "public/falcon.svg"));
  rmSync(join(site, "public/talon-mark.svg"));

  assert.deepEqual(await problemsOf(site, "images"), [
    "public/falcon.svg does not exist: run docs-kit tokens",
    "public/talon-mark.svg does not exist: run docs-kit tokens",
  ]);
});

test("a copy of the mark that is not a safe SVG is an images problem", async () => {
  const site = registeredSite("checks-images-script");
  writeFileSync(join(site, "public/talon-mark.svg"), '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>\n');

  assert.deepEqual(await problemsOf(site, "images"), ["public/talon-mark.svg: the file has a script"]);
});

test("a site with no mark needs no copy of a mark", async () => {
  const site = registeredSite("checks-images-no-mark");
  const values = join(site, "src/lib/site.mjs");
  writeFileSync(values, readFileSync(values, "utf8").replace('SITE_MARK = "talon"', 'SITE_MARK = ""'));
  rmSync(join(site, "public/talon-mark.svg"));

  assert.deepEqual(await problemsOf(site, "images"), []);
});

test("a mark value that is not a package name is an images problem", async () => {
  const site = registeredSite("checks-images-bad-mark");
  const values = join(site, "src/lib/site.mjs");
  writeFileSync(values, readFileSync(values, "utf8").replace('SITE_MARK = "talon"', 'SITE_MARK = "../x"'));

  assert.deepEqual(await problemsOf(site, "images"), [
    'src/lib/site.mjs: SITE_MARK "../x" is not a package name (lowercase letters, digits and hyphens)',
  ]);
});

test("an image copy that git does not track is an images note", async () => {
  // The work folder is in .tmp/ of phalcon/assets, which git ignores. With no committed copy, each deploy needs
  // assets.phalcon.io (docs-kit tokens), and a failed download stops it.
  const site = registeredSite("checks-images-untracked");
  const images = (await siteChecks(site, KIT)).find((check) => check.name === "images");

  assert.deepEqual(images.problems, []);
  assert.deepEqual(images.notes, [
    "public/falcon.svg is not committed: commit the copy of docs-kit tokens, or each deploy needs assets.phalcon.io",
    "public/talon-mark.svg is not committed: commit the copy of docs-kit tokens, or each deploy needs assets.phalcon.io",
  ]);
});

test("image copies that git tracks have no note", async () => {
  const site = registeredSite("checks-images-tracked");
  assert.equal(spawnSync("git", ["init", "-q"], { cwd: site }).status, 0);
  assert.equal(spawnSync("git", ["add", "public/falcon.svg", "public/talon-mark.svg"], { cwd: site }).status, 0);

  assert.deepEqual((await siteChecks(site, KIT)).find((check) => check.name === "images").notes, []);
});

test("a repository .gitignore without the generated files is a problem", async () => {
  const site = registeredSite("checks-gitignore");
  writeFileSync(join(site, "../.gitignore"), "docs/node_modules/\n");

  const problems = await problemsOf(site, "gitignore");

  assert.ok(problems.some((problem) => problem.includes("docs/src/pages/")), problems.join("\n"));
});

test("a marker that the folder cannot have is a markers problem", async () => {
  const site = registeredSite("checks-markers");
  const page = join(site, "src/content/docs-1.0/introduction.mdx");
  writeFileSync(page, `${readFileSync(page, "utf8")}\n<Since v="1.0" /> Correct.\n\n<Since v="1.1" /> Too new.\n`);

  assert.deepEqual(await problemsOf(site, "markers"), ['docs-1.0/introduction.mdx: <Since v="1.1" /> is newer than the folder 1.0']);
});

/** A registered site whose CHANGELOG is a list with a file for major 1, and whose sidebar of 1.0 has these items. */
function remoteChangelogSite(name, items) {
  const site = registeredSite(name);
  const values = join(site, "src/lib/site.mjs");
  const list = '[{ major: "1", repository: "https://github.com/phalcon/one", branch: "master", file: "CHANGELOG-1.md" }]';
  writeFileSync(values, readFileSync(values, "utf8").replace(/export const CHANGELOG = \{[^}]*\};/, `export const CHANGELOG = ${list};`));
  writeFileSync(join(site, "src/sidebar/1.0.mjs"), `export default ${JSON.stringify(items)};\n`);
  writeFileSync(join(site, "src/sidebar/2.0.mjs"), "export default [];\n");

  return site;
}

test("with the changelog of another repository, the link to the page can be at any place of the sidebar", async () => {
  const site = remoteChangelogSite("checks-remote-changelog", [
    { label: "Home", items: [{ label: "Changelog", link: "/1.0/changelog/" }] },
    { label: "Introduction", link: "/1.0/introduction" },
  ]);

  assert.deepEqual(await problemsOf(site, "changelog"), []);
});

test("with the changelog of another repository, a version with a page and no link to it is a problem", async () => {
  const site = remoteChangelogSite("checks-remote-changelog-link", [{ label: "Introduction", link: "/1.0/introduction" }]);

  assert.deepEqual(await problemsOf(site, "changelog"), ["1.0: the sidebar has no link to the changelog page (/1.0/changelog)"]);
});
