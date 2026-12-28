#!/usr/bin/env node
/**
 * The command of the docs kit. It runs in the folder of a site (docs/), the
 * folder that has src/lib/site.mjs.
 *
 *   docs-kit astro build        # Astro of the kit, in the site
 *   docs-kit nimbus check       # nimbus-docs of the kit, in the site
 *   docs-kit register           # the generated files of the site
 *   docs-kit changelog          # the changelog page of each version
 *
 * Astro and nimbus-docs are dependencies of the kit, not of the site: the
 * command finds their programs from the kit. It puts the programs of the kit
 * first on PATH, because nimbus starts `pagefind` by name.
 */

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { changelogPages } from "../scripts/changelog.mjs";
import { loadExtension } from "../scripts/extension.mjs";
import { register } from "../scripts/register-versions.mjs";
import { ensureSite, loadSite, SiteError } from "../scripts/site.mjs";
import { productName } from "../src/lib/versions.mjs";

const KIT_ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const KIT_PROGRAMS = join(KIT_ROOT, "node_modules", ".bin");

/**
 * The path of the program `binName` of the package `packageName`, as the kit
 * resolves the package.
 */
function packageBin(packageName, binName) {
  let folder = dirname(fileURLToPath(import.meta.resolve(packageName)));
  while (!isPackageFolder(folder, packageName)) {
    const parent = dirname(folder);
    if (parent === folder) {
      throw new Error(`docs-kit: the package ${packageName} has no package.json`);
    }
    folder = parent;
  }

  const manifest = JSON.parse(readFileSync(join(folder, "package.json"), "utf8"));
  const bin = typeof manifest.bin === "string" ? manifest.bin : manifest.bin[binName];

  return join(folder, bin);
}

function isPackageFolder(folder, packageName) {
  const manifest = join(folder, "package.json");

  return existsSync(manifest) && JSON.parse(readFileSync(manifest, "utf8")).name === packageName;
}

/** Runs a program of a kit dependency in the site. Returns its exit code. */
function runTool(packageName, binName, args, siteRoot) {
  const env = { ...process.env, PATH: `${KIT_PROGRAMS}:${process.env.PATH ?? ""}` };
  const result = spawnSync(process.execPath, [packageBin(packageName, binName), ...args], { cwd: siteRoot, env, stdio: "inherit" });

  return result.status ?? 1;
}

/** Writes the generated files. src/pages/ of a site has only generated files: it is written again from nothing. */
async function registerSite(siteRoot) {
  ensureSite(siteRoot);
  const files = register(siteRoot, await loadExtension(siteRoot));
  rmSync(join(siteRoot, "src/pages"), { recursive: true, force: true });

  for (const [path, text] of files) {
    mkdirSync(dirname(join(siteRoot, path)), { recursive: true });
    writeFileSync(join(siteRoot, path), text, "utf8");
  }

  return 0;
}

/** Writes the changelog page of each version, from the files of the repository (the parent of the site). */
async function changelogSite(siteRoot) {
  const site = await loadSite(siteRoot);
  const { CHANGELOG } = site.values;
  const sources = CHANGELOG.files.map((file) => ({ file, text: readFileSync(join(siteRoot, "..", file), "utf8") }));

  for (const [version, page] of changelogPages(sources, site.versions, { ...CHANGELOG, name: productName(site.values) })) {
    writeFileSync(join(siteRoot, `src/content/docs-${version}/changelog.md`), page, "utf8");
  }

  return 0;
}

