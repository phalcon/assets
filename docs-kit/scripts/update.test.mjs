import assert from "node:assert/strict";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { workFolder } from "../tests/support.mjs";
import {
  atLeast,
  changelogWithMoves,
  failureCause,
  isNewLine,
  lockUsers,
  lockVersions,
  newSpec,
  nimbusReview,
  outdatedSummary,
  overrideFloor,
  overrideLine,
  overrideSkip,
  overridesOf,
  registryError,
  update,
  workspaceWithout,
} from "./update.mjs";

/** The call that reads the changes in the kit folders before the first write. */
const BEFORE = "git status --porcelain -- docs-kit docs-kit-fixture";

const CHANGELOG = "# Changelog\n\n## [2.0.0](https://github.com/phalcon/assets/releases/tag/kit-v2.0.0) (2026-12-05)\n\n- Old.\n";

/** A lock without the cross-spawn override: nimbus-docs uses cross-spawn 7.0.6. */
const CROSS_SPAWN_LOCK = `lockfileVersion: '9.0'

packages:

  cross-spawn@7.0.6:
    resolution: {integrity: sha512-e}

snapshots:

  '@cloudflare/nimbus-docs@0.20.2(astro@7.5.0)':
    dependencies:
      cross-spawn: 7.0.6

  cross-spawn@7.0.6: {}
`;

/** A lock without the css-what override, with the shapes of a real pnpm lock (quotes, peer suffixes). */
const LOCK = `lockfileVersion: '9.0'

packages:

  css-select@6.0.0:
    resolution: {integrity: sha512-a}

  css-what@7.0.0:
    resolution: {integrity: sha512-b}

  css-what@8.1.0:
    resolution: {integrity: sha512-c}

  css-what-extra@1.0.0:
    resolution: {integrity: sha512-d}

snapshots:

  css-select@6.0.0:
    dependencies:
      css-what: 7.0.0

  css-what@7.0.0: {}

  css-what@8.1.0: {}

  '@cloudflare/nimbus-docs@0.20.2(@types/node@24.19.4)(astro@7.5.0(jiti@2.7.0))':
    optionalDependencies:
      css-what: 8.1.0

  svgo@4.1.0:
    dependencies:
      css-select: 6.0.0
      css-what: 7.0.0(postcss@8.5.0)
`;

/** The shape of the real migrate report of nimbus-docs 0.20.2 (migrate --dry-run --json). */
const MIGRATE_OPTIONAL = {
  status: "passed",
  migrations: [],
  reviews: [
    { id: "search-unindexed-version", mode: "optional" },
    { id: "starter-a11y-layout", mode: "optional" },
    { id: "theme-switch-no-fade", mode: "optional" },
  ],
  errors: [],
};

/** A migrate report with one required review (no mode). */
const MIGRATE_REQUIRED = { status: "blocked", migrations: [], reviews: [{ id: "new-config" }], errors: [] };

/** The shape of the outdated report of nimbus-docs (outdated --json). */
const OUTDATED = {
  status: "attention",
  starter: [
    { file: "src/a.astro", status: "clean" },
    { file: "src/b.astro", status: "clean" },
    { file: "CLAUDE.md", status: "added" },
    { file: "src/c.astro", status: "hand-merge" },
    { file: "src/d.ts", status: "local" },
  ],
  registry: [{ slug: "popover", upstream: "behind" }],
};

const PACKAGE = '{\n  "name": "@phalcon/docs-kit",\n  "version": "2.0.0",\n  "config": {\n    "puppeteer": "25.12.0"\n  },\n  "dependencies": {\n    "@cloudflare/nimbus-docs": "0.20.0",\n    "astro": "~7.3.8"\n  }\n}\n';

/** The scratch folder of the override check, from the root of the repository copy. */
const SCRATCH = ".tmp/override-check";

/** A pnpm-workspace.yaml with two overrides. */
const WORKSPACE =
  "packages: []\noverrides:\n  # Remove when nimbus-docs allows cross-spawn 7.1.1 or later.\n  cross-spawn: ^7.1.1\n" +
  "  # Remove when svgo allows css-what 8.1.0 or later.\n  css-what: ^8.1.0\n";

/** The name of a recorded call: "fixture " for the fixture folder, then the command without "pnpm exec". */
function callName({ command, args, cwd }) {
  const where = cwd.endsWith("docs-kit-fixture/docs") ? "fixture " : "";

  return where + [command, ...args].join(" ").replace(/^pnpm exec /, "");
}

/** The text of a file of the repository copy. */
function read(repo, file) {
  return readFileSync(join(repo, file), "utf8");
}

