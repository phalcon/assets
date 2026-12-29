// The rules of the kit sources: the nav, the footer, the layout, the styles,
// the routes and the token update. From the source tests of the crest docs
// site. The rules that read the files of a site are checks of `docs-kit test`
// (scripts/checks.mjs).
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { definedTokens } from "../../docs-kit-fixture/docs/src/lib/design-checks.mjs";
import { sourceFiles } from "../scripts/token-sources.mjs";
import { workFolder } from "./support.mjs";

const KIT = fileURLToPath(new URL("../", import.meta.url));
const read = (file) => readFileSync(join(KIT, file), "utf8");
const globals = read("src/styles/globals.css");

/** The declarations of the first rule with this exact selector at the start of a line. */
const block = (css, selector) => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  return new RegExp(`(?:^|\\n)${escaped}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? "";
};

/** The --nb- colors and the code background of one mode, as the table of spec Part 4 maps them. */
const modeColors = (mode) => {
  const role = (name) => `var(--ph-${mode}-${name})`;
  // No dark tone role is a hover surface (spec Decision 16).
  const hover = mode === "light" ? role("bg-alt") : "var(--ph-surface-800)";
  const tint =
    mode === "light"
      ? "color-mix(in srgb, var(--ph-light-accent) 9%, var(--ph-light-bg))"
      : "color-mix(in srgb, var(--ph-dark-accent) 14%, transparent)";
  const status = ["danger", "info", "success", "warning"].flatMap((name) => [
    [`--nb-${name}`, role(name)],
    [`--nb-${name}-foreground`, role(name)],
    [`--nb-${name}-muted`, role(`${name}-bg`)],
  ]);

  return [
    ["--code-bg", role("code-bg")],
    ["--nb-accent", hover],
    ["--nb-background", role("bg")],
    ["--nb-border", role("border")],
    ["--nb-border-strong", role("border-strong")],
    ["--nb-card", role("surface")],
    ["--nb-foreground", role("text")],
    ["--nb-marker", role("marker")],
    ["--nb-muted", hover],
    ["--nb-muted-foreground", role("muted")],
    ["--nb-primary", role("accent")],
    ["--nb-primary-foreground", role("accent-contrast")],
    ["--nb-primary-hover", role("accent-hover")],
    ["--nb-primary-muted", tint],
    ["--nb-ring", role("ring")],
    ["--nb-selected", role("border-strong")],
    ...status,
  ];
};

test("the source scan covers the stylesheets, components, layouts, pages and scripts of the kit, not its tests", () => {
  // A token that only a component uses must count as used.
  const files = sourceFiles(KIT);

  for (const file of ["src/components/Header.astro", "src/layouts/BaseLayout.astro", "src/pages/404.astro", "src/pages/[...slug].astro", "src/styles/globals.css"]) {
    assert.ok(files.includes(file), file);
  }

  assert.ok(!files.some((file) => file.endsWith(".test.mjs")));
});

test("the source scan of a site leaves out the content, the tokens file, the generated files and the sidebars", () => {
  // An anchor such as #add in a sidebar must not count as a color.
  const site = workFolder("source-scan");
  const files = [
    "src/lib/site.mjs",
    "src/styles/tokens.css",
    "src/content/docs-1.0/intro.mdx",
    "src/components.ts",
    "src/content.config.ts",
    "src/pages/1.0/[...slug].astro",
    "src/pages/5/[...slug].astro",
    "src/sidebar/1.0.mjs",
    "src/versions.generated.mjs",
  ];
  for (const file of files) {
    mkdirSync(dirname(join(site, file)), { recursive: true });
    writeFileSync(join(site, file), "\n");
  }

  assert.deepEqual(sourceFiles(site), ["src/lib/site.mjs"]);
});

test("globals.css defines no --ph- token of its own", () => {
  // The --ph- names belong to the tokens file (phalcon/assets).
  assert.deepEqual([...definedTokens(globals)], []);
});

test("globals.css takes the --nb- colors of each mode from the tokens", () => {
  for (const [selector, mode] of [[":root", "light"], ['[data-mode="dark"]', "dark"]]) {
    const declarations = block(globals, selector);

    for (const [name, value] of modeColors(mode)) {
      assert.ok(declarations.includes(`${name}: ${value};`), `${selector} ${name}: ${value}`);
    }
  }

  assert.ok(block(globals, ":root").includes("--nb-font-sans: var(--ph-font-sans);"), "--nb-font-sans");
  assert.ok(block(globals, ":root").includes("--nb-font-mono: var(--ph-font-mono);"), "--nb-font-mono");
});

test("the brand and the corners of nimbus have the Phalcon values", () => {
  for (const [selector, mode] of [[":root", "light"], ['[data-mode="dark"]', "dark"]]) {
    const declarations = block(globals, selector);

    assert.ok(declarations.includes(`--nb-brand: var(--ph-${mode}-accent);`), `${selector} --nb-brand`);
    assert.ok(declarations.includes("--nb-brand-wash: var(--nb-primary-muted);"), `${selector} --nb-brand-wash`);
  }
  assert.ok(block(globals, ":root").includes("--nb-radius: 0.375rem;"), "--nb-radius");
  // Only an API reference uses the method colors and the code rail.
  assert.doesNotMatch(globals, /--nb-m-|--nb-code-rail-width/);
});

test("the current page of the sidebar has the text color on the tint of the brand", () => {
  // nimbus writes it in the brand color. The Phalcon accent on its tint has a contrast of 2.9:1 in light mode.
  const rule = /\[aria-current="page"\] \{([^}]*)\}/.exec(globals)?.[1] ?? "";

  assert.match(rule, /background-color: var\(--nb-brand-wash\);/);
  assert.match(rule, /\scolor: var\(--nb-foreground\);/);
});

test("the search starts in the version of the page, and the reader can search all versions", () => {
  const dialog = read("src/components/ui/search/SearchDialog.astro");
  const client = read("src/components/ui/search/search.client.ts");
  const provider = read("src/components/ui/search/providers/pagefind.ts");

  assert.match(dialog, /data-search-version=\{version\}/);
  assert.match(dialog, /data-search-all-versions/);
  assert.match(dialog, /<ShortcutsToggle/);
  assert.match(client, /allVersions: true/);
  assert.ok(provider.includes("const filters = opts?.allVersions ? excludeDeprecated : (opts?.filters ?? filtersForPage());"));
  assert.match(provider, /slashlessHref\(/);
});

test("the search does not put the nimbus config into the browser script", () => {
  // The config has the sidebars of all versions. An import of `config` puts all of it into the script of each page.
  const provider = read("src/components/ui/search/providers/pagefind.ts");

  assert.match(provider, /^import \{ searchIndex \} from "virtual:nimbus\/config";$/m);
  assert.match(provider, /^import \{ DEPRECATED \} from "@site\/lib\/site\.mjs";$/m);
  // A search of all versions leaves out the deprecated versions, when the site has some.
  assert.match(provider, /DEPRECATED\.length > 0\s+\? \{ status: \{ none: "deprecated" \} \}\s+: undefined;/);
});

test("the drawer borrows the one sidebar tree, with the mechanism of nimbus", () => {
  const layout = read("src/layouts/DocsLayout.astro");
  const drawer = layout.slice(layout.indexOf("<dialog"), layout.indexOf("</dialog>"));

  assert.doesNotMatch(layout, /data-nb-nav-slot|data-nb-nav-home|borrowNav|<Logo/);
  assert.match(drawer, /data-nb-sidebar-drawer-slot/);
  assert.match(drawer, /<VersionSwitcher collection=\{collection\} entryId=\{entryId\} variant="sidebar" \/>/);
  assert.ok(drawer.indexOf("<SiteLinks />") > drawer.indexOf("data-nb-sidebar-drawer-slot"), "the links of the nav come last");
  // The menu button shows below 84rem: an open drawer closes when the window becomes wider.
  assert.match(layout, /DESKTOP_QUERY = "\(min-width: 84rem\)"/);
});

test("the drawer opens at the current page", () => {
  // nimbus scrolls only the tree. Here the drawer scrolls as one, so the parent of the slot must scroll.
  const layout = read("src/layouts/DocsLayout.astro");
  const open = layout.slice(layout.indexOf("const openSidebar"), layout.indexOf("const closeNow"));

  assert.match(open, /const scroller = drawerSlot\?\.parentElement;/);
  assert.ok(open.indexOf("scroller.scrollTop +=") > open.indexOf("dialog.showModal()"), "the scroll comes after the drawer is visible");
});

test("the version and the status of a page are two search filters", () => {
  // Pagefind reads one attribute as one filter: "version:0.9, status:deprecated" is the version "0.9, status:deprecated".
  const layout = read("src/layouts/DocsLayout.astro");

  assert.match(layout, /<span hidden data-pagefind-filter="status:deprecated"><\/span>/);
  assert.doesNotMatch(layout, /\+= `, status:deprecated`/);
});

test("the icon of the theme button follows the page, not the dark nav", () => {
  // The nav has data-mode="dark" in both modes, so the variant dark: always applies in it.
  const button = read("src/components/ui/theme-toggle/ThemeToggle.astro");

  assert.doesNotMatch(button, /\bdark:(block|hidden)/);
  assert.match(button, /name="ph:sun" class="[^"]*hidden \[html\[data-mode=dark\]_&\]:block"/);
  assert.match(button, /name="ph:moon" class="[^"]*\[html\[data-mode=dark\]_&\]:hidden"/);
});

test("no source of the kit types a color", () => {
  // Colors come from the tokens of the site (phalcon/assets), so a palette change is made once. A color of
  // Tailwind's palette (bg-gray-500) counts too; its black and white follow the tokens (see the next test).
  const color =
    /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(|\bcolor\(|\b(?:bg|border|caret|decoration|divide|fill|from|outline|placeholder|ring|shadow|stroke|text|to|via)-(?:amber|blue|cyan|emerald|fuchsia|gray|green|indigo|lime|neutral|orange|pink|purple|red|rose|sky|slate|stone|teal|violet|yellow|zinc)-\d{2,3}\b/g;
  const typed = sourceFiles(KIT).flatMap((file) =>
    read(file)
      .split("\n")
      .flatMap((line, index) => [...line.matchAll(color)].map((match) => `${file}:${index + 1} ${match[0]}`)),
  );

  assert.deepEqual(typed, []);
});

test("the Tailwind black and white take their values from the tokens", () => {
  // bg-black/40 (the dialog backdrop) and text-white (a button) use Tailwind's palette, unless @theme maps them.
  const theme = /@theme\s*\{([^}]*)\}/.exec(globals)?.[1] ?? "";

  assert.match(theme, /--color-black:\s*var\(--ph-night-950\);/);
  assert.match(theme, /--color-white:\s*var\(--ph-white\);/);
});

test("the token update copies the shared files and checks each one", () => {
  // The shared nav and footer of the Phalcon sites need common.css, footer.json and repositories.json.
  const script = read("scripts/update-tokens.mjs");
  const entries = [
    ["src/styles/tokens.css", "css/tokens.css"],
    ["src/styles/code-theme.json", "css/code-theme.json"],
    ["src/styles/common.css", "css/common.css"],
    ["src/footer.json", "footer.json"],
    ["src/repositories.json", "repositories.json"],
  ];

  for (const [copy, name] of entries) {
    assert.ok(script.includes(`copy: site("${copy}"),\n        name: "${name}",`), copy);
  }

  assert.ok(script.includes('problems: (text) => checks.commonCssProblems(text, readFileSync(site("src/styles/tokens.css"), "utf8")),'));
  assert.ok(script.includes("problems: checks.footerProblems,"));
  // The tokens come first: the check of common.css must read the new tokens copy.
  assert.ok(script.indexOf('copy: site("src/styles/tokens.css")') < script.indexOf('copy: site("src/styles/common.css")'), "the tokens must come before common.css");
});

test("the token update copies the icons of phalcon/assets as bytes, and checks each one", () => {
  // An icon is an image: refresh() must read, compare and write its bytes (binary: true). The copies are at the root
  // of the site, where browsers and other clients ask for /favicon.ico. nimbus writes the SVG icon tag from
  // public/favicon.svg.
  const script = read("scripts/update-tokens.mjs");
  const entries = [
    ["public/favicon.ico", "favicons/favicon.ico", "checks.icoProblems"],
    ["public/favicon.svg", "favicons/favicon.svg", "checks.svgProblems"],
    ["public/apple-touch-icon.png", "favicons/apple-touch-icon.png", "(bytes) => checks.pngProblems(bytes, 180)"],
    ["public/android-chrome-192x192.png", "favicons/android-chrome-192x192.png", "(bytes) => checks.pngProblems(bytes, 192)"],
    ["public/android-chrome-512x512.png", "favicons/android-chrome-512x512.png", "(bytes) => checks.pngProblems(bytes, 512)"],
  ];

  for (const [copy, name, check] of entries) {
    assert.ok(script.includes(`binary: true,\n        copy: site("${copy}"),\n        name: "${name}",\n        problems: ${check},`), copy);
  }
});

test("the nav and the drawer have the links of phalcon.io, with absolute addresses, from one list", async () => {
  // The docs are not on phalcon.io: a relative link of phalcon.io (/download) would point into the docs.
  const { download, github, links, menus } = await import("../src/lib/site-nav.mjs");
  const hrefs = [...links, ...menus.flatMap((menu) => menu.items)].map((link) => link.href).concat(download, github);

  assert.ok(hrefs.length >= 15, `${hrefs.length} links`);
  assert.deepEqual(hrefs.filter((href) => !href.startsWith("https://")), []);

  for (const file of ["src/components/Header.astro", "src/components/SiteLinks.astro"]) {
    assert.ok(read(file).includes('from "../lib/site-nav.mjs";'), file);
  }
});

test("the nav has the order of the blog: Get Phalcon, the search, GitHub with the stars, Discord, then the docs controls", () => {
  // The order of the end group of common.css: the links, the Discord icon, the items of the site. The links have
  // names for screen readers; the SVGs have none.
  const nav = read("src/components/Header.astro");
  const order = ['class="ph-nav__end"', 'class="ph-nav__links', 'class="ph-nav__cta"', 'class="nav-search"', 'class="ph-nav__github"', 'class="ph-nav__discord', "<SearchTrigger", "<ThemeToggle />", "data-menu-btn"]
    .map((part) => nav.indexOf(part));
  const glyph = (name) => new RegExp(`class="ph-nav__${name}[^"]*"[^>]*>\\s*<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false">\\s*<path fill="currentColor" d="([^"]+)"\\s*/>`).exec(nav)?.[1] ?? "";

  assert.ok(order.every((at, index) => at > (order[index - 1] ?? -1)), `the places: ${order.join(", ")}`);
  assert.match(nav, /<a href=\{github\} class="ph-nav__github" aria-label=\{`GitHub, \$\{stars\} stars`\}>/);
  assert.match(nav, /<a href="https:\/\/phalcon\.io\/discord" class="ph-nav__discord max-sm:hidden" aria-label="Discord">/);
  // The glyphs of Simple Icons 16.32.0 (CC0-1.0), the same on every site.
  assert.equal(createHash("sha256").update(glyph("github")).digest("hex"), "d82e21f6c9bfbfd889fed4b8d8604121be1d364ef75b7fe42cc9c0b8737ae529");
  assert.equal(createHash("sha256").update(glyph("discord")).digest("hex"), "6806ec0e2319eb7f7d9f5d02636a197d42903ff8f8e9bab0c267c8fabc1b03fe");
});

