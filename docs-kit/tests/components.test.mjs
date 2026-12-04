import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { COMPONENT_NAMES } from "../src/component-names.mjs";

test("the component list matches the MDX registry", () => {
  const text = readFileSync(new URL("../src/components.ts", import.meta.url), "utf8");
  const body = /export const components = \{([^}]*)\}/.exec(text)?.[1] ?? "";
  const keys = body
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry !== "");

  assert.deepEqual(keys, COMPONENT_NAMES);
});
