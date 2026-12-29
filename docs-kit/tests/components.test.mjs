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

test("a partial and a page read the component list of the site, not the one of the kit", () => {
  // src/components.ts of the site has the components of the kit and of the extension file. With the list of the kit, a
  // component of the site in a partial stops the build.
  for (const file of ["components/Render.astro", "pages/[...slug].astro"]) {
    const text = readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");

    assert.match(text, /^import \{ components \} from "@site\/components";$/m, file);
  }
});
