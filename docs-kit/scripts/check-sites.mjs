#!/usr/bin/env node
/**
 * Builds and checks each site on the kit (sites.json) with the kit of this work
 * tree, before a tag: a kit change that breaks a real site fails here, not in
 * the pull request of the site after the tag.
 *
 *   node scripts/check-sites.mjs [--sites <file>] [name...]
 *
 * For each site: a shallow clone in .tmp/sites/<name> of the assets
 * repository; a build on the pinned kit of the site (the baseline of the
 * report); then the kit of this work tree (a `file:` dependency) and the gate:
 * install, build, `docs-kit test`, the nimbus lint, `nimbus check` and the
 * icon check. The social cards need the Puppeteer image: the fixture job of
 * the shared workflow checks them. Last, the report: the compare of the two
 * builds (scripts/compare-dist.mjs). A failed gate fails the run; the report is
 * for a person to read. With GITHUB_STEP_SUMMARY, the report also goes there.
 */
import { spawnSync } from "node:child_process";
import { appendFileSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { compareDist, report } from "./compare-dist.mjs";

const KIT_ROOT = fileURLToPath(new URL("../", import.meta.url));
const WORK = join(KIT_ROOT, "../.tmp/sites");

/** The gate: each step runs pnpm in the folder of the site, with the kit of this work tree. */
const GATE = [
  ["install with this kit", ["install", "--no-frozen-lockfile"]],
  ["build", ["build"]],
  ["docs-kit test", ["test"]],
  ["nimbus lint", ["lint:docs"]],
  ["nimbus check", ["exec", "docs-kit", "nimbus", "check"]],
  ["check-icons", ["exec", "docs-kit", "check-icons"]],
];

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

/** Runs one step. Returns true when it passes. */
function step(label, command, args, cwd) {
  console.log(`== ${label}: ${command} ${args.join(" ")}`);

  return spawnSync(command, args, { cwd, stdio: "inherit" }).status === 0;
}

/**
 * @param {{ name: string, repository: string, folder: string }} site
 * @returns {{ name: string, failed: string | null, lines: string[] }}
 */
function checkSite(site) {
  const clone = join(WORK, site.name);
  rmSync(clone, { recursive: true, force: true });
  mkdirSync(WORK, { recursive: true });

  if (!step("clone", "git", ["clone", "--depth", "1", `https://github.com/${site.repository}.git`, clone], KIT_ROOT)) {
    return { name: site.name, failed: "clone", lines: [] };
  }

  const docs = join(clone, site.folder);
  const manifestFile = join(docs, "package.json");
  const manifest = JSON.parse(readFileSync(manifestFile, "utf8"));
  if (!manifest.dependencies?.["@phalcon/docs-kit"]) {
    return { name: site.name, failed: "the site is not on the kit", lines: [] };
  }

  // The baseline of the report: the site as it is, on its pinned kit.
  const pinned = step("install with the pinned kit", "pnpm", ["install", "--frozen-lockfile"], docs) && step("build with the pinned kit", "pnpm", ["build"], docs);
  if (pinned) {
    renameSync(join(docs, "dist"), join(docs, "dist-pinned"));
  }

  manifest.dependencies["@phalcon/docs-kit"] = `file:${KIT_ROOT}`;
  writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`);

  for (const [label, args] of GATE) {
    if (!step(label, "pnpm", args, docs)) {
      return { name: site.name, failed: label, lines: [] };
    }
  }

  const lines = pinned
    ? report(join(docs, "dist-pinned"), join(docs, "dist"), compareDist(join(docs, "dist-pinned"), join(docs, "dist")))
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

  const results = chosen.map(checkSite);
  for (const result of results) {
    console.log(summary(result));
    if (process.env.GITHUB_STEP_SUMMARY) {
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary(result)}\n`);
    }
  }

  return results.every((result) => result.failed === null) ? 0 : 1;
}

process.exitCode = main(process.argv.slice(2));