/**
 * Run update in a new repository copy, with a fake run that records the calls.
 *
 * @param {string} name The work folder.
 * @param {string[]} args The arguments of docs-kit/update.
 * @param {{ latest?: string, latestError?: Error, migrate?: object, fail?: string|string[], dirty?: string,
 *   packageText?: string, workspaceText?: string, scratchLocks?: Object<string, string>, staleScratch?: boolean }}
 *   options The newest version (or the error of its read), the migrate report, the names of the calls that fail, the
 *   changes in the kit folders before the run, the text of docs-kit/package.json, the text of
 *   docs-kit/pnpm-workspace.yaml, the lock of the override check for each override key, and a file left in the
 *   scratch folder by an earlier run.
 */
async function runUpdate(name, args, options) {
  const repo = workFolder(name);
  mkdirSync(join(repo, "docs-kit"), { recursive: true });
  mkdirSync(join(repo, "docs-kit-fixture/docs"), { recursive: true });
  writeFileSync(join(repo, "docs-kit/package.json"), options.packageText ?? PACKAGE);
  writeFileSync(join(repo, "docs-kit/CHANGELOG.md"), CHANGELOG);
  if (options.workspaceText !== undefined) {
    writeFileSync(join(repo, "docs-kit/pnpm-workspace.yaml"), options.workspaceText);
  }
  if (options.staleScratch) {
    mkdirSync(join(repo, SCRATCH), { recursive: true });
    writeFileSync(join(repo, SCRATCH, "stale.txt"), "");
  }

  const asked = [];
  const calls = [];
  const lines = [];
  const run = (command, commandArgs, cwd) => {
    const call = { command, args: commandArgs, cwd };
    calls.push(call);
    const called = callName(call);
    if ([].concat(options.fail ?? []).includes(called)) {
      return { status: 1, stdout: "", stderr: "ERR_PNPM_NO_MATCHING_VERSION\n" };
    }
    if (called === "pnpm install --lockfile-only" && cwd.endsWith(SCRATCH)) {
      // The resolve without one override: write the lock of the override that the scratch file does not have.
      call.workspace = readFileSync(join(cwd, "pnpm-workspace.yaml"), "utf8");
      call.files = readdirSync(cwd).sort();
      const keys = overridesOf(call.workspace).map(({ key }) => key);
      const missing = Object.keys(options.scratchLocks ?? {}).find((key) => !keys.includes(key));
      if (missing !== undefined) {
        writeFileSync(join(cwd, "pnpm-lock.yaml"), options.scratchLocks[missing]);
      }

      return { status: 0, stdout: "", stderr: "" };
    }
    if (called === "nimbus-docs migrate --dry-run --json") {
      const report = options.migrate ?? MIGRATE_OPTIONAL;
      const required = report.reviews.some((review) => review.mode !== "optional");

      return { status: required ? 1 : 0, stdout: JSON.stringify(report), stderr: "" };
    }
    if (called === "nimbus-docs outdated --json") {
      return { status: 1, stdout: JSON.stringify(OUTDATED), stderr: "" };
    }
    if (called === BEFORE) {
      return { status: 0, stdout: options.dirty ?? "", stderr: "" };
    }
    if (called === "pnpm outdated") {
      return { status: 1, stdout: "astro  7.3.8  7.4.14\n", stderr: "" };
    }

    return { status: 0, stdout: "", stderr: "" };
  };
  const code = await update({
    repoRoot: repo,
    args,
    run,
    latest: async (packageName) => {
      asked.push(packageName);
      if (options.latestError !== undefined) {
        throw options.latestError;
      }

      return options.latest;
    },
    print: (line) => lines.push(line),
  });

  return { asked, calls, code, printed: lines.join("\n"), repo };
}

test("the spec keeps its prefix, and the line rule", () => {
  assert.equal(newSpec("~7.3.8", "7.4.14"), "~7.4.14");
  assert.equal(newSpec("^2.1.1", "2.2.0"), "^2.2.0");
  assert.equal(newSpec("0.20.0", "0.20.2"), "0.20.2");
  assert.equal(isNewLine("~7.3.8", "7.4.14"), false);
  assert.equal(isNewLine("~7.3.8", "8.0.0"), true);
  assert.equal(isNewLine("0.20.0", "0.20.2"), false);
  assert.equal(isNewLine("0.20.0", "0.21.0"), true);
});

