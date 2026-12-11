import assert from "node:assert/strict";
import { test } from "node:test";

import { buildStamp } from "../config.mjs";

test("the build stamp has the short site commit, the kit version and the build time to the second", () => {
  const stamp = buildStamp({ sha: "51b427c330b46ac52392bc3c6dd96046e395b541", kit: "2.3.0", now: new Date("2026-12-11T20:27:30.123Z") });

  assert.equal(stamp, '{"site":"51b427c","kit":"2.3.0","built":"2026-12-11T20:27:30Z"}\n');
});

test("a build with no commit of the CI is local", () => {
  const stamp = buildStamp({ sha: undefined, kit: "2.3.0", now: new Date("2026-12-11T20:27:30Z") });

  assert.equal(JSON.parse(stamp).site, "local");
});
