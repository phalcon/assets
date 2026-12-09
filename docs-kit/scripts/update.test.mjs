import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { workFolder } from "../tests/support.mjs";
import { changelogWithMoves, isNewLine, newSpec, nimbusReview, outdatedSummary, update } from "./update.mjs";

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

const PACKAGE = '{\n  "name": "@phalcon/docs-kit",\n  "version": "2.0.0",\n  "dependencies": {\n    "@cloudflare/nimbus-docs": "0.20.0",\n    "astro": "~7.3.8"\n  }\n}\n';
const CHANGELOG = "# Changelog\n\n## [2.0.0](https://github.com/phalcon/assets/releases/tag/kit-v2.0.0) (2026-12-05)\n\n- Old.\n";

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
 * @param {{ latest?: string, migrate?: object, fail?: string }} options The newest version, the migrate report, and
 *   the name of a call that fails.
 */
async function runUpdate(name, args, options) {
  const repo = workFolder(name);
  mkdirSync(join(repo, "docs-kit"), { recursive: true });
  mkdirSync(join(repo, "docs-kit-fixture/docs"), { recursive: true });
  writeFileSync(join(repo, "docs-kit/package.json"), PACKAGE);
  writeFileSync(join(repo, "docs-kit/CHANGELOG.md"), CHANGELOG);

  const calls = [];
  const lines = [];
  const run = (command, commandArgs, cwd) => {
    const call = { command, args: commandArgs, cwd };
    calls.push(call);
    const called = callName(call);
    if (called === options.fail) {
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
    if (called === "pnpm outdated") {
      return { status: 1, stdout: "astro  7.3.8  7.4.14\n", stderr: "" };
    }

    return { status: 0, stdout: "", stderr: "" };
  };
  const code = await update({
    repoRoot: repo,
    args,
    run,
    latest: async () => options.latest,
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
  assert.deepEqual(calls.map(callName), ["pnpm install", "nimbus-docs migrate --dry-run --json"]);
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
});

test("no packages: install, fixture, outdated", async () => {
  const { calls, code, printed } = await runUpdate("update-none", [], {});

  assert.equal(code, 0, printed);
  assert.deepEqual(calls.map(callName), [
    "pnpm install",
    "fixture pnpm install --force",
    "fixture docs-kit sync",
    "pnpm outdated",
    "git status --short",
  ]);
  assert.match(printed, /astro {2}7\.3\.8 {2}7\.4\.14/);
});
