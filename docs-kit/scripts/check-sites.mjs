#!/usr/bin/env node
/**
 * Builds and checks each site on the kit (sites.json) with the packed file of
 * this kit, before a tag: a kit change that breaks a real site fails here, not in
 * the pull request of the site after the tag.
 *
 *   node scripts/check-sites.mjs [--sites <file>] [name...]
 *
 * For each site: a shallow clone in .tmp/sites/<name> of the assets
 * repository; a build on the pinned kit of the site (the baseline of the
 * report); then the packed file of this kit (pnpm pack, the file that a release
 * has, as a `file:` dependency) and the gate:
 * its shared files (`docs-kit sync` of this kit), a new
 * install, the live copies of this work tree (`docs-kit tokens --from`, as the
 * docs workflow gets them before its build), build, `docs-kit test`, the nimbus lint, `nimbus check` and the
 * icon check. The social cards need the Puppeteer image: the sites job of the
 * kit CI renders and checks them after this script, in the folder of the site.
 * Last, the report: the compare of the two builds (scripts/compare-dist.mjs).
 * A failed gate fails the run; the report is for a person to read. With
 * GITHUB_STEP_SUMMARY, the report also goes there.
 */
import { spawnSync } from "node:child_process";
import { appendFileSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { compareDist, report } from "./compare-dist.mjs";

const KIT_ROOT = fileURLToPath(new URL("../", import.meta.url));
const WORK = join(KIT_ROOT, "../.tmp/sites");

/**
 * The work folders and the steps of one site. The gate runs in the folder of
 * the site, with the kit of this work tree: first the shared files of this kit
 * (pnpm reads pnpm-workspace.yaml, the packages that it links into the site,
 * only at install), and no install of the pinned kit (a changed setting makes
 * pnpm ask to remove node_modules, which it cannot do with no terminal).
 *
 * @param {{ name: string, repository: string, folder: string }} site
 * @param {string} [kitRoot] - The folder of the kit.
 * @param {string} [work] - The folder of the clones.
 * @returns {{ clone: string, docs: string, pinnedDist: string, gate: [string, string, string[]][] }}
 */
export function sitePlan(site, kitRoot = KIT_ROOT, work = WORK) {
  const clone = join(work, site.name);

  return {
    clone,
    docs: join(clone, site.folder),
    // Outside the site: Tailwind scans the files of the site that git does not ignore.
    pinnedDist: join(work, `${site.name}-dist-pinned`),
    gate: [
      ["sync with this kit", process.execPath, [join(kitRoot, "bin/docs-kit.mjs"), "sync"]],
      ["remove the pinned install", "rm", ["-rf", "node_modules"]],
      ["install with this kit", "pnpm", ["install", "--no-frozen-lockfile"]],
      // The docs workflow runs docs-kit tokens before the test and the build: a new live copy is in the site only then.
      ["the live copies of this work tree", "pnpm", ["exec", "docs-kit", "tokens", "--from", join(kitRoot, "../public/phalcon")]],
      ["build", "pnpm", ["build"]],
      ["docs-kit test", "pnpm", ["test"]],
      ["nimbus lint", "pnpm", ["lint:docs"]],
      ["nimbus check", "pnpm", ["exec", "docs-kit", "nimbus", "check"]],
      ["check-icons", "pnpm", ["exec", "docs-kit", "check-icons"]],
    ],
  };
}

/** The options: --sites <file> and the names of the sites. */
function parse(args) {
  const options = { sites: join(KIT_ROOT, "sites.json"), names: [] };
  const queue = [...args];

  while (queue.length > 0) {
    const argument = queue.shift();
    if (argument === "--sites") {
      options.sites = queue.shift();
    } else {
      options.names.push(argument);
    }
  }

  return options;
}

/**
 * Packs the kit (pnpm pack: the files list of its package.json) into the folder.
 *
 * @param {string} kitRoot - The folder of the kit.
 * @param {string} destination - The folder of the file.
 * @returns {string} The path of the file.
 */
export function packKit(kitRoot, destination) {
  const result = spawnSync("pnpm", ["pack", "--pack-destination", destination], { cwd: kitRoot, encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error(`pnpm pack failed in ${kitRoot}: ${result.stderr || result.error}`);
  }

  const { version } = JSON.parse(readFileSync(join(kitRoot, "package.json"), "utf8"));

  return join(destination, `phalcon-docs-kit-${version}.tgz`);
}

/** Runs one step. Returns true when it passes. */
function step(label, command, args, cwd) {
  console.log(`== ${label}: ${command} ${args.join(" ")}`);

  return spawnSync(command, args, { cwd, stdio: "inherit" }).status === 0;
}

/**
 * @param {{ name: string, repository: string, folder: string }} site
 * @param {string} kitFile - The packed kit (packKit).
 * @returns {{ name: string, failed: string | null, lines: string[] }}
 */
function checkSite(site, kitFile) {
  const { clone, docs, pinnedDist, gate } = sitePlan(site);
  rmSync(clone, { recursive: true, force: true });
  rmSync(pinnedDist, { recursive: true, force: true });
  mkdirSync(WORK, { recursive: true });

  if (!step("clone", "git", ["clone", "--depth", "1", `https://github.com/${site.repository}.git`, clone], KIT_ROOT)) {
    return { name: site.name, failed: "clone", lines: [] };
  }

  const manifestFile = join(docs, "package.json");
  const manifest = JSON.parse(readFileSync(manifestFile, "utf8"));
  if (!manifest.dependencies?.["@phalcon/docs-kit"]) {
    return { name: site.name, failed: "the site is not on the kit", lines: [] };
  }

  // The baseline of the report: the site as it is, on its pinned kit.
  const pinned = step("install with the pinned kit", "pnpm", ["install", "--frozen-lockfile"], docs) && step("build with the pinned kit", "pnpm", ["build"], docs);
  if (pinned) {
    renameSync(join(docs, "dist"), pinnedDist);
  }

  manifest.dependencies["@phalcon/docs-kit"] = `file:${kitFile}`;
  writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`);

  for (const [label, command, args] of gate) {
    if (!step(label, command, args, docs)) {
      return { name: site.name, failed: label, lines: [] };
    }
  }

  const lines = pinned
    ? report(pinnedDist, join(docs, "dist"), compareDist(pinnedDist, join(docs, "dist")))
    : ["no report: the build on the pinned kit failed"];

  return { name: site.name, failed: null, lines };
}

/** The result of one site, as Markdown for the job summary. */
function summary(result) {
  const status = result.failed === null ? "passed" : `failed: ${result.failed}`;

  return [`## ${result.name}: ${status}`, "", ...(result.lines.length > 0 ? ["```", ...result.lines, "```", ""] : [])].join("\n");
}

function main(args) {
  const options = parse(args);
  const sites = JSON.parse(readFileSync(options.sites, "utf8"));
  const unknown = options.names.filter((name) => !sites.some((site) => site.name === name));
  if (unknown.length > 0) {
    console.error(`unknown site: ${unknown.join(", ")}`);
    return 2;
  }

  const chosen = options.names.length > 0 ? sites.filter((site) => options.names.includes(site.name)) : sites;
  if (chosen.length === 0) {
    console.log("no site to check");
    return 0;
  }

  const kitFile = packKit(KIT_ROOT, join(WORK, "kit"));
  const results = chosen.map((site) => checkSite(site, kitFile));
  for (const result of results) {
    console.log(summary(result));
    if (process.env.GITHUB_STEP_SUMMARY) {
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary(result)}\n`);
    }
  }

  return results.every((result) => result.failed === null) ? 0 : 1;
}

if (import.meta.main) {
  process.exitCode = main(process.argv.slice(2));
}
