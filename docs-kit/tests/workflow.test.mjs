// The rules of the shared docs workflow (.github/workflows/docs-site.yml), of
// the kit workflow (.github/workflows/docs-kit.yml), of the release workflow
// (.github/workflows/docs-kit-release.yml) and of the caller of a site
// (starter/new/docs.yml). From the workflow tests of the crest docs site.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const shared = () => read("../../.github/workflows/docs-site.yml");
const kit = () => read("../../.github/workflows/docs-kit.yml");
const release = () => read("../../.github/workflows/docs-kit-release.yml");
const caller = () => read("../starter/new/docs.yml");

/** A Puppeteer image name with a written tag. The workflows and the usage comments read the tag: `:$(jq ...)`. */
const LITERAL_TAG = /puppeteer\/puppeteer:(?!\$\()/;

/** The files under the folder (recursive), with no node_modules/ and no .tmp/ folder. */
function filesUnder(folder) {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) {
      return ["node_modules", ".tmp"].includes(entry.name) ? [] : filesUnder(path);
    }

    return entry.isFile() ? [path] : [];
  });
}

/**
 * The workflows, the kit files (not docs-kit/CHANGELOG.md) and the assets scripts that have a literal Puppeteer tag,
 * from the root.
 */
function filesWithLiteralTag() {
  const root = fileURLToPath(new URL("../../", import.meta.url));
  const workflows = join(root, ".github/workflows");
  const files = [
    ...readdirSync(workflows).filter((name) => name.endsWith(".yml")).map((name) => join(workflows, name)),
    ...filesUnder(join(root, "docs-kit")).filter((path) => path !== join(root, "docs-kit/CHANGELOG.md")),
    ...filesUnder(join(root, "scripts")),
  ];

  return files.filter((path) => LITERAL_TAG.test(readFileSync(path, "utf8"))).map((path) => relative(root, path));
}

test("the shared workflow is a reusable workflow with the inputs of a site", () => {
  const workflow = shared();

  assert.match(workflow, /\non:\n {2}workflow_call:\n {4}inputs:\n/);
  assert.match(workflow, /\n {6}working-directory:\n(?: {8}.*\n)*? {8}type: string\n {8}default: docs\n/);
  assert.match(workflow, /\n {6}deploy-branch:\n(?: {8}.*\n)*? {8}type: string\n {8}default: production\n/);
  assert.match(workflow, /\n {6}node-version:\n(?: {8}.*\n)*? {8}type: number\n {8}required: true\n/);
  assert.match(workflow, /\n {6}publish:\n(?: {8}.*\n)*? {8}type: boolean\n {8}default: true\n/);
});

test("the shared workflow runs in the folder of the site, with the pnpm and the Node of the caller", () => {
  const workflow = shared();

  assert.match(workflow, /\n {6}run:\n {8}working-directory: \$\{\{ inputs\.working-directory \}\}\n/);
  assert.match(workflow, /\n {10}package_json_file: \$\{\{ inputs\.working-directory \}\}\/package\.json\n/);
  assert.match(workflow, /\n {10}node-version: \$\{\{ inputs\.node-version \}\}\n/);
  assert.match(workflow, /\n {10}cache-dependency-path: \$\{\{ inputs\.working-directory \}\}\/pnpm-lock\.yaml\n/);
});

test("the shared workflow has one job, site: a pull request run builds and checks, and publishes nothing", () => {
  const workflow = shared();

  assert.match(workflow, /\njobs:\n {2}site:\n {4}runs-on: ubuntu-latest\n/);
  assert.doesNotMatch(workflow, /\n {2}publish:\n/);
});

