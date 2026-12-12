#!/usr/bin/env node
/**
 * Compares two builds of a site (two dist/ folders): the files that only one
 * of them has, and the files that differ. Before the compare, the parts that
 * change when a file moves and nothing else does are made the same:
 *
 * - a file of _astro/ named <name>.<hash>.<ext> is matched by <name>.<ext>, and
 *   the text files name it so;
 * - a chunk of _astro/ named <name>-<id>.<hash>.js, with the id that Astro makes
 *   from its path, is matched by <name>.js;
 * - the scope ids that Astro makes from the path of a component
 *   (`astro-cid-<id>`, `data-astro-transition-scope="astro-<id>-`).
 *
 * `build.json`, the build stamp, is not compared: it changes on each build.
 *
 *   node scripts/compare-dist.mjs [--all] <baseline dist> <candidate dist>
 *
 * It prints the three lists, and the first 5 changed parts of each changed text
 * file (with --all, each changed part in full). It is a report: the exit code
 * is 0.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

/** A hashed asset of Astro: _astro/<name>.<hash>.<ext>. */
const HASHED = /^(_astro\/.+)\.[A-Za-z0-9_-]{8}\.([A-Za-z0-9]+)$/;

/** A chunk of Astro with the id of its path: _astro/<name>-<id>.<hash>.js. */
const CHUNK = /^(_astro\/.+)-[A-Za-z0-9_-]{8}\.[A-Za-z0-9_-]{8}\.js$/;

/** The text files: the hashed names and the scope ids in them are made the same. */
const TEXT = /\.(?:css|html|js|json|md|mjs|svg|txt|webmanifest|xml)$|(?:^|\/)_(?:headers|redirects)$/;

/** The path of a file without the hash of Astro, and without the path id of a chunk. */
const keyOf = (path) => (CHUNK.test(path) ? path.replace(CHUNK, "$1.js") : path.replace(HASHED, "$1.$2"));

/** The files of a folder: their paths, with / as the separator. */
function filesOf(folder) {
  return readdirSync(folder, { recursive: true })
    .map((path) => String(path).split("\\").join("/"))
    .filter((path) => path !== "build.json" && statSync(join(folder, path)).isFile())
    .sort();
}

/** The content of a file of a build, with the hashed names and the scope ids made the same. */
function normalized(folder, path, hashed) {
  const bytes = readFileSync(join(folder, path));
  if (!TEXT.test(path)) {
    return bytes.toString("base64");
  }

  let text = bytes.toString("utf8");
  for (const [name, key] of hashed) {
    text = text.replaceAll(name, key);
  }

  return text
    .replace(/astro-cid-[a-z0-9]+/g, "astro-cid-X")
    .replace(/data-astro-transition-scope="astro-[a-z0-9]+-/g, 'data-astro-transition-scope="astro-X-');
}

/** The hashed asset names of a build and their names without the hash, the longest first. */
function hashedNames(files) {
  return files
    .filter((path) => HASHED.test(path))
    .map((path) => [path.split("/").at(-1), keyOf(path).split("/").at(-1)])
    .sort((left, right) => right[0].length - left[0].length);
}

/** The files of a build by their key, each key with the normalized contents of its files. */
function build(folder) {
  const files = filesOf(folder);
  const hashed = hashedNames(files);
  const byKey = new Map();

  for (const path of files) {
    const key = keyOf(path);
    byKey.set(key, [...(byKey.get(key) ?? []), normalized(folder, path, hashed)]);
  }

  return new Map([...byKey].map(([key, contents]) => [key, contents.sort().join("\0")]));
}

/**
 * @param {string} baseline - A dist/ folder.
 * @param {string} candidate - Another dist/ folder.
 * @returns {{ onlyInBaseline: string[], onlyInCandidate: string[], changed: string[] }} The keys, sorted.
 */
export function compareDist(baseline, candidate) {
  const before = build(baseline);
  const after = build(candidate);

  return {
    onlyInBaseline: [...before.keys()].filter((key) => !after.has(key)).sort(),
    onlyInCandidate: [...after.keys()].filter((key) => !before.has(key)).sort(),
    changed: [...before.keys()].filter((key) => after.has(key) && before.get(key) !== after.get(key)).sort(),
  };
}

/**
 * The report of a compare, as lines.
 *
 * @param {{ all?: boolean }} [options] - all: each changed part of a file in full, not the first 5 cut to 160 characters.
 */
export function report(baseline, candidate, result, { all = false } = {}) {
  const lines = [
    `only in ${baseline}: ${result.onlyInBaseline.length}`,
    ...result.onlyInBaseline.map((key) => `  ${key}`),
    `only in ${candidate}: ${result.onlyInCandidate.length}`,
    ...result.onlyInCandidate.map((key) => `  ${key}`),
    `changed: ${result.changed.length}`,
  ];

  // The lines come from the normalized text, as the compare: the scope ids hide no change.
  const hashedBefore = hashedNames(filesOf(baseline));
  const hashedAfter = hashedNames(filesOf(candidate));

  for (const key of result.changed) {
    lines.push(`  ${key}`);
    // A hashed asset is listed by its name without the hash: there is no file of that name to read.
    if (TEXT.test(key) && existsSync(join(baseline, key)) && existsSync(join(candidate, key))) {
      const left = normalized(baseline, key, hashedBefore).split(/(?<=>)/);
      const right = normalized(candidate, key, hashedAfter).split(/(?<=>)/);
      const differ = left.map((part, index) => [part, right[index] ?? ""]).filter(([one, two]) => one !== two);
      const shown = all ? differ : differ.slice(0, 5).map(([one, two]) => [one.slice(0, 160), two.slice(0, 160)]);
      shown.forEach(([one, two]) => lines.push(`    - ${one}`, `    + ${two}`));
    }
  }

  return lines;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const [baseline, candidate] = args.filter((arg) => arg !== "--all");
  if (!baseline || !candidate) {
    console.error("Usage: node scripts/compare-dist.mjs [--all] <baseline dist> <candidate dist>");
    process.exit(2);
  }
  report(baseline, candidate, compareDist(baseline, candidate), { all: args.includes("--all") }).forEach((line) => console.log(line));
}
