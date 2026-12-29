import assert from "node:assert/strict";
import { test } from "node:test";

import { changelogPage, changelogPages, fetchSource, folderOf, formatProblems, rawUrl, releases, remoteSources, sourcePages } from "./changelog.mjs";

const SITE = {
  name: "Phalcon Migrations",
  repository: "https://github.com/phalcon/migrations",
  branch: "master",
  files: ["CHANGELOG.md"],
};

/** The format of phalcon, cphalcon and crest. */
const FORMAT = [
  "# Changelog",
  "",
  "All notable changes are documented here. The format is based on [Keep a Changelog][keep_a_changelog].",
  "",
  "## [Unreleased]",
  "",
  "### Added",
  "",
  "- Added a dry run. [#9](https://github.com/phalcon/migrations/issues/9)",
  "",
  "## [6.0.0 RC 4](https://github.com/phalcon/phalcon/releases/tag/v6.0.0RC4) (2026-11-01)",
  "",
  "### Tools",
  "",
  "- Zephir 1.11.0",
  "",
  "### Changed",
  "",
  "### Upgrade Notes",
  "",
  "- Read the notes.",
  "",
  "## [6.0.0 alpha 1](https://github.com/phalcon/phalcon/releases/tag/v6.0.0alpha1) (2026-06-19)",
  "",
  "",
  "[keep_a_changelog]: https://keepachangelog.com/en/1.1.0/",
  "[Unreleased]: https://github.com/phalcon/crest/commits/master",
  "",
].join("\n");

/** The old format: migrations before #417, the old files of cphalcon. */
const OLD = [
  "# [Unreleased]",
  "",
  "## Added",
  "",
  "- Added a dry run ([#9](https://github.com/phalcon/migrations/issues/9))",
  "",
  "# [4.0.0](https://github.com/phalcon/cphalcon/releases/tag/v4.0.0) (2019-12-21)",
  "## Fixed",
  "- Fixed the log",
  "",
  "# 0.2.6",
  " - Added Phalcon_Cache with adapter File",
  "",
].join("\n");

