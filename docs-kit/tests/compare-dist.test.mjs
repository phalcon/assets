import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { compareDist, report } from "../scripts/compare-dist.mjs";
import { workFolder } from "./support.mjs";

/** Two build folders with these files (path → text). */
function builds(name, baselineFiles, candidateFiles) {
  const root = workFolder(name);
  const write = (folder, files) => {
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(root, folder, path)), { recursive: true });
      writeFileSync(join(root, folder, path), text);
    }
    return join(root, folder);
  };

  return [write("baseline", baselineFiles), write("candidate", candidateFiles)];
}

const NONE = { onlyInBaseline: [], onlyInCandidate: [], changed: [] };

test("two equal folders have no difference", () => {
  const files = { "index.html": "<p>a</p>", "1.0/intro/index.html": "<p>b</p>" };

  assert.deepEqual(compareDist(...builds("compare-equal", files, files)), NONE);
});

test("a hashed asset name is matched by its name", () => {
  const [baseline, candidate] = builds(
    "compare-hash",
    { "_astro/Header.AAAA1111.css": "x{}", "index.html": '<link href="/_astro/Header.AAAA1111.css">' },
    { "_astro/Header.BBBB2222.css": "x{}", "index.html": '<link href="/_astro/Header.BBBB2222.css">' },
  );

  assert.deepEqual(compareDist(baseline, candidate), NONE);
});

test("scope ids are hidden", () => {
  const [baseline, candidate] = builds(
    "compare-scope",
    { "index.html": '<div data-astro-cid-aaaa1111><main data-astro-transition-scope="astro-aaaa1111-1"></main></div>' },
    { "index.html": '<div data-astro-cid-bbbb2222><main data-astro-transition-scope="astro-bbbb2222-1"></main></div>' },
  );

  assert.deepEqual(compareDist(baseline, candidate), NONE);
});

test("a changed page is listed", () => {
  const [baseline, candidate] = builds("compare-changed", { "index.html": "<p>a</p>" }, { "index.html": "<p>b</p>" });

  assert.deepEqual(compareDist(baseline, candidate), { ...NONE, changed: ["index.html"] });
});

test("a file in one folder only is listed", () => {
  const [baseline, candidate] = builds("compare-only", { "a.html": "a", "b.html": "b" }, { "a.html": "a", "c.html": "c" });

  assert.deepEqual(compareDist(baseline, candidate), { onlyInBaseline: ["b.html"], onlyInCandidate: ["c.html"], changed: [] });
});

test("a changed asset is listed by its name", () => {
  const [baseline, candidate] = builds("compare-asset", { "_astro/Header.AAAA1111.css": "x{}" }, { "_astro/Header.BBBB2222.css": "y{}" });

  assert.deepEqual(compareDist(baseline, candidate), { ...NONE, changed: ["_astro/Header.css"] });
});

test("the report of a changed asset names it by its name, with no lines of text", () => {
  const [baseline, candidate] = builds(
    "compare-asset-report",
    { "_astro/Header.AAAA1111.css": "x{}", "index.html": "<p>a</p>" },
    { "_astro/Header.BBBB2222.css": "y{}", "index.html": "<p>b</p>" },
  );

  const lines = report(baseline, candidate, compareDist(baseline, candidate));

  assert.ok(lines.includes("  _astro/Header.css"), lines.join("\n"));
  assert.ok(lines.includes("  index.html"), lines.join("\n"));
  assert.ok(lines.includes("    - a</p>"), lines.join("\n"));
});

test("the report lines hide the scope ids, so that they show the change", () => {
  const [baseline, candidate] = builds(
    "compare-report-ids",
    { "index.html": "<div data-astro-cid-aaaa1111><p>a</p></div>" },
    { "index.html": "<div data-astro-cid-bbbb2222><p>b</p></div>" },
  );

  const lines = report(baseline, candidate, compareDist(baseline, candidate));

  assert.deepEqual(lines.filter((line) => line.startsWith("    ")), ["    - a</p>", "    + b</p>"]);
});

test("the build stamp is not a change: it differs on each build", () => {
  const [baseline, candidate] = builds(
    "compare-stamp",
    { "build.json": '{"site":"local","kit":"2.2.1","built":"2026-12-11T20:00:00Z"}\n', "index.html": "<p>a</p>" },
    { "build.json": '{"site":"local","kit":"2.3.0","built":"2026-12-11T21:00:00Z"}\n', "index.html": "<p>a</p>" },
  );

  assert.deepEqual(compareDist(baseline, candidate), NONE);
});

test("the script prints its report when it runs through a link, as from node_modules of a site", () => {
  // pnpm links the kit into a site: process.argv[1] is the path of the link, not of the file.
  const [baseline, candidate] = builds("compare-link", { "index.html": "<p>a</p>" }, { "index.html": "<p>b</p>" });
  const link = join(dirname(baseline), "compare-dist.mjs");
  symlinkSync(fileURLToPath(new URL("../scripts/compare-dist.mjs", import.meta.url)), link);

  const result = spawnSync(process.execPath, [link, baseline, candidate], { encoding: "utf8" });

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /changed: 1\n {2}index\.html/);
});