test("the shared workflow checks out the full history, so that nimbus gives the git dates of the pages", () => {
  assert.match(shared(), /\n {8}uses: actions\/checkout@[0-9a-f]{40} # v\S+\n {8}with:\n {10}persist-credentials: false\n {10}fetch-depth: 0\n/);
});

test("the shared workflow gets the design tools and the design files before the tests", () => {
  // The tests and the build must see the files that the deploy publishes, checked by the tools that the build uses.
  const workflow = shared();
  const at = (text) => workflow.indexOf(text);

  assert.ok(at("run: pnpm exec docs-kit tools") > 0, "the tools step");
  assert.ok(at("run: pnpm exec docs-kit tools") < at("run: pnpm exec docs-kit tokens"), "the tools come first");
  assert.ok(at("run: pnpm exec docs-kit tokens") < at("run: pnpm test"), "the design files come before the tests");
});

test("the shared workflow and the kit scripts read phalcon/assets from assets.phalcon.io", () => {
  // assets.phalcon.io is the CDN of the Phalcon sites.
  const workflow = shared();
  const tokens = read("../scripts/update-tokens.mjs");
  const tools = read("../scripts/tools.mjs");

  for (const [name, text] of [["docs-site.yml", workflow], ["update-tokens.mjs", tokens], ["tools.mjs", tools]]) {
    assert.doesNotMatch(text, /raw\.githubusercontent\.com/, name);
  }
  assert.match(tokens, /const SOURCE = "https:\/\/assets\.phalcon\.io\/phalcon";/);
  assert.match(tools, /const TOOLS_URL = "https:\/\/assets\.phalcon\.io\/phalcon\/tools\/";/);
  assert.match(workflow, /curl -fsSL -o src\/fanart\.html \\\n\s+https:\/\/assets\.phalcon\.io\/phalcon\/fanart-fragment\.html/);
  assert.match(workflow, /curl -fsSL -o src\/sponsors\.json \\\n\s+https:\/\/assets\.phalcon\.io\/phalcon\/sponsors\.json/);
});

test("the shared workflow checks the site before it publishes, in this order", () => {
  // The lint of the links and the nimbus check read the routes of the build (.nimbus/routes.json), so they come
  // after the build.
  const workflow = shared();
  const steps = [
    "run: pnpm install --frozen-lockfile",
    "run: pnpm exec docs-kit tools",
    "run: pnpm exec docs-kit tokens",
    "run: pnpm test",
    "run: pnpm typecheck",
    "https://assets.phalcon.io/phalcon/fanart-fragment.html",
    "https://assets.phalcon.io/phalcon/sponsors.json",
    "run: pnpm build",
    "run: pnpm lint:docs",
    "run: pnpm exec docs-kit nimbus check",
    "node node_modules/@phalcon/docs-kit/bin/docs-kit.mjs cards",
    "run: pnpm exec docs-kit check-og",
    "run: pnpm exec docs-kit check-icons",
    "- name: Publish to the deploy branch",
  ];
  const at = steps.map((step) => workflow.indexOf(step));

  assert.deepEqual(steps.filter((step, index) => at[index] < 0), [], "missing steps");
  assert.deepEqual(at, [...at].sort((left, right) => left - right), "the order of the steps");
});

test("the shared workflow renders the social cards in the Puppeteer image", () => {
  assert.match(shared(), /-v "\$PWD:\/docs" -w \/docs "ghcr\.io\/puppeteer\/puppeteer:\$\(jq -r \.config\.puppeteer node_modules\/@phalcon\/docs-kit\/package\.json\)"\n\s+node node_modules\/@phalcon\/docs-kit\/bin\/docs-kit\.mjs cards\n/);
});

test("the shared workflow publishes only a run of the default branch that is not a pull request, and only with the publish input", () => {
  // The history of the deploy branch does not grow, and the first run makes the branch: no fetch of the branch.
  const workflow = shared();
  const publish = workflow.slice(workflow.indexOf("- name: Publish to the deploy branch"));

  assert.match(
    publish,
    // A scheduled run is always on the default branch, and its event has no repository (so no default_branch).
    /\n {8}if: inputs\.publish && github\.event_name != 'pull_request' && \(github\.event_name == 'schedule' \|\| github\.ref == format\('refs\/heads\/\{0\}', github\.event\.repository\.default_branch\)\)\n/,
  );
  assert.match(workflow, /\n {6}DEPLOY_BRANCH: \$\{\{ inputs\.deploy-branch \}\}\n/);
  assert.ok(publish.includes("checkout --orphan"), "checkout --orphan");
  assert.ok(publish.includes("${{ runner.temp }}"), "runner.temp");
  assert.ok(publish.includes("push --force"), "push --force");
  assert.doesNotMatch(publish, /git fetch/);
});

test("the deploy commit has the author github-actions[bot]", () => {
  const publish = shared().slice(shared().indexOf("- name: Publish to the deploy branch"));

  assert.ok(publish.includes('git config user.name "github-actions[bot]"'), "name");
  assert.ok(publish.includes('git config user.email "41898282+github-actions[bot]@users.noreply.github.com"'), "email");
  assert.doesNotMatch(publish, /git log -1 --format/);
});

test("every action is pinned by a 40-character SHA with a version comment", () => {
  for (const [name, text] of [["docs-site.yml", shared()], ["docs-kit.yml", kit()], ["docs-kit-release.yml", release()]]) {
    const uses = [...text.matchAll(/^\s*(?:- )?uses: (\S+)(.*)$/gm)].filter((match) => !match[1].startsWith("./"));

    assert.ok(uses.length > 0, `${name}: no action`);
    for (const [line, action, comment] of uses) {
      assert.match(action, /@[0-9a-f]{40}$/, `${name}: ${line.trim()}`);
      assert.match(comment, /^ # v\d+(?:\.\d+)*$/, `${name}: ${line.trim()}`);
    }
  }
});

test("the kit workflow runs for a change of the kit, of the fixture, of the three workflows or of the two assets scripts, and by hand", () => {
  const workflow = kit();
  const paths = "    paths:\n      - 'docs-kit/**'\n      - 'docs-kit-fixture/**'\n      - '.github/workflows/docs-site.yml'\n      - '.github/workflows/docs-kit.yml'\n      - '.github/workflows/docs-kit-release.yml'\n"
    + "      - 'scripts/favicons/render.mjs'\n      - 'scripts/social/render.mjs'\n";

  assert.ok(workflow.includes(`\n  push:\n${paths}`), "push");
  assert.ok(workflow.includes(`\n  pull_request:\n${paths}`), "pull_request");
  assert.match(workflow, /\n {2}workflow_dispatch:\n/);
  assert.match(workflow, /\npermissions:\n {2}contents: read\n/);
});

test("the fixture job runs the shared workflow on the fixture, and never publishes", () => {
  const workflow = kit();

  assert.match(
    workflow,
    /\n {2}fixture:\n {4}uses: \.\/\.github\/workflows\/docs-site\.yml\n {4}with:\n {6}working-directory: docs-kit-fixture\/docs\n {6}node-version: 26\n {6}publish: false\n/,
  );
});

test("the kit job runs the render test of the cards in the Puppeteer image, after the tests", () => {
  // The cards render only in Chrome: `pnpm test` runs with no Chrome.
  const workflow = kit();
  const job = workflow.slice(workflow.indexOf("\n  kit:\n"), workflow.indexOf("\n  fixture:\n"));
  const step = job.indexOf("\n      - name: Render test of the social cards\n");

  assert.ok(step > job.indexOf("run: pnpm test"), "a step after the tests");
  assert.match(job.slice(step), /\n {8}working-directory: \.\n/, "at the root of the repository");
  assert.ok(job.includes('-v "$PWD:/repo" -w /repo "ghcr.io/puppeteer/puppeteer:$(jq -r .config.puppeteer docs-kit/package.json)"'), "the Puppeteer image");
  assert.ok(job.includes("node --test docs-kit/tests/cards.render.mjs"), "the render test");
});

test("the Puppeteer version is config.puppeteer of the kit package, X.Y.Z", () => {
  const kitPackage = JSON.parse(read("../package.json"));

  assert.match(kitPackage.config?.puppeteer ?? "", /^\d+\.\d+\.\d+$/);
});

test("the literal tag check finds a version and a name tag, not the read of the field", () => {
  // The image name is put together, so that this file has no literal tag.
  const image = ["ghcr.io", "puppeteer", "puppeteer"].join("/");

  assert.ok(LITERAL_TAG.test(`${image}:25.12.0`), "a version");
  assert.ok(LITERAL_TAG.test(`${image}:latest`), "a name tag");
  assert.ok(!LITERAL_TAG.test(`${image}:$(jq -r .config.puppeteer docs-kit/package.json)`), "the read of the field");
});

test("no workflow, no kit file and no assets script has a literal Puppeteer tag", () => {
  // The version is only in config.puppeteer of docs-kit/package.json. The changelog keeps the history.
  assert.deepEqual(filesWithLiteralTag(), []);
});

test("the sites job is a matrix of sites.json, skipped for an empty list", () => {
  // A matrix of an empty list is an error of GitHub Actions.
  const workflow = kit();

  assert.match(workflow, /\n {2}sites:\n {4}needs: list\n {4}if: needs\.list\.outputs\.sites != '\[\]'\n/);
  assert.match(workflow, /\n {8}site: \$\{\{ fromJSON\(needs\.list\.outputs\.sites\) \}\}\n/);
  // The name of the site goes through env:, not into the shell text of run:.
  assert.match(workflow, /\n {8}env:\n {10}SITE: \$\{\{ matrix\.site \}\}\n {8}run: node scripts\/check-sites\.mjs "\$SITE"\n/);
  assert.doesNotMatch(workflow, /run: .*\$\{\{ matrix\./);
});

test("the sites job renders and checks the cards of the site on this kit", () => {
  // check-sites.mjs runs where there is no Docker (docs-kit/run), so the cards are a step of the job.
  const workflow = kit();
  const job = workflow.slice(workflow.indexOf("\n  sites:\n"), workflow.indexOf("\n  install:\n"));

  assert.match(job, /jq -r --arg site "\$SITE" '\.\[\] \| select\(\.name == \$site\) \| \.folder' docs-kit\/sites\.json/);
  assert.match(job, /ghcr\.io\/puppeteer\/puppeteer:\$\(jq -r \.config\.puppeteer "\$docs\/node_modules\/@phalcon\/docs-kit\/package\.json"\)/);
  const gate = job.indexOf("scripts/check-sites.mjs");
  const cards = job.indexOf("node node_modules/@phalcon/docs-kit/bin/docs-kit.mjs cards");
  const check = job.indexOf("pnpm exec docs-kit check-og");
  assert.ok(gate >= 0 && gate < cards && cards < check, "the cards render after the gate, then check-og");
  assert.equal(job.match(/\n {8}env:\n {10}SITE: \$\{\{ matrix\.site \}\}\n/g)?.length, 2, "the site goes through env:");
  assert.doesNotMatch(job, /\n {8}(if|continue-on-error):/, "a step does not run after a failed step");
});

test("the install job builds and checks the fixture with the packed kit, from a new lock into an empty store", () => {
  // The sites install the packed kit: a file that the files list leaves out must fail here (#222).
  const workflow = kit();
  const job = workflow.slice(workflow.indexOf("\n  install:\n"));
  const order = ["pnpm pack --pack-destination ../.tmp/install/dist", "pnpm install --lockfile-only --store-dir ../../store-lock", "pnpm install --frozen-lockfile --store-dir ../../store-empty", "pnpm build", "pnpm test", "pnpm typecheck", "pnpm lint:docs", "pnpm exec docs-kit nimbus check"].map((text) => job.indexOf(text));

  assert.match(job, /^\n {2}install:\n(?: {4}#.*\n)* {4}runs-on: ubuntu-latest\n/);
  assert.doesNotMatch(job, /\n\s+cache:/, "no store from a cache");
  assert.ok(job.includes("cp -r docs-kit-fixture .tmp/install/repository"), "a copy of the fixture repository");
  assert.ok(job.includes('sed -i "s|\\"file:../../docs-kit\\"|\\"file:${kit}\\"|" package.json'), "the kit is the packed file");
  assert.ok(order.every((position, index) => position > 0 && (index === 0 || position > order[index - 1])), order.join(", "));
});

test("the install job checks the build stamp of the fixture build", () => {
  // build.json names the commit of the run and the version of the packed kit (#250).
  const workflow = kit();
  const job = workflow.slice(workflow.indexOf("\n  install:\n"));
  const check = job.indexOf("dist/build.json");

  assert.ok(check > job.indexOf("pnpm build") && check < job.indexOf("pnpm test"), "after the build, before the tests");
  assert.ok(job.includes('--arg site "${GITHUB_SHA::7}"'), "the commit of the run");
  assert.ok(job.includes('--arg kit "$(jq -r .version ../../../../docs-kit/package.json)"'), "the version of the kit");
});

test("the release workflow runs for a kit tag, and only its job can write", () => {
  const workflow = release();

  assert.match(workflow, /\non:\n {2}push:\n {4}tags:\n {6}- 'kit-v\*'\n/);
  assert.match(workflow, /\npermissions:\n {2}contents: read\n/);
  assert.match(workflow, /\n {4}permissions:\n {6}contents: write\n/);
});

test("the release workflow checks the tag and writes the notes before the release, then compares the release file and installs the release", () => {
  const workflow = release();
  const steps = ["Check the tag", "Pack the kit", "Write the release notes", "Make the release", "Compare the release file", "Install the kit from the release"].map((name) => workflow.indexOf(`- name: ${name}\n`));

  assert.ok(steps.every((position, index) => position > 0 && (index === 0 || position > steps[index - 1])), steps.join(", "));
  assert.ok(workflow.includes("node docs-kit/scripts/release-notes.mjs"), "the notes come from the changelog");
});

test("the release workflow checks the tag and the starter pin before the pack, with an error message", () => {
  const workflow = release();
  const check = workflow.slice(workflow.indexOf("- name: Check the tag"), workflow.indexOf("- name: Pack the kit"));
  const version = check.indexOf(`version="$(node -p 'require("./docs-kit/package.json").version')"`);
  const tag = check.indexOf('if [ "$TAG" != "kit-v${version}" ]; then');

  assert.ok(version > 0 && tag > version, "the tag is the kit version");
  assert.ok(check.indexOf('echo "::error::the tag must be kit-v${version}, the version of docs-kit/package.json"') > tag, "a wrong tag has a message");
  assert.ok(check.includes('grep -qF "\\"https://github.com/phalcon/assets/releases/download/kit-v${version}/phalcon-docs-kit-${version}.tgz\\"" docs-kit/starter/new/package.json'), "the starter pins the release of the tag");
});

test("the release job makes the release from the tag with the packed file, and fails when the release can change", () => {
  const workflow = release();
  const make = workflow.slice(workflow.indexOf("- name: Make the release"), workflow.indexOf("\n  check:\n"));
  const create = make.indexOf('gh release create "$TAG" ".tmp/release/phalcon-docs-kit-${TAG#kit-v}.tgz" --verify-tag --title "$TAG" --notes-file .tmp/release/notes.md');

  assert.ok(create > 0, "the file of the compare, and a tag that exists");
  assert.ok(make.indexOf('if [ "$(gh release view "$TAG" --json isImmutable --jq .isImmutable)" != true ]; then') > create, "the release cannot change");
  assert.doesNotMatch(workflow, /phalcon-docs-kit-\*\.tgz/, "no file pattern");
});

test("the release workflow gives the token only to the release step", () => {
  const workflow = release();
  const token = workflow.indexOf("GH_TOKEN:");

  assert.equal(workflow.match(/GH_TOKEN:/g)?.length, 1);
  assert.ok(token > workflow.indexOf("- name: Make the release") && token < workflow.indexOf("- name: Compare the release file"));
});

test("the checks of the release file are a second job that only reads, so that a failed check can run again", () => {
  const workflow = release();
  const releaseJob = workflow.slice(workflow.indexOf("\n  release:\n"), workflow.indexOf("\n  check:\n"));
  const check = workflow.slice(workflow.indexOf("\n  check:\n"));

  assert.match(check, /^\n {2}check:\n(?: {4}#.*\n)* {4}needs: release\n/);
  assert.match(check, /\n {4}permissions:\n {6}contents: read\n/);
  assert.equal(workflow.match(/contents: write/g)?.length, 1, "only the release job can write");
  assert.ok(["Pack the kit", "Compare the release file", "Install the kit from the release"].every((name) => check.includes(`- name: ${name}\n`)), "the check job packs the kit again, then compares and installs");
  assert.ok(!releaseJob.includes("- name: Compare the release file") && !releaseJob.includes("- name: Install the kit from the release"), "no check in the release job");
});

test("the release workflow compares the file at the release address with the packed file", () => {
  const workflow = release();
  const compare = workflow.slice(workflow.indexOf("- name: Compare the release file"), workflow.indexOf("- name: Install the kit from the release"));
  const download = compare.indexOf('curl -fsSL --retry 5 --retry-all-errors -o .tmp/release/download.tgz "https://github.com/phalcon/assets/releases/download/${TAG}/phalcon-docs-kit-${TAG#kit-v}.tgz"');

  assert.ok(download > 0, "the step downloads the file of the release address");
  assert.ok(compare.indexOf('cmp .tmp/release/download.tgz ".tmp/release/phalcon-docs-kit-${TAG#kit-v}.tgz"') > download, "the step compares the download with the packed file");
});

test("the release workflow installs the starter from the address of the release, from a new lock into an empty store", () => {
  const workflow = release();
  const install = workflow.slice(workflow.indexOf("- name: Install the kit from the release"));
  const lock = install.indexOf("pnpm install --lockfile-only --store-dir ../store-lock");

  assert.doesNotMatch(install, /grep -q/, "the release job checks the starter pin, before the release");
  assert.ok(lock > 0 && lock < install.indexOf("pnpm install --frozen-lockfile --store-dir ../store-empty"));
  assert.match(install, /\n {10}test -x node_modules\/\.bin\/docs-kit\n/);
});

test("the caller of a site runs for a change of docs/, of the workflow or of CHANGELOG.md, by hand, and once a week", () => {
  // A pull request that changes docs/ builds the site. CHANGELOG.md is the text of the changelog pages. The weekly
  // run gets the new copies of phalcon/assets.
  const workflow = caller();
  const paths = "    paths: ['docs/**', '.github/workflows/docs.yml', 'CHANGELOG.md']\n";

  assert.ok(workflow.includes(`\n  push:\n    branches:\n      - master\n${paths}`), "push");
  assert.ok(workflow.includes(`\n  pull_request:\n${paths}`), "pull_request");
  assert.match(workflow, /\n {2}workflow_dispatch:\n/);
  assert.match(workflow, /\n {2}schedule:\n {4}- cron: '0 6 \* \* 1'\n/);
  assert.match(workflow, /\npermissions:\n {2}contents: write\n/);
  assert.match(workflow, /\n {4}uses: phalcon\/assets\/\.github\/workflows\/docs-site\.yml@\S+ # kit-v\d+\.\d+\.\d+\n {4}with:\n {6}node-version: 26\n/);
});

test("the shared workflow gives the token only to the publish step", () => {
  // The install, the tests and the build run code of packages and of assets.phalcon.io: they get no token in
  // .git/config. The publish step gives the token to its push only, as the header that actions/checkout uses.
  const workflow = shared();
  const publish = workflow.slice(workflow.indexOf("- name: Publish to the deploy branch"));

  assert.match(workflow, /uses: actions\/checkout@\S+ # v[\d.]+\n {8}with:\n {10}persist-credentials: false\n/);
  assert.equal(workflow.match(/github\.token/g)?.length, 1, "one use of the token");
  assert.match(publish, /\n {10}GITHUB_TOKEN: \$\{\{ github\.token \}\}\n/);
  assert.match(publish, /git -C "\$DEPLOY" -c "http\.https:\/\/github\.com\/\.extraheader=AUTHORIZATION: basic \$\{AUTHORIZATION\}" push --force /);
});
