/**
 * The Astro config of a Phalcon docs site. The site gives its settings, and
 * makes the nimbus(...) call itself (`nimbus-docs check` reads it in the site
 * file). The settings:
 *
 * - `root`: the folder of the site, `new URL("./", import.meta.url)`;
 * - `values`: the module src/lib/site.mjs of the site;
 * - `generated`: the module src/versions.generated.mjs (`docs-kit register`),
 *   with the extension of the site (src/lib/extend.mjs);
 * - `tools`: the module src/lib/design-checks.mjs, the live copy of the design
 *   tools of phalcon/assets in the site.
 */

import { readFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { defineConfig } from "astro/config";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig as defineNimbusConfig } from "@cloudflare/nimbus-docs";
import { tableScroll } from "@cloudflare/nimbus-docs/markdown";
import { imageCopyProblems } from "./scripts/images.mjs";
import { googleAnalytics, iconHead } from "./src/lib/head.mjs";
import { pageRedirects, redirectLines } from "./src/lib/redirects.mjs";
import { sinceMarkdown } from "./src/lib/since.mjs";
import { allSidebars } from "./src/lib/version-sidebar.mjs";
import { stableVersion } from "./src/lib/versions.mjs";

/** The shared routes: the pattern and the file under src/pages/ of the kit. */
const ROUTES = [
  ["/404", "404.astro"],
  ["/llms.txt", "llms.txt.ts"],
  ["/robots.txt", "robots.txt.ts"],
  ["/site.webmanifest", "site.webmanifest.ts"],
  ["/[...slug]", "[...slug].astro"],
  ["/[...slug]/index.md", "[...slug]/index.md.ts"],
  ["/[...slug]/index.mdx", "[...slug]/index.mdx.ts"],
  ["/[...section]/llms.txt", "[...section]/llms.txt.ts"],
];

/**
 * The integration of the kit: the shared routes, and the aliases of the kit
 * files: `@site/` is src/ of the site (its values and its live files), `@/`
 * is src/ of the kit (the imports of the nimbus components). A build or a dev
 * run stops first when an image copy of the nav or the footer is missing
 * (imageCopyProblems): with no copy, the page shows a broken image with no error.
 */