/** The release names of the second-level headings of a page, in order. */
const headings = (page) => [...page.matchAll(/^## (?:\[([^\]]+)\]|([^\s(]+))/gm)].map((match) => match[1] ?? match[2]);

test("releases reads the format of phalcon, cphalcon and crest: the releases, their groups, and the link definitions", () => {
  const list = releases(FORMAT, "CHANGELOG.md");

  assert.deepEqual(list.map((release) => release.name), ["Unreleased", "6.0.0 RC 4", "6.0.0 alpha 1"]);
  assert.deepEqual(list.map((release) => release.file), ["CHANGELOG.md", "CHANGELOG.md", "CHANGELOG.md"]);
  assert.deepEqual(list[0].lines, [
    "## [Unreleased]",
    "",
    "### Added",
    "",
    "- Added a dry run. [#9](https://github.com/phalcon/migrations/issues/9)",
  ]);
  // A group with no entries ("### Changed") is not shown.
  assert.deepEqual(list[1].lines, [
    "## [6.0.0 RC 4](https://github.com/phalcon/phalcon/releases/tag/v6.0.0RC4) (2026-11-01)",
    "",
    "### Tools",
    "",
    "- Zephir 1.11.0",
    "",
    "### Upgrade Notes",
    "",
    "- Read the notes.",
  ]);
  assert.deepEqual(list[2].lines, ["## [6.0.0 alpha 1](https://github.com/phalcon/phalcon/releases/tag/v6.0.0alpha1) (2026-06-19)"]);
  assert.deepEqual(list[0].definitions, [
    "[keep_a_changelog]: https://keepachangelog.com/en/1.1.0/",
    "[Unreleased]: https://github.com/phalcon/crest/commits/master",
  ]);
});

test("releases reads the old format: a release of level 1, its groups of level 2, and a release with no brackets", () => {
  const list = releases(OLD, "resources/changelogs/CHANGELOG-4.0.md");

  assert.deepEqual(list.map((release) => release.name), ["Unreleased", "4.0.0", "0.2.6"]);
  // No link and no definition: the heading has no brackets.
  assert.deepEqual(list[0].lines, [
    "## Unreleased",
    "",
    "### Added",
    "",
    "- Added a dry run ([#9](https://github.com/phalcon/migrations/issues/9))",
  ]);
  assert.deepEqual(list[1].lines, ["## [4.0.0](https://github.com/phalcon/cphalcon/releases/tag/v4.0.0) (2019-12-21)", "### Fixed", "- Fixed the log"]);
  assert.deepEqual(list[2].lines, ["## 0.2.6", " - Added Phalcon_Cache with adapter File"]);
  assert.deepEqual(list[0].definitions, []);
});

test("releases gives level 3 to the groups of each release, also for a release of level 1 in a file of level 2 (cphalcon 5.0.1)", () => {
  const text = ["## [5.0.2](https://example.com/2) (2022-10-01)", "", "### Fixed", "", "- Fixed a", "", "# [5.0.1](https://example.com/1) (2022-09-23)", "", "### Added", "", "#### Details", "", "- Added b", ""].join("\n");
  const list = releases(text, "CHANGELOG-5.0.md");

  assert.deepEqual(list.map((release) => release.name), ["5.0.2", "5.0.1"]);
  assert.deepEqual(list[1].lines, ["## [5.0.1](https://example.com/1) (2022-09-23)", "", "### Added", "", "#### Details", "", "- Added b"]);
});

test("releases does not read a heading in a code block", () => {
  const text = ["## [1.0.0](https://example.com) (2026-01-01)", "", "```bash", "# 1.2.3 is a comment", "## Not a group", "```", ""].join("\n");
  const list = releases(text, "CHANGELOG.md");

  assert.deepEqual(list.map((release) => release.name), ["1.0.0"]);
  assert.deepEqual(list[0].lines.slice(2), ["```bash", "# 1.2.3 is a comment", "## Not a group", "```"]);
});

test("folderOf gives Unreleased to the newest folder, and a release to the newest folder that is not newer than it", () => {
  // A release older than every folder (1.x, 2.1, 0.2) goes to the oldest folder: the 2.2 page also covers 1.x.
  const folders = ["2.2", "6.0", "5.0", "4.0", "3.0"];
  const cases = {
    Unreleased: "6.0",
    "6.0.0": "6.0",
    "6.0.0 RC 4": "6.0",
    "6.0.0 alpha 1": "6.0",
    "5.0.0rc4": "5.0",
    "5.0.0": "5.0",
    "5.1.2": "5.0",
    "4.0.1": "4.0",
    "3.0.1": "3.0",
    "2.2.4": "2.2",
    "2.1.6": "2.2",
    "1.0.0": "2.2",
    "0.2.6": "2.2",
  };

  for (const [name, folder] of Object.entries(cases)) {
    assert.equal(folderOf(name, folders), folder, name);
  }

  assert.equal(folderOf("5.10.0", ["5.9", "5.10"]), "5.10");
});

test("a folder with only a major number gets all the releases of the major", () => {
  assert.equal(folderOf("5.25.1", ["6", "5", "4.2"]), "5");
  assert.equal(folderOf("6.0.0 RC 4", ["6", "5", "4.2"]), "6");
});

test("changelogPage has the frontmatter, the link to the changelog file, the releases, and the link definitions at the end", () => {
  const page = changelogPage("6.0", releases(FORMAT, "CHANGELOG.md").slice(0, 2), SITE);

  assert.ok(page.startsWith("---\n# Generated by docs-kit changelog from the changelog of the repository. Do not edit.\n"), "header");
  assert.match(page, /\ntitle: "Changelog"\ndescription: "The changes of each release of Phalcon Migrations 6\.0\."\n---\n/);
  assert.ok(
    page.includes("The source is [`CHANGELOG.md`](https://github.com/phalcon/migrations/blob/master/CHANGELOG.md) of the repository."),
    "link",
  );
  assert.deepEqual(headings(page), ["Unreleased", "6.0.0 RC 4"]);
  assert.ok(page.includes("\n## [Unreleased]\n\n### Added\n\n- Added a dry run."), "Unreleased");
  assert.ok(
    page.endsWith(
      "- Read the notes.\n\n[keep_a_changelog]: https://keepachangelog.com/en/1.1.0/\n[Unreleased]: https://github.com/phalcon/crest/commits/master\n",
    ),
    "definitions",
  );
  assert.doesNotMatch(page.slice(page.indexOf("\n---\n") + 5), /^# /m, "a first-level heading in the body");
});

test("changelogPage names each file of its releases, and has the link definitions of each file once", () => {
  const list = [...releases(FORMAT, "CHANGELOG-5.0.md").slice(1, 2), ...releases(OLD, "resources/changelogs/CHANGELOG-4.0.md").slice(1)];
  const page = changelogPage("4.0", [...list, ...releases(FORMAT, "CHANGELOG-5.0.md").slice(2)], SITE);

  assert.ok(
    page.includes(
      "The sources are [`CHANGELOG-5.0.md`](https://github.com/phalcon/migrations/blob/master/CHANGELOG-5.0.md) and [`resources/changelogs/CHANGELOG-4.0.md`](https://github.com/phalcon/migrations/blob/master/resources/changelogs/CHANGELOG-4.0.md) of the repository.",
    ),
    "sources",
  );
  assert.equal(page.split("[keep_a_changelog]: ").length, 2, "one definition");
});

test("changelogPage says so when a version has no release yet, and links to the newest file", () => {
  const page = changelogPage("6.1", [], { ...SITE, files: ["CHANGELOG-5.0.md", "resources/changelogs/CHANGELOG-4.0.md"] });

  assert.ok(page.includes("The source is [`CHANGELOG-5.0.md`](https://github.com/phalcon/migrations/blob/master/CHANGELOG-5.0.md)"), "source");
  assert.match(page, /\nThis version has no release yet\.\n$/);
});

/** The values of the format tests: the repository and the branch of the site. */
const FORMAT_SITE = { repository: "https://github.com/phalcon/crest", branch: "master" };
const FORMAT_FILE = "CHANGELOG.md";

/** The title and the sentence: lines 1 to 4. */
const TITLE = ["# Changelog", "", "All notable changes are documented here. The format is based on [Keep a Changelog][keep_a_changelog].", ""];

/** A changelog text: the title, then the lines from line 5. */
const changelog = (...lines) => [...TITLE, ...lines, ""].join("\n");

/** The problem of a second-level heading that is not a release, for crest. */
const notARelease = (number, line) =>
  `CHANGELOG.md:${number}: a second-level heading that is not "## [Unreleased]" or "## [X.Y.Z](https://github.com/phalcon/crest/releases/tag/vX.Y.Z) (YYYY-MM-DD)": ${line}`;

const IN_FORMAT = changelog(
  "## [Unreleased]",
  "",
  "### Added",
  "",
  "- Added a page. [#3](https://github.com/phalcon/crest/issues/3)",
  "",
  "```markdown",
  "# Example",
  "## Version 9",
  "```",
  "",
  "## [1.0.0](https://github.com/phalcon/crest/releases/tag/v1.0.0) (2026-12-03)",
  "",
  "### Added",
  "",
  "- The first release. [#1](https://github.com/phalcon/crest/issues/1)",
  "",
  "[keep_a_changelog]: https://keepachangelog.com/en/1.1.0/",
  "[Unreleased]: https://github.com/phalcon/crest/commits/master",
);

test("formatProblems: a changelog in the format has no problem, also with headings in a code block", () => {
  assert.deepEqual(formatProblems(IN_FORMAT, FORMAT_FILE, FORMAT_SITE), []);
});

test("formatProblems: a line that ends with a carriage return is one problem, at the first such line, because the pages cannot read it", () => {
  const problem = (number) => `CHANGELOG.md:${number}: the line ends with a carriage return (CRLF): the changelog pages read only LF line ends`;
  const lines = IN_FORMAT.split("\n");
  // Line 16: the heading of 1.0.0.
  lines[15] = `${lines[15]}\r`;
  const mixed = lines.join("\n");

  assert.deepEqual(formatProblems(IN_FORMAT.replaceAll("\n", "\r\n"), FORMAT_FILE, FORMAT_SITE), [problem(1)]);
  assert.deepEqual(formatProblems(mixed, FORMAT_FILE, FORMAT_SITE), [problem(16)]);
  // The reason: the reader of the pages does not read the heading, and puts 1.0.0 into [Unreleased].
  assert.deepEqual(releases(mixed, FORMAT_FILE).map((release) => release.name), ["Unreleased"]);
});

test("formatProblems: a file that does not start with the title and the sentence is one problem, also an empty file", () => {
  const problem = 'CHANGELOG.md: the file does not start with "# Changelog", a blank line and "All notable changes are documented here."';

  assert.deepEqual(formatProblems("# Change log\n\nAll notable changes are documented here.\n", FORMAT_FILE, FORMAT_SITE), [problem]);
  assert.deepEqual(formatProblems("", FORMAT_FILE, FORMAT_SITE), [problem]);
});

test("formatProblems: each first-level heading after the title is a problem", () => {
  const text = changelog("## [1.0.0](https://github.com/phalcon/crest/releases/tag/v1.0.0) (2026-12-03)", "", "# Notes");

  assert.deepEqual(formatProblems(text, FORMAT_FILE, FORMAT_SITE), ["CHANGELOG.md:7: a first-level heading after the title: # Notes"]);
});

test("formatProblems: each second-level heading that is not a release is a problem", () => {
  const headings = [
    "## Version 1.1.0",
    "## [1.0.0](https://github.com/phalcon/crest/releases/tag/v1.0.1) (2026-12-03)",
    "## [0.9.0](https://githubXcom/phalcon/crest/releases/tag/v0.9.0) (2026-06-01)",
    "## [0.8.0](https://github.com/phalcon/crest/releases/tag/v0.8.0)",
  ];
  const text = changelog(headings[0], "", headings[1], "", headings[2], "", headings[3]);

  assert.deepEqual(formatProblems(text, FORMAT_FILE, FORMAT_SITE), [
    notARelease(5, headings[0]),
    notARelease(7, headings[1]),
    notARelease(9, headings[2]),
    notARelease(11, headings[3]),
  ]);
});

test("formatProblems: an entry that ends with a reference in parentheses is a problem", () => {
  const entry = "- Fixed the log ([#3](https://github.com/phalcon/crest/issues/3))";
  const text = changelog("## [1.0.0](https://github.com/phalcon/crest/releases/tag/v1.0.0) (2026-12-03)", "", "### Fixed", "", entry);

  assert.deepEqual(formatProblems(text, FORMAT_FILE, FORMAT_SITE), [`CHANGELOG.md:9: an entry ends with a reference in parentheses: ${entry}`]);
});

test("formatProblems: the Unreleased link is there only with its heading, for the branch of the site", () => {
  const linkOnly = changelog(
    "## [1.0.0](https://github.com/phalcon/crest/releases/tag/v1.0.0) (2026-12-03)",
    "",
    "[Unreleased]: https://github.com/phalcon/crest/commits/master",
  );

  assert.deepEqual(formatProblems(linkOnly, FORMAT_FILE, FORMAT_SITE), [
    'CHANGELOG.md: the link "[Unreleased]: https://github.com/phalcon/crest/commits/master" is there without the heading "## [Unreleased]"',
  ]);
  assert.deepEqual(formatProblems(IN_FORMAT, FORMAT_FILE, { ...FORMAT_SITE, branch: "3.0.x" }), [
    'CHANGELOG.md: the heading "## [Unreleased]" has no link "[Unreleased]: https://github.com/phalcon/crest/commits/3.0.x"',
  ]);
});

/** The changelog files of two other repositories, one for each major. */
const REMOTE = [
  { major: "5", repository: "https://github.com/phalcon/cphalcon", branch: "master", file: "CHANGELOG-5.0.md" },
  { major: "6", repository: "https://github.com/phalcon/phalcon", branch: "v6.0.x", file: "CHANGELOG.md" },
];

/** A changelog file with one entry for each release. */
const fileOf = (names) => names.map((name) => `## [${name}](https://example.com/${name}) (2026-01-01)\n\n### Fixed\n\n- Fixed ${name}\n`).join("\n");

const FIVE = ["5.25.0", "5.24.2", "5.10.0", "5.0.0", "5.0.0alpha1"];
const SIX = ["6.1.0", "6.0.0 RC 4"];
const REMOTE_TEXTS = [{ ...REMOTE[0], text: fileOf(FIVE) }, { ...REMOTE[1], text: fileOf(SIX) }];

/** A fetch that gives each address its text, or the HTTP status of the address. */
const fetchOf = (answers) => async (url) => {
  const answer = answers[url];

  return typeof answer === "number" ? { ok: false, status: answer, text: async () => "" } : { ok: true, status: 200, text: async () => answer };
};

test("sourcePages writes a page for each version of a major with a source, and none for the others", () => {
  const pages = sourcePages(REMOTE_TEXTS, ["6", "5", "4.2", "3.4"], "Phalcon");

  assert.deepEqual([...pages.keys()], ["6", "5"]);
  assert.deepEqual(headings(pages.get("6")), SIX);
  assert.deepEqual(headings(pages.get("5")), FIVE);
  assert.ok(pages.get("6").includes("(https://github.com/phalcon/phalcon/blob/v6.0.x/CHANGELOG.md)"));
  assert.ok(pages.get("5").includes('description: "The changes of each release of Phalcon 5."'));
});

test("sourcePages puts each release on the newest version of its major that is not newer than it", () => {
  const pages = sourcePages(REMOTE_TEXTS, ["6.0", "5.24", "5.9", "5.4"], "Phalcon");

  assert.deepEqual(headings(pages.get("5.24")), ["5.25.0", "5.24.2"]);
  assert.deepEqual(headings(pages.get("5.9")), ["5.10.0"]);
  assert.deepEqual(headings(pages.get("5.4")), ["5.0.0", "5.0.0alpha1"]);
});

test("sourcePages leaves out a release that is not out: Unreleased, or a heading with no date", () => {
  const text = [
    "## [Unreleased](https://github.com/phalcon/phalcon/releases/tag/vx.x.x) (2026-xx-xx)\n\n### Fixed\n\n- Fixed a\n",
    "## [6.0.1](https://github.com/phalcon/phalcon/releases/tag/v6.0.1) (2026-xx-xx)\n\n### Fixed\n\n- Fixed b\n",
    fileOf(["6.0.0"]),
  ].join("\n");
  const page = sourcePages([{ ...REMOTE[1], text }], ["6"], "Phalcon").get("6");

  assert.deepEqual(headings(page), ["6.0.0"]);
  assert.doesNotMatch(page, /vx\.x\.x|xx-xx/);
});

test("rawUrl gives the raw address of a source", () => {
  assert.equal(rawUrl(REMOTE[0]), "https://raw.githubusercontent.com/phalcon/cphalcon/master/CHANGELOG-5.0.md");
  assert.equal(rawUrl(REMOTE[1]), "https://raw.githubusercontent.com/phalcon/phalcon/v6.0.x/CHANGELOG.md");
});

test("fetchSource gives the text of a source, with a time limit, and rejects on HTTP 404", async () => {
  const url = rawUrl(REMOTE[0]);
  let options;
  const fetchImpl = (address, init) => {
    options = init;

    return fetchOf({ [url]: "text" })(address);
  };

  assert.equal(await fetchSource(REMOTE[0], fetchImpl), "text");
  assert.ok(options.signal instanceof AbortSignal);
  await assert.rejects(fetchSource(REMOTE[0], fetchOf({ [url]: 404 })), { message: `Cannot get ${url}: HTTP 404` });
});

test("fetchSource gives a file with Windows line ends the line ends that the pages read", async () => {
  // The file is in another repository: this site cannot correct it.
  const [{ text }] = REMOTE_TEXTS;

  assert.equal(await fetchSource(REMOTE[0], fetchOf({ [rawUrl(REMOTE[0])]: text.replaceAll("\n", "\r\n") })), text);
});

test("remoteSources rejects when one file fails, or has no release that is out", async () => {
  const [five, six] = REMOTE.map(rawUrl);
  const [{ text }] = REMOTE_TEXTS;

  assert.deepEqual(await remoteSources(REMOTE, fetchOf({ [five]: text, [six]: REMOTE_TEXTS[1].text })), REMOTE_TEXTS);
  await assert.rejects(remoteSources(REMOTE, fetchOf({ [five]: text, [six]: 500 })), { message: `Cannot get ${six}: HTTP 500` });
  await assert.rejects(remoteSources(REMOTE, fetchOf({ [five]: text, [six]: "<html>Error</html>" })), { message: `No release in ${six}` });
});
