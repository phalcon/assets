<p align="center"><a href="https://docs.phalcon.io" target="_blank">
    <img src="https://assets.phalcon.io/phalcon/images/svg/phalcon-logo-transparent-black.svg" height="100" alt="Phalcon"/>
</a></p>

## Phalcon Assets

This repository holds all the assets that Phalcon sites use: the design tokens and the shared stylesheets, the sponsor and GitHub data, the images, logos and icons, and the assets of the Phalcon debug page. <a href="https://assets.phalcon.io/">assets.phalcon.io</a> serves them.

The site is built with [Astro](https://astro.build). The CI workflow (`.github/workflows/main.yml`) checks the PHP and runs the tests, builds the site, and publishes the build to the `production` branch, which Cloudflare Pages serves. It runs after every push and after each data workflow.

#### The folders

- `public/phalcon/`, `public/zephir/`, `public/debug/`: the assets, served at `/phalcon/…`, `/zephir/…` and `/debug/…`. The other sites load them by address, so a file keeps its path and its bytes (`npm run verify` checks it).
- `public/phalcon/css/`: the shared stylesheets of the sites: `tokens.css` (the design tokens), `common.css` (the shared nav and footer), `sidebar.css` (the shared sidebar) and `code-theme.json` (the code theme).
- `public/phalcon/footer.json` and `public/phalcon/sidebar.json`: the links of the shared footer, and the titles and text of the shared sidebar.
- `public/phalcon/images/svg/<package>-mark.svg`: the marks of the packages (`crest`, `quill`, `talon`): the glyph of the command line banner of the package, in the color of the banner, all on one frame (42 x 24, `tests/marks.test.mjs`). The nav of a docs site shows the mark of its `SITE_MARK` value (`docs-kit/README.md`).
- `public/phalcon/tools/`: the shared tools that each site gets before every build: `design-checks.mjs` and `design-refresh.mjs` (the checks and the refresh of the design files) and `stars.mjs` (the star count of the nav).
- `scripts/`: the generators of the data (`generateSponsors.php`, `generateGithub.php`, with `sponsors/` and `github/`), the roster script of the other repositories (`updateBackers.php`, with `backers/`), the PHP checks of the shared files (`tokens/`), the feed watch (`watch-feeds.mjs`, with `watch/`), and the checks of the build (`verify-build.mjs`).
- `tests/`: the PHP tests (`tokens.php`, `github.php`, `sponsors.php`, `backers.php`) and the Node tests.
- `src/`: the page of the site (the shared nav, footer and sidebar).

#### The data workflows

- `sponsors.yml` (daily): `php scripts/generateSponsors.php` writes `public/phalcon/sponsors.json` from GitHub Sponsors, Open Collective and `scripts/sponsors/partners.json`.
- `github-data.yml` (daily): `php scripts/generateGithub.php` writes `public/phalcon/repositories.json` and `public/phalcon/contributors.json` for the repositories of `scripts/github/repositories.json`.

Each commits when its data changed. The CI workflow runs after each of them, so the new data is live some minutes later.

`watch.yml` (daily, 05:47 UTC) checks that the feeds are current: the last scheduled runs of the two data workflows passed and are less than 26 hours old, the last CI run on `master` passed, and the live feeds are the files of `master`. When a check fails, it opens the issue "The assets feeds need attention" (or adds a comment to the open one) and the run fails. When every check passes again, it closes the issue. A failed scheduled run of a data workflow stays a problem until a re-run of that run passes: a manual run of the workflow does not clear it, because the watch reads only the scheduled runs. The checks are in `scripts/watch/checks.mjs`. To see the state now, with the files of `master` in the working tree (after `git pull`): `docker run --rm -v "$PWD:/app" -w /app node:26-alpine node scripts/watch-feeds.mjs --dry-run`.

#### The backers workflow

`backers.yml` is a reusable workflow. It runs `php scripts/updateBackers.php` on a file of the repository that calls it (`README.md` by default). The script replaces the text between `<!-- backers:start -->` and `<!-- backers:end -->` with the roster of `https://assets.phalcon.io/phalcon/sponsors.json`. When the file changed, the workflow pushes the change to the branch `backers-roster-update` and opens a pull request `Updating the backers roster`. There is at most one open pull request: a new change replaces the change of an earlier run, and when the roster is the same as on the base branch again, the workflow closes the pull request. The repository must allow GitHub Actions to create pull requests (Settings, Actions, General).

A repository calls it every day, one hour after the roster job:

```yaml
name: Update backers

on:
  schedule:
    - cron: "17 5 * * *"

  workflow_dispatch:

permissions:
  contents: write
  pull-requests: write

jobs:
  backers:
    uses: phalcon/assets/.github/workflows/backers.yml@<commit SHA> # master
    # Only when the file is not README.md:
    with:
      file: BACKERS.md
```

The workflow runs the script of the commit that the caller pins. When the script changes, change the SHA in each caller.

#### Local use

The tools run in Docker:

- Install: `docker run --rm -v "$PWD:/app" -w /app node:26-alpine npm ci`
- Tests: `docker run --rm -v "$PWD:/app" -w /app node:26-alpine npm test`
- PHP tests: `docker run --rm -v "$PWD:/app" -w /app php:8.4-cli sh -c 'php tests/tokens.php && php tests/github.php && php tests/sponsors.php && php tests/backers.php'`
- PHP analyzers: `phpcs` (PSR-12, `phpcs.xml`) and `phpstan analyse` (level max, `phpstan.neon`).
- Build and checks: `docker run --rm -v "$PWD:/app" -w /app node:26-alpine sh -c 'npm run build && npm run verify'`
- Preview: `docker run --rm -p 4321:4321 -v "$PWD:/app" -w /app node:26-alpine npx astro preview --host 0.0.0.0`

#### The docs kit

`docs-kit/` is the package `@phalcon/docs-kit`: the shared base of the Phalcon documentation sites (Astro and nimbus-docs). It has the components, the layouts, the styles, the routes, the scripts and the `docs-kit` command. A site keeps its values, its pages and its sidebars, and pins a kit version. `docs-kit/README.md` is the guide for a site.

**Two ways of updating in this repository.**

- `public/` is live: assets.phalcon.io serves it, and a change is on all sites at once (their next build downloads it).
- `docs-kit/` is pinned: a site gets a change of the kit only with a new kit version in its `docs/package.json`.
- Nothing of `docs-kit/` or `docs-kit-fixture/` is published on assets.phalcon.io.

**Local commands.** There are no tools on the host: `docs-kit/run` runs a command in the `phalcon-docs` image, and builds the image when it does not exist. It mounts the root of the repository at `/repo` and works in `docs-kit/`, or in the folder of `--in <path>`. The temp files and the pnpm store are in `.tmp/` (ignored by git).

- Install: `docs-kit/run pnpm install`
- Tests: `docs-kit/run pnpm test`
- The fixture site (`docs-kit-fixture/`: a stable version, a pre-release, a deprecated version, a version with only a major number, and an extension file), with `docs-kit/run --in docs-kit-fixture/docs` before each command:
  - after a kit change, `pnpm install --force` (the fixture has a copy of the kit);
  - `pnpm build`, `pnpm test`, `pnpm lint:docs`, `pnpm exec docs-kit nimbus check`, `pnpm typecheck`.
- The sites on the kit (`docs-kit/sites.json`), built and checked with the packed kit of the work tree: `docs-kit/run node scripts/check-sites.mjs [name]`.
- The compare of two builds: `docs-kit/run node scripts/compare-dist.mjs /repo/<dist> /repo/<dist>`.
- The render test of the social cards: it runs in the Puppeteer image of `config.puppeteer`, not with `docs-kit/run`. The `docker run` command is at the top of `docs-kit/tests/cards.render.mjs`.

**CI.** `.github/workflows/docs-kit.yml` runs on a change of the kit, of the fixture or of the three docs workflows:

- `kit`: the tests of the kit, and the render test of the social cards in the Puppeteer image of `config.puppeteer`;
- `fixture`: the shared workflow (`.github/workflows/docs-site.yml`) on the fixture, with no publish;
- `sites`: each site of `sites.json`, built with the packed kit of the commit. Then its social cards render in the Puppeteer image of that kit, and `docs-kit check-og` checks them. A failed build or check fails the run. The compare with the build on the pinned kit of the site is in the job summary: read it before the merge;
- `install`: a copy of the fixture builds, checks, type-checks and lints with the packed kit of the commit (`pnpm pack`: the file of a release), from a new lock into an empty store, as the CI of a site does. A file that the `files` list of `docs-kit/package.json` leaves out fails here (the `kit` and `fixture` jobs use the kit folder).

`.github/workflows/docs-kit-release.yml` runs on the push of a `kit-v*` tag: see "Release a kit version".

**Update the kit dependencies and nimbus-docs.** The kit pins nimbus-docs to an exact version, because a nimbus update is code work. The update run of the team reports a newer version of a kit dependency as a change by hand (`by hand`). On a branch:

1. `docs-kit/update <package>[@<version>]...`, for example `docs-kit/update astro @cloudflare/nimbus-docs`:
   - for each package, it sets the newest version (or the given version, `X.Y.Z`) in `docs-kit/package.json`, with the prefix of the old version (`~`, `^` or none), and adds a line under `## [Unreleased]` of `docs-kit/CHANGELOG.md`. A new major moves only with its version (`astro@8.0.0`);
   - it installs the kit, then the fixture (`pnpm install --force` and `docs-kit sync` in `docs-kit-fixture/docs`), and lists the changed files. It does not commit.

   `docs-kit/update puppeteer` moves `config.puppeteer` of `docs-kit/package.json` in the same way. It is the version of the Puppeteer image that renders the social cards, and both workflows read it.

   With no package, it installs the kit and the fixture, and shows `pnpm outdated`, the newest Puppeteer and one line for each override of `docs-kit/pnpm-workspace.yaml` (for example after a change by hand of a `pnpm-workspace.yaml`). If a step fails, it names the step. To go back: `git checkout -- docs-kit docs-kit-fixture`. This also removes the changes that were in these folders before the run (for example your review edits): the command lists them.

   For the override lines, see "Lock and unlock a package" below.
2. For a nimbus-docs move, it runs `nimbus-docs migrate --dry-run`:
   - with no migration and no required review, it records the version in `docs-kit/nimbus.json` (`migrate --yes`), and adds the optional reviews to the changelog line;
   - else it stops before the fixture. Read the reviews (`docs-kit/run pnpm exec nimbus-docs migrate --dry-run`) and make them in the kit. A review that names `astro.config.ts` applies to `docs-kit/config.mjs` and `docs-kit/starter/shared/astro.config.ts`. Then `docs-kit/update --reviewed` records the version and installs the fixture.

   It also shows a summary of `nimbus-docs outdated`. `docs-kit/run pnpm exec nimbus-docs outdated` lists the registry components and the starter files that changed upstream; `docs-kit/run pnpm exec nimbus-docs diff <file>` shows one. Take the changes that the sites need.
3. Run the tests, the build and the checks of the fixture (above), then `check-sites.mjs`. For a large change, compare the fixture build before and after with `compare-dist.mjs`.
4. Commit `docs-kit/package.json`, the changelog and the two lock files, `docs-kit/pnpm-lock.yaml` and `docs-kit-fixture/docs/pnpm-lock.yaml` (a kit test checks that both have the nimbus version of the kit). Then release (below), in the same pull request.

If a review needs a site, run `migrate` in the fixture (`docs-kit/run --in docs-kit-fixture/docs pnpm exec nimbus-docs migrate --dry-run`) and copy its `nimbus.json` to `docs-kit/`.

**Lock and unlock a package.** A lock is a pnpm or npm override. It forces the version of a package that a dependency of the kit brings in, for example when Dependabot reports a package and no update of its parent has the fix. Each override has a comment that says why it is there and when to remove it.

To lock a package:

1. Find the packages that use it: `docs-kit/run pnpm why <package>`, and `docs-kit/run --in . npm ls <package>` for the assets site. First try to update the direct dependency (`docs-kit/update astro`). Add an override only when the newest version of the parent does not accept the fixed version.
2. Select the package to override. When the fix is in a new major, override the nearest parent that accepts this major, not the package itself. For example, `domutils` 4.1.0 has a fix, `css-select` 6 uses `domutils` 3 and `css-select` 7 uses `domutils` 4: override `css-select`. Read the release notes of the new major, and make sure that the package above it (here `svgo`) still works with it.
3. Add the override, with its comment, to the three `pnpm-workspace.yaml` files (`docs-kit/`, `docs-kit/starter/shared/`, `docs-kit-fixture/docs/`). The `starter/shared/` and fixture files must be the same:

   ```yaml
   overrides:
     # <parent> <version> allows only <package> <old range>. <fixed version> has the fix of <advisories>.
     # Remove when <parent> allows <package> <fixed version> or later.
     <package>: ^<fixed version>
   ```

   If the root `package-lock.json` also has the package, add it to `overrides` of the root `package.json`.
4. Update the lock files and check them (below). `docs-kit/update` must show `still needed` for the new override.
5. Add a line to `docs-kit/CHANGELOG.md`, run the tests, the build and the checks, then release a patch. An override in the kit does not apply to a site that installs the kit: each site must move to the new kit version (see "How the sites get a new kit version" below). `docs-kit sync` writes the override there, and the install after it updates the lock file.

To unlock a package:

1. Run `docs-kit/update` with no package. It shows one line for each override of `docs-kit/pnpm-workspace.yaml`:
   - `still needed` (the versions without the override, and the packages that use them): keep it;
   - `no longer needed`: remove it. The check resolves a new lock without the override, with no old lock, in `.tmp/override-check/`, and changes no kit file. Thus this line means that the newest versions of the packages that use it accept the fixed version; a lock of yours can still have an older one;
   - `warning: cannot check override …` means that the check did not run: keep the override, and read the cause at the end of the line.
2. Remove the override and its comment from the three `pnpm-workspace.yaml` files, and from the root `package.json` if it is there.
3. Update the lock files and check them (below). If a lock has a version below the old floor, update the package that uses it (the last `still needed` line names it), or keep the override. When the override was on a parent, also check the package with the advisory (for `css-select`, check `domutils`).
4. Add a line to `docs-kit/CHANGELOG.md`, run the tests, the build and the checks, then release a patch.

To update the lock files and check them:

- the kit and the fixture: `docs-kit/update`;
- the assets site: `docs-kit/run --in . npm install --package-lock-only`, then the install command of the assets site (`npm ci`, above);
- the versions in the locks: `grep -o -E '<package>@[0-9.]+' docs-kit/pnpm-lock.yaml docs-kit-fixture/docs/pnpm-lock.yaml`, and `jq -r '.packages | to_entries[] | select(.key | endswith("node_modules/<package>")) | .value.version' package-lock.json`.

**Release a kit version.**

1. In the pull request, run `docs-kit/release <X.Y.Z|major|minor|patch>`. It writes:
   - the version in `docs-kit/package.json`;
   - the heading of the release, with the date of today, in place of `## [Unreleased]` in `docs-kit/CHANGELOG.md`. It stops when there is no unreleased entry;
   - the kit pin of a new site: `docs-kit/starter/new/package.json` (`https://github.com/phalcon/assets/releases/download/kit-vX.Y.Z/phalcon-docs-kit-X.Y.Z.tgz`) and the comment of `docs-kit/starter/new/docs.yml` (`# kit-vX.Y.Z`; its commit stays a `TODO`, a new site takes it from the tag). A kit test checks both.

   The version: major when a site must change a file that it writes by hand, minor for a new feature, patch for a fix. Say so in the changelog when a file of `docs-kit/starter/shared/` changes. Commit, then merge the pull request when its CI is green.
2. After the merge, run `docs-kit/tag` on the host, in this repository. It needs git, and gh with your login. Only an organization admin can create, move or delete a `kit-v*` tag (the tag ruleset `kit-tags`). The command:
   - reads the version of `docs-kit/package.json` on `origin/master`, and stops when the tag `kit-vX.Y.Z` exists;
   - finds the commit of `master` that set the version (the merge commit of the release pull request; a later change of `docs-kit/package.json` does not count), and stops when its `docs-kit.yml` CI is not green;
   - asks before it pushes the tag (`--yes` does not ask);
   - waits for the release run of this tag push, then shows the release address and the caller line of a site: `uses: phalcon/assets/.github/workflows/docs-site.yml@<commit> # kit-vX.Y.Z`. When it cannot read the result of the run (for example an error of the GitHub API), it shows the address of the run and the caller line: look at the run.

   The tag push starts `.github/workflows/docs-kit-release.yml`. Its `release` job checks that the tag is the version of `docs-kit/package.json` and that the starter pins the release of the tag. Then it packs the kit, makes the release with the file `phalcon-docs-kit-X.Y.Z.tgz` and the notes of the version in `docs-kit/CHANGELOG.md`, and checks that the release cannot change. Its `check` job, which cannot write, compares the file at the release address with the packed file, and installs a new site from that address. If the run fails:

   - in the `release` job, before the step `Make the release` (a wrong tag, a starter that pins another release, no changelog section): there is no release. Delete the tag (`git push origin :refs/tags/kit-vX.Y.Z`, then `git tag -d kit-vX.Y.Z`), fix the cause in a pull request, then tag the merge commit of the fix by hand when its CI is green (`git push origin <commit>:refs/tags/kit-vX.Y.Z`): `docs-kit/tag` tags only the commit that set the version;
   - in the step `Make the release`, because the release can change (release immutability is off): delete the release and the tag, turn on release immutability, then tag again;
   - in the `check` job, because of the network: run the failed job again;
   - in the `check` job, because the file is not the packed file or a new site cannot install it: the release is bad. A release cannot change (release immutability): fix it with a new patch version.

**How the sites get a new kit version.** The next `update-all-projects` run of the team moves each site to the newest kit tag of its major that has a green release run. It changes `docs/package.json` (the release address), the caller `.github/workflows/docs.yml`, the lock file, and the synced files (`docs-kit sync`). The CI of each site builds and checks the change. A new major kit version is reported, not written: `--major phalcon/assets` writes it. To move a site by hand, change its two pins, then run this in the root of the site repository (there are no tools on the host):

```bash
mkdir -p docs/.tmp
docker run --rm -v "$PWD":/repo -w /repo/docs -e TMPDIR=/repo/docs/.tmp phalcon-docs \
    sh -c 'pnpm install && pnpm exec docs-kit sync && pnpm install'
```

The second install updates the lock file when `docs-kit sync` changes `pnpm-workspace.yaml`.

#### Colors, fonts, the nav and the footer

- To change a color, change `public/phalcon/css/tokens.css`. The PHP checks (`tests/tokens.php`) and the Node tests check the shared files; the other sites get them on their next CI run.
- `public/css/site.css` has the rules of this site. Use a color through the tokens: `var(--nd-…)` or `var(--ph-…)`. `npm test` fails on a typed color in `public/css/site.css` and `src/`.
- The nav (`src/components/Header.astro`) and the footer (`src/components/Footer.astro`) are the ones of phalcon.io, with the classes of `common.css`. `public/js/nav.js` is a copy of the mobile menu script of phalcon.io.

## Sponsors

Become a sponsor and get your logo on our README on Github with a link to your site. [[Become a sponsor](https://opencollective.com/phalcon#sponsor)]

<a href="https://opencollective.com/phalcon/#contributors">
<img src="https://opencollective.com/phalcon/tiers/sponsors.svg?avatarHeight=48&width=800">
</a>

## Backers

Support us with a monthly donation and help us continue our activities. [[Become a backer](https://opencollective.com/phalcon#backer)]

<a href="https://opencollective.com/phalcon/#contributors">
<img src="https://opencollective.com/phalcon/tiers/backers.svg?avatarHeight=48&width=800&height=200">
</a>
