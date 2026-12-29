// The fixture lock records the dependencies of the kit: after a nimbus update
// of the kit, an old fixture lock would build the fixture on the old nimbus.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

/** The versions of nimbus-docs in a pnpm lock file. */
const nimbusVersions = (lock) => [...new Set([...lock.matchAll(/@cloudflare\/nimbus-docs@(\d+\.\d+\.\d+)/g)].map((match) => match[1]))];

test("the lock files of the kit and of the fixture have the exact nimbus-docs version of the kit", () => {
  const version = JSON.parse(read("../package.json")).dependencies["@cloudflare/nimbus-docs"];

  assert.match(version, /^\d+\.\d+\.\d+$/, "nimbus-docs is an exact version in the kit");
  for (const lock of ["../pnpm-lock.yaml", "../../docs-kit-fixture/docs/pnpm-lock.yaml"]) {
    assert.deepEqual(nimbusVersions(read(lock)), [version], lock);
  }
});

test("the image has the pnpm version of the kit, of the starter and of the fixture", () => {
  // With another version, pnpm downloads the version of package.json at each start of a container, so nothing starts
  // with no network.
  const image = /\bpnpm@(\S+)/.exec(read("../resources/docker/Dockerfile"))?.[1];

  for (const file of ["../package.json", "../starter/new/package.json", "../../docs-kit-fixture/docs/package.json"]) {
    assert.equal(JSON.parse(read(file)).packageManager, `pnpm@${image}`, file);
  }
});

test("the version check finds a lock with another nimbus-docs", () => {
  assert.deepEqual(nimbusVersions("'@cloudflare/nimbus-docs@0.20.0':\n'@cloudflare/nimbus-docs@0.21.0(astro@7.3.8)':\n"), ["0.20.0", "0.21.0"]);
});
