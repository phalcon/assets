// The nimbus config of a site (nimbusConfig in config.mjs).
import assert from "node:assert/strict";
import { test } from "node:test";

import * as values from "../../docs-kit-fixture/docs/src/lib/site.mjs";
import * as tools from "../../docs-kit-fixture/docs/src/lib/design-checks.mjs";
import { nimbusConfig } from "../config.mjs";

test("nimbus gets the sidebar of each version, so that it finds the groups of a page of an old version", () => {
  const root = new URL("../../docs-kit-fixture/docs/", import.meta.url);
  const sidebars = { "2.0": [{ label: "Guide", items: ["introduction"] }], "1.0": [{ label: "Start", items: ["introduction"] }] };
  const config = nimbusConfig({ root, values, tools, generated: { versions: ["2.0", "1.0"], sidebars, redirects: {}, extension: {} } });

  assert.deepEqual(config.sidebar.items.map(({ label, items }) => [label, items[0].link]), [
    ["Guide", "/2.0/introduction"],
    ["Start", "/1.0/introduction"],
  ]);
});