test("the docs have no burger: below 84rem the drawer of the docs navigation has the links of the nav", () => {
  // One menu button on a phone: the button of the drawer. Below 84rem the drawer button and the search button of the
  // docs show. Below 40rem the Discord icon goes (Discord is in the drawer).
  const nav = read("src/components/Header.astro");
  const layout = read("src/layouts/DocsLayout.astro");
  const drawer = layout.slice(layout.indexOf("<dialog"), layout.indexOf("</dialog>"));

  assert.doesNotMatch(nav, /ph-nav__burger|nav-mobile|nav\.js/);
  assert.match(nav, /<div class="ph-nav__links max-\[84rem\]:hidden">/);
  assert.match(nav, /<SearchTrigger class="min-\[84rem\]:hidden" \/>/);
  assert.match(nav, /data-menu-btn\s+class="min-\[84rem\]:hidden/);
  assert.ok(drawer.includes("<SiteLinks />"), "the drawer has the links of the nav");
});

test("the nav has the name of the site in the name style of common.css", () => {
  // "Phalcon Blog", "Phalcon License", "Phalcon Crest" (navTitle: SITE_NAV_TITLE or SITE_TITLE of the site): one line,
  // so that the nav keeps its height.
  const nav = read("src/components/Header.astro");

  assert.match(nav, /\nimport \* as values from "@site\/lib\/site\.mjs";\n/);
  assert.match(nav, /<span class="ph-nav__name">\{navTitle\(values\)\}<\/span>/);
  assert.doesNotMatch(nav, /Phalcon Docs/);
  assert.doesNotMatch(nav, /font-mono/);
  assert.match(block(globals, ".ph-nav__name"), /white-space: nowrap;/);
});

test("the nav shows the mark of the package after the name of the site", () => {
  // The marks of phalcon/assets have one frame (42 x 24): 35 x 20 px next to the name. The name is next to it, so
  // the image has no text. A site with no SITE_MARK has no image. Below 40rem the mark goes, as the Discord icon: at
  // 375 px "Phalcon Talon" with the mark runs 20 px under the search button.
  const nav = read("src/components/Header.astro");

  assert.match(nav, /\nconst mark = siteMark\(values\);\n/);
  assert.match(nav, /<span class="ph-nav__name">\{navTitle\(values\)\}<\/span>\s*\{mark && <img src=\{mark\} alt="" width="35" height="20" class="max-sm:hidden" \/>\}\s*<\/a>/);
});

test("the nav and the footer show the copy of the falcon in the site", () => {
  // docs-kit tokens copies phalcon/images/svg/falcon.svg into public/ of the site.
  assert.match(read("src/components/Header.astro"), /<img src="\/falcon\.svg" alt="" class="ph-nav__logo" \/>/);
  assert.match(read("src/components/Footer.astro"), /<img src="\/falcon\.svg" alt="" class="ph-footer__logo" \/>/);
});

test("no source of the kit loads a file from assets.phalcon.io in the browser", () => {
  // The rule of the sites: copy the assets into the site and serve the copies. The scripts of the kit download the
  // copies (docs-kit tools, docs-kit tokens); the sources of the pages, the starter, the resources and the config
  // only name the copies. "//assets.phalcon.io" finds each form of the address: https:, http: and no scheme.
  const sources = ["src", "starter", "resources"]
    .flatMap((folder) => readdirSync(join(KIT, folder), { recursive: true }).map((file) => join(folder, file)))
    .concat(["config.mjs"])
    .filter((file) => /\.(?:astro|css|html|js|mjs|mts|ts|tsx)$/.test(file) && !/\.test\.mjs$/.test(file))
    .filter((file) => read(file).includes("//assets.phalcon.io"));

  assert.deepEqual(sources, []);
});

test("the robots file gives no Content-Signal", () => {
  // The nimbus template permits AI training there (ai-train=yes). That is a decision of the owner.
  assert.doesNotMatch(read("src/pages/robots.txt.ts"), /Content-Signal/);
});

test("the version picker of the nav has the size and the weight of the links of the nav", () => {
  // The links of common.css are 0.875rem (text-sm), with the normal weight.
  const picker = read("src/components/ui/version-switcher/VersionSwitcher.astro");
  const button = /<button[^>]*data-popover-trigger[^>]*class="([^"]*)"|<PopoverTrigger[^>]*class="([^"]*)"/.exec(picker);
  const classes = (button?.[1] ?? button?.[2] ?? "").split(/\s+/);

  assert.ok(classes.includes("text-sm"), classes.join(" "));
  assert.deepEqual(classes.filter((name) => name.startsWith("text-[") || name === "font-medium"), []);
  // A long tag ("6.0 · in development") must be able to wrap: with no wrap, the nav is higher than
  // --nb-header-height at 768px, and wider than the window at 84rem.
  assert.ok(!classes.includes("whitespace-nowrap"), "a long tag can wrap");
});

test("with no version (the 404 page), the version picker names the stable version, not the newest", () => {
  // The newest version can be a pre-release: migrations 6.0 is in development, and 5.0 is the latest.
  const picker = read("src/components/ui/version-switcher/VersionSwitcher.astro");

  assert.match(picker, /entries\.find\(\(e\) => e\.isActive\) \?\? entries\.find\(\(e\) => e\.isCurrent\)/);
});

test("the key hint of the search button stays on one line", () => {
  // nimbus writes "Ctrl K" as one text. In a narrow nav it wraps, and the nav is higher than --nb-header-height.
  assert.match(read("src/components/ui/search/SearchTrigger.astro"), /<kbd [^>]*class="[^"]*\bwhitespace-nowrap\b/);
});

