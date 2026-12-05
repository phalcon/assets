# Changelog

All notable changes are documented here. The format is based on [Keep a Changelog][keep_a_changelog] and this project adheres to [Semantic Versioning][semantic_versioning].

## [1.1.0](https://github.com/phalcon/assets/releases/tag/kit-v1.1.0) (unreleased)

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
