import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { sync, syncFiles } from "../scripts/sync.mjs";
import { workFolder } from "./support.mjs";

const KIT = fileURLToPath(new URL("../", import.meta.url));

test("sync writes the shared files and keeps serve executable", () => {
  const site = workFolder("sync");

  const changed = sync(site, KIT);

  assert.deepEqual([...changed].sort(), ["astro.config.ts", "nimbus.json", "pnpm-workspace.yaml", "serve", "tsconfig.json"]);
  for (const [path, text] of syncFiles(KIT)) {
    assert.equal(readFileSync(join(site, path), "utf8"), text, path);
  }
  assert.notEqual(statSync(join(site, "serve")).mode & 0o111, 0, "serve is executable");
});

test("sync on a synced site changes nothing", () => {
  const site = workFolder("sync-again");
  sync(site, KIT);

  assert.deepEqual(sync(site, KIT), []);
});

test("the kit nimbus.json is the synced copy", () => {
  assert.equal(syncFiles(KIT).get("nimbus.json"), readFileSync(join(KIT, "nimbus.json"), "utf8"));
});
