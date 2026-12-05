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
├── public/                        # live copies: the icons
└── src/
    ├── lib/site.mjs               # by hand: the values of the site
    ├── lib/design-checks.mjs, design-refresh.mjs, stars.mjs   # live copies: the design tools
    ├── sidebar/<version>.mjs      # by hand: the rail of each version, the changelog page last
    ├── content/docs/index.mdx     # by hand: a draft placeholder (the primary collection is empty)
    ├── content/docs-<version>/    # by hand: the pages of each version
    ├── styles/tokens.css, code-theme.json, common.css   # live copies
    ├── fanart.html, sponsors.json, footer.json, repositories.json   # live copies
    │   # generated, ignored by git:
    ├── components.ts, content.config.ts, versions.generated.mjs, pages/
    └── content/docs-<version>/changelog.md
```

- **By hand:** the files of the site. Only these change in a site PR.
- **Synced:** the same in every site. `docs-kit sync` writes them; `docs-kit test` fails when one differs.
- **Live copies:** files of assets.phalcon.io. The docs workflow downloads them before each build
  (`docs-kit tools`, `docs-kit tokens`, the fan art and the sponsors); a failed download keeps the
  committed copy. Nothing is committed.
- **Generated:** `docs-kit register` and `docs-kit changelog` write them before each build, dev
  run, type check and test.

The repository root has `CHANGELOG.md` (the text of the changelog pages), the lines of
`starter/new/gitignore.txt` in `.gitignore`, and the caller of the shared docs workflow,
`.github/workflows/docs.yml`, pinned to the commit of the same kit tag as `docs/package.json`.

## The values: `src/lib/site.mjs`

| Value | What it is |
|---|---|
| `SITE_TITLE` | The name of the docs: the nav, the banners, the manifest. |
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
| `CHANGELOG` | `{ repository, branch, files }`: the changelog files, from the repository root. |

## The commands

In the folder of the site (`pnpm exec docs-kit <command>`):

| Command | Does |
|---|---|
| `astro <args>` | Astro of the kit: `build`, `dev`, `check`, `preview`. |
| `nimbus <args>` | nimbus-docs of the kit: `lint`, `check`. |
| `register` | Writes the generated files. |
| `changelog` | Writes the changelog page of each version. |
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

1. Copy `starter/new/` into `docs/` of the repository: `docs.yml` goes to `.github/workflows/`,
   the lines of `gitignore.txt` go into `.gitignore` of the repository root, and both files leave
   `docs/`.
2. Copy the files of `starter/shared/` and the kit `nimbus.json` into `docs/`: the files that
   `docs-kit sync` writes. They must be there before the first install: pnpm reads
   `pnpm-workspace.yaml` (the packages that it links into the site) only at install.
3. Replace each `TODO` (the values, the name and the port of `package.json`, the pages). Ports in
   use: 4321 (the documentation and the blog), 4322 (migrations), 4323 (crest), 4324 (cli-options-parser).
4. The kit of `package.json` (from the starter) is the file of the release of a kit tag:
   `https://github.com/phalcon/assets/releases/download/kit-vX.Y.Z/phalcon-docs-kit-X.Y.Z.tgz`.
   Pin the caller to the commit of the same tag (`git rev-parse kit-vX.Y.Z^{commit}` in
   phalcon/assets): `uses: phalcon/assets/.github/workflows/docs-site.yml@<commit> # kit-vX.Y.Z`.
5. In `docs/`: `pnpm install`, `pnpm exec docs-kit tools`, `pnpm exec docs-kit tokens` (the first
   copies of the live files), then `pnpm build` and `pnpm test`.
6. Add the site to `docs-kit/sites.json` of phalcon/assets, so that each kit change builds it.
7. Outside the repository: a Cloudflare Pages project on the `production` branch (no build
   command, the output folder is the root of the branch, no preview deployments), the domain, and a
   repository rule that lets the workflow push with `--force` to `production`.

## Move a site to the kit

For a site that is a copy of the crest or migrations site:

1. In `docs/`, delete the files that the kit has: `src/components/`, `src/components.ts`,
   `src/layouts/`, `src/pages/` (all of it: the shared routes come from the kit, the version
   routes are generated), `src/styles/globals.css`, `src/styles/prose.css`, the kit modules of
   `src/lib/` (`cn.ts`, `site-nav.mjs`, `slashless-href.mjs`, `version-sidebar.mjs` and their
   tests), `scripts/`, `resources/`, the generated files, the tests of the live files
   (`src/lib/tokens.test.mjs`, `src/lib/code-theme.test.mjs`: `docs-kit test` has these checks),
   and `src/lib/site.test.mjs` if it only tests the functions that the kit now has.
2. `src/lib/site.mjs`: keep the values only (the table above). Move the values that are in
   other files today: the short name (`site.webmanifest.ts`, `check-icons.mjs`), the address and the
   repository (`astro.config.ts`, `check-og.mjs`, `og-cards.mjs`), the image text
   (`astro.config.ts`), the card texts (`og-cards.mjs`).
3. Copy the files of `starter/shared/` and the kit `nimbus.json` into `docs/` (the files that
   `docs-kit sync` writes): they replace `astro.config.ts`, `tsconfig.json`,
   `pnpm-workspace.yaml`, `nimbus.json` and `serve` of the copy. They must be there before the
   install: pnpm reads `pnpm-workspace.yaml` only at install.
4. `package.json`: the scripts, the `packageManager` (pnpm 11) and the kit pin of
   `starter/new/package.json`, the name and the port of the site. Delete `node_modules/` and
   `pnpm-lock.yaml`, then `pnpm install`.
5. The repository `.gitignore`: the lines of `starter/new/gitignore.txt`.
   `.github/workflows/docs.yml`: the caller of `starter/new/docs.yml`, pinned as for a new site.
6. `pnpm build` and `pnpm test`, then compare the build with the build before the move:
   `node node_modules/@phalcon/docs-kit/scripts/compare-dist.mjs <old dist> dist`. Expected: the
   same files; the ids that Astro makes from a file path differ (hidden by the compare).
7. Add the site to `docs-kit/sites.json` of phalcon/assets.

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
