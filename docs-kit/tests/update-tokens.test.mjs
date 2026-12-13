import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

import { updateTokens } from "../scripts/update-tokens.mjs";
import { fixtureCopy } from "./support.mjs";

/** The phalcon folder of phalcon/assets: the files that assets.phalcon.io serves. */
const PHALCON = fileURLToPath(new URL("../../public/phalcon/", import.meta.url));

/** The live copies that the token update refreshes. */
const COPIES = [
  "src/styles/tokens.css",
  "src/styles/code-theme.json",
  "src/styles/common.css",
  "src/footer.json",
  "src/repositories.json",
  "public/favicon.ico",
  "public/favicon.svg",
  "public/apple-touch-icon.png",
  "public/android-chrome-192x192.png",
  "public/android-chrome-512x512.png",
  "public/falcon.svg",
  "public/talon-mark.svg",
];

test("a failed download keeps the committed copies", async () => {
  const site = fixtureCopy("tokens-offline");
  const before = COPIES.map((file) => readFileSync(join(site, file)));

  const lines = [];
  const results = await updateTokens(site, { source: "http://127.0.0.1:9", log: (line) => lines.push(line) });

  assert.deepEqual(results.map((entry) => entry.result), COPIES.map(() => "kept"));
  assert.deepEqual(COPIES.map((file) => readFileSync(join(site, file))), before);
  assert.equal(lines.filter((line) => line.startsWith("::warning title=Design tokens::")).length, COPIES.length, lines.join("\n"));
});

test("a new site with no src/styles/ and no public/ gets the copies", async () => {
  // A new site gets its first copies from `docs-kit tokens` (README, "A new site"), before these folders exist.
  const site = fixtureCopy("tokens-new");
  rmSync(join(site, "src/styles"), { recursive: true });
  rmSync(join(site, "public"), { recursive: true });

  const results = await updateTokens(site, { args: ["--from", PHALCON], log: () => {} });

  assert.deepEqual(results.map((entry) => entry.result), COPIES.map(() => "changed"));
  assert.deepEqual(COPIES.filter((file) => !existsSync(join(site, file))), []);
});

test("the falcon and the mark are the bytes of phalcon/images/svg/", async () => {
  const site = fixtureCopy("tokens-images");
  rmSync(join(site, "public"), { recursive: true });

  await updateTokens(site, { args: ["--from", PHALCON], log: () => {} });

  for (const file of ["falcon.svg", "talon-mark.svg"]) {
    assert.deepEqual(readFileSync(join(site, "public", file)), readFileSync(join(PHALCON, "images/svg", file)), file);
  }
});

test("a mark value that is not a package name gets no copy", async () => {
  const site = fixtureCopy("tokens-bad-mark");
  const values = join(site, "src/lib/site.mjs");
  writeFileSync(values, readFileSync(values, "utf8").replace('SITE_MARK = "talon"', 'SITE_MARK = "../x"'));

  const results = await updateTokens(site, { args: ["--from", PHALCON], log: () => {} });

  assert.deepEqual(results.filter((entry) => entry.copy.endsWith("-mark.svg")), []);
  assert.equal(existsSync(join(site, "x-mark.svg")), false);
});

test("a site with no mark gets no mark copy", async () => {
  const site = fixtureCopy("tokens-no-mark");
  rmSync(join(site, "public"), { recursive: true });
  const values = join(site, "src/lib/site.mjs");
  writeFileSync(values, readFileSync(values, "utf8").replace('SITE_MARK = "talon"', 'SITE_MARK = ""'));

  const results = await updateTokens(site, { args: ["--from", PHALCON], log: () => {} });

  assert.deepEqual(results.map((entry) => entry.copy.slice(site.length + 1)), COPIES.filter((file) => !file.endsWith("-mark.svg")));
  assert.deepEqual(readdirSync(join(site, "public")).filter((file) => file.endsWith("-mark.svg")), []);
});
