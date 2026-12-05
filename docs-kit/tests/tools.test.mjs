import assert from "node:assert/strict";
import { readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { test } from "node:test";

import { getTools } from "../scripts/tools.mjs";
import { fixtureCopy } from "./support.mjs";

const TOOLS = ["design-checks.mjs", "design-refresh.mjs", "stars.mjs"];

const read = (site, file) => readFileSync(join(site, "src/lib", file), "utf8");

/** A local server that answers each path with the text of `files`, or a 404. */
async function serve(files) {
  const server = createServer((request, response) => {
    const text = files[request.url.slice(1)];
    response.writeHead(text === undefined ? 404 : 200, { "Content-Type": "text/javascript" });
    response.end(text ?? "");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

  return { server, baseUrl: `http://127.0.0.1:${server.address().port}/` };
}

test("a failed download keeps the committed copy", async () => {
  const site = fixtureCopy("tools-offline");
  const before = TOOLS.map((file) => read(site, file));
  const lines = [];

  const result = await getTools(site, { baseUrl: "http://127.0.0.1:9/", log: (line) => lines.push(line) });

  assert.deepEqual(result.kept, TOOLS);
  assert.deepEqual(TOOLS.map((file) => read(site, file)), before);
  assert.deepEqual(lines, TOOLS.map((file) => `::warning title=Design tools::${file}: the committed copy is used`));
});

test("a new file without an export of the copy is not used", async () => {
  const site = fixtureCopy("tools-export");
  const before = read(site, "stars.mjs");
  const { server, baseUrl } = await serve({ "stars.mjs": "export const nothing = 1;\n" });

  try {
    const result = await getTools(site, { baseUrl, log: () => {} });

    assert.ok(result.kept.includes("stars.mjs"));
    assert.equal(read(site, "stars.mjs"), before);
  } finally {
    server.close();
  }
});

test("a new file that is not valid JavaScript is not used", async () => {
  const site = fixtureCopy("tools-syntax");
  const before = read(site, "stars.mjs");
  const { server, baseUrl } = await serve({ "stars.mjs": "export const = ;\n" });

  try {
    const result = await getTools(site, { baseUrl, log: () => {} });

    assert.ok(result.kept.includes("stars.mjs"));
    assert.equal(read(site, "stars.mjs"), before);
  } finally {
    server.close();
  }
});

test("a new file with every export of the copy replaces it", async () => {
  const site = fixtureCopy("tools-new");
  const next = `${read(site, "stars.mjs")}\nexport const added = 1;\n`;
  const { server, baseUrl } = await serve({ "stars.mjs": next });

  try {
    const result = await getTools(site, { baseUrl, log: () => {} });

    assert.deepEqual(result.changed, ["stars.mjs"]);
    assert.equal(read(site, "stars.mjs"), next);
  } finally {
    server.close();
  }
});

test("a site with no copy of a tool takes the new file when it loads", async () => {
  // A new site gets its first copies of the live tools with `docs-kit tools`.
  const site = fixtureCopy("tools-first");
  const text = read(site, "stars.mjs");
  rmSync(join(site, "src/lib/stars.mjs"));
  const { server, baseUrl } = await serve({ "stars.mjs": text });

  try {
    const result = await getTools(site, { baseUrl, log: () => {} });

    assert.deepEqual(result.changed, ["stars.mjs"]);
    assert.equal(read(site, "stars.mjs"), text);
  } finally {
    server.close();
  }
});
