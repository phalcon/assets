// The guides must let a person do the work from them alone: the order of the
// steps of a new site and of a move, the dependency update and the release.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { EXTENSION_EXPORTS } from "../scripts/extension.mjs";
import { COMPONENT_NAMES } from "../src/component-names.mjs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

/**
 * The text of a section: from its heading to the next heading of the same
 * level, or, for a part that starts with a bold label, to the next bold label
 * at the start of a line.
 */
function section(text, heading) {
  const start = text.indexOf(heading);
  assert.ok(start >= 0, `no section ${heading}`);
  const next = heading.startsWith("#") ? `\n${heading.match(/^#+/)[0]} ` : "\n**";
  const end = text.indexOf(next, start + heading.length);

  return text.slice(start, end < 0 ? undefined : end);
}

test("a new site and a move write the shared files before the first install", () => {
  // pnpm reads pnpm-workspace.yaml (the packages that it links into the site) only at install.
  const guide = read("../README.md");

  for (const heading of ["## A new site", "## Move a site to the kit"]) {
    const steps = section(guide, heading);
    const shared = steps.indexOf("starter/shared/");

    assert.ok(shared >= 0, `${heading}: the shared files`);
    assert.ok(shared < steps.indexOf("pnpm install"), `${heading}: the shared files come before the install`);
  }
});

/** The text of step `number` of "A new site", to the next step, with each line break and indent as one space. */
function newSiteStep(number) {
  const steps = section(read("../README.md"), "## A new site");
  const start = steps.indexOf(`\n${number}. `);
  assert.ok(start >= 0, `no step ${number} in A new site`);
  const end = steps.indexOf(`\n${number + 1}. `, start);

  return steps.slice(start, end < 0 ? undefined : end).replace(/\s+/g, " ");
}

/** The "Live copies" item of "The files of a site", with each line break and indent as one space. */
function liveCopies() {
  const files = section(read("../README.md"), "## The files of a site");
  const start = files.indexOf("- **Live copies:**");
  assert.ok(start >= 0, "no Live copies item");

  return files.slice(start, files.indexOf("\n- **", start)).replace(/\s+/g, " ");
}

test("a new site takes the kit files from the newest kit tag", () => {
  // The starter and the shared files of master can change after the last tag.
  const steps = section(read("../README.md"), "## A new site");

  assert.ok(steps.slice(0, steps.indexOf("\n1. ")).replace(/\s+/g, " ").includes("from the newest kit tag"), "the source of the kit files");
});

test("a new site keeps only the site in docs/, and out of the archive of a PHP package", () => {
  // talon had its own docs/index.md; Composer downloads the GitHub archive, which reads .gitattributes.
  const step = newSiteStep(1);

  assert.ok(step.includes("`docs/` has only the site"), "the own files of docs/");
  assert.ok(step.includes("/docs export-ignore"), "the Composer archive");
});

test("a new site adds the facts of the site to docs/README.md and AGENT.md", () => {
  // The starter files have no TODO, so the step that replaces each TODO does not reach them.
  const step = newSiteStep(3);

  assert.ok(step.includes("`README.md` and `AGENT.md` of `docs/`"), "the two files");
  assert.ok(step.includes("add the facts of the site at their end"), "the facts of the site");
});

test("a new site lists a port of its own for each site of sites.json", () => {
  // Two sites on one port cannot run their dev servers together.
  const listed = [...newSiteStep(3).matchAll(/(\d{4}) \(([^)]+)\)/g)].map(([, port, name]) => ({ port, name }));
  const ports = listed.map(({ port }) => port);

  assert.equal(new Set(ports).size, ports.length, `a port is in the list two times: ${ports.join(", ")}`);
  for (const { name } of JSON.parse(read("../sites.json"))) {
    assert.ok(listed.some((entry) => entry.name === name), `no port for ${name}`);
  }
});

test("a new site pins the caller to the commit of a fetched tag", () => {
  // The starter has the release address and the tag comment; only the commit is a TODO. A clone can miss a new tag.
  const step = newSiteStep(4);

  assert.ok(step.includes("`TODO` of `docs.yml`"), "the TODO of the caller");
  assert.ok(step.includes("git fetch --tags"), "the tags first");
});

test("a new site commits the first live copies", () => {
  // The docs workflow downloads the copies again and commits nothing: the first copies come from the site.
  // The fan art and the sponsors are not from step 5: the starter has them, empty on purpose.
  const live = liveCopies();

  assert.ok(newSiteStep(5).includes("commit them"), "step 5 commits the first copies");
  assert.ok(live.includes("The site commits the first copies"), "the files of a site");
  assert.ok(live.includes("the fan art and the sponsors come from `starter/new/`"), "the first fan art and sponsors");
});

