# Changelog

All notable changes are documented here. The format is based on [Keep a Changelog][keep_a_changelog] and this project adheres to [Semantic Versioning][semantic_versioning].

## [2.7.1](https://github.com/phalcon/assets/releases/tag/kit-v2.7.1) (2026-12-29)

### Changed

- "Home" in the breadcrumbs goes to the introduction of the version of the page. Before, it went to the stable version.
- The breadcrumbs do not show the version number, and they leave out a sidebar group with the name "Home".
- The search script is smaller: it does not have the nimbus config in it.

### Fixed

- The breadcrumbs of each version have the groups and the labels of its own sidebar. Before, only the newest version had them, and most pages of the other versions showed names made from the address.
- `/<version>/llms.txt` of each version has the order of its own sidebar. Before, only the newest version had it.
- A build gives no nimbus warning for a page of a sidebar that only another version has. It also gives none for a page name that no version has: the sidebar leaves such a name out, as before.

## [2.7.0](https://github.com/phalcon/assets/releases/tag/kit-v2.7.0) (2026-12-28)

### Added

- A version folder can have only a major number: `src/content/docs-6` covers all the minors of 6, at `/6/`.
- The version markers `<Since v="6.1" />` (`6.1+`) and `<Since v="6.1" type="changed" />` (`Changed in 6.1`), for a text that needs a minor. The check `markers` of `docs-kit test` finds a marker that the folder cannot have. Their color is the new token `--ph-light-marker` and `--ph-dark-marker`.
- An optional file `src/lib/extend.mjs` for the parts that only one site has: components, styles, scripts, Markdown transforms, the Markdown forms of components, and redirects. A site with no such file does not change. The README section "The extension of a site" has the exports.
- `CHANGELOG` of `src/lib/site.mjs` can be a list of files of other repositories on GitHub, one for each major.
- Two optional values of `src/lib/site.mjs`: `SITE_NAV_TITLE`, a shorter name for the nav, and `PRODUCT_NAME`, the name of the software for the version banners, the changelog pages and the version markers.

### Changed

- `starter/shared/astro.config.ts` calls `nimbusOptions(settings)`: before, `nimbusOptions` was an object. `docs-kit sync` writes the file into each site.
- The image `phalcon-docs` has pnpm 11.29.0, the version of the kit and of the sites. With pnpm 10, each start of a container downloaded pnpm 11.29.0, and `docs/serve` did not start with no network. Run `docs/serve --build` once on each computer.
- Each site needs one run of `pnpm exec docs-kit tokens` in `docs/`, for the tokens `--ph-light-marker` and `--ph-dark-marker`. The docs workflow gets them before each build, so a deploy also works without it.

## [2.6.0](https://github.com/phalcon/assets/releases/tag/kit-v2.6.0) (2026-12-28)

### Added

- Keyboard shortcuts of nimbus: `/` goes to the filter of the sidebar, `[` and `]` go to the previous and the next page. A switch in the search dialog stops these single keys.
- A click on an image of a page shows it large (the image zoom of nimbus).
- The search of the site is a tool for an AI agent in the browser (`WebMCP.astro` of nimbus): a meta tag and a script on each page.
- Each page has its source at `/<version>/<page>/index.mdx`. The `Source:` line of the Markdown copies had this address before, but the file did not exist.

### Changed

- `astro` from `~7.5.0` to `~7.5.3`.
- `@cloudflare/nimbus-docs` from `0.20.2` to `0.21.1`.
- The source files of the kit follow the nimbus template 0.10.0 (before: 0.6.6), and `popover` and `version-switcher` follow nimbus 0.21.1. The Phalcon colors, fonts and heading sizes, the shared nav and the footer stay. `robots.txt` has no `Content-Signal` line, which nimbus adds.
- The look of the pages, from nimbus: the text is 16px (before: 15px), the current page of the sidebar has a tint of the accent color, the tables have smaller text and a plain header row, and scroll on a phone, a heading is nearer to a card, a table or a note below it, the previous and next links are one bar, and the commands of `PackageManagers` have the colors of the code blocks.
- The sidebar shows from 48rem (before: 64rem), and its filter only when the sidebar has 12 links or more.
- The links in the Markdown copies are absolute, and `/<version>/llms.txt` has the order of the sidebar.
- The pnpm override `cross-spawn: ^7.1.1` is gone from `docs-kit/pnpm-workspace.yaml`, `docs-kit/starter/shared/pnpm-workspace.yaml` (`docs-kit sync` writes it into each site) and the fixture: nimbus-docs has cross-spawn 8.