test("the search of the nav is a pill with the look of the blog search", () => {
  // The blog search: 172 x 30px, a pill, 12px, the mist color at 40%, white text. On the docs it is a button that
  // opens the search dialog (data-search-trigger).
  const nav = read("src/components/Header.astro");
  const pill = block(globals, ".nav-search");

  assert.match(nav, /<button type="button" class="nav-search" data-search-trigger aria-label="Search documentation" aria-keyshortcuts="Control\+K">Search\.\.\.<\/button>/);

  for (const line of ["background-color: color-mix(in srgb, var(--ph-mist-100) 40%, transparent);", "border-radius: 100px;", "color: var(--ph-white);", "font-size: 12px;", "height: 30px;", "width: 172px;"]) {
    assert.ok(pill.includes(line), line);
  }
});

test("the nav is dark in both tones, and the docs controls in it take the dark colors", () => {
  // data-mode="dark" gives the nav the dark --nb- colors. @theme resolves the Tailwind colors on :root, so the
  // nav maps each of them again.
  const nav = read("src/components/Header.astro");
  const theme = /@theme\s*\{([^}]*)\}/.exec(globals)?.[1] ?? "";
  const mapped = [...theme.matchAll(/--color-([a-z-]+): var\(--nb-\1\);/g)].map((match) => match[0]);

  assert.match(nav, /<nav class="ph-nav" data-mode="dark">/);
  assert.ok(mapped.length >= 15, `${mapped.length} colors`);
  assert.deepEqual(mapped.filter((line) => !block(globals, ".ph-nav").includes(line)), []);
});

