/**
 * Update the dependencies of the kit, then the kit lock and the fixture.
 *
 *   docs-kit/update [<package>[@<version>]...] [--reviewed]
 *
 * 1. Each named package moves to the given version, or to the newest version.
 *    A new major moves only with its version. The new spec keeps the prefix
 *    of the old spec (none, ~ or ^), and docs-kit/CHANGELOG.md gets one line
 *    for each move under "## [Unreleased]" / "### Changed". The name
 *    puppeteer is the version of the Puppeteer image of the social cards
 *    (config.puppeteer), and it moves in the same way.
 * 2. pnpm install in docs-kit/.
 * 3. A nimbus-docs move (or --reviewed): "migrate --dry-run". With migrations
 *    or required reviews, stop: a person makes them in the kit, then runs
 *    docs-kit/update --reviewed. Else "migrate --yes" records the version.
 *    The optional reviews and the outdated starter files are information.
 * 4. The fixture: pnpm install --force and docs-kit sync.
 * 5. The changed files, and the next step (docs-kit/release).
 *
 * With no package, it does steps 2 and 4 (for example after a change by hand
 * of pnpm-workspace.yaml), prints "pnpm outdated" and the newest Puppeteer,
 * then does step 5. It never commits.
 */
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const NIMBUS = "@cloudflare/nimbus-docs";
const PUPPETEER = "puppeteer";
const REPO = fileURLToPath(new URL("../../", import.meta.url));
const RESTORE = "To go back: git checkout -- docs-kit docs-kit-fixture";
const VERSION = /^\d+\.\d+\.\d+$/;

/**
 * The changelog with the lines under "## [Unreleased]" / "### Changed". It makes the section before the first release
 * heading, and the group before the first Deprecated, Removed, Fixed or Security group (else at the end of the
 * section), when they are missing.
 *
 * @param {string} text The text of docs-kit/CHANGELOG.md.
 * @param {string[]} lines The new entries ("- ...").
 * @returns {string} The new text.
 */
export function changelogWithMoves(text, lines) {
  const all = text.split("\n");
  const start = all.findIndex((line) => line.startsWith("## [Unreleased]"));
  if (start === -1) {
    let release = all.findIndex((line) => line.startsWith("## ["));
    if (release === -1) {
      release = all.length;
    }
    all.splice(release, 0, "## [Unreleased]", "", "### Changed", "", ...lines, "");

    return all.join("\n");
  }

  let end = all.findIndex((line, index) => index > start && (line.startsWith("## ") || /^\[[^\]]+\]: /.test(line)));
  if (end === -1) {
    end = all.length;
  }
  const inSection = (index) => index > start && index < end;

  const changed = all.findIndex((line, index) => inSection(index) && line === "### Changed");
  if (changed !== -1) {
    let last = all.findIndex((line, index) => index > changed && inSection(index) && line.startsWith("### "));
    if (last === -1) {
      last = end;
    }
    while (last - 1 > changed && all[last - 1].trim() === "") {
      last -= 1;
    }
    all.splice(last, 0, ...lines);

    return all.join("\n");
  }

  const later = all.findIndex((line, index) => inSection(index) && /^### (Deprecated|Removed|Fixed|Security)$/.test(line));
  if (later !== -1) {
    all.splice(later, 0, "### Changed", "", ...lines, "");

    return all.join("\n");
  }

  let at = end;
  while (at - 1 > start && all[at - 1].trim() === "") {
    at -= 1;
  }
  all.splice(at, 0, "", "### Changed", "", ...lines);

  return all.join("\n");
}

/**
 * Print the failed step, the end of its output, and the way back. The way back also removes the changes that were in
 * the kit folders before the run (`before`, the result of git status --porcelain): print them. Return 1.
 */
function failed(print, step, result, before) {
  print(`${step} failed (exit code ${result.status}):`);
  for (const line of `${result.stderr}\n${result.stdout}`.trim().split("\n").slice(-20)) {
    print(`  ${line}`);
  }
  print(RESTORE);
  if (before.status !== 0) {
    print("Warning: git status failed before the run. Read git status before the checkout: it can remove changes of yours.");
  } else if (before.stdout.trim() !== "") {
    print("Warning: these changes were there before the run, and the checkout removes them too:");
    for (const line of before.stdout.trimEnd().split("\n")) {
      print(`  ${line}`);
    }
  }

  return 1;
}

/** True when the version is in another line than the spec: another major, or another 0.Y for 0.x. */
export function isNewLine(oldSpec, version) {
  return lineOf(oldSpec.replace(/^[~^]/, "")) !== lineOf(version);
}

