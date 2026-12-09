// docs-kit/tag: the tag of a kit release on the commit of master that set the
// version in docs-kit/package.json, only after a green kit CI. The tests use a
// real git repository with a local bare origin, and a stub gh on PATH.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { workFolder } from "./support.mjs";

/**
 * The stub of gh: it logs its arguments and prints the CI runs of docs-kit.yml (one TSV line for each run: status,
 * conclusion, url). For docs-kit-release.yml it prints the ids of the old runs, and also the id of the new run when
 * origin has the tag. "run view <id>" prints the status and the conclusion of the run, or fails when the file is not
 * there. "run watch" exits with the code in the watch file.
 */
const GH_STUB = `#!/bin/sh
printf '%s\\n' "$*" >>"$GH_DIR/log"
case "$*" in
    *"run list"*"docs-kit.yml"*) cat "$GH_DIR/ci" ;;
    *"run list"*"docs-kit-release.yml"*)
        cat "$GH_DIR/release-old"
        if git --git-dir="$ORIGIN" rev-parse -q --verify refs/tags/kit-v2.1.0 >/dev/null; then
            printf '42\\n'
        fi ;;
    *"run view"*) cat "$GH_DIR/view-$3" 2>/dev/null || exit 1 ;;
    *"run watch"*) exit "$(cat "$GH_DIR/watch")" ;;
esac
`;
const GREEN = [{ status: "completed", conclusion: "success", url: "https://example.test/run/0" }];
const IDENTITY = {
  GIT_AUTHOR_NAME: "Test",
  GIT_AUTHOR_EMAIL: "test@example.test",
  GIT_COMMITTER_NAME: "Test",
  GIT_COMMITTER_EMAIL: "test@example.test",
};
const TAG = fileURLToPath(new URL("../tag", import.meta.url));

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
    env: {
      ...process.env,
      ...IDENTITY,
      PATH: `${repo.bin}:${process.env.PATH}`,
      GH_DIR: repo.gh,
      ORIGIN: repo.origin,
      TAG_INTERVAL: "0",
    },
  });
}

/**
 * A repository with a bare origin. Commit A sets docs-kit/package.json to 2.1.0; commit B, after it, changes only
 * README.md. Both are on origin/master. With `merge`, commit A is on a branch, and a merge commit (the commit A of
 * master) brings it into master.
 *
 * @param {string} name The work folder.
 * @param {object} options
 * @param {object[]} options.ci The docs-kit.yml runs of commit A.
 * @param {boolean} [options.tagged] A kit-v2.1.0 tag on origin before the run.
 * @param {number} [options.watch] The exit code of "gh run watch".
 * @param {boolean} [options.merge] Commit A is a merge commit.
 * @param {string|null} [options.release] The status and the conclusion of the new release run (42), or null when
 *   gh cannot read it.
 * @param {boolean} [options.oldRun] Commit A has an old failed release run (41) before the push of the tag.
 * @param {boolean} [options.laterPackage] Commit B also adds a dependency to docs-kit/package.json.
 * @param {boolean} [options.lsRemoteFails] "git ls-remote" fails.
 */
function tagRepo(name, options) {
  const { ci, tagged = false, watch = 0, merge = false, release = "completed success" } = options;
  const { oldRun = false, laterPackage = false, lsRemoteFails = false } = options;
  const folder = workFolder(name);
  const repo = { origin: join(folder, "origin.git"), clone: join(folder, "clone"), bin: join(folder, "bin"), gh: join(folder, "gh") };
  git(folder, "init", "-q", "--bare", "-b", "master", repo.origin);
  git(folder, "init", "-q", "-b", "master", repo.clone);
  git(repo.clone, "remote", "add", "origin", repo.origin);

  mkdirSync(join(repo.clone, "docs-kit"), { recursive: true });
  const version = (value, more = "") =>
    writeFileSync(join(repo.clone, "docs-kit/package.json"), `{\n  "name": "@phalcon/docs-kit",\n  "version": "${value}"${more}\n}\n`);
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
  if (laterPackage) {
    version("2.1.0", ',\n  "dependencies": {\n    "clsx": "^2.1.1"\n  }');
  }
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
  writeFileSync(join(repo.gh, "release-old"), oldRun ? "41\n" : "");
  writeFileSync(join(repo.gh, "view-41"), "completed failure\n");
  if (release !== null) {
    writeFileSync(join(repo.gh, "view-42"), `${release}\n`);
  }
  writeFileSync(join(repo.gh, "watch"), `${watch}\n`);
  if (lsRemoteFails) {
    const realGit = spawnSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).stdout.trim();
    const wrapper = `#!/bin/sh\nif [ "$1" = ls-remote ]; then\n    echo "fatal: cannot read origin" >&2\n    exit 128\nfi\nexec ${realGit} "$@"\n`;
    writeFileSync(join(repo.bin, "git"), wrapper);
    chmodSync(join(repo.bin, "git"), 0o755);
  }

  return repo;
}

test("a green CI: the tag goes to the commit that set the version", () => {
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

test("a later change of docs-kit/package.json: the tag goes to the commit that set the version", () => {
  const repo = tagRepo("tag-later-package", { ci: GREEN, laterPackage: true });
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

test("a failed read of the tags of origin stops with no tag", () => {
  const repo = tagRepo("tag-ls-remote", { ci: GREEN, lsRemoteFails: true });
  const result = runTag(repo, ["--yes"]);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /cannot read the tags of origin/);
  assert.equal(remoteTag(repo, "kit-v2.1.0"), null);
});

test("a red release run names the README part", () => {
  const repo = tagRepo("tag-release-red", { ci: GREEN, watch: 1, release: "completed failure" });
  const result = runTag(repo, ["--yes"]);

  assert.equal(result.status, 1);
  assert.equal(remoteTag(repo, "kit-v2.1.0"), repo.commitA);
  assert.match(result.stderr, /README\.md, "Release a kit version"/);
});

test("a watch error with a green release run: the release passes", () => {
  const repo = tagRepo("tag-watch-error", { ci: GREEN, watch: 1 });
  const result = runTag(repo, ["--yes"]);

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, new RegExp(`docs-site\\.yml@${repo.commitA} # kit-v2\\.1\\.0`));
});

test("an old release run of the same commit: the command watches the new run", () => {
  const repo = tagRepo("tag-old-run", { ci: GREEN, oldRun: true });
  const result = runTag(repo, ["--yes"]);
  const log = readFileSync(join(repo.gh, "log"), "utf8");

  assert.equal(result.status, 0, result.stderr);
  assert.match(log, /run watch 42 /);
  assert.doesNotMatch(log, /run (watch|view) 41 /);
});

test("a release run that cannot be read: the run address and the caller line, not the README steps", () => {
  const repo = tagRepo("tag-release-unknown", { ci: GREEN, watch: 1, release: null });
  const result = runTag(repo, ["--yes"]);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /cannot read the result of the release run https:\/\/github\.com\/phalcon\/assets\/actions\/runs\/42/);
  assert.match(result.stderr, new RegExp(`docs-site\\.yml@${repo.commitA} # kit-v2\\.1\\.0`));
  assert.doesNotMatch(result.stderr, /README/);
});

test("an unknown option prints the usage", () => {
  const repo = tagRepo("tag-usage", { ci: GREEN });
  const result = runTag(repo, ["--force"]);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /usage: docs-kit\/tag \[--yes\]/);
  assert.equal(remoteTag(repo, "kit-v2.1.0"), null);
});