test("the changelog gets the moves under Unreleased", () => {
  const line = "- `astro` from `~7.3.8` to `~7.4.14`.";
  const text = changelogWithMoves("# Changelog\n\n## [2.0.0](u) (2026-12-05)\n", [line]);
  assert.match(text, /## \[Unreleased\]\n\n### Changed\n\n- `astro` from `~7\.3\.8` to `~7\.4\.14`\.\n\n## \[2\.0\.0\]/);

  const changed = changelogWithMoves("# C\n\n## [Unreleased]\n\n### Changed\n\n- Old.\n\n### Fixed\n\n- Fix.\n\n## [2.0.0](u) (d)\n", [line]);
  assert.match(changed, /### Changed\n\n- Old\.\n- `astro` from `~7\.3\.8` to `~7\.4\.14`\.\n\n### Fixed/);

  const fixed = changelogWithMoves("# C\n\n## [Unreleased]\n\n### Fixed\n\n- Fix.\n\n## [2.0.0](u) (d)\n", [line]);
  assert.match(fixed, /## \[Unreleased\]\n\n### Changed\n\n- `astro`[^\n]*\n\n### Fixed\n\n- Fix\./);

  const empty = changelogWithMoves("# C\n\n## [Unreleased]\n\n## [2.0.0](u) (d)\n", [line]);
  assert.match(empty, /## \[Unreleased\]\n\n### Changed\n\n- `astro`[^\n]*\n\n## \[2\.0\.0\]/);
});

test("the nimbus reports: the required reviews, and the outdated summary", () => {
  assert.deepEqual(nimbusReview(MIGRATE_OPTIONAL), {
    migrations: 0,
    required: [],
    optional: ["search-unindexed-version", "starter-a11y-layout", "theme-switch-no-fade"],
  });
  assert.deepEqual(nimbusReview(MIGRATE_REQUIRED).required, ["new-config"]);
  assert.equal(
    outdatedSummary(OUTDATED),
    "starter files behind upstream: 4 (2 clean, 1 added, 1 hand-merge); registry components behind: 1 (popover)",
  );
  assert.equal(
    outdatedSummary({ starter: [{ file: "src/d.ts", status: "local" }], registry: [] }),
    "starter files behind upstream: 0; registry components behind: 0",
  );
});

test("the outdated summary: a part that nimbus cannot read is unavailable, not 0", () => {
  const report = (...scopes) => ({ starter: [], registry: [], errors: scopes.map((scope) => ({ scope })) });

  assert.equal(
    outdatedSummary(report("starter")),
    "starter files behind upstream: unavailable; registry components behind: 0",
  );
  assert.equal(
    outdatedSummary({ ...report("registry"), registry: [{ slug: "popover", upstream: "unverified" }] }),
    "starter files behind upstream: 0; registry components behind: unavailable",
  );
  assert.equal(
    outdatedSummary(report("project")),
    "starter files behind upstream: unavailable; registry components behind: unavailable",
  );
});

test("a nimbus move with optional reviews only: migrate --yes, then the fixture", async () => {
  const { calls, code, printed, repo } = await runUpdate("update-nimbus", ["@cloudflare/nimbus-docs"], { latest: "0.20.2" });

  assert.equal(code, 0, printed);
  assert.equal(JSON.parse(read(repo, "docs-kit/package.json")).dependencies["@cloudflare/nimbus-docs"], "0.20.2");
  assert.deepEqual(calls.map(callName), [
    BEFORE,
    "pnpm install",
    "nimbus-docs migrate --dry-run --json",
    "nimbus-docs migrate --yes",
    "nimbus-docs outdated --json",
    "fixture pnpm install --force",
    "fixture docs-kit sync",
    "git status --short",
  ]);
  assert.match(
    read(repo, "docs-kit/CHANGELOG.md"),
    /- `@cloudflare\/nimbus-docs` from `0\.20\.0` to `0\.20\.2`\. Optional reviews: search-unindexed-version, starter-a11y-layout, theme-switch-no-fade\.\n/,
  );
  assert.match(printed, /starter files behind upstream: 4 \(2 clean, 1 added, 1 hand-merge\); registry components behind: 1 \(popover\)/);
  assert.match(printed, /docs-kit\/release <X\.Y\.Z\|major\|minor\|patch>/);
});

test("a required review stops before the record and the fixture", async () => {
  const { calls, code, printed } = await runUpdate("update-required", ["@cloudflare/nimbus-docs@0.21.0"], { migrate: MIGRATE_REQUIRED });

  assert.equal(code, 1);
  assert.deepEqual(calls.map(callName), [BEFORE, "pnpm install", "nimbus-docs migrate --dry-run --json"]);
  assert.match(printed, /new-config/);
  assert.match(printed, /make the reviews in the kit, then run docs-kit\/update --reviewed/);
});

test("--reviewed records the reviewed version", async () => {
  const { calls, code } = await runUpdate("update-reviewed", ["--reviewed"], { migrate: MIGRATE_REQUIRED });

  assert.equal(code, 0);
  assert.ok(calls.map(callName).includes("nimbus-docs migrate --yes"));
});

test("a new major needs its version, and nothing is written", async () => {
  const { calls, code, printed, repo } = await runUpdate("update-major", ["astro"], { latest: "8.0.0" });

  assert.equal(code, 1);
  assert.match(printed, /astro 8\.0\.0 is a new major: name the version \(astro@8\.0\.0\)/);
  assert.equal(read(repo, "docs-kit/package.json"), PACKAGE);
  assert.equal(read(repo, "docs-kit/CHANGELOG.md"), CHANGELOG);
  assert.deepEqual(calls, []);
});

test("a name that is not a kit dependency stops, and nothing is written", async () => {
  const { calls, code, printed, repo } = await runUpdate("update-unknown", ["left-pad"], {});

  assert.equal(code, 1);
  assert.match(printed, /left-pad is not a dependency of docs-kit\/package\.json/);
  assert.equal(read(repo, "docs-kit/package.json"), PACKAGE);
  assert.deepEqual(calls, []);
});

test("a failed step names the step and the way back", async () => {
  const { code, printed } = await runUpdate("update-fails", ["astro"], { latest: "7.4.14", fail: "pnpm install" });

  assert.equal(code, 1);
  assert.match(printed, /pnpm install failed/);
  assert.match(printed, /ERR_PNPM_NO_MATCHING_VERSION/);
  assert.match(printed, /git checkout -- docs-kit docs-kit-fixture/);
  assert.doesNotMatch(printed, /Warning/);
});

test("a failed step after changes of the person: the way back warns that it removes them too", async () => {
  const { code, printed } = await runUpdate("update-fails-dirty", ["--reviewed"], {
    migrate: MIGRATE_REQUIRED,
    fail: "nimbus-docs migrate --yes",
    dirty: " M docs-kit/config.mjs\n",
  });

  assert.equal(code, 1);
  assert.match(printed, /nimbus-docs migrate --yes failed/);
  assert.match(printed, /git checkout -- docs-kit docs-kit-fixture\nWarning: these changes were there before the run, and the checkout removes them too:\n {2} M docs-kit\/config\.mjs/);
});

test("a failed step when git status failed before the run: the way back says to read git status first", async () => {
  const { code, printed } = await runUpdate("update-fails-status", ["astro"], { latest: "7.4.14", fail: [BEFORE, "pnpm install"] });

  assert.equal(code, 1);
  assert.match(printed, /Warning: git status failed before the run\. Read git status before the checkout/);
});

test("a given version that is not X.Y.Z stops, and nothing is written", async () => {
  for (const arg of ["astro@latest", "astro@^7.4.0", "astro@"]) {
    const { calls, code, printed, repo } = await runUpdate(`update-version-${arg.length}`, [arg], {});

    assert.equal(code, 2, arg);
    assert.match(printed, new RegExp(`${arg.replace("^", "\\^")}: the version must be X\\.Y\\.Z`));
    assert.equal(read(repo, "docs-kit/package.json"), PACKAGE);
    assert.deepEqual(calls, []);
  }
});

test("pnpm outdated and git status that fail show the error, not none", async () => {
  const { code, printed } = await runUpdate("update-info-fails", [], { fail: ["pnpm outdated", "git status --short"] });

  assert.equal(code, 0);
  assert.match(printed, /pnpm outdated \(information\):\n {2}pnpm outdated failed: ERR_PNPM_NO_MATCHING_VERSION/);
  assert.match(printed, /Changed files:\n {2}git status failed: ERR_PNPM_NO_MATCHING_VERSION/);
});

test("no packages: install, fixture, outdated", async () => {
  const { calls, code, printed } = await runUpdate("update-none", [], {});

  assert.equal(code, 0, printed);
  assert.deepEqual(calls.map(callName), [
    BEFORE,
    "pnpm install",
    "fixture pnpm install --force",
    "fixture docs-kit sync",
    "pnpm outdated",
    "git status --short",
  ]);
  assert.match(printed, /astro {2}7\.3\.8 {2}7\.4\.14/);
});

test("puppeteer moves config.puppeteer, with a changelog line", async () => {
  const { calls, code, printed, repo } = await runUpdate("update-puppeteer", ["puppeteer"], { latest: "25.13.0" });

  assert.equal(code, 0, printed);
  assert.equal(JSON.parse(read(repo, "docs-kit/package.json")).config.puppeteer, "25.13.0");
  assert.match(printed, /puppeteer: 25\.12\.0 -> 25\.13\.0/);
  assert.ok(read(repo, "docs-kit/CHANGELOG.md").includes("- `puppeteer` from `25.12.0` to `25.13.0`."));
  assert.deepEqual(calls.map(callName), [
    BEFORE,
    "pnpm install",
    "fixture pnpm install --force",
    "fixture docs-kit sync",
    "git status --short",
  ]);
});

test("a new Puppeteer major needs its version, and nothing is written", async () => {
  const { calls, code, printed, repo } = await runUpdate("update-puppeteer-major", ["puppeteer"], { latest: "26.0.0" });

  assert.equal(code, 1);
  assert.match(printed, /puppeteer 26\.0\.0 is a new major: name the version \(puppeteer@26\.0\.0\)/);
  assert.equal(read(repo, "docs-kit/package.json"), PACKAGE);
  assert.deepEqual(calls, []);
});

test("puppeteer with no config.puppeteer stops, and nothing is written", async () => {
  const packageText = '{\n  "name": "@phalcon/docs-kit",\n  "version": "2.0.0",\n  "dependencies": {}\n}\n';
  const { calls, code, printed, repo } = await runUpdate("update-puppeteer-none", ["puppeteer"], { packageText });

  assert.equal(code, 1);
  assert.match(printed, /docs-kit\/package\.json has no config\.puppeteer/);
  assert.equal(read(repo, "docs-kit/package.json"), packageText);
  assert.deepEqual(calls, []);
});

test("puppeteer@X asks the registry for X before the write", async () => {
  const { asked, code, printed, repo } = await runUpdate("update-puppeteer-named", ["puppeteer@26.1.0"], { latest: "26.1.0" });

  assert.equal(code, 0, printed);
  assert.deepEqual(asked, ["puppeteer@26.1.0"]);
  assert.equal(JSON.parse(read(repo, "docs-kit/package.json")).config.puppeteer, "26.1.0");
});

test("puppeteer@X that the registry cannot give stops, and nothing is written", async () => {
  const latestError = registryError("puppeteer@99.0.0", {
    status: 1,
    stdout: "[ERR_PNPM_PACKAGE_NOT_FOUND] No matching version found for puppeteer@99.0.0\n",
    stderr: "",
  });
  const { calls, code, printed, repo } = await runUpdate("update-puppeteer-missing", ["puppeteer@99.0.0"], { latestError });

  assert.equal(code, 1);
  assert.ok(printed.includes("cannot read puppeteer@99.0.0 from the registry: [ERR_PNPM_PACKAGE_NOT_FOUND]"), printed);
  assert.doesNotMatch(printed, /newest|cannot check/);
  assert.equal(read(repo, "docs-kit/package.json"), PACKAGE);
  assert.deepEqual(calls, []);
});

test("puppeteer@X with another answer of the registry stops, and nothing is written", async () => {
  const { calls, code, printed, repo } = await runUpdate("update-puppeteer-other", ["puppeteer@26.1.0"], { latest: "" });

  assert.equal(code, 1);
  assert.match(printed, /puppeteer 26\.1\.0 is not a version in the registry/);
  assert.equal(read(repo, "docs-kit/package.json"), PACKAGE);
  assert.deepEqual(calls, []);
});

test("no packages: the Puppeteer line after pnpm outdated", async () => {
  const { code, printed } = await runUpdate("update-none-puppeteer", [], { latest: "25.13.0" });

  assert.equal(code, 0, printed);
  assert.match(printed, /puppeteer \(information\): 25\.12\.0, newest 25\.13\.0/);
  const outdated = printed.indexOf("astro  7.3.8  7.4.14");
  assert.ok(outdated >= 0 && outdated < printed.indexOf("puppeteer (information):"), printed);
});

test("no packages and no config.puppeteer: a warning, not undefined", async () => {
  const packageText = '{\n  "name": "@phalcon/docs-kit",\n  "version": "2.0.0",\n  "dependencies": {}\n}\n';
  const { asked, code, printed } = await runUpdate("update-none-no-config", [], { latest: "26.1.0", packageText });

  assert.equal(code, 0, printed);
  assert.match(printed, /warning: docs-kit\/package\.json has no config\.puppeteer/);
  assert.doesNotMatch(printed, /undefined/);
  assert.deepEqual(asked, []);
});

test("no packages and no newest Puppeteer: a warning with the cause, and the run goes on", async () => {
  const latestError = registryError("puppeteer", {
    status: 1,
    stdout: "[WARN] GET https://registry.npmjs.org/puppeteer error (ECONNRESET). Will retry in 10 seconds.\n"
      + "[ERR_PNPM_META_FETCH_FAIL] request failed\n",
    stderr: "",
  });
  const { code, printed } = await runUpdate("update-none-offline", [], { latestError });

  assert.equal(code, 0, printed);
  assert.ok(printed.includes("warning: cannot read puppeteer from the registry: [ERR_PNPM_META_FETCH_FAIL] request failed"), printed);
  assert.match(printed, /Changed files:/);
});

/** The text that tells where to remove an override that is no longer needed. */
const REMOVE = "Remove it from the three pnpm-workspace.yaml files and the root package.json.";

/** The calls of the override check. */
const resolves = (calls) => calls.filter((call) => callName(call) === "pnpm install --lockfile-only");

test("overridesOf reads the keys, the specs without quotes, and the comment lines above each entry", () => {
  const text = [
    "packages: []",
    "# above the block",
    "overrides:",
    "  # why a",
    "  # Remove when a.",
    "  a: ^1.2.3",
    "  'b': \"2.0.0\"",
    "  # Remove when c.",
    '  "@scope/c": ">=3.0.0"',
    "other: x",
    "",
  ].join("\n");

  assert.deepEqual(overridesOf(text), [
    { key: "a", spec: "^1.2.3", comment: ["why a", "Remove when a."] },
    { key: "b", spec: "2.0.0", comment: [] },
    { key: "@scope/c", spec: ">=3.0.0", comment: ["Remove when c."] },
  ]);
  assert.deepEqual(overridesOf("packages: []\n"), []);
});

test("overrideFloor reads X.Y.Z, ^, ~ and >=, and atLeast compares three numbers", () => {
  for (const spec of ["^8.1.0", "~8.1.0", "8.1.0", ">=8.1.0", ">= 8.1.0"]) {
    assert.equal(overrideFloor(spec), "8.1.0", spec);
  }
  for (const spec of ["latest", "^8", "1.x"]) {
    assert.equal(overrideFloor(spec), null, spec);
  }
  assert.equal(atLeast("8.1.0", "8.1.0"), true);
  assert.equal(atLeast("8.10.0", "8.9.0"), true);
  assert.equal(atLeast("8.1.0-beta.1", "8.1.0"), true);
  assert.equal(atLeast("7.0.0", "8.1.0"), false);
  assert.equal(atLeast("8.0.9", "8.1.0"), false);
});

test("overrideSkip: a key that is not a package name, and a spec with no version", () => {
  assert.equal(overrideSkip({ key: "a>b", spec: "^1.0.0" }), "the key is not a package name");
  assert.equal(overrideSkip({ key: "name@1", spec: "^1.0.0" }), "the key is not a package name");
  assert.equal(overrideSkip({ key: "x", spec: "latest" }), "no version in the spec");
  assert.equal(overrideSkip({ key: "@scope/name", spec: "^1.0.0" }), null);
});

test("lockVersions and lockUsers read the packages and the snapshots of a pnpm lock", () => {
  assert.deepEqual(lockVersions(LOCK, "css-what"), ["7.0.0", "8.1.0"]);
  assert.deepEqual(lockVersions(LOCK, "css"), []);
  assert.deepEqual(lockVersions(LOCK, "left-pad"), []);
  assert.deepEqual(lockUsers(LOCK, "css-what", "7.0.0"), ["css-select 6.0.0", "svgo 4.1.0"]);
  assert.deepEqual(lockUsers(LOCK, "css-what", "8.1.0"), ["@cloudflare/nimbus-docs 0.20.2"]);
});

test("workspaceWithout removes one entry, and the overrides line when no entry is left", () => {
  const two = workspaceWithout("packages: []\noverrides:\n  a: ^1.0.0\n  b: ^2.0.0\n", "a");
  assert.deepEqual(overridesOf(two), [{ key: "b", spec: "^2.0.0", comment: [] }]);

  const none = workspaceWithout("packages: []\noverrides:\n  a: ^1.0.0\n", "a");
  assert.doesNotMatch(none, /^overrides:/m);
  assert.match(none, /^packages: \[\]$/m);
});

test("overrideLine: still needed lists the versions below the floor and their users", () => {
  assert.equal(
    overrideLine({ key: "css-what", spec: "^8.1.0" }, LOCK),
    "override css-what ^8.1.0 (information): still needed: without it, css-what 7.0.0 (css-select 6.0.0, svgo 4.1.0)",
  );
});

test("overrideLine: no longer needed, and nothing uses it", () => {
  assert.equal(
    overrideLine({ key: "css-what", spec: ">=7.0.0" }, LOCK),
    `override css-what >=7.0.0 (information): no longer needed: without it, css-what 7.0.0, 8.1.0. ${REMOVE}`,
  );
  assert.equal(
    overrideLine({ key: "left-pad", spec: "^1.3.0" }, LOCK),
    `override left-pad ^1.3.0 (information): no longer needed: nothing uses left-pad. ${REMOVE}`,
  );
});

test("no packages: one override line after the Puppeteer line for each override, in the order of the file", async () => {
  const { code, printed } = await runUpdate("update-overrides", [], {
    latest: "25.13.0",
    workspaceText: WORKSPACE,
    scratchLocks: { "cross-spawn": CROSS_SPAWN_LOCK, "css-what": LOCK },
  });

  assert.equal(code, 0, printed);
  const puppeteer = printed.indexOf("puppeteer (information): 25.12.0, newest 25.13.0");
  const crossSpawn = printed.indexOf(
    "override cross-spawn ^7.1.1 (information): still needed: without it, cross-spawn 7.0.6 (@cloudflare/nimbus-docs 0.20.2)",
  );
  const cssWhat = printed.indexOf(
    "override css-what ^8.1.0 (information): still needed: without it, css-what 7.0.0 (css-select 6.0.0, svgo 4.1.0)",
  );
  const changed = printed.indexOf("Changed files:");
  assert.ok(puppeteer >= 0 && puppeteer < crossSpawn, printed);
  assert.ok(crossSpawn < cssWhat, printed);
  assert.ok(cssWhat < changed, printed);
});

test("the check resolves in a new .tmp/override-check without that one override, deletes the folder, and changes no kit file", async () => {
  const { calls, code, printed, repo } = await runUpdate("update-overrides-scratch", [], {
    latest: "25.13.0",
    workspaceText: WORKSPACE,
    scratchLocks: { "cross-spawn": CROSS_SPAWN_LOCK, "css-what": LOCK },
    staleScratch: true,
  });

  assert.equal(code, 0, printed);
  const [first, second] = resolves(calls);
  assert.deepEqual(first.files, ["package.json", "pnpm-workspace.yaml"]);
  assert.deepEqual(second.files, ["package.json", "pnpm-workspace.yaml"]);
  assert.deepEqual(
    overridesOf(first.workspace).map(({ key }) => key),
    ["css-what"],
  );
  assert.deepEqual(
    overridesOf(second.workspace).map(({ key }) => key),
    ["cross-spawn"],
  );
  assert.equal(existsSync(join(repo, SCRATCH)), false);
  assert.equal(read(repo, "docs-kit/pnpm-workspace.yaml"), WORKSPACE);
  assert.equal(read(repo, "docs-kit/package.json"), PACKAGE);
});

test("a resolve that fails: a warning, and the run goes on", async () => {
  const { code, printed, repo } = await runUpdate("update-overrides-offline", [], {
    latest: "25.13.0",
    workspaceText: "packages: []\noverrides:\n  css-what: ^8.1.0\n",
    fail: "pnpm install --lockfile-only",
  });

  assert.equal(code, 0, printed);
  const warning = printed.indexOf("warning: cannot check override css-what: ERR_PNPM_NO_MATCHING_VERSION");
  assert.ok(warning >= 0 && warning < printed.indexOf("Changed files:"), printed);
  assert.equal(existsSync(join(repo, SCRATCH)), false);
});

test("a key that is not a package name: not checked, and no resolve", async () => {
  const { calls, code, printed } = await runUpdate("update-overrides-selector", [], {
    latest: "25.13.0",
    workspaceText: 'packages: []\noverrides:\n  "a>b": ^1.0.0\n',
  });

  assert.equal(code, 0, printed);
  assert.match(printed, /override a>b \^1\.0\.0 \(information\): not checked: the key is not a package name/);
  assert.deepEqual(resolves(calls), []);
});

test("a run with names, or no overrides block: no override line and no resolve", async () => {
  const named = await runUpdate("update-overrides-named", ["astro"], { latest: "7.4.14", workspaceText: WORKSPACE });
  const none = await runUpdate("update-overrides-none", [], { latest: "25.13.0" });

  for (const { calls, code, printed } of [named, none]) {
    assert.equal(code, 0, printed);
    assert.doesNotMatch(printed, /override /);
    assert.deepEqual(resolves(calls), []);
  }
});

test("a failed registry read keeps the cause that pnpm writes to stdout", () => {
  const result = { status: 1, stdout: "[ERR_PNPM_PACKAGE_NOT_FOUND] No matching version found for puppeteer@99.0.0\n", stderr: "" };

  assert.equal(
    registryError("puppeteer@99.0.0", result).message,
    "cannot read puppeteer@99.0.0 from the registry: [ERR_PNPM_PACKAGE_NOT_FOUND] No matching version found for puppeteer@99.0.0",
  );
});

test("overridesOf reads a spec with a comment at the end of the line", () => {
  assert.deepEqual(overridesOf('overrides:\n  a: ^1.0.0 # why\n  b: "^2.0.0" # why\n'), [
    { key: "a", spec: "^1.0.0", comment: [] },
    { key: "b", spec: "^2.0.0", comment: [] },
  ]);
});

test("a lock that the check cannot read gives a warning, not no longer needed", async () => {
  // Each lock fails one line of the check, as the readers of the lock read the lines.
  const locks = {
    "an empty lock": "",
    "a lock of version 6.0": "lockfileVersion: '6.0'\n\npackages:\n\n  /css-what@6.1.0:\n    resolution: {integrity: sha512-x}\n",
    "a lock with no packages section": "lockfileVersion: '9.0'\n\nimporters: {}\n",
    "a lock with CRLF line ends": CROSS_SPAWN_LOCK.replaceAll("\n", "\r\n"),
    "a packages line with a space at the end": CROSS_SPAWN_LOCK.replace("\npackages:\n", "\npackages: \n"),
  };
  for (const [index, [label, lock]] of Object.entries(locks).entries()) {
    const { code, printed } = await runUpdate(`update-overrides-unreadable-${index}`, [], {
      latest: "26.1.0",
      workspaceText: WORKSPACE,
      scratchLocks: { "cross-spawn": CROSS_SPAWN_LOCK, "css-what": lock },
    });

    assert.equal(code, 0, `${label}: ${printed}`);
    assert.ok(
      printed.includes("warning: cannot check override css-what: the lock is not a pnpm lock of version 9.0 with a packages section"),
      `${label}: ${printed}`,
    );
    assert.ok(!printed.includes("override css-what ^8.1.0 (information): no longer needed"), `${label}: ${printed}`);
  }
});

test("an empty line in the overrides block: the read goes on, and the comment starts again", () => {
  assert.deepEqual(overridesOf("overrides:\n  # Remove when a.\n  a: ^1.0.0\n\n  # Remove when b.\n  b: ^2.0.0\n"), [
    { key: "a", spec: "^1.0.0", comment: ["Remove when a."] },
    { key: "b", spec: "^2.0.0", comment: ["Remove when b."] },
  ]);
});

test("an error of the check becomes the warning, and the run goes on", async () => {
  // The check of css-what writes no lock, so the read of the lock throws.
  const { code, printed } = await runUpdate("update-overrides-error", [], {
    latest: "26.1.0",
    workspaceText: WORKSPACE,
    scratchLocks: { "cross-spawn": CROSS_SPAWN_LOCK },
  });

  assert.equal(code, 0, printed);
  assert.match(printed, /warning: cannot check override css-what: ENOENT/);
  assert.match(printed, /Changed files:/);
});

test("failureCause: the ERR_PNPM line, else stderr, else stdout, else no output", () => {
  const retry = "[WARN] GET https://registry.npmjs.org/puppeteer error (ECONNRESET). Will retry in 10 seconds.";
  const error = "[ERR_PNPM_META_FETCH_FAIL] GET https://registry.npmjs.org/puppeteer: request failed";

  assert.equal(failureCause({ stdout: `${retry}\n${error}\n`, stderr: "" }), error);
  assert.equal(failureCause({ stdout: `${error}\n`, stderr: "(node:1) Warning: a warning of Node\n" }), error);
  assert.equal(failureCause({ stdout: "out\n", stderr: "\nfirst\nsecond\n" }), "first");
  assert.equal(failureCause({ stdout: "\nonly stdout\n", stderr: "" }), "only stdout");
  assert.equal(failureCause({ stdout: "", stderr: "" }), "no output");
});

test("a readable lock with no entry of the key: no longer needed, nothing uses it", async () => {
  // CROSS_SPAWN_LOCK is a pnpm 9.0 lock with a packages section and no css-what.
  const { code, printed } = await runUpdate("update-overrides-unused", [], {
    latest: "26.1.0",
    workspaceText: WORKSPACE,
    scratchLocks: { "cross-spawn": CROSS_SPAWN_LOCK, "css-what": CROSS_SPAWN_LOCK },
  });

  assert.equal(code, 0, printed);
  assert.ok(printed.includes("override css-what ^8.1.0 (information): no longer needed: nothing uses css-what"), printed);
  assert.ok(!printed.includes("warning: cannot check override css-what"), printed);
});
