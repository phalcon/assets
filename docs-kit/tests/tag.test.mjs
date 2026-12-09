// docs-kit/tag: the tag of a kit release on the last commit of master that
// changed docs-kit/package.json, only after a green kit CI. The tests use a
// real git repository with a local bare origin, and a stub gh on PATH.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { workFolder } from "./support.mjs";

const TAG = fileURLToPath(new URL("../tag", import.meta.url));
const GREEN = [{ status: "completed", conclusion: "success", url: "https://example.test/run/0" }];
const IDENTITY = {
  GIT_AUTHOR_NAME: "Test",
  GIT_AUTHOR_EMAIL: "test@example.test",
  GIT_COMMITTER_NAME: "Test",
  GIT_COMMITTER_EMAIL: "test@example.test",
};

/**
 * The stub of gh: it logs its arguments, prints the CI runs of docs-kit.yml (one TSV line for each run: status,
 * conclusion, url) and the id of the release run, and exits with the code of "run watch".
 */
const GH_STUB = `#!/bin/sh
printf '%s\\n' "$*" >>"$GH_DIR/log"
case "$*" in
    *"run list"*"docs-kit.yml"*) cat "$GH_DIR/ci" ;;
    *"run list"*"docs-kit-release.yml"*) cat "$GH_DIR/release-id" ;;
    *"run watch"*) exit "$(cat "$GH_DIR/watch")" ;;
esac
`;

/** Run git in a folder. Returns the trimmed output; throws on a failure. */
function git(cwd, ...args) {
  const result = spawnSync("git", args, { cwd, encoding: "utf8", env: { ...process.env, ...IDENTITY } });
  assert.equal(result.status, 0, `git ${args.join(" ")}: ${result.stderr}`);

  return result.stdout.trim();
}

/** The commit of a tag in the bare origin, or null. */
function remoteTag(repo, tag) {
  const result = spawnSync("git", ["rev-parse", "--verify", "-q", `refs/tags/${tag}`], { cwd: repo.origin, encoding: "utf8" });

  return result.status === 0 ? result.stdout.trim() : null;
}

/** Run docs-kit/tag in the clone, with the stub gh first on PATH and no wait between the checks. */
function runTag(repo, args, input = "") {
  return spawnSync("sh", [TAG, ...args], {
    cwd: repo.clone,
    encoding: "utf8",
    input,
    env: { ...process.env, ...IDENTITY, PATH: `${repo.bin}:${process.env.PATH}`, GH_DIR: repo.gh, TAG_INTERVAL: "0" },
  });
}

/**
 * A repository with a bare origin. Commit A sets docs-kit/package.json to 2.1.0; commit B, after it, changes only
 * README.md. Both are on origin/master. With `merge`, commit A is on a branch, and a merge commit (the commit A of
 * master) brings it into master.
 *
 * @param {string} name The work folder.
 * @param {{ ci: object[], tagged?: boolean, watch?: number, merge?: boolean }} options The docs-kit.yml runs of
 *   commit A, a kit-v2.1.0 tag on origin before the run, the exit code of the release run watch, and a merge.
 */
function tagRepo(name, { ci, tagged = false, watch = 0, merge = false }) {
  const folder = workFolder(name);
  const repo = { origin: join(folder, "origin.git"), clone: join(folder, "clone"), bin: join(folder, "bin"), gh: join(folder, "gh") };
  git(folder, "init", "-q", "--bare", "-b", "master", repo.origin);
  git(folder, "init", "-q", "-b", "master", repo.clone);
  git(repo.clone, "remote", "add", "origin", repo.origin);

  mkdirSync(join(repo.clone, "docs-kit"), { recursive: true });
  const version = (value) => writeFileSync(join(repo.clone, "docs-kit/package.json"), `{\n  "name": "@phalcon/docs-kit",\n  "version": "${value}"\n}\n`);
  version("2.0.0");
  writeFileSync(join(repo.clone, "README.md"), "one\n");
  git(repo.clone, "add", "-A");
  git(repo.clone, "commit", "-q", "-m", "start");
  if (merge) {
    git(repo.clone, "switch", "-q", "-c", "release");
  }
  version("2.1.0");
  git(repo.clone, "commit", "-q", "-am", "[#9] - Release 2.1.0 (#10)");
  if (merge) {
    git(repo.clone, "switch", "-q", "master");
    git(repo.clone, "merge", "-q", "--no-ff", "-m", "Merge pull request #10", "release");
  }
  repo.commitA = git(repo.clone, "rev-parse", "HEAD");
  writeFileSync(join(repo.clone, "README.md"), "two\n");
  git(repo.clone, "commit", "-q", "-am", "a later change");
  git(repo.clone, "push", "-q", "origin", "master");
  if (tagged) {
    git(repo.clone, "push", "-q", "origin", `${repo.commitA}:refs/tags/kit-v2.1.0`);
  }

  mkdirSync(repo.bin, { recursive: true });
  mkdirSync(repo.gh, { recursive: true });
  writeFileSync(join(repo.bin, "gh"), GH_STUB);
  chmodSync(join(repo.bin, "gh"), 0o755);
  writeFileSync(join(repo.gh, "ci"), ci.map((run) => `${run.status}\t${run.conclusion}\t${run.url ?? ""}\n`).join(""));
  writeFileSync(join(repo.gh, "release-id"), "42\n");
  writeFileSync(join(repo.gh, "watch"), `${watch}\n`);

  return repo;
}