test("a new site runs the checks of the docs workflow before its PR", () => {
  // The site job builds, tests, makes the cards and checks them; the type check, the lint and the icons catch the rest.
  const step = newSiteStep(5);

  for (const command of [
    "the cards in the Puppeteer image of the kit",
    "pnpm exec docs-kit check-og",
    "pnpm typecheck",
    "pnpm lint:docs",
    "pnpm exec docs-kit nimbus check",
    "pnpm exec docs-kit check-icons",
  ]) {
    assert.ok(step.includes(command), `step 5 has no ${command}`);
  }
});

test("a new site runs the kit check of the site after the merge of the site", () => {
  // The check clones the default branch of the site: before the merge, it checks the old site.
  const step = newSiteStep(6);

  assert.ok(step.includes("After the merge of the site"), "step 6 waits for the merge");
  assert.ok(step.includes("docs-kit/run node scripts/check-sites.mjs <site>"), "step 6 has no site check");
});

test("a move builds the baseline and reads the values before it removes the old files from git", () => {
  // The compare of the move needs the build of before, and the delete removes the files that have the values.
  const steps = section(read("../README.md"), "## Move a site to the kit");
  const remove = steps.indexOf("git rm -r");

  assert.ok(remove >= 0, "the old files are removed from git: a copy tracks its generated files");
  assert.ok(steps.indexOf("baseline") >= 0 && steps.indexOf("baseline") < remove, "the baseline build comes first");
  assert.ok(steps.indexOf("src/lib/site.mjs") >= 0 && steps.indexOf("src/lib/site.mjs") < remove, "the values come before the delete");
});

test("the move steps give each command in a form that runs", () => {
  // A person with only the README runs these: the cards, their check, the site check, the delete and the command of a site fact.
  const steps = section(read("../README.md"), "## Move a site to the kit");

  for (const command of [
    "git rm -r --ignore-unmatch",
    "node node_modules/@phalcon/docs-kit/bin/docs-kit.mjs cards",
    "pnpm exec docs-kit check-og",
    "docs-kit/run node scripts/check-sites.mjs",
    "phalcon-docs pnpm exec docs-kit new-version",
  ]) {
    assert.ok(steps.includes(command), `the move steps have no ${command}`);
  }
});

test("a move makes the cards of both builds before the compare", () => {
  // The compare covers og.png and og/*.png only when both builds have their cards.
  const steps = section(read("../README.md"), "## Move a site to the kit");
  const second = steps.indexOf("\n2. ");
  const cards = steps.indexOf("docs-kit.mjs cards");
  const compare = steps.indexOf("compare-dist.mjs");

  assert.ok(second >= 0 && steps.slice(0, second).includes("cards"), "the baseline has its cards");
  assert.ok(cards >= 0 && cards < compare, "the cards of the move come before the compare");
});

test("a move tells how to compare each changed file in full", () => {
  // The report shows the first 5 changed parts of a file: a site with many pages needs all of them.
  const steps = section(read("../README.md"), "## Move a site to the kit");

  assert.ok(steps.includes("compare-dist.mjs --all <baseline> dist"), "the move names compare-dist.mjs --all");
});

test("a move writes src/lib/site.mjs from the starter file", () => {
  // The old site.mjs has doc comments on the files that the move deletes.
  const steps = section(read("../README.md"), "## Move a site to the kit");

  assert.ok(steps.includes("starter/new/src/lib/site.mjs"), "the move names the starter site.mjs");
});

test("a move sets the version values of the starter site.mjs, which have no TODO", () => {
  // The starter has STABLE_VERSIONS = ["1.0"]: a site that keeps it sends / and /latest to a missing version.
  const step = section(read("../README.md"), "## Move a site to the kit");
  const values = step.slice(step.indexOf("\n2. "), step.indexOf("\n3. "));

  for (const name of ["STABLE_VERSIONS", "PRERELEASES", "DEPRECATED", "GOOGLE_ANALYTICS_ID", "CHANGELOG"]) {
    assert.ok(values.includes(name), `step 2 does not name ${name}`);
  }
});

test("the starter AGENT.md does not say that the lint checks the anchors", () => {
  // nimbus lint drops the #part of a link: a changed heading breaks its anchor links with a clean lint.
  const agent = read("../starter/new/AGENT.md");

  assert.ok(agent.includes("does not check anchors"), "the starter AGENT.md tells that the lint does not check anchors");
  assert.ok(agent.includes("#<old-id>"), "the starter AGENT.md tells to search for the old anchor");
});