/** The line of a version: its major, or "0.Y" for a 0.x version. */
function lineOf(version) {
  const [major, minor] = version.split(".");

  return major === "0" ? `0.${minor}` : major;
}

/**
 * The output of an information command for the report: its output, "  none" when it has no output, or the error.
 * pnpm outdated exits 1 when it lists packages, so only a failure with no output is an error.
 */
function listing(name, result) {
  const output = result.stdout.trimEnd();
  if (output !== "") {
    return output;
  }
  if (result.status !== 0) {
    return `  ${name} failed: ${result.stderr.trim().split("\n")[0]}`;
  }

  return "  none";
}

/** The new spec of a dependency: the prefix of the old spec (none, ~ or ^) and the version. */
export function newSpec(oldSpec, version) {
  return `${/^[~^]/.exec(oldSpec)?.[0] ?? ""}${version}`;
}

/**
 * The parts of a nimbus-docs migrate report (migrate --dry-run --json).
 *
 * @param {{ migrations?: object[], reviews?: { id: string, mode?: string }[] }} report
 * @returns {{ migrations: number, required: string[], optional: string[] }} A review is required when its mode is not
 *   "optional".
 */
export function nimbusReview(report) {
  const reviews = report.reviews ?? [];

  return {
    migrations: (report.migrations ?? []).length,
    required: reviews.filter((review) => review.mode !== "optional").map((review) => review.id),
    optional: reviews.filter((review) => review.mode === "optional").map((review) => review.id),
  };
}

/** One line of a nimbus-docs outdated report: the starter files by status (most first), and the registry items. */
export function outdatedSummary(report) {
  const counts = new Map();
  for (const item of report.starter ?? []) {
    counts.set(item.status, (counts.get(item.status) ?? 0) + 1);
  }
  const starter = [...counts].sort((left, right) => right[1] - left[1]).map(([status, count]) => `${count} ${status}`);

  return `starter: ${starter.length > 0 ? starter.join(", ") : "none"}; registry: ${(report.registry ?? []).length}`;
}

/** The packages ({ name, version }, version null when not given) and the --reviewed flag of the arguments. */
function parseRequest(args) {
  const packages = [];
  let reviewed = false;
  for (const arg of args) {
    if (arg === "--reviewed") {
      reviewed = true;
    } else if (arg.startsWith("-")) {
      throw new Error(`unknown option ${arg}`);
    } else {
      const at = arg.lastIndexOf("@");
      const version = at > 0 ? arg.slice(at + 1) : null;
      if (version !== null && !VERSION.test(version)) {
        throw new Error(`${arg}: the version must be X.Y.Z`);
      }
      packages.push({ name: at > 0 ? arg.slice(0, at) : arg, version });
    }
  }

  return { packages, reviewed };
}

/**
 * Update the kit (the steps at the top of this file).
 *
 * @param {{ repoRoot: string, args: string[], run: Function, latest: Function, print: Function }} options
 *   `run(command, args, cwd)` returns `{ status, stdout, stderr }`; `latest(name)` returns the newest version of a
 *   package; `print(line)` writes one line.
 * @returns {Promise<number>} The exit code: 0, or 1 when a step stops.
 */
