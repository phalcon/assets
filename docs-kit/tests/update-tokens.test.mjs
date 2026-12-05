import assert from "node:assert/strict";
import { existsSync, readFileSync, rmSync } from "node:fs";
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
