import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";

import { compareDist } from "../scripts/compare-dist.mjs";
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
