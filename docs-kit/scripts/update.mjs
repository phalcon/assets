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
 * of pnpm-workspace.yaml), prints "pnpm outdated", the newest Puppeteer and
 * one line for each override of docs-kit/pnpm-workspace.yaml, then does step
 * 5. An override line says "still needed" or "no longer needed": it comes
 * from a lock without that override (pnpm install --lockfile-only in
 * .tmp/override-check/ of the repository, deleted after the check). It never
 * commits.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const NIMBUS = "@cloudflare/nimbus-docs";
/** A package name: "name" or "@scope/name". */
const PACKAGE_NAME = /^(@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*$/i;
const PUPPETEER = "puppeteer";
const REMOVE = "Remove it from the three pnpm-workspace.yaml files and the root package.json.";
const REPO = fileURLToPath(new URL("../../", import.meta.url));
const RESTORE = "To go back: git checkout -- docs-kit docs-kit-fixture";
/** The scratch folder of the override check, from the root of the repository (ignored by git). */
const SCRATCH = ".tmp/override-check";
const VERSION = /^\d+\.\d+\.\d+$/;

/** True when the version is the floor or newer. The three numbers compare; a prerelease suffix is ignored. */
export function atLeast(version, floor) {
  return compareVersions(version, floor) >= 0;
}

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
 * The information line of one override. The check makes a new scratch folder with docs-kit/package.json and the
 * workspace text without this override, resolves a lock there (pnpm install --lockfile-only), reads the lock, and
 * deletes the folder. It writes no file of the kit or of the fixture.
 *
 * @param {string} repoRoot The root of the assets repository.
 * @param {Function} run `run(command, args, cwd)` returns `{ status, stdout, stderr }`.
 * @param {string} workspace The text of docs-kit/pnpm-workspace.yaml.
 * @param {{ key: string, spec: string }} override The override to check.
 * @returns {string} The line: still needed, no longer needed, not checked, or a warning.
 */
function checkOverride(repoRoot, run, workspace, override) {
  const reason = overrideSkip(override);
  if (reason !== null) {
    return `override ${override.key} ${override.spec} (information): not checked: ${reason}`;
  }

  const scratch = join(repoRoot, SCRATCH);
  const warning = (text) => `warning: cannot check override ${override.key}: ${text.trim().split("\n")[0]}`;
  try {
    rmSync(scratch, { recursive: true, force: true });
    mkdirSync(scratch, { recursive: true });
    writeFileSync(join(scratch, "package.json"), readFileSync(join(repoRoot, "docs-kit/package.json"), "utf8"));
    writeFileSync(join(scratch, "pnpm-workspace.yaml"), workspaceWithout(workspace, override.key));
    const result = run("pnpm", ["install", "--lockfile-only"], scratch);
    if (result.status !== 0) {
      return warning(failureCause(result));
    }

    const lockText = readFileSync(join(scratch, "pnpm-lock.yaml"), "utf8");
    // A lock that the readers cannot read must not give "no longer needed". The readers compare whole lines.
    const lockLines = lockText.split("\n");
    if (!lockLines.includes("lockfileVersion: '9.0'") || !lockLines.includes("packages:")) {
      return warning("the lock is not a pnpm lock of version 9.0 with a packages section");
    }

    return overrideLine(override, lockText);
  } catch (error) {
    return warning(error.message);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

/** A negative number when version `left` is older than `right`, 0 when the three numbers are the same, else positive. */
function compareVersions(left, right) {
  const [leftParts, rightParts] = [versionNumbers(left), versionNumbers(right)];
  for (const index of [0, 1, 2]) {
    if (leftParts[index] !== rightParts[index]) {
      return leftParts[index] - rightParts[index];
    }
  }

  return 0;
}

/** The key of an entry line of a pnpm lock section (two spaces, the key, a colon), without quotes; else null. */
function entryKey(line) {
  if (!/^ {2}\S/.test(line)) {
    return null;
  }

  return line.slice(2, line.lastIndexOf(":")).replace(/^'|'$/g, "");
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

/**
 * The cause of a failed command, in one line: the first line with "ERR_PNPM_" (pnpm writes its errors to stdout, and
 * its retry lines come before them), else the first line of stderr, else the first line of stdout.
 *
 * @param {{ stdout: string, stderr: string }} result The result of the command.
 * @returns {string} The line, or "no output".
 */
export function failureCause(result) {
  const lines = (text) => text.split("\n").map((line) => line.trim()).filter((line) => line !== "");
  const stderr = lines(result.stderr);
  const stdout = lines(result.stdout);

  return [...stderr, ...stdout].find((line) => line.includes("ERR_PNPM_")) ?? stderr[0] ?? stdout[0] ?? "no output";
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

/** The lines of a top section of a pnpm lock (for example "packages"), without its heading. */
function lockSection(lockText, heading) {
  const lines = lockText.split("\n");
  const start = lines.indexOf(`${heading}:`);
  if (start === -1) {
    return [];
  }
  const end = lines.findIndex((line, index) => index > start && /^\S/.test(line));

  return lines.slice(start + 1, end === -1 ? lines.length : end);
}

/**
 * The packages that use one version of a package in a pnpm lock: the entries of "snapshots:" whose dependencies or
 * optional dependencies have `<name>: <version>` (a peer suffix "(...)" of the value is ignored).
 *
 * @returns {string[]} "<user> <user version>", unique and sorted.
 */
export function lockUsers(lockText, name, version) {
  const users = new Set();
  let user = null;
  let inDependencies = false;
  for (const line of lockSection(lockText, "snapshots")) {
    const key = entryKey(line);
    if (key !== null) {
      user = packageOf(key);
      inDependencies = false;
    } else if (/^ {4}\S/.test(line)) {
      inDependencies = /^ {4}(dependencies|optionalDependencies):$/.test(line);
    } else if (inDependencies && user !== null) {
      const dependency = /^ {6}'?([^':]+)'?: (.+)$/.exec(line);
      if (dependency !== null && dependency[1] === name && dependency[2].split("(")[0] === version) {
        users.add(`${user.name} ${user.version}`);
      }
    }
  }

  return [...users].sort();
}

/** The versions of a package in the "packages:" section of a pnpm lock: unique, old first. */
export function lockVersions(lockText, name) {
  const versions = new Set();
  for (const line of lockSection(lockText, "packages")) {
    const key = entryKey(line);
    if (key !== null && packageOf(key).name === name) {
      versions.add(packageOf(key).version);
    }
  }

  return [...versions].sort(compareVersions);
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

/**
 * One line of a nimbus-docs outdated report: the starter files behind upstream, by status (most first), and the
 * registry components behind. A "clean" file is behind too: the kit did not edit it. A "local" file is not behind: only
 * the kit changed it. A part that nimbus cannot read is "unavailable", not 0.
 */
export function outdatedSummary(report) {
  const part = (scope, count, details) => {
    if ((report.errors ?? []).some((error) => error.scope === scope || error.scope === "project")) {
      return "unavailable";
    }

    return count > 0 ? `${count} (${details.join(", ")})` : "0";
  };

  const starter = (report.starter ?? []).filter(({ status }) => status !== "local");
  const counts = new Map();
  for (const { status } of starter) {
    counts.set(status, (counts.get(status) ?? 0) + 1);
  }
  const statuses = [...counts].sort((left, right) => right[1] - left[1]).map(([status, count]) => `${count} ${status}`);
  const registry = (report.registry ?? []).filter(({ upstream }) => upstream === "behind").map(({ slug }) => slug);

  return (
    `starter files behind upstream: ${part("starter", starter.length, statuses)}; ` +
    `registry components behind: ${part("registry", registry.length, registry)}`
  );
}

/**
 * The entries of the "overrides:" block of the lines of a pnpm-workspace.yaml text. The block stops at the first line
 * that does not start with a space; an empty line ends the comment of the next entry. A comment at the end of an entry
 * line ("a: ^1.0.0 # why") is not part of the spec.
 *
 * @returns {{ index: number, key: string, spec: string, comment: string[] }[]} `index` is the line of the entry.
 */
function overrideEntries(lines) {
  const start = lines.findIndex((line) => /^overrides:\s*$/.test(line));
  if (start === -1) {
    return [];
  }

  const entries = [];
  let comment = [];
  for (let index = start + 1; index < lines.length; index += 1) {
    const line = lines[index];
    if (line.trim() === "") {
      comment = [];
      continue;
    }
    if (!line.startsWith(" ")) {
      break;
    }
    if (line.trim().startsWith("#")) {
      comment.push(line.trim().replace(/^# ?/, ""));
      continue;
    }
    const entry = /^\s+(['"]?)(.+?)\1:\s+(['"]?)(.*?)\3(?:\s+#.*)?\s*$/.exec(line);
    if (entry !== null) {
      entries.push({ index, key: entry[2], spec: entry[4], comment });
    }
    comment = [];
  }

  return entries;
}

/** The floor of an override spec: X.Y.Z of "X.Y.Z", "^X.Y.Z", "~X.Y.Z" or ">=X.Y.Z"; else null. */
export function overrideFloor(spec) {
  return /^(?:[~^]|>=\s*)?(\d+\.\d+\.\d+)$/.exec(spec.trim())?.[1] ?? null;
}

/**
 * The information line of an override, from a lock that pnpm resolved without it. "still needed" lists the versions
 * below the floor of the spec and the packages that use them; else "no longer needed".
 *
 * @param {{ key: string, spec: string }} override An override with a floor (overrideSkip gives null).
 * @param {string} lockText The lock without the override.
 * @returns {string} The line.
 */
export function overrideLine({ key, spec }, lockText) {
  const head = `override ${key} ${spec} (information):`;
  const floor = overrideFloor(spec);
  const versions = lockVersions(lockText, key);
  const old = versions.filter((version) => !atLeast(version, floor));
  if (old.length > 0) {
    const parts = old.map((version) => {
      const users = lockUsers(lockText, key, version);

      return users.length > 0 ? `${key} ${version} (${users.join(", ")})` : `${key} ${version}`;
    });

    return `${head} still needed: without it, ${parts.join("; ")}`;
  }

  const found = versions.length > 0 ? `without it, ${key} ${versions.join(", ")}` : `nothing uses ${key}`;

  return `${head} no longer needed: ${found}. ${REMOVE}`;
}

/** The reason not to check an override: a key that is not a package name, or a spec with no version; else null. */
export function overrideSkip({ key, spec }) {
  if (!PACKAGE_NAME.test(key)) {
    return "the key is not a package name";
  }
  if (overrideFloor(spec) === null) {
    return "no version in the spec";
  }

  return null;
}

/**
 * The overrides of a pnpm-workspace.yaml text, in the order of the file. The key and the spec have no quotes; the
 * comment is the text of the "#" lines directly above the entry.
 *
 * @returns {{ key: string, spec: string, comment: string[] }[]} No "overrides:" block: [].
 */
export function overridesOf(text) {
  return overrideEntries(text.split("\n")).map(({ key, spec, comment }) => ({ key, spec, comment }));
}

/** The name and the version of a key of a pnpm lock, for example "@scope/name@1.0.0(peer@2.0.0)". */
function packageOf(key) {
  const plain = key.split("(")[0];
  const at = plain.lastIndexOf("@");

  return { name: plain.slice(0, at), version: plain.slice(at + 1) };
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
 * The error of a failed registry read (`pnpm view <name> version`), with the cause of failureCause.
 *
 * @param {string} name The package, or the package and its version (`puppeteer@26.1.0`).
 * @param {{ status: number, stdout: string, stderr: string }} result The result of the command.
 * @returns {Error}
 */
export function registryError(name, result) {
  return new Error(`cannot read ${name} from the registry: ${failureCause(result)}`);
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
    if (name === PUPPETEER && version !== null) {
      // No install uses the Puppeteer version, so the registry is the only check before the write.
      let known;
      try {
        known = await latest(`${PUPPETEER}@${version}`);
      } catch (error) {
        print(error.message);

        return 1;
      }
      if (known !== version) {
        print(`${PUPPETEER} ${version} is not a version in the registry`);

        return 1;
      }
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
    const puppeteerVersion = kitPackage.config?.puppeteer;
    if (puppeteerVersion === undefined) {
      print("warning: docs-kit/package.json has no config.puppeteer");
    } else {
      try {
        print(`puppeteer (information): ${puppeteerVersion}, newest ${await latest(PUPPETEER)}`);
      } catch (error) {
        print(`warning: ${error.message}`);
      }
    }
    const workspaceFile = join(kit, "pnpm-workspace.yaml");
    if (existsSync(workspaceFile)) {
      const workspace = readFileSync(workspaceFile, "utf8");
      for (const override of overridesOf(workspace)) {
        print(checkOverride(repoRoot, run, workspace, override));
      }
    }
  }

  print("Changed files:");
  print(listing("git status", run("git", ["status", "--short"], repoRoot)));
  print("Next: check docs-kit/CHANGELOG.md, then run docs-kit/release <X.Y.Z|major|minor|patch>.");

  return 0;
}

/** The three numbers of a version; a prerelease suffix ("-beta.1") is ignored. */
function versionNumbers(version) {
  return version.split("-")[0].split(".").map(Number);
}

/**
 * A pnpm-workspace.yaml text without the entry line of one override. When no entry is left, the "overrides:" line
 * also goes, so that the text has no empty block.
 */
export function workspaceWithout(text, key) {
  const lines = text.split("\n");
  const entries = overrideEntries(lines);
  const remove = new Set(entries.filter((entry) => entry.key === key).map((entry) => entry.index));
  if (entries.length > 0 && entries.every((entry) => remove.has(entry.index))) {
    remove.add(lines.findIndex((line) => /^overrides:\s*$/.test(line)));
  }

  return lines.filter((line, index) => !remove.has(index)).join("\n");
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
      throw registryError(name, result);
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

if (import.meta.main) {
  process.exitCode = await main(process.argv.slice(2));
}
