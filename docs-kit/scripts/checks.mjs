/**
 * The checks of the files of a site (`docs-kit test`). Each check reads the
 * files of the site, with the kit files where a rule joins the two: the live
 * copies of phalcon/assets, the shared files, the workflow pin, the changelog
 * pages and the git rules of the generated files. The design checks are the
 * live tools of the site (src/lib/design-checks.mjs).
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { sinceProblems } from "../src/lib/since.mjs";
import { siteImages } from "../src/lib/site-nav.mjs";
import { slashlessHref } from "../src/lib/slashless-href.mjs";
import { productName } from "../src/lib/versions.mjs";
import { changelogPages, formatProblems, releases } from "./changelog.mjs";
import { versionsWithChangelog } from "./changelog-site.mjs";
import { imageCopyProblems } from "./images.mjs";
import { loadSite } from "./site.mjs";
import { syncFiles } from "./sync.mjs";
import { usedBySite } from "./token-sources.mjs";

const KIT_ROOT = fileURLToPath(new URL("../", import.meta.url));

/** The specifier of a kit from the release of a kit tag: the version of the file is the version of the tag. */
const TAG_PIN = /^https:\/\/github\.com\/phalcon\/assets\/releases\/download\/kit-v(\d+\.\d+\.\d+)\/phalcon-docs-kit-\1\.tgz$/;

/** The address of the kit file on the release of a kit version. */
export function releaseAddress(version) {
  return `https://github.com/phalcon/assets/releases/download/kit-v${version}/phalcon-docs-kit-${version}.tgz`;
}

