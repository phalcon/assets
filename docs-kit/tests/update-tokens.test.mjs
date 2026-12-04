import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { updateTokens } from "../scripts/update-tokens.mjs";
import { fixtureCopy } from "./support.mjs";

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
