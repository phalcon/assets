import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

// A script of the kit runs only as the main program: an import (by the bin or a test) runs
// nothing, and does not fail, whatever the first argument of the process is.
for (const name of ["check-sites", "compare-dist", "release", "release-notes", "update"]) {
  test(`scripts/${name}.mjs runs nothing when another program imports it`, () => {
    const url = new URL(`../scripts/${name}.mjs`, import.meta.url).href;
    const program = `await import(${JSON.stringify(url)});`;

    const result = spawnSync(process.execPath, ["--input-type=module", "-e", program, "not-a-file"], { encoding: "utf8" });

    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, "");
  });
}