/** The declarations of the first rule with this exact selector at the start of a line. */
function block(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  return new RegExp(`(?:^|\\n)${escaped}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? "";
}

/** The tokens of the site: defined for every source of the kit and the site, with the shape of a tokens file. */
function tokenProblems(siteRoot, tools) {
  const tokens = readFileSync(join(siteRoot, "src/styles/tokens.css"), "utf8");
  const missing = tools.missingTokens(tokens, usedBySite(siteRoot, tools.usedTokens));
  const empty = ["--ph-dark-bg", "--ph-light-bg", "--ph-dark-syntax-keyword"].filter((name) => tools.resolveToken(tokens, name) === null);

  return [
    ...missing.map((name) => `src/styles/tokens.css does not define ${name}, which a source uses`),
    ...empty.map((name) => `src/styles/tokens.css has no value for ${name}`),
    ...tools.tokensProblems(tokens, []).map((problem) => `src/styles/tokens.css: ${problem}`),
  ];
}

/** The code theme of the site: a theme that the kit styles can use, with each role mapped in both modes. */
function codeThemeCheck(siteRoot, kitRoot, tools) {
  const globals = readFileSync(join(kitRoot, "src/styles/globals.css"), "utf8");
  const theme = readFileSync(join(siteRoot, "src/styles/code-theme.json"), "utf8");
  const roles = new Set([...theme.matchAll(/var\(--code-([a-z0-9-]+)\)/g)].map((match) => match[1]));
  const unmapped = [[":root", "light"], ['[data-mode="dark"]', "dark"]].flatMap(([selector, mode]) => {
    const declarations = block(globals, selector);

    return [...roles]
      .filter((role) => {
        const token = role === "bg" ? `--ph-${mode}-code-bg` : `--ph-${mode}-syntax-${role}`;
        return !new RegExp(`--code-${role}:\\s*var\\(${token}\\);`).test(declarations);
      })
      .map((role) => `globals.css of the kit does not map --code-${role} in ${selector}`);
  });

  return [...tools.codeThemeProblems(theme, tools.definedCodeRoles(globals)).map((problem) => `src/styles/code-theme.json: ${problem}`), ...unmapped];
}

/** The icon copies at the root of the site: icons that the site can use. */
function iconProblems(siteRoot, tools) {
  const icon = (file) => readFileSync(join(siteRoot, "public", file));
  const problems = {
    "favicon.ico": tools.icoProblems(icon("favicon.ico")),
    "favicon.svg": tools.svgProblems(icon("favicon.svg")),
    "apple-touch-icon.png": tools.pngProblems(icon("apple-touch-icon.png"), 180),
    "android-chrome-192x192.png": tools.pngProblems(icon("android-chrome-192x192.png"), 192),
    "android-chrome-512x512.png": tools.pngProblems(icon("android-chrome-512x512.png"), 512),
  };

  return Object.entries(problems).flatMap(([file, list]) => list.map((problem) => `public/${file}: ${problem}`));
}

/** The image copies of the nav and the footer (siteImages): a package name for the mark, each copy in public/ and a safe SVG. */
function imageProblems(siteRoot, site, tools) {
  const present = siteImages(site.values).filter((file) => existsSync(join(siteRoot, "public", file)));

  return [
    ...imageCopyProblems(siteRoot, site.values),
    ...present.flatMap((file) => tools.svgProblems(readFileSync(join(siteRoot, "public", file))).map((problem) => `public/${file}: ${problem}`)),
  ];
}

/**
 * The image copies that git does not track: then each deploy needs
 * assets.phalcon.io (docs-kit tokens), and a failed download stops it. A note,
 * not a problem: the docs workflow gets the copies before its test. Outside a
 * git work tree, no note.
 */
function uncommittedImages(siteRoot, values) {
  return siteImages(values)
    .filter((file) => existsSync(join(siteRoot, "public", file)))
    .filter((file) => {
      const result = spawnSync("git", ["ls-files", "--", `public/${file}`], { cwd: siteRoot, encoding: "utf8" });

      return result.status === 0 && result.stdout.trim() === "";
    })
    .map((file) => `public/${file} is not committed: commit the copy of docs-kit tokens, or each deploy needs assets.phalcon.io`);
}

/** The footer copy: no problem, and Built with Phalcon links to the page on phalcon.io. */
function footerCheck(siteRoot, tools) {
  const footer = readFileSync(join(siteRoot, "src/footer.json"), "utf8");
  const builtWith = /["']Built with Phalcon["'], ["']?href["']?: ["']https:\/\/phalcon\.io\/built-with["']/.test(footer) && !/builtwith\.phalcon\.io/.test(footer);

  return [
    ...tools.footerProblems(footer).map((problem) => `src/footer.json: ${problem}`),
    ...(builtWith ? [] : ["src/footer.json: Built with Phalcon does not link to https://phalcon.io/built-with"]),
  ];
}

/** common.css of the site has a rule for every ph- class that the nav and the footer of the kit use. */
function commonCssProblems(siteRoot, kitRoot) {
  const css = readFileSync(join(siteRoot, "src/styles/common.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const used = ["src/components/Header.astro", "src/components/Footer.astro"]
    .flatMap((file) => [...readFileSync(join(kitRoot, file), "utf8").matchAll(/class="([^"]*)"/g)])
    .flatMap((match) => match[1].split(/\s+/))
    .filter((name) => name.startsWith("ph-"));

  return [...new Set(used)]
    .filter((name) => !new RegExp(`\\.${name}(?![\\w-])`).test(css))
    .map((name) => `src/styles/common.css has no rule for .${name}, which the nav or the footer uses`);
}

/** The shared files: the same as the kit has them. */
function starterProblems(siteRoot, kitRoot) {
  return [...syncFiles(kitRoot)]
    .filter(([path, text]) => !existsSync(join(siteRoot, path)) || readFileSync(join(siteRoot, path), "utf8") !== text)
    .map(([path]) => `${path} is not the file of the kit: run docs-kit sync`);
}

/** The workflow pin: the kit tag of the caller is the kit version of package.json. */
function pinCheck(siteRoot) {
  const manifest = JSON.parse(readFileSync(join(siteRoot, "package.json"), "utf8"));
  const specifier = manifest.dependencies?.["@phalcon/docs-kit"] ?? "";
  if (/^(?:file|link):/.test(specifier)) {
    return { problems: [], notes: ["the workflow pin is not checked: the kit comes from a folder"] };
  }

  const version = TAG_PIN.exec(specifier)?.[1];
  if (version === undefined) {
    return { problems: [`package.json: the kit specifier "${specifier}" is not ${releaseAddress("X.Y.Z")}`], notes: [] };
  }

  const caller = join(siteRoot, "../.github/workflows/docs.yml");
  if (!existsSync(caller)) {
    return { problems: [".github/workflows/docs.yml of the repository does not exist"], notes: [] };
  }

  const pin = /uses:\s*phalcon\/assets\/\.github\/workflows\/docs-site\.yml@[0-9a-f]{40}\s+#\s*(kit-v\S+)/.exec(readFileSync(caller, "utf8"))?.[1];
  if (pin !== `kit-v${version}`) {
    return { problems: [`.github/workflows/docs.yml pins ${pin ?? "no kit tag with a commit"}, and package.json pins kit-v${version}`], notes: [] };
  }

  return { problems: [], notes: [] };
}

/** The last link of a sidebar tree: a sidebar can end with a group. */
function lastLink(items) {
  const item = items.at(-1);

  return item && "items" in item ? lastLink(item.items) : item;
}

/** True when the sidebar has this link, at any place, with or without an end slash. */
const hasLink = (items, link) => items.some((item) => ("items" in item ? hasLink(item.items, link) : slashlessHref(item.link ?? "") === link));

/**
 * Each version ends its sidebar with its changelog page, each changelog file has the format (`formatProblems`), and
 * each release of the changelog files is on one page. For the files of other repositories (a list), each version with
 * a page has a link to it at any place, and the format is not checked: this repository cannot correct them.
 */
function changelogProblems(siteRoot, site) {
  const { CHANGELOG } = site.values;
  if (Array.isArray(CHANGELOG)) {
    return versionsWithChangelog(CHANGELOG, site.versions)
      .filter((version) => !hasLink(site.sidebars[version] ?? [], `/${version}/changelog`))
      .map((version) => `${version}: the sidebar has no link to the changelog page (/${version}/changelog)`);
  }

  const sidebarProblems = site.versions
    .filter((version) => lastLink(site.sidebars[version] ?? [])?.link !== `/${version}/changelog`)
    .map((version) => `${version}: the last link of the sidebar is not the changelog page (/${version}/changelog)`);
  const missing = CHANGELOG.files.filter((file) => !existsSync(join(siteRoot, "..", file)));
  if (missing.length > 0) {
    return [...sidebarProblems, ...missing.map((file) => `${file} of the repository does not exist`)];
  }

  const sources = CHANGELOG.files.map((file) => ({ file, text: readFileSync(join(siteRoot, "..", file), "utf8") }));
  const formatted = sources.flatMap(({ file, text }) => formatProblems(text, file, CHANGELOG));
  const total = sources.reduce((count, source) => count + releases(source.text, source.file).length, 0);
  const pages = changelogPages(sources, site.versions, { ...CHANGELOG, name: productName(site.values) });
  const shown = [...pages.values()].reduce((count, page) => count + [...page.matchAll(/^## /gm)].length, 0);
  const counted = shown === total ? [] : [`the changelog pages show ${shown} of the ${total} releases of the changelog files`];

  return [...sidebarProblems, ...formatted, ...counted];
}

/** The build and the dev server write the generated files first. */
function packageScriptProblems(siteRoot) {
  const { scripts = {} } = JSON.parse(readFileSync(join(siteRoot, "package.json"), "utf8"));

  return ["build", "dev"]
    .filter((name) => !String(scripts[name] ?? "").startsWith("docs-kit register && docs-kit changelog && "))
    .map((name) => `package.json: the ${name} script does not start with "docs-kit register && docs-kit changelog && "`);
}

/** git ignores the install, the build and the generated files of the site (starter/new/gitignore.txt). */
function gitignoreProblems(siteRoot, kitRoot) {
  const wanted = readFileSync(join(kitRoot, "starter/new/gitignore.txt"), "utf8").split("\n").filter((line) => line !== "");
  const file = join(siteRoot, "../.gitignore");
  const lines = new Set(existsSync(file) ? readFileSync(file, "utf8").split("\n").map((line) => line.trim()) : []);

  return wanted.filter((line) => !lines.has(line)).map((line) => `.gitignore of the repository has no line ${line}`);
}

/** The version markers (`<Since>`) of the pages: each one is a version that its folder can have. */
function markerProblems(site) {
  return site.versions.flatMap((version) => {
    const folder = `docs-${version}`;
    const root = join(site.root, "src/content", folder);

    return readdirSync(root, { recursive: true })
      .filter((file) => file.endsWith(".mdx"))
      .sort()
      .flatMap((file) => sinceProblems(readFileSync(join(root, file), "utf8"), version).map((problem) => `${folder}/${file}: ${problem}`));
  });
}

/**
 * @param {string} siteRoot - The folder of the site (docs/), after `docs-kit register`.
 * @param {string} [kitRoot] - The folder of the kit.
 * @returns {Promise<{ name: string, problems: string[], notes: string[] }[]>}
 */
export async function siteChecks(siteRoot, kitRoot = KIT_ROOT) {
  const site = await loadSite(siteRoot);
  const tool = (file) => import(pathToFileURL(join(siteRoot, "src/lib", file)).href);
  const tools = await tool("design-checks.mjs");
  const { cphalconStars } = await tool("stars.mjs");
  const stars = cphalconStars(readFileSync(join(siteRoot, "src/repositories.json"), "utf8"));
  const result = (name, problems, notes = []) => ({ name, problems, notes });

  return [
    result("tokens", tokenProblems(siteRoot, tools)),
    result("code-theme", codeThemeCheck(siteRoot, kitRoot, tools)),
    result("icons", iconProblems(siteRoot, tools)),
    result("images", imageProblems(siteRoot, site, tools), uncommittedImages(siteRoot, site.values)),
    result("footer", footerCheck(siteRoot, tools)),
    result("repositories", stars === null ? ["src/repositories.json has no star count for phalcon/cphalcon"] : []),
    result("common-css", commonCssProblems(siteRoot, kitRoot)),
    result("starter", starterProblems(siteRoot, kitRoot)),
    { name: "pin", ...pinCheck(siteRoot) },
    result("changelog", changelogProblems(siteRoot, site)),
    result("markers", markerProblems(site)),
    result("package-scripts", packageScriptProblems(siteRoot)),
    result("gitignore", gitignoreProblems(siteRoot, kitRoot)),
  ];
}
