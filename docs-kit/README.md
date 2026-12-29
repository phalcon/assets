# @phalcon/docs-kit

The shared base of the Phalcon documentation sites, on [Astro](https://astro.build) and
[nimbus-docs](https://nimbus-docs.com): the components, the layouts, the styles, the shared
routes, the scripts and the `docs-kit` command. A site keeps its values, its pages and its
sidebars, and pins a kit version: the kit file (`pnpm pack` of `docs-kit/`) on the release of the
kit tag.

```json
"dependencies": {
  "@phalcon/docs-kit": "https://github.com/phalcon/assets/releases/download/kit-v2.0.0/phalcon-docs-kit-2.0.0.tgz"
}
```

The versions of Astro, nimbus-docs and the other packages of a site are in the kit only. The
maintenance of the kit (the local commands, the nimbus update, the release) is in the README
of phalcon/assets, section "The docs kit".

## The files of a site

```
docs/
├── package.json, pnpm-lock.yaml   # by hand: the name, the kit pin, "config": { "port" }, the scripts
├── README.md, AGENT.md            # by hand: short; they point here
├── astro.config.ts                # synced
├── tsconfig.json                  # synced
├── pnpm-workspace.yaml            # synced: the packages that pnpm links into the site
├── nimbus.json                    # synced: the record of the nimbus components and version
├── serve                          # synced: the local dev server
├── public/                        # live copies: the icons, the falcon, the mark (SITE_MARK)
└── src/
    ├── lib/site.mjs               # by hand: the values of the site
    ├── lib/extend.mjs             # by hand, optional: the parts that only this site has
    ├── lib/design-checks.mjs, design-refresh.mjs, stars.mjs   # live copies: the design tools
    ├── sidebar/<version>.mjs      # by hand: the rail of each version, the changelog page last
    ├── content/docs/index.mdx     # by hand: a draft placeholder (the primary collection is empty)
    ├── content/docs-<version>/    # by hand: the pages of each version (docs-6.1, or docs-6 for all the minors of 6)
    ├── styles/tokens.css, code-theme.json, common.css   # live copies
    ├── fanart.html, sponsors.json, footer.json, repositories.json   # live copies
    │   # generated, ignored by git:
    ├── components.ts, content.config.ts, versions.generated.mjs, pages/
    └── content/docs-<version>/changelog.md
```

- **By hand:** the files of the site. Only these change in a site PR. A version folder has a major
  and a minor number (`docs-6.1`, the address `/6.1/`), or only a major number (`docs-6`, the
  address `/6/`): then it covers all the minors, and its texts use the [version markers](#version-markers).
- **Synced:** the same in every site. `docs-kit sync` writes them; `docs-kit test` fails when one differs.
- **Live copies:** files of assets.phalcon.io. The site commits the first copies: `docs-kit tools`
  and `docs-kit tokens` write them (step 5 of "A new site"), and the fan art and the sponsors come
  from `starter/new/` (empty on purpose). The docs workflow downloads them again before each build
  (`docs-kit tools`, `docs-kit tokens`, the fan art and the sponsors) and commits nothing; a failed
  download keeps the committed copy. The pages show the copies: the browser loads no file from assets.phalcon.io. A
  build or a dev run stops when a copy of the nav or the footer is missing.
- **Generated:** `docs-kit register` and `docs-kit changelog` write them before each build, dev
  run, type check and test.

The repository root has `CHANGELOG.md` (the text of the changelog pages), the lines of
`starter/new/gitignore.txt` in `.gitignore`, and the caller of the shared docs workflow,
`.github/workflows/docs.yml`, pinned to the commit of the same kit tag as `docs/package.json`.

`docs-kit test` checks the format of each changelog file: LF line ends; `# Changelog`, a blank line
and "All notable changes are documented here." first; no other first-level heading; each second-level
heading `## [Unreleased]` or `## [X.Y.Z](<repository>/releases/tag/vX.Y.Z) (YYYY-MM-DD)`; no
reference in parentheses at the end of an entry; the line `[Unreleased]: <repository>/commits/<branch>`
only with its heading. `<repository>` and `<branch>` are the `CHANGELOG` values of the site.

A site can also show the changelog of other repositories, one for each major: `CHANGELOG` is then a list.

- `docs-kit changelog` gets each file from GitHub, and writes the page of each version of that major.
  A version of a major that the list does not have has no page. A release with no date is not shown.
- When a file does not come, or has no release, the command stops and names the address, so a deploy
  stops and the live site stays. On a computer that has the pages of an earlier run, it keeps them
  and gives a warning.
- `docs-kit test` does not check the format of these files. It checks that the sidebar of each
  version with a page has a link to it, at any place.

## The values: `src/lib/site.mjs`

| Value | What it is |
|---|---|
| `SITE_TITLE` | The name of the docs: the page titles, the manifest, and the default of the two names below. |
| `SITE_NAV_TITLE` | Optional. A shorter name for the nav, for example "Phalcon Docs" for the title "Phalcon Documentation". |
| `PRODUCT_NAME` | Optional. The name of the software, for a title that names the documentation: the version banners, the changelog pages and the version markers say "Phalcon 5", not "Phalcon Documentation 5". |
| `SITE_MARK` | Optional. The package of the mark after the name in the nav: `talon` shows `/talon-mark.svg`, the copy that `docs-kit tokens` makes of `phalcon/images/svg/talon-mark.svg`. The value is a package name (lowercase letters, digits and hyphens), and the mark must be in `public/phalcon/images/svg/` of phalcon/assets. Empty or missing: no mark. |
| `SITE_DESCRIPTION` | One sentence on the package. |
| `SITE_SHORT_NAME` | The name of the web app manifest, for a home screen. |
| `SITE_URL` | The address of the site. |
| `REPOSITORY` | The GitHub address of the repository. |
| `SOCIAL_IMAGE_ALT` | The alternative text of the social image. |
| `GOOGLE_ANALYTICS_ID` | A GA4 id, or empty for no analytics. |
| `CARD` | The texts of the social cards: `kicker`, `pills`, `text`, `title`, `tagline`. |
| `STABLE_VERSIONS` | The stable releases, newest first. `/` and `/latest` lead to the first one. |
| `PRERELEASES` | The versions that are not stable yet, with their tag, for example `{ "2.0": "RC" }`. |
| `DEPRECATED` | The versions that are no longer maintained. |
| `CHANGELOG` | `{ repository, branch, files }`: the changelog files, from the repository root. Or a list, `[{ major, repository, branch, file }]`: the files of other repositories on GitHub, one for each major. |

## The extension of a site

A part that only one site needs does not go into the kit. The site has it in its own folders under
`src/`, and names it in `src/lib/extend.mjs`. A site with no such part has no file. Each export is
optional, and each path starts at `src/`:

| Export | What it is |
|---|---|
| `components` | The MDX components of the site: `{ ApiItem: "components/api/ApiItem.astro" }`. The name starts with an uppercase letter and is not a name of the kit. A partial can also use them. |
| `styles` | Stylesheets, for example `["styles/api.css"]`. The version pages load them after the styles of the kit. |
| `scripts` | Scripts, for example `["scripts/mermaid.ts"]`. The version pages run them. A click on a link does not load the page again: a script that changes a page listens to `astro:page-load`. |
| `hastPlugins` | Transforms of the Markdown tree. They run after the ones of the kit. |
| `markdownComponents` | The form of a component in the Markdown copies of the pages: `{ ApiItem: { revision: "1", render } }`. nimbus leaves out a component with no form. Change the `revision` with the form. |
| `redirects` | Old pages and their new address: `{ "/5/loader/": "/5/autoload" }`. The root of the site and the root of each version belong to the kit: the same address here has no effect. |
| `redirectRules` | A function that gets the versions and gives lines of `_redirects`, which can have a `*`. The rules of the kit come first, and the rules with no `*` come before the others: Cloudflare Pages reads only 100 rules after the first one with a `*`. |

```js
import { apiItemMarkdown } from "./api-item-markdown.mjs";

export const components = { ApiItem: "components/api/ApiItem.astro" };
export const markdownComponents = { ApiItem: { revision: "1", render: apiItemMarkdown } };
export const styles = ["styles/api.css"];
```

`docs-kit register` stops for an export that the kit does not read, a value of the wrong type, a
component name that cannot work, and a file that does not exist. The file must not import a generated file: `docs-kit register`
reads it before it writes them.

## Version markers

A folder with only a major number covers all its minors: a text with no marker is correct for all of
them. A text that needs a minor starts with a marker:

| Marker | Shows | Use it for |
|---|---|---|
| `<Since v="6.1" />` | `6.1+` | A new class, method, option or section |
| `<Since v="6.1" type="changed" />` | `Changed in 6.1` | A behavior that gives a different result from the earlier minors |

- A marker applies to the text that it starts. Put it alone on the first line of a page (the full
  page), alone on a line below a heading (the full section), at the start of a paragraph or a
  sentence, or in a table row or a list item directly after the name.
- Use one marker for the largest text that needs it.
- Do not put a marker in a heading: the anchor comes from the text of the heading.
- The markers also work in a folder with a minor (`docs-6.1`), for an item that came in an earlier
  version.
- `docs-kit test` fails for a marker that the folder cannot have: in `docs-6`, the version of another
  major; in `docs-6.1`, a version that is newer than 6.1. A site that has a list of its releases can
  also check that each minor is released, with `sinceProblems(text, folder, { releases })` of
  `@phalcon/docs-kit/lib/since.mjs`.

## The commands

In the folder of the site (`pnpm exec docs-kit <command>`):

| Command | Does |
|---|---|
| `astro <args>` | Astro of the kit: `build`, `dev`, `check`, `preview`. |
| `nimbus <args>` | nimbus-docs of the kit: `lint`, `check`. |
| `register` | Writes the generated files. |
| `changelog` | Writes the changelog page of each version, from the repository or from GitHub. |
| `new-version <from> <to>` | Copies the pages and the sidebar of a version, with the links of the new version. |
| `tools` | Gets the live design tools of assets.phalcon.io. |
| `tokens [--from DIR]` | Gets the other live files of assets.phalcon.io. |
| `cards` | Renders the social cards into `dist/` (in the Puppeteer image). |
| `check-og`, `check-icons` | The checks of `dist/`. |
| `test` | The checks of the site files, then the tests of the site (`src/**/*.test.mjs`). |
| `sync` | Writes the synced files. |

The scripts of `package.json` run them: `pnpm dev`, `pnpm build`, `pnpm test`, `pnpm typecheck`,
`pnpm lint:docs`.

## Local commands of a site

There are no tools on the host. From the repository root, in the `phalcon-docs` image (mount the
repository root, work in `docs/`, keep the temp files in `docs/.tmp/`):

```bash
docker run --rm -v "$PWD":/repo -w /repo/docs -e TMPDIR=/repo/docs/.tmp phalcon-docs pnpm install
docker run --rm -v "$PWD":/repo -w /repo/docs -e TMPDIR=/repo/docs/.tmp phalcon-docs pnpm build
docs/serve
```

`docs/serve` starts the dev server on the port of `package.json` (`docs/serve 4400` for another
port, `docs/serve --build` to build the image again). Stop it before a build: both use `.astro/`.

## A new site

Take the kit files from the newest kit tag (the version that step 4 pins), as in "Move a site to
the kit": the files of `master` can change after the tag.

1. Copy `starter/new/` into `docs/` of the repository: `docs.yml` goes to `.github/workflows/`,
   the lines of `gitignore.txt` go into `.gitignore` of the repository root, and both files leave
   `docs/`. If `docs/` has files of its own (for example a Markdown text), move their text into the
   pages and remove them: `docs/` has only the site. A PHP package also gets `/docs export-ignore`
   in `.gitattributes`, so that Composer does not download the site.
2. Copy the files of `starter/shared/` and the kit `nimbus.json` into `docs/`: the files that
   `docs-kit sync` writes. They must be there before the first install: pnpm reads
   `pnpm-workspace.yaml` (the packages that it links into the site) only at install.
3. Replace each `TODO` (the values, the name and the port of `package.json`, the pages). Ports in
   use: 4321 (documentation), 4322 (migrations), 4323 (crest), 4324 (cli-options-parser),
   4325 (talon). The blog, which is not on the kit, also uses 4321. `README.md` and `AGENT.md` of `docs/` have no `TODO`:
   add the facts of the site at their end if a reader needs them (the versions, the changelog, the
   release steps).
4. The starter of a kit tag has the kit of that version in `package.json` (the file of the release:
   `https://github.com/phalcon/assets/releases/download/kit-vX.Y.Z/phalcon-docs-kit-X.Y.Z.tgz`) and
   the comment `# kit-vX.Y.Z` in `docs.yml`. Replace the `TODO` of `docs.yml` with the commit of the
   same tag (`git fetch --tags`, then `git rev-parse kit-vX.Y.Z^{commit}` in phalcon/assets):
   `uses: phalcon/assets/.github/workflows/docs-site.yml@<commit> # kit-vX.Y.Z`.
5. In `docs/`: `pnpm install`, `pnpm exec docs-kit tools`, `pnpm exec docs-kit tokens` (the first
   copies of the live files: commit them), then `pnpm build` and `pnpm test`, the cards in the
   Puppeteer image of the kit and `pnpm exec docs-kit check-og` (the commands of step 7 of "Move a
   site to the kit"), `pnpm typecheck`, `pnpm lint:docs`, `pnpm exec docs-kit nimbus check` and
   `pnpm exec docs-kit check-icons`.
6. After the merge of the site: add the site to `docs-kit/sites.json` of phalcon/assets, so that
   each kit change builds it, and run `docs-kit/run node scripts/check-sites.mjs <site>` from the
   root of phalcon/assets (the check clones the default branch of the site).
7. Outside the repository: a Cloudflare Pages project on the `production` branch (no build
   command, the output folder is the root of the branch, no preview deployments), the domain, and a
   repository rule that lets the workflow push with `--force` to `production`.

## Move a site to the kit

For a site that is a copy of the crest or migrations site. Take the kit files from the kit version
of the pin: the release file (`tar -xzf phalcon-docs-kit-<version>.tgz`, then `package/<path>`) or
`git show kit-v<version>:docs-kit/<path>` in phalcon/assets.

A site at the root of its repository (as docs.phalcon.io was) first goes into `docs/`: after step 1,
move its files with `git mv` in a commit of its own, with no other change in them. git then follows
the history of each page, and a local branch with changes in `src/` can still be rebased. The files
that git ignores (`node_modules/`, `dist/`, `.astro/`) stay in the old place in each local copy.

1. Build the site as it is, before any change, and keep its `dist/` as the baseline of step 7 in a
   folder that git ignores and that Tailwind does not scan (for example `docs/.tmp/baseline-dist/`).
   After the build, and before you move `dist/`, make its cards with the card command of the site
   (the social cards section of its `docs/README.md`, or the card step of its docs workflow): then
   the compare of step 7 covers `og.png` and `og/*.png` too. Note the default `PORT` of
   `docs/serve` (step 5).
2. `src/lib/site.mjs`: the file of `starter/new/src/lib/site.mjs` with the values of the site (the
   table above): each `TODO`, and `STABLE_VERSIONS`, `PRERELEASES`, `DEPRECATED`,
   `GOOGLE_ANALYTICS_ID` and `CHANGELOG`, which have a value of the starter and no `TODO`. Do it
   before step 3, which deletes the files that have the other values: the short name (`site.webmanifest.ts`, `check-icons.mjs`),
   the address and the repository (`astro.config.ts`, `check-og.mjs`, `og-cards.mjs`), the image
   text and the analytics id (`googleAnalytics(…)` in `astro.config.ts`), the card texts
   (`og-cards.mjs`). If `src/lib/site.test.mjs` also tests values, keep only those tests:
   `docs-kit test` runs the `*.test.mjs` files of `src/`.
3. In `docs/`, remove from git (`git rm -r --ignore-unmatch`: a copy tracks most of its generated
   files, and the option goes on past a path that git does not track) the files that the kit has:
   `src/components/`, `src/components.ts`, `src/layouts/`, `src/pages/` (all of it: the shared
   routes come from the kit, the version routes are generated), `src/styles/globals.css`,
   `src/styles/prose.css`, the kit modules of `src/lib/` (`cn.ts`, `site-nav.mjs`,
   `slashless-href.mjs`, `version-sidebar.mjs` and their tests), `scripts/`, `resources/`, the
   generated files, the tests of the live files (`src/lib/tokens.test.mjs`,
   `src/lib/code-theme.test.mjs`: `docs-kit test` has these checks), and `src/lib/site.test.mjs` if
   it only tests the functions that the kit now has. Keep the files of `public/` that are the site's
   own; a file that only a deleted script read is no longer used: keep it (its address stays) or
   delete it.

   Also keep the parts that only this site has: its own components, styles, scripts, Markdown
   transforms and redirects. Name them in `src/lib/extend.mjs` ([The extension of a
   site](#the-extension-of-a-site)).
4. Copy the files of `starter/shared/` and the kit `nimbus.json` into `docs/` (the files that
   `docs-kit sync` writes): they replace `astro.config.ts`, `tsconfig.json`,
   `pnpm-workspace.yaml`, `nimbus.json` and `serve` of the copy (keep `serve` a program:
   `chmod 755`). They must be there before the install: pnpm reads `pnpm-workspace.yaml` only at
   install.
5. `package.json`: `starter/new/package.json` (the scripts, the `packageManager`, pnpm 11, and the
   kit pin, with no other dependency: the old Astro and nimbus versions go, the kit has them), with
   the name and the port of the site (the default `PORT` of the old `serve`). Delete `node_modules/`
   and `pnpm-lock.yaml`, then `pnpm install`; `pnpm exec docs-kit sync` must print
   `synced: no change`. `README.md` and `AGENT.md` of `docs/`: the files of `starter/new/`, with the
   facts of the site that are not about the old files (for example the blocks of a page that a
   program of the site writes, which must not be edited by hand). A fact that names an old script
   gets the `docs-kit` command, in the `phalcon-docs` image from the root of the repository: for
   example `docs/scripts/new-version.sh 6.0 6.1` becomes

   ```bash
   docker run --rm -v "$PWD":/repo -w /repo/docs -e TMPDIR=/repo/docs/.tmp phalcon-docs pnpm exec docs-kit new-version 6.0 6.1
   ```
6. The repository `.gitignore`: the lines of `starter/new/gitignore.txt`.
   `.github/workflows/docs.yml`: the caller of `starter/new/docs.yml`, pinned as for a new site.
   The shared workflow publishes to the branch `production` (input `deploy-branch`): if the old
   workflow publishes to another branch, give it in the caller (`with: deploy-branch: …`). If the
   changelog pages come from other repositories, take `CHANGELOG.md` out of the `paths`. The
   action pins now come from the kit: a site whose pins are newer than the pins of the kit goes
   back to the pins of the kit.
7. `pnpm build` and `pnpm test`, then the cards in the Puppeteer image of the kit, from `docs/`:

   ```bash
   docker run --rm --shm-size=2g -u "$(id -u):$(id -g)" \
     -e HOME=/docs/node_modules/.cache/og -e TMPDIR=/docs/node_modules/.cache/og \
     -e PUPPETEER_CACHE_DIR=/home/pptruser/.cache/puppeteer -v "$PWD:/docs" -w /docs \
     "ghcr.io/puppeteer/puppeteer:$(jq -r .config.puppeteer node_modules/@phalcon/docs-kit/package.json)" \
     node node_modules/@phalcon/docs-kit/bin/docs-kit.mjs cards
   ```

   Then `pnpm exec docs-kit check-og`, and compare the build with the baseline:
   `node node_modules/@phalcon/docs-kit/scripts/compare-dist.mjs <baseline> dist`. Expected: the
   same files; the ids that Astro makes from a file path differ (hidden by the compare: in the
   pages, in `_astro/<name>.<hash>.<ext>` and in a chunk `_astro/<name>-<id>.<hash>.js`). When the
   Astro or nimbus version of the kit is newer than the one of the site, the changes of those
   versions differ too (for example the generator line and new attributes): check that each
   changed line is one of them. A rule that a comment of the old stylesheet made can go (for
   example `.bg-black\/40` in `Header.css`). The report shows the first 5 changed parts of each
   file, cut to 160 characters: to see each changed part in full, run
   `node node_modules/@phalcon/docs-kit/scripts/compare-dist.mjs --all <baseline> dist`.
   Look at each component and style that the site keeps: it gets the text size and the line height
   of the kit, which can make it larger or move it.
   `check-sites.mjs` cannot check the site before the move is merged (it clones the default
   branch): run the other checks in the site (`pnpm typecheck`, `pnpm lint:docs`,
   `pnpm exec docs-kit nimbus check`, `pnpm exec docs-kit check-icons`).
8. After the merge: `curl https://<site>/build.json` shows the build that is live. Add the site to
   `docs-kit/sites.json` of phalcon/assets and run
   `docs-kit/run node scripts/check-sites.mjs <site>` from the root of phalcon/assets. In each
   local copy of the site, delete `docs/node_modules/` once: `docs/serve` installs only when it
   is not there.

## How the kit works in a site

- The site `astro.config.ts` gives the values to `defineDocsSite()` and makes the
  `nimbus(...)` call itself: `nimbus-docs check` reads that file.
- The kit integration injects the shared routes and sets two Vite aliases: `@site/` is `src/` of
  the site (its values and its live files), `@/` is `src/` of the kit (the imports of the nimbus
  components).
- Astro and nimbus-docs load their own modules, and nimbus its icon set, from the root of the
  site: `pnpm-workspace.yaml` links them there (`publicHoistPattern`), with their versions from the
  kit. The `docs-kit` command puts the programs of the kit on `PATH` (nimbus starts `pagefind` by
  name).
- `tsconfig.json` type-checks the kit files too (`include` and `paths`), as a copied site did.
- Each build writes `build.json` to the root of `dist/`: the site commit (`GITHUB_SHA` in the CI,
  `local` on a computer), the kit version and the build time (UTC), as
  `{"site":"51b427c","kit":"2.3.0","built":"2026-12-11T20:27:30Z"}`. It is the only file that
  changes on each build, and `compare-dist.mjs` does not compare it.
- The docs workflow checks out the full history (`fetch-depth: 0`): each page shows the date of
  the last commit that changed it (`Updated <date>`), and the sitemap has `lastmod`. A shallow clone
  gives no dates. The full clone also gets the `production` branch: one commit, the built site.