test("common.css of the site is in the Tailwind layer components, after the tokens", () => {
  // Without a layer, its resets of the nav (font, background, corners) win over the classes of the docs controls.
  // In the layer, the classes win, and common.css still wins over the base rules of Tailwind.
  const tokens = globals.indexOf('@import "@site/styles/tokens.css";');
  const common = globals.indexOf('@import "@site/styles/common.css" layer(components);');

  assert.ok(tokens >= 0 && common > tokens, `${tokens}, ${common}`);
});

test("Tailwind scans the kit, which is in node_modules of a site", () => {
  assert.ok(globals.indexOf('@source "../";') > globals.indexOf('@import "tailwindcss";'));
});

test("the sticky parts of the layout follow the height of the shared nav", () => {
  // The desktop sidebar, the table of contents and the bar of the table of contents stay below the nav.
  const layout = read("src/layouts/DocsLayout.astro");

  assert.doesNotMatch(layout, /top-14|3\.5rem/);
  assert.equal(layout.match(/top-\(--nb-header-height\)/g)?.length, 3);
  assert.equal(layout.match(/h-\[calc\(100vh-var\(--nb-header-height\)\)\]/g)?.length, 2);
  assert.match(block(globals, ":root"), /--nb-header-height: 69px;/);
  assert.match(block(globals, ".ph-nav__bar"), /min-height: calc\(var\(--nb-header-height\) - 1px\);/);
});

