// The pnpm overrides of the kit: docs-kit sync writes starter/shared/pnpm-workspace.yaml into each site, so the
// three workspace files must have the same overrides. Each override has a comment that says when to remove it, and
// docs-kit/update tells when it is no longer needed. The root package.json (the assets site, npm) has only overrides
// of the kit, and each lock holds each override.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { atLeast, lockVersions, overrideFloor, overridesOf } from "../scripts/update.mjs";

const WORKSPACES = [
  "../pnpm-workspace.yaml",
  "../starter/shared/pnpm-workspace.yaml",
  "../../docs-kit-fixture/docs/pnpm-workspace.yaml",
];

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

/** The overrides of the kit, as [key, spec]. */
const kitOverrides = () => overridesOf(read(WORKSPACES[0])).map(({ key, spec }) => [key, spec]);

/** The overrides of the root package.json, as [key, spec]. */
const rootOverrides = () => Object.entries(JSON.parse(read("../../package.json")).overrides ?? {});

test("the three pnpm-workspace.yaml files have the same overrides", () => {
  const kit = kitOverrides();

  assert.ok(kit.length > 0, "the kit has overrides");
  for (const path of WORKSPACES.slice(1)) {
    assert.deepEqual(
      overridesOf(read(path)).map(({ key, spec }) => [key, spec]),
      kit,
      path,
    );
  }
});

test("each override has a comment that says when to remove it", () => {
  for (const path of WORKSPACES) {
    for (const { key, comment } of overridesOf(read(path))) {
      assert.ok(
        comment.some((line) => line.startsWith("Remove when ")),
        `${path}: ${key} has no "Remove when" comment`,
      );
    }
  }
});

test("each override of the root package.json is a kit override with the same spec", () => {
  const kit = kitOverrides();

  for (const [key, spec] of rootOverrides()) {
    assert.ok(
      kit.some(([kitKey, kitSpec]) => kitKey === key && kitSpec === spec),
      `the root override ${key} ${spec} is not a kit override`,
    );
  }
});

test("the kit and fixture locks hold each override", () => {
  for (const [key, spec] of kitOverrides()) {
    const floor = overrideFloor(spec);
    assert.notEqual(floor, null, `${key}: the spec ${spec} has no version floor, so no lock can be checked`);
    for (const lock of ["../pnpm-lock.yaml", "../../docs-kit-fixture/docs/pnpm-lock.yaml"]) {
      for (const version of lockVersions(read(lock), key)) {
        assert.ok(atLeast(version, floor), `${lock}: ${key} ${version} is below ${floor}`);
      }
    }
  }
});

test("the root package-lock.json holds each root override", () => {
  const packages = JSON.parse(read("../../package-lock.json")).packages ?? {};

  for (const [key, spec] of rootOverrides()) {
    const floor = overrideFloor(spec);
    if (floor === null) {
      continue;
    }
    for (const [path, entry] of Object.entries(packages)) {
      if (path.endsWith(`node_modules/${key}`)) {
        assert.ok(atLeast(entry.version, floor), `package-lock.json: ${path} ${entry.version} is below ${floor}`);
      }
    }
  }
});