test("the starter AGENT.md sends framework links to docs.phalcon.io from the other sites only", () => {
  // On docs.phalcon.io itself, a link stays in its version.
  const agent = read("../starter/new/AGENT.md");

  assert.ok(agent.includes("From the other sites,"), "the framework link rule names the other sites");
});

test("the starter AGENT.md names each MDX component of the kit", () => {
  // A page can use only the components that docs-kit register writes into src/components.ts.
  const agent = read("../starter/new/AGENT.md");

  for (const name of COMPONENT_NAMES) {
    assert.ok(agent.includes(`\`${name}\``), `the starter AGENT.md has no ${name}`);
  }
});

test("the starter AGENT.md has the rules for writing pages", () => {
  // The old AGENT.md of crest and migrations had them; a site on the kit starts from the starter file.
  const agent = read("../starter/new/AGENT.md");

  for (const rule of ["`title`", "`description`", "no H1", "&lt;", "github-slugger", "no sidebar", "/<version>/<page>", "https://docs.phalcon.io/latest/"]) {
    assert.ok(agent.includes(rule), `the starter AGENT.md has no ${rule}`);
  }
});

test("the dependency update uses docs-kit/update and commits the lock files of the kit and of the fixture", () => {
  // The fixture lock records the dependencies of the kit; with an old lock, the fixture builds on the old nimbus.
  const update = section(read("../../README.md"), "**Update the kit dependencies and nimbus-docs.**");

  assert.ok(update.includes("docs-kit/update"), "the update command");
  assert.ok(update.includes("docs-kit/update --reviewed"), "the update after the nimbus reviews");
  assert.ok(update.includes("docs-kit/update puppeteer"), "the Puppeteer update");
  assert.ok(update.includes("docs-kit-fixture/docs/pnpm-lock.yaml"), "the fixture lock");
  assert.ok(update.includes("docs-kit/pnpm-lock.yaml"), "the kit lock");
});

test("the README tells what to do with an override line", () => {
  const lock = section(read("../../README.md"), "**Lock and unlock a package.**");

  assert.ok(lock.includes("still needed"), "the line of an override that is still needed");
  assert.ok(lock.includes("no longer needed"), "the line of an override that is no longer needed");
  assert.ok(
    lock.includes("`warning: cannot check override …` means that the check did not run: keep the override"),
    "the warning line of an override",
  );
  assert.ok(lock.includes("the root `package.json`"), "the override of the assets site");
});

test("the README tells to check the locks after the removal of an override", () => {
  // The check resolves with no lock; after the removal, a locked old parent can bring back the old version.
  const lock = section(read("../../README.md"), "**Lock and unlock a package.**");

  assert.ok(lock.includes("docs-kit/run --in . npm install"), "the root lock after the removal");
  assert.ok(lock.includes("below the old floor"), "the check of the locks after the removal");
  assert.ok(lock.includes("or keep the override"), "what to do when a lock has an old version");
});

test("the release uses docs-kit/release and docs-kit/tag, and names the pins of the starter", () => {
  const release = section(read("../../README.md"), "**Release a kit version.**");

  assert.ok(release.includes("docs-kit/release"), "the release command");
  assert.ok(release.includes("docs-kit/tag"), "the tag command");
  assert.ok(release.includes("starter/new/package.json"), "the pin of the starter package");
  assert.ok(release.includes("starter/new/docs.yml"), "the pin of the starter caller");
});

test("the README names the render test of the social cards", () => {
  const kit = section(read("../../README.md"), "#### The docs kit");

  assert.ok(section(kit, "**Local commands.**").includes("docs-kit/tests/cards.render.mjs"), "the local command");
  assert.ok(section(kit, "**CI.**").includes("render test"), "the kit job");
  assert.ok(section(kit, "**CI.**").includes("check-og"), "the cards of the sites job");
});

test("the README names each optional name of a site and each export of the extension file", () => {
  const guide = read("../README.md");
  const values = section(guide, "## The values: `src/lib/site.mjs`");
  const extension = section(guide, "## The extension of a site");

  for (const name of ["SITE_NAV_TITLE", "PRODUCT_NAME"]) {
    assert.ok(values.includes(`| \`${name}\` | Optional.`), name);
  }
  assert.ok(section(guide, "## The files of a site").includes("lib/extend.mjs"), "the file tree");
  for (const name of EXTENSION_EXPORTS) {
    assert.ok(extension.includes(`| \`${name}\` |`), name);
  }
});