const COMMANDS = {
  astro: {
    help: "astro <args>      Astro of the kit (build, dev, check, preview)",
    run: (siteRoot, args) => {
      ensureSite(siteRoot);
      return runTool("astro", "astro", args, siteRoot);
    },
  },
  nimbus: {
    help: "nimbus <args>     nimbus-docs of the kit (lint, check)",
    run: (siteRoot, args) => {
      ensureSite(siteRoot);
      return runTool("@cloudflare/nimbus-docs", "nimbus-docs", args, siteRoot);
    },
  },
  register: {
    help: "register          write the generated files of the site",
    run: (siteRoot) => registerSite(siteRoot),
  },
  changelog: {
    help: "changelog         write the changelog page of each version",
    run: (siteRoot) => changelogSite(siteRoot),
  },
  "new-version": {
    help: "new-version <from> <to>   copy the pages and the sidebar of a version",
    run: async (siteRoot, [from, to]) => {
      ensureSite(siteRoot);
      if (!from || !to) {
        throw new SiteError("docs-kit: new-version needs two versions, for example: docs-kit new-version 6.0 6.1");
      }
      const { newVersion } = await import("../scripts/new-version.mjs");
      try {
        newVersion(siteRoot, from, to);
      } catch (error) {
        throw new SiteError(`docs-kit: ${error.message}`);
      }
      await registerSite(siteRoot);
      console.log(`Version ${to} created from ${from}. Set PRERELEASES and STABLE_VERSIONS in src/lib/site.mjs.`);
      return 0;
    },
  },
  tools: {
    help: "tools             get the live design tools of phalcon/assets",
    run: async (siteRoot) => {
      ensureSite(siteRoot);
      const { getTools } = await import("../scripts/tools.mjs");
      await getTools(siteRoot);
      return 0;
    },
  },
  tokens: {
    help: "tokens [--from DIR]   get the live design files of phalcon/assets",
    run: async (siteRoot, args) => {
      ensureSite(siteRoot);
      const { updateTokens } = await import("../scripts/update-tokens.mjs");
      await updateTokens(siteRoot, { args });
      return 0;
    },
  },
  cards: {
    help: "cards             render the social cards into dist/ (in the Puppeteer image)",
    run: async (siteRoot) => {
      const { renderCards } = await import("../scripts/render-og-cards.mjs");
      console.log(`cards ${await renderCards(siteRoot)}`);
      return 0;
    },
  },
  "check-og": {
    help: "check-og          check that every page of dist/ has its social card",
    run: async (siteRoot) => {
      const { values } = await loadSite(siteRoot, { generated: false });
      const { checkOg } = await import("../scripts/check-og.mjs");
      return checkOg(siteRoot, values);
    },
  },
  test: {
    help: "test              check the files of the site, then run the tests of the site",
    run: async (siteRoot) => {
      const { siteChecks } = await import("../scripts/checks.mjs");
      const checks = await siteChecks(siteRoot);
      const problems = checks.flatMap((check) => check.problems.map((problem) => `${check.name}: ${problem}`));

      // In GitHub Actions a note is a warning, so that the run shows it.
      const notePrefix = process.env.GITHUB_ACTIONS === "true" ? "::warning title=docs-kit test::" : "";
      for (const check of checks) {
        check.notes.forEach((note) => console.log(`${notePrefix}${check.name}: ${note}`));
      }
      problems.forEach((problem) => console.log(problem));
      console.log(`checks ${checks.length}, problems ${problems.length}`);

      // The tests of the site itself, if it has any.
      const tests = readdirSync(join(siteRoot, "src"), { recursive: true })
        .filter((file) => file.endsWith(".test.mjs"))
        .map((file) => join("src", file));
      const status = tests.length > 0 ? (spawnSync(process.execPath, ["--test", ...tests], { cwd: siteRoot, stdio: "inherit" }).status ?? 1) : 0;

      return problems.length > 0 || status !== 0 ? 1 : 0;
    },
  },
  sync: {
    help: "sync              write the shared files of the kit into the site",
    run: async (siteRoot) => {
      ensureSite(siteRoot);
      const { sync } = await import("../scripts/sync.mjs");
      const changed = sync(siteRoot, KIT_ROOT);
      console.log(changed.length > 0 ? `synced: ${changed.join(", ")}` : "synced: no change");
      return 0;
    },
  },
  "check-icons": {
    help: "check-icons       check the icon tags, the icons and the manifest of dist/",
    run: async (siteRoot) => {
      const { values } = await loadSite(siteRoot, { generated: false });
      const { checkIcons } = await import("../scripts/check-icons.mjs");
      return checkIcons(siteRoot, values);
    },
  },
};

function usage() {
  const lines = Object.values(COMMANDS).map((command) => `  ${command.help}`);
  process.stderr.write(`Usage: docs-kit <command> [args]\n\nCommands:\n${lines.join("\n")}\n`);

  return 2;
}

async function main([name, ...args]) {
  const command = COMMANDS[name];
  if (!command) {
    return usage();
  }

  try {
    return await command.run(process.cwd(), args);
  } catch (error) {
    if (error instanceof SiteError) {
      process.stderr.write(`${error.message}\n`);
      return 2;
    }
    throw error;
  }
}

process.exitCode = await main(process.argv.slice(2));
