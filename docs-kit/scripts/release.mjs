/**
 * Write a kit release in docs-kit/: the version in package.json, the release
 * heading in place of "## [Unreleased]" in CHANGELOG.md, and the two pins of
 * a new site (starter/new/package.json and starter/new/docs.yml). It writes
 * nothing when a step fails.
 *
 *   docs-kit/release <X.Y.Z|major|minor|patch>
 *
 * Then commit, open the pull request, merge it, and run docs-kit/tag.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { releases } from "./changelog.mjs";
import { releaseAddress } from "./checks.mjs";

const KIT = fileURLToPath(new URL("../", import.meta.url));
const UNRELEASED = "## [Unreleased]\n";
const VERSION = /^(\d+)\.(\d+)\.(\d+)$/;

/** A negative number when version `left` is older than `right`, 0 when they are the same, else a positive number. */
function compare(left, right) {
  const [leftParts, rightParts] = [parts(left), parts(right)];
  for (const index of [0, 1, 2]) {
    if (leftParts[index] !== rightParts[index]) {
      return leftParts[index] - rightParts[index];
    }
  }

  return 0;
}

/**
 * The next kit version.
 *
 * @param {string} current The version in docs-kit/package.json.
 * @param {string} target A version X.Y.Z, or "major", "minor" or "patch".
 * @returns {string} The next version. Throws when it is not greater than the current version.
 */
export function nextVersion(current, target) {
  const [major, minor, patch] = parts(current);
  let version = target;
  if (target === "major") {
    version = `${major + 1}.0.0`;
  } else if (target === "minor") {
    version = `${major}.${minor + 1}.0`;
  } else if (target === "patch") {
    version = `${major}.${minor}.${patch + 1}`;
  } else if (parts(target) === null) {
    throw new Error("the version must be X.Y.Z, major, minor or patch");
  }

  if (compare(version, current) <= 0) {
    throw new Error(`the version must be greater than ${current}`);
  }

  return version;
}

/** The three numbers of a version X.Y.Z, or null for another text. */
function parts(version) {
  const match = VERSION.exec(version);

  return match === null ? null : match.slice(1).map(Number);
}

/**
 * Write the release files of the next kit version.
 *
 * @param {string} kitRoot The folder of the kit (docs-kit/).
 * @param {string} target A version X.Y.Z, or "major", "minor" or "patch".
 * @param {string} date The date of the release heading (YYYY-MM-DD).
 * @returns {string[]} The paths of the four files, from the root of the repository. Throws, with no file written, when
 *   the changelog has no unreleased entry, or when an old text is not one time in its file.
 */
export function release(kitRoot, target, date) {
  const read = (file) => readFileSync(join(kitRoot, file), "utf8");
  const packageText = read("package.json");
  const current = JSON.parse(packageText).version;
  const version = nextVersion(current, target);

  const changelog = read("CHANGELOG.md");
  const unreleased = releases(changelog, "docs-kit/CHANGELOG.md").find(({ name }) => name === "Unreleased");
  if (unreleased === undefined || !unreleased.lines.some((line) => line.startsWith("- "))) {
    throw new Error("no unreleased entries in docs-kit/CHANGELOG.md");
  }

  const heading = `## [${version}](https://github.com/phalcon/assets/releases/tag/kit-v${version}) (${date})\n`;
  const texts = new Map([
    ["package.json", replaceOnce(packageText, `"version": "${current}"`, `"version": "${version}"`, "package.json")],
    ["CHANGELOG.md", replaceOnce(changelog, UNRELEASED, heading, "CHANGELOG.md")],
    ["starter/new/package.json", replaceOnce(read("starter/new/package.json"), releaseAddress(current), releaseAddress(version), "starter/new/package.json")],
    ["starter/new/docs.yml", replaceOnce(read("starter/new/docs.yml"), `# kit-v${current}\n`, `# kit-v${version}\n`, "starter/new/docs.yml")],
  ]);
  for (const [file, text] of texts) {
    writeFileSync(join(kitRoot, file), text);
  }

  return [...texts.keys()].map((file) => `docs-kit/${file}`);
}

/** The text with the one `old` text replaced. Throws when `old` is not one time in the text of the kit file. */
function replaceOnce(text, old, replacement, file) {
  if (text.split(old).length !== 2) {
    throw new Error(`"${old.trim()}" is not one time in docs-kit/${file}`);
  }

  return text.replace(old, () => replacement);
}

/** Write the release of the target of the command line. Return the exit code. */
function main([target]) {
  if (target === undefined) {
    console.error("usage: docs-kit/release <X.Y.Z|major|minor|patch>");

    return 2;
  }

  try {
    const current = JSON.parse(readFileSync(join(KIT, "package.json"), "utf8")).version;
    const written = release(KIT, target, new Date().toISOString().slice(0, 10));
    const version = JSON.parse(readFileSync(join(KIT, "package.json"), "utf8")).version;
    console.log(`kit-v${current} -> kit-v${version}: wrote ${written.join(", ")}`);
    console.log("Next: commit, open the pull request, merge it when the CI is green, then run docs-kit/tag.");

    return 0;
  } catch (error) {
    console.error(`docs-kit/release: ${error.message}`);

    return 1;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