test("every page has the shared nav and the shared footer", () => {
  // The 404 page has no drawer, so its nav has no drawer button.
  const layout = read("src/layouts/DocsLayout.astro");
  const missing = read("src/pages/404.astro");

  assert.match(layout, /<Footer \/>/);
  assert.match(missing, /<Header showSidebar=\{false\} \/>/);
  assert.match(missing, /<Footer \/>/);
});

test("every page points to the card of its page name, which docs-kit cards renders", () => {
  // One card for each page name, the same for every version (/og/<slug>.png). The template writes the routes.
  const line = "const socialImage = entry.data.socialImage ?? `/og/${entry.id}.png`;";

  assert.ok(read("scripts/templates/slug.astro.tpl").includes(line));
});

test("Built with Phalcon links to the page on phalcon.io", () => {
  const source = read("src/lib/site-nav.mjs");

  assert.match(source, /["']Built with Phalcon["'], ["']?href["']?: ["']https:\/\/phalcon\.io\/built-with["']/);
  assert.doesNotMatch(source, /builtwith\.phalcon\.io/);
});

test("the editor config of the kit resolves the aliases of the kit files, with the fixture as the site", () => {
  // An editor in docs-kit/ reads this file; the type check of the kit files runs in the fixture site.
  const config = JSON.parse(read("tsconfig.json"));

  assert.equal(config.compilerOptions.baseUrl, undefined, "no baseUrl (TypeScript 6 rejects it)");
  assert.deepEqual(config.compilerOptions.paths, {
    "@/*": ["./src/*"],
    "@site/*": ["../docs-kit-fixture/docs/src/*"],
  });
});