export async function update({ repoRoot, args, run, latest, print }) {
  const kit = join(repoRoot, "docs-kit");
  const fixture = join(repoRoot, "docs-kit-fixture/docs");

  let request;
  try {
    request = parseRequest(args);
  } catch (error) {
    print(`docs-kit/update: ${error.message}`);

    return 2;
  }

  // Check each package before a write.
  const packageFile = join(kit, "package.json");
  let packageText = readFileSync(packageFile, "utf8");
  const kitPackage = JSON.parse(packageText);
  const dependencies = kitPackage.dependencies ?? {};
  const moves = [];
  for (const { name, version } of request.packages) {
    const oldSpec = name === PUPPETEER ? kitPackage.config?.puppeteer : dependencies[name];
    if (oldSpec === undefined) {
      print(
        name === PUPPETEER
          ? "docs-kit/package.json has no config.puppeteer"
          : `${name} is not a dependency of docs-kit/package.json`,
      );

      return 1;
    }
    const target = version ?? (await latest(name));
    if (version === null && isNewLine(oldSpec, target)) {
      print(`${name} ${target} is a new major: name the version (${name}@${target})`);

      return 1;
    }
    const spec = newSpec(oldSpec, target);
    if (spec === oldSpec) {
      print(`${name} is ${oldSpec} already`);
    } else {
      moves.push({ name, oldSpec, spec });
    }
  }

  // The changes before the first write: the way back of a failed step also removes them.
  const before = run("git", ["status", "--porcelain", "--", "docs-kit", "docs-kit-fixture"], repoRoot);
  const step = (name, command, commandArgs, cwd) => {
    const result = run(command, commandArgs, cwd);

    return result.status === 0 ? null : failed(print, name, result, before);
  };

  const changelogFile = join(kit, "CHANGELOG.md");
  if (moves.length > 0) {
    for (const { name, oldSpec, spec } of moves) {
      packageText = packageText.replace(`"${name}": "${oldSpec}"`, () => `"${name}": "${spec}"`);
      print(`${name}: ${oldSpec} -> ${spec}`);
    }
    writeFileSync(packageFile, packageText);
    const lines = moves.map(({ name, oldSpec, spec }) => `- \`${name}\` from \`${oldSpec}\` to \`${spec}\`.`);
    writeFileSync(changelogFile, changelogWithMoves(readFileSync(changelogFile, "utf8"), lines));
  }

  const install = step("pnpm install", "pnpm", ["install"], kit);
  if (install !== null) {
    return install;
  }

  const nimbusMove = moves.find(({ name }) => name === NIMBUS);
  if (nimbusMove !== undefined || request.reviewed) {
    const dryRun = run("pnpm", ["exec", "nimbus-docs", "migrate", "--dry-run", "--json"], kit);
    let review;
    try {
      review = nimbusReview(JSON.parse(dryRun.stdout));
    } catch {
      return failed(print, "nimbus-docs migrate --dry-run", dryRun, before);
    }
    if ((review.migrations > 0 || review.required.length > 0) && !request.reviewed) {
      print(`nimbus-docs: ${review.migrations} migrations, required reviews: ${review.required.join(", ") || "none"}`);
      print("Run docs-kit/run pnpm exec nimbus-docs migrate --dry-run to read them.");
      print("make the reviews in the kit, then run docs-kit/update --reviewed");

      return 1;
    }
    const record = step("nimbus-docs migrate --yes", "pnpm", ["exec", "nimbus-docs", "migrate", "--yes"], kit);
    if (record !== null) {
      return record;
    }
    if (review.optional.length > 0) {
      print(`nimbus-docs optional reviews: ${review.optional.join(", ")}`);
      if (nimbusMove !== undefined) {
        const entry = `- \`${NIMBUS}\` from \`${nimbusMove.oldSpec}\` to \`${nimbusMove.spec}\`.`;
        const text = readFileSync(changelogFile, "utf8");
        writeFileSync(changelogFile, text.replace(entry, () => `${entry} Optional reviews: ${review.optional.join(", ")}.`));
      }
    }
    const outdated = run("pnpm", ["exec", "nimbus-docs", "outdated", "--json"], kit);
    try {
      print(`nimbus-docs outdated (information): ${outdatedSummary(JSON.parse(outdated.stdout))}`);
    } catch {
      print("warning: cannot read the nimbus-docs outdated report");
    }
  }

  for (const [name, commandArgs] of [
    ["fixture pnpm install --force", ["install", "--force"]],
    ["fixture docs-kit sync", ["exec", "docs-kit", "sync"]],
  ]) {
    const result = step(name, "pnpm", commandArgs, fixture);
    if (result !== null) {
      return result;
    }
  }

  if (request.packages.length === 0 && !request.reviewed) {
    print("pnpm outdated (information):");
    print(listing("pnpm outdated", run("pnpm", ["outdated"], kit)));
    try {
      print(`puppeteer (information): ${kitPackage.config?.puppeteer}, newest ${await latest(PUPPETEER)}`);
    } catch {
      print("warning: cannot read the newest version of puppeteer");
    }
  }

  print("Changed files:");
  print(listing("git status", run("git", ["status", "--short"], repoRoot)));
  print("Next: check docs-kit/CHANGELOG.md, then run docs-kit/release <X.Y.Z|major|minor|patch>.");

  return 0;
}

/** Run the update with the arguments of the command line. Return the exit code. */
async function main(args) {
  const run = (command, commandArgs, cwd) => {
    const result = spawnSync(command, commandArgs, { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

    return { status: result.status ?? 1, stdout: result.stdout ?? "", stderr: result.stderr ?? "" };
  };
  const latest = async (name) => {
    const result = run("pnpm", ["view", name, "version"], join(REPO, "docs-kit"));
    if (result.status !== 0) {
      throw new Error(`cannot read the newest version of ${name}: ${result.stderr.trim()}`);
    }

    return result.stdout.trim();
  };

  try {
    return await update({ repoRoot: REPO, args, run, latest, print: (line) => console.log(line) });
  } catch (error) {
    console.error(`docs-kit/update: ${error.message}`);

    return 1;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
