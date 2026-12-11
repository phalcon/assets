import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { workFolder } from "../tests/support.mjs";
import { changelogWithMoves, isNewLine, newSpec, nimbusReview, outdatedSummary, update } from "./update.mjs";

/** The call that reads the changes in the kit folders before the first write. */
const BEFORE = "git status --porcelain -- docs-kit docs-kit-fixture";

const CHANGELOG = "# Changelog\n\n## [2.0.0](https://github.com/phalcon/assets/releases/tag/kit-v2.0.0) (2026-12-05)\n\n- Old.\n";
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
  ],
  registry: [{ slug: "popover", upstream: "behind" }],
};

const PACKAGE = '{\n  "name": "@phalcon/docs-kit",\n  "version": "2.0.0",\n  "config": {\n    "puppeteer": "25.12.0"\n  },\n  "dependencies": {\n    "@cloudflare/nimbus-docs": "0.20.0",\n    "astro": "~7.3.8"\n  }\n}\n';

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
 *   packageText?: string }} options The newest version (or the error of its read), the migrate report, the names of
 *   the calls that fail, the changes in the kit folders before the run, and the text of docs-kit/package.json.
 */
async function runUpdate(name, args, options) {
  const repo = workFolder(name);
  mkdirSync(join(repo, "docs-kit"), { recursive: true });
  mkdirSync(join(repo, "docs-kit-fixture/docs"), { recursive: true });
  writeFileSync(join(repo, "docs-kit/package.json"), options.packageText ?? PACKAGE);
  writeFileSync(join(repo, "docs-kit/CHANGELOG.md"), CHANGELOG);

  const calls = [];
  const lines = [];
  const run = (command, commandArgs, cwd) => {
    const call = { command, args: commandArgs, cwd };
    calls.push(call);
    const called = callName(call);
    if ([].concat(options.fail ?? []).includes(called)) {
      return { status: 1, stdout: "", stderr: "ERR_PNPM_NO_MATCHING_VERSION\n" };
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
    latest: async () => {
      if (options.latestError !== undefined) {
        throw options.latestError;
      }

      return options.latest;
    },
    print: (line) => lines.push(line),
  });

  return { calls, code, printed: lines.join("\n"), repo };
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
  assert.equal(outdatedSummary(OUTDATED), "starter: 2 clean, 1 added, 1 hand-merge; registry: 1");
  assert.equal(outdatedSummary({ starter: [], registry: [] }), "starter: none; registry: 0");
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
  assert.match(printed, /starter: 2 clean, 1 added, 1 hand-merge; registry: 1/);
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

test("no packages: the Puppeteer line after pnpm outdated", async () => {
  const { code, printed } = await runUpdate("update-none-puppeteer", [], { latest: "25.13.0" });

  assert.equal(code, 0, printed);
  assert.match(printed, /puppeteer \(information\): 25\.12\.0, newest 25\.13\.0/);
});

test("no packages and no newest Puppeteer: a warning, and the run goes on", async () => {
  const { code, printed } = await runUpdate("update-none-offline", [], { latestError: new Error("offline") });

  assert.equal(code, 0, printed);
  assert.match(printed, /warning: cannot read the newest version of puppeteer/);
  assert.match(printed, /Changed files:/);
});