### Fixed

- A search on a page of a deprecated version finds the pages of that version. Before, it found nothing. A search of all versions leaves the deprecated versions out.
- The drawer closes when the window becomes wide enough for the full nav (84rem).
- The drawer opens at the current page. Before, it opened at the top, and in a long sidebar the current page was out of view.
- The version picker of the 404 page shows the stable version with its "latest" tag. Before, it showed the newest version, also when that version was a pre-release.
- The `outdated` line of `docs-kit/update` counts only the files that are behind upstream, not the files that only the kit changed.

## [2.5.2](https://github.com/phalcon/assets/releases/tag/kit-v2.5.2) (2026-12-24)

### Fixed

- A pnpm override `css-select: ^7.0.0` in `docs-kit/pnpm-workspace.yaml`, `docs-kit/starter/shared/pnpm-workspace.yaml` (`docs-kit sync` writes it into each site) and the fixture. svgo 4.1.0 (Astro) allows only css-select `^6`, which uses domutils 3; domutils 4.1.0 has the fix of six advisories.

### Added

- The docs CI of the kit builds and checks talon (`sites.json`), as cli-options-parser, crest and migrations. [#261](https://github.com/phalcon/assets/issues/261)

### Changed

- The README section "A new site" gives the steps that the talon site found missing: the kit files from the newest kit tag, a `docs/` with only the site (and `/docs export-ignore` for a PHP package), the facts of a site in `docs/README.md` and `AGENT.md`, the port 4325 (talon), the `TODO` of `docs.yml` after `git fetch --tags`, the first live copies committed, the checks before the PR, and the site check after the merge. The section "The files of a site" tells where the first live copies come from, and that the docs workflow commits nothing. [#261](https://github.com/phalcon/assets/issues/261)

## [2.5.1](https://github.com/phalcon/assets/releases/tag/kit-v2.5.1) (2026-12-13)

### Fixed

- The nav and the footer show copies in `public/` of the site, not files of assets.phalcon.io: `/falcon.svg` and `/<SITE_MARK>-mark.svg`. `docs-kit tokens` copies them from `phalcon/images/svg/`, as the favicons. The new site check `images` fails when a copy is missing or is not a safe SVG. After the move to this version, run `pnpm exec docs-kit tokens` in `docs/` once and commit the first copies. [#259](https://github.com/phalcon/assets/issues/259)
- `SITE_MARK` must be a package name (lowercase letters, digits and hyphens): another value shows no mark and gets no copy, and the `images` check names it. A build or a dev run stops when an image copy is missing or `SITE_MARK` is not a package name. `docs-kit test` gives a note (a warning in GitHub Actions) for an image copy that git does not track. [#259](https://github.com/phalcon/assets/issues/259)
- A `src/lib/site.mjs` that does not load stops a `docs-kit` command with a one-line message, not a stack trace. [#259](https://github.com/phalcon/assets/issues/259)

## [2.5.0](https://github.com/phalcon/assets/releases/tag/kit-v2.5.0) (2026-12-13)

### Added

- The nav shows the mark of the package after the name of the site: the optional value `SITE_MARK` of `src/lib/site.mjs` (`talon` shows `talon-mark.svg` of assets.phalcon.io). Below 40rem the mark goes, as the Discord icon. A site without the value does not change. The starter `site.mjs` has `SITE_MARK = ""`. [#257](https://github.com/phalcon/assets/issues/257)

## [2.4.2](https://github.com/phalcon/assets/releases/tag/kit-v2.4.2) (2026-12-12)

### Added

- The starter `AGENT.md` has the rules for the frontmatter and the H1 of a page, and the MDX components of the kit. [#254](https://github.com/phalcon/assets/issues/254)

## [2.4.1](https://github.com/phalcon/assets/releases/tag/kit-v2.4.1) (2026-12-12)

### Added

- The docs CI of the kit builds and checks migrations (`sites.json`), as cli-options-parser and crest. [#254](https://github.com/phalcon/assets/issues/254)
- The starter `AGENT.md` has the rules for writing pages: a bare `<` in MDX, the sidebar of a new page, the heading ids and the links. [#254](https://github.com/phalcon/assets/issues/254)
- `compare-dist.mjs --all` shows each changed part of a file in full, not the first 5 cut to 160 characters. [#254](https://github.com/phalcon/assets/issues/254)

### Changed

- The README steps to move a site to the kit, from the move of migrations: `site.mjs` from the starter file and its version values; the cards of both builds before the compare; the compare of each changed file in full (`--all`); the stylesheet rule of an old comment; the commands of the site facts in the `phalcon-docs` image. [#254](https://github.com/phalcon/assets/issues/254)

### Fixed

- `compare-dist.mjs` hides the id that Astro makes from the path of a chunk (`_astro/<name>-<id>.<hash>.js`, for example `url-param-<id>`): the chunk and the scripts that import it are no longer listed as changed when only their path moves. [#254](https://github.com/phalcon/assets/issues/254)

## [2.4.0](https://github.com/phalcon/assets/releases/tag/kit-v2.4.0) (2026-12-11)

### Added

- `docs-kit test` checks the format of the changelog files: LF line ends, the title, one first-level heading, release headings with the tag link and the date, no reference in parentheses at the end of an entry, and the `[Unreleased]` link only with its heading. A release heading that the changelog pages cannot read is a problem. [#252](https://github.com/phalcon/assets/issues/252)

### Changed

- The shared docs workflow checks out the full history (`fetch-depth: 0`): the pages get their git dates (`Updated <date>`, the sitemap `lastmod`). [#252](https://github.com/phalcon/assets/issues/252)

### Fixed

- The scripts of the kit (`check-sites`, `compare-dist`, `release`, `release-notes`, `update`) run only as the main program (`import.meta.main`): an import of a script does not fail when the first argument of the process is not a file. [#250](https://github.com/phalcon/assets/issues/250)

## [2.3.0](https://github.com/phalcon/assets/releases/tag/kit-v2.3.0) (2026-12-11)

### Added

- Each site publishes a build stamp, `/build.json`: the site commit (`GITHUB_SHA`, or `local`), the kit version and the build time (UTC). `curl https://<site>/build.json` shows the build that is live. `compare-dist.mjs` does not compare it. [#250](https://github.com/phalcon/assets/issues/250)
- crest is in `docs-kit/sites.json`: the kit CI builds and checks it. [#250](https://github.com/phalcon/assets/issues/250)

### Changed

- The shared docs workflow uses `actions/setup-node` v7.2.0. [#250](https://github.com/phalcon/assets/issues/250)
- The README steps to move a site to the kit, from the move of crest: the baseline build and the values come first, the old files are removed with `git rm -r`, where the kit files come from, the port, the `README.md` and `AGENT.md` of the site, the publish branch, the compare with newer Astro and nimbus versions, and the steps after the merge. [#250](https://github.com/phalcon/assets/issues/250)

### Fixed

- `compare-dist.mjs` prints its report when it runs through the `node_modules/@phalcon/docs-kit` link of a site (it printed nothing). [#250](https://github.com/phalcon/assets/issues/250)

## [2.2.1](https://github.com/phalcon/assets/releases/tag/kit-v2.2.1) (2026-12-11)

### Fixed

- The override check of `docs-kit/update` reads a comment at the end of an override line, and gives a warning (not "no longer needed") when it cannot read the lock that it resolved. [#248](https://github.com/phalcon/assets/issues/248)
- A failed command of `docs-kit/update` shows its error line (`ERR_PNPM_…`), not a retry line of pnpm. A failed registry read says `cannot read <name> from the registry`, with no "newest" and no second prefix. [#248](https://github.com/phalcon/assets/issues/248)

## [2.2.0](https://github.com/phalcon/assets/releases/tag/kit-v2.2.0) (2026-12-11)

### Changed

- `puppeteer` from `25.12.0` to `26.1.0` (Chrome 159). [#246](https://github.com/phalcon/assets/issues/246)

### Fixed

- `docs-kit cards` closes Chrome also when a card does not fit, and its stop message shows the measures with at most one decimal. [#246](https://github.com/phalcon/assets/issues/246)
- `docs-kit/update puppeteer@X` stops before any write when the registry does not give X. With no package, a kit with no `config.puppeteer` gets a warning (not `undefined`), and the warning of a failed registry read has its cause. [#246](https://github.com/phalcon/assets/issues/246)

## [2.1.3](https://github.com/phalcon/assets/releases/tag/kit-v2.1.3) (2026-12-11)

### Added

- `docs-kit/update` with no package shows one line for each pnpm override of `docs-kit/pnpm-workspace.yaml`: `still needed` (the versions without the override, and the packages that use them) or `no longer needed` (remove it). It resolves a lock without the override in `.tmp/override-check/` of the repository, and changes no kit file. [#244](https://github.com/phalcon/assets/issues/244)

### Security

- A pnpm override `css-what: ^8.1.0` in `docs-kit/pnpm-workspace.yaml`, `docs-kit/starter/shared/pnpm-workspace.yaml` (`docs-kit sync` writes it into each site) and the fixture. svgo 4.1.0 (Astro) allows only css-what `^7`, and 8.1.0 has the fix of GHSA-4x64-245j-54h4, GHSA-2xp8-p559-r942 and GHSA-9j36-46c5-8qff. Each override now has a comment that says when to remove it. [#244](https://github.com/phalcon/assets/issues/244)

## [2.1.2](https://github.com/phalcon/assets/releases/tag/kit-v2.1.2) (2026-12-11)

### Changed

- The Puppeteer version of the social cards is in one place, `config.puppeteer` of `docs-kit/package.json`. The shared workflow and the kit CI read it, and `docs-kit/update puppeteer` moves it. A run of `docs-kit/update` with no package shows the newest Puppeteer. [#238](https://github.com/phalcon/assets/issues/238)
- `astro` from `~7.4.14` to `~7.5.0`. [#242](https://github.com/phalcon/assets/issues/242)

## [2.1.1](https://github.com/phalcon/assets/releases/tag/kit-v2.1.1) (2026-12-09)

### Fixed

- `docs-kit/tag` tags the merge commit of the release pull request, and checks the CI of that commit. It took the commit of the branch, because `git log` with a path leaves out a merge commit that is the same as one of its parents. [#232](https://github.com/phalcon/assets/issues/232)
- `docs-kit/tag` tags the commit that set the version: a later change of `docs-kit/package.json` does not get the tag. It watches only the release run of the new tag push, and it reads the result with `gh run view` when `gh run watch` stops on an API error. It stops when it cannot read the tags of `origin`. [#234](https://github.com/phalcon/assets/issues/234)
- `docs-kit/update` lists the changes that were in `docs-kit/` and `docs-kit-fixture/` before the run when a step fails: the way back (`git checkout`) also removes them. A given version must be `X.Y.Z`. It shows the error of `pnpm outdated` and `git status`, not "none". [#234](https://github.com/phalcon/assets/issues/234)
- The social card makes a long title smaller until all its text is above the address line, and the render stops when a card cannot fit. A title on two lines put the pills over the address. [#236](https://github.com/phalcon/assets/issues/236)

## [2.1.0](https://github.com/phalcon/assets/releases/tag/kit-v2.1.0) (2026-12-09)

### Added

- Three commands for a kit release. `docs-kit/update [<package>[@<version>]...] [--reviewed]` moves kit dependencies, writes the changelog lines, runs the nimbus-docs upgrade checks, and installs the kit and the fixture. `docs-kit/release <X.Y.Z|major|minor|patch>` writes the version, the changelog heading with the date, and the two starter pins. `docs-kit/tag [--yes]` tags the last commit of `master` that changed `docs-kit/package.json` after a green kit CI, then waits for the release run. [#228](https://github.com/phalcon/assets/issues/228)

### Changed

- `astro` from `~7.3.8` to `~7.4.14`. [#230](https://github.com/phalcon/assets/issues/230)
- `@cloudflare/nimbus-docs` from `0.20.0` to `0.20.2`. Optional reviews: search-unindexed-version, starter-a11y-layout, theme-switch-no-fade. [#230](https://github.com/phalcon/assets/issues/230)

### Security

- A pnpm override `cross-spawn: ^7.1.1` in `docs-kit/pnpm-workspace.yaml` and `docs-kit/starter/shared/pnpm-workspace.yaml`. nimbus-docs 0.20.2 pins `cross-spawn` to `7.0.6`, which has known advisories; 7.1.1 has the fix. A file of `docs-kit/starter/shared/` changed: `docs-kit sync` writes the new `pnpm-workspace.yaml` in each site, before its new lock. [#230](https://github.com/phalcon/assets/issues/230)

## [2.0.0](https://github.com/phalcon/assets/releases/tag/kit-v2.0.0) (2026-12-05)

### Added

- The release workflow, `.github/workflows/docs-kit-release.yml`. The push of a `kit-v*` tag starts it: it checks that the tag is the kit version, packs the kit (`pnpm pack`), and makes the release with the file `phalcon-docs-kit-X.Y.Z.tgz` and the notes of this changelog. Then a second job, which cannot write, compares the file at the release address with the packed file, and installs a new site from that address: a failed check can run again. [#222](https://github.com/phalcon/assets/issues/222)
- `scripts/release-notes.mjs`: the notes of a kit version, from this changelog. [#222](https://github.com/phalcon/assets/issues/222)

### Changed

- A site installs the kit from the file of the release of the kit tag, not from the GitHub repository: `"@phalcon/docs-kit": "https://github.com/phalcon/assets/releases/download/kit-vX.Y.Z/phalcon-docs-kit-X.Y.Z.tgz"`. The file has only the files of the kit, and the lock of a site keeps its address and its hash. A site on the kit must change the kit in `docs/package.json` to this address, then run `pnpm install`. The `pin` check of `docs-kit test` accepts only this form, and the version of the file must be the version of the tag. [#222](https://github.com/phalcon/assets/issues/222)
- The `install` job of the kit CI builds and checks a copy of the fixture with the packed kit of the commit, from a new lock into an empty store: a file that the `files` list leaves out fails the job. The `sites` job (`scripts/check-sites.mjs`) also installs the packed kit. [#222](https://github.com/phalcon/assets/issues/222)

## [1.1.0](https://github.com/phalcon/assets/releases/tag/kit-v1.1.0) (2026-12-05)

### Added

- The `install` job of the kit CI: a new site of the starter installs the kit of the commit from GitHub, with a new lock, then from the lock into an empty store, as the CI of a site does. [#220](https://github.com/phalcon/assets/issues/220)

### Changed

- The kit, the starter and the fixture use pnpm 11.29.0. pnpm 11 installs only packages that were published at least one day before (`minimumReleaseAge`): an install from a lock with a newer package fails until that day has passed. [#220](https://github.com/phalcon/assets/issues/220)

### Fixed

- A site installs the kit in CI. With pnpm 10, the lock of a site has no `path: /docs-kit` for the kit, and an install from the lock into an empty store gets the whole phalcon/assets repository, with no `docs-kit` program. A site on the kit must use pnpm 11: `"packageManager": "pnpm@11.29.0"` in `docs/package.json`, then `pnpm install`. [#220](https://github.com/phalcon/assets/issues/220)
- `docs-kit tokens` makes `src/styles/` and `public/` when a new site does not have them. [#220](https://github.com/phalcon/assets/issues/220)
- `starter/new/gitignore.txt` has the line `/.pnpm-store/`: a local install in the `phalcon-docs` image makes the pnpm store at the root of the repository. `docs-kit test` checks that the repository `.gitignore` has the line. [#220](https://github.com/phalcon/assets/issues/220)
- `docs-kit/run` keeps the pnpm store in `.tmp/pnpm-store/` with pnpm 11, which reads `pnpm_config_store_dir`. [#220](https://github.com/phalcon/assets/issues/220)

## [1.0.0](https://github.com/phalcon/assets/releases/tag/kit-v1.0.0) (2026-12-05)

### Added

- The docs kit: the shared base of the Phalcon documentation sites, from the shared files of the crest documentation site (crest `docs/` at `410d3c0`), with Astro `~7.3.8` and nimbus-docs `0.20.0`. [#217](https://github.com/phalcon/assets/issues/217)

[keep_a_changelog]: https://keepachangelog.com/en/1.1.0/
[semantic_versioning]: https://semver.org/spec/v2.0.0.html