export function kitIntegration(root, values) {
  const siteSource = fileURLToPath(new URL("./src/", root));
  const kitSource = fileURLToPath(new URL("./src/", import.meta.url));

  return {
    name: "phalcon-docs-kit",
    hooks: {
      "astro:config:setup": ({ injectRoute, updateConfig }) => {
        const problems = imageCopyProblems(fileURLToPath(root), values);
        if (problems.length > 0) {
          throw new Error(`docs-kit: ${problems.join("; ")}`);
        }

        for (const [pattern, file] of ROUTES) {
          injectRoute({ pattern, entrypoint: new URL(`./src/pages/${file}`, import.meta.url), prerender: true });
        }
        updateConfig({
          vite: {
            resolve: {
              alias: [
                { find: /^@site\//, replacement: siteSource },
                { find: /^@\//, replacement: kitSource },
              ],
            },
            ssr: { noExternal: ["@phalcon/docs-kit"] },
          },
        });
      },
    },
  };
}

/**
 * Cloudflare Pages reads `_redirects` from the build root and serves real
 * 301s from it at the edge. Written here rather than committed to public/
 * so the stable version comes from the values and cannot go stale. The lines
 * are in src/lib/redirects.mjs.
 */
function cloudflareRedirects(stable, versions, redirectRules) {
  return {
    name: "cloudflare-redirects",
    hooks: {
      "astro:build:done": async ({ dir, logger }) => {
        const body = redirectLines(stable, versions, redirectRules).join("\n");

        await writeFile(new URL("_redirects", dir), `${body}\n`, "utf8");
        logger.info(`_redirects written, /latest -> /${stable}`);
      },
    },
  };
}

/**
 * The build stamp of a site: `{"site":"<commit>","kit":"<version>","built":"<time>"}`.
 * The commit is the first 7 characters of GITHUB_SHA (the CI of the site), or
 * "local"; the time is UTC, to the second. One file, so the pages do not
 * change from build to build: `curl https://<site>/build.json` shows the
 * build that is live.
 */
export function buildStamp({ sha, kit, now }) {
  const stamp = { site: sha ? sha.slice(0, 7) : "local", kit, built: now.toISOString().replace(/\.\d{3}Z$/, "Z") };

  return `${JSON.stringify(stamp)}\n`;
}

/** Writes the build stamp to `build.json` at the build root. */
function buildStampFile() {
  const kit = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")).version;

  return {
    name: "build-stamp",
    hooks: {
      "astro:build:done": async ({ dir, logger }) => {
        await writeFile(new URL("build.json", dir), buildStamp({ sha: process.env.GITHUB_SHA, kit, now: new Date() }), "utf8");
        logger.info("build.json written");
      },
    },
  };
}

/** The nimbus config of a site: the first argument of the nimbus(...) call of the site. */
export function nimbusConfig({ root, values, generated, tools }) {
  const tokens = readFileSync(new URL("./src/styles/tokens.css", root), "utf8");

  return defineNimbusConfig({
    site: values.SITE_URL,
    title: values.SITE_TITLE,
    description: values.SITE_DESCRIPTION,
    locale: "en",
    github: values.REPOSITORY,
    socialImageAlt: values.SOCIAL_IMAGE_ALT,
    // The icons of phalcon/assets (copies in public/; nimbus writes the SVG
    // tag from public/favicon.svg), with the browser bar color of the tokens,
    // and Google Analytics (an empty id disables it).
    head: [...iconHead(tools.resolveToken(tokens, "--ph-dark-bg")), ...googleAnalytics(values.GOOGLE_ANALYTICS_ID)],
    // Every published version is a `docs-<version>` collection listed in
    // `others`. The primary `docs` collection stays empty; `current` is only
    // the label for it. `deprecated` adds the deprecation banner, the sidebar
    // badge and the Pagefind `status:deprecated` facet.
    versions: {
      current: "latest",
      others: generated.versions,
      deprecated: values.DEPRECATED,
    },
    // Each version route builds its own rail from src/sidebar/<version>.mjs.
    // This global config has the navigation of all versions and serves
    // nimbus's own helpers (breadcrumbs, llms.txt).
    sidebar: {
      items: allSidebars(generated.versions, generated.sidebars),
      scope: "full",
      defaultCollapsed: true,
    },
  });
}

/**
 * The nimbus options of a site: the second argument of the nimbus(...) call. The parts of the extension of the site
 * (src/lib/extend.mjs) come after the parts of the kit.
 */
export const nimbusOptions = ({ generated }) => ({
  // nimbus finds the icon sets in the package.json of the site; the kit owns
  // the dependency, so it names the set here.
  icons: { include: { ph: ["*"] } },
  // The two load-bearing authoring rules: frontmatter has to validate against
  // the content schema, and broken internal links are 404s for the readers.
  rules: {
    "nimbus/frontmatter-shape": "error",
    "nimbus/internal-link": "error",
  },
  // Wrap wide tables so they scroll instead of overflowing the page (styled
  // by `.nb-table-scroll` in src/styles/prose.css). nimbus drops a component
  // with no Markdown form from the Markdown copies of the pages; it renders
  // the copies again when a revision changes.
  markdown: {
    hastPlugins: [tableScroll(), ...(generated.extension.hastPlugins ?? [])],
    componentMap: {
      Since: { revision: "1", render: sinceMarkdown },
      ...generated.extension.markdownComponents,
    },
  },
});

/** The Astro config of a site, with the nimbus integration that the site makes. */
export function defineDocsSite({ root, values, generated }, nimbusIntegration) {
  const stable = stableVersion(values);
  const { redirectRules, redirects } = generated.extension;
  const codeTheme = JSON.parse(readFileSync(new URL("./src/styles/code-theme.json", root), "utf8"));

  return defineConfig({
    output: "static",
    // Slashless URLs. Pages still emit as `x/index.html` (the `directory`
    // build format), but every URL the site hands out is slashless.
    trailingSlash: "never",
    // The primary collection holds no documentation: the root sends readers
    // to the stable version. The root of each version goes to its
    // introduction (src/versions.generated.mjs). The redirects of the
    // extension come with them.
    redirects: pageRedirects(stable, generated.redirects, redirects),
    // Tailwind v4 via its Vite plugin.
    vite: {
      plugins: [tailwindcss()],
    },
    // Code blocks use the shared code theme of phalcon/assets (the live copy
    // src/styles/code-theme.json of the site) in both modes.
    markdown: {
      shikiConfig: {
        theme: codeTheme,
      },
    },
    // Hover-prefetch link targets so full-page navigations feel instant.
    prefetch: {
      prefetchAll: true,
      defaultStrategy: "hover",
    },
    integrations: [kitIntegration(root, values), cloudflareRedirects(stable, generated.versions, redirectRules), buildStampFile(), nimbusIntegration],
  });
}