test("a green CI: the tag goes to the last commit that changed docs-kit/package.json", () => {
  const repo = tagRepo("tag-green", { ci: GREEN });
  const result = runTag(repo, ["--yes"]);

  assert.equal(result.status, 0, result.stderr);
  assert.equal(remoteTag(repo, "kit-v2.1.0"), repo.commitA);
  assert.match(result.stdout, new RegExp(`docs-site\\.yml@${repo.commitA} # kit-v2\\.1\\.0`));
  assert.match(result.stdout, /https:\/\/github\.com\/phalcon\/assets\/releases\/tag\/kit-v2\.1\.0/);
});

test("a merged pull request: the tag and the CI check use the merge commit", () => {
  const repo = tagRepo("tag-merge", { ci: GREEN, merge: true });
  const result = runTag(repo, ["--yes"]);

  assert.equal(result.status, 0, result.stderr);
  assert.equal(remoteTag(repo, "kit-v2.1.0"), repo.commitA);
  assert.match(readFileSync(join(repo.gh, "log"), "utf8"), new RegExp(`docs-kit\\.yml --commit ${repo.commitA} `));
});

test("a yes answer tags", () => {
  const repo = tagRepo("tag-answer", { ci: GREEN });
  const result = runTag(repo, [], "y\n");

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Tag [0-9a-f]{7} "\[#9\] - Release 2\.1\.0 \(#10\)" as kit-v2\.1\.0\? \[y\/N\]/);
  assert.equal(remoteTag(repo, "kit-v2.1.0"), repo.commitA);
});

test("a tag that exists stops", () => {
  const repo = tagRepo("tag-exists", { ci: GREEN, tagged: true });
  const result = runTag(repo, ["--yes"]);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /kit-v2\.1\.0 has a tag already/);
});

for (const [name, ci, message] of [
  ["none", [], /no docs-kit\.yml run/],
  ["running", [{ status: "in_progress", conclusion: "" }], /try again when the CI is done/],
  ["red", [{ status: "completed", conclusion: "failure", url: "https://example.test/run/1" }], /https:\/\/example\.test\/run\/1/],
  ["green and red", [GREEN[0], { status: "completed", conclusion: "cancelled", url: "https://example.test/run/2" }], /https:\/\/example\.test\/run\/2/],
]) {
  test(`a CI that is ${name} stops with no tag`, () => {
    const repo = tagRepo(`tag-${name.replaceAll(" ", "-")}`, { ci });
    const result = runTag(repo, ["--yes"]);

    assert.equal(result.status, 1);
    assert.match(result.stderr, message);
    assert.equal(remoteTag(repo, "kit-v2.1.0"), null);
  });
}

test("no answer: no tag", () => {
  const repo = tagRepo("tag-no", { ci: GREEN });
  const result = runTag(repo, [], "\n");

  assert.equal(result.status, 1);
  assert.match(result.stderr, /no tag/);
  assert.equal(remoteTag(repo, "kit-v2.1.0"), null);
});

test("a red release run names the README part", () => {
  const repo = tagRepo("tag-release-red", { ci: GREEN, watch: 1 });
  const result = runTag(repo, ["--yes"]);

  assert.equal(result.status, 1);
  assert.equal(remoteTag(repo, "kit-v2.1.0"), repo.commitA);
  assert.match(result.stderr, /README\.md, "Release a kit version"/);
});

test("an unknown option prints the usage", () => {
  const repo = tagRepo("tag-usage", { ci: GREEN });
  const result = runTag(repo, ["--force"]);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /usage: docs-kit\/tag \[--yes\]/);
  assert.equal(remoteTag(repo, "kit-v2.1.0"), null);
});
