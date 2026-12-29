import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { nimbusOptions } from "../config.mjs";
import { EXTENSION_EXPORTS, loadExtension } from "../scripts/extension.mjs";
import { SiteError } from "../scripts/site.mjs";
import { fixtureCopy } from "./support.mjs";

const COMMAND = fileURLToPath(new URL("../bin/docs-kit.mjs", import.meta.url));

/** A copy of the fixture site with this extension file, or with none. */
function siteWith(name, extension) {
  const site = fixtureCopy(`extension-${name}`);
  const file = join(site, "src/lib/extend.mjs");
  rmSync(file, { force: true });
  if (extension !== undefined) {
    writeFileSync(file, extension);
  }

  return site;
}

/** The error of a site with this extension file: a SiteError that names the file. */
async function problemOf(name, extension) {
  const site = siteWith(name, extension);
  let message;
  await assert.rejects(loadExtension(site), (error) => {
    message = error.message;

    return error instanceof SiteError;
  });
  assert.match(message, /^docs-kit: src\/lib\/extend\.mjs/);

  return message;
}

test("a site with no extension file has no extension", async () => {
  assert.equal(await loadExtension(siteWith("none")), null);
});

test("the extension is the module of the site", async () => {
  const site = siteWith("module", 'export const styles = ["styles/tokens.css"];\n');

  assert.deepEqual((await loadExtension(site)).styles, ["styles/tokens.css"]);
});

test("an export with an unknown name stops, and the message has the names that the kit reads", async () => {
  const message = await problemOf("unknown", "export const component = {};\n");

  assert.match(message, /"component"/);
  assert.equal(EXTENSION_EXPORTS.length, 7);
  for (const name of EXTENSION_EXPORTS) {
    assert.ok(message.includes(name), name);
  }
});

test("a component, a style or a script with no file stops, and the message has its path", async () => {
  assert.match(await problemOf("no-component", 'export const components = { Probe: "components/None.astro" };\n'), /src\/components\/None\.astro/);
  assert.match(await problemOf("no-style", 'export const styles = ["styles/none.css"];\n'), /src\/styles\/none\.css/);
  assert.match(await problemOf("no-script", 'export const scripts = ["scripts/none.ts"];\n'), /src\/scripts\/none\.ts/);
});

test("an export with a value of the wrong type stops, and the message says what the kit reads", async () => {
  const cases = [
    ["components", "[]", "an object of names and paths"],
    ["components", "{ Probe: 5 }", "an object of names and paths"],
    ["hastPlugins", "{}", "a list of plugins"],
    ["markdownComponents", '{ Probe: () => "x" }', "an object of names and { revision, render }"],
    ["markdownComponents", '{ Probe: { render: () => "x" } }', "an object of names and { revision, render }"],
    ["redirectRules", '["/a /b 301"]', "a function that gives a list of lines"],
    ["redirects", '[["/a", "/b"]]', "an object of old and new addresses"],
    ["scripts", "{ a: 1 }", "a list of paths"],
    ["styles", '"styles/tokens.css"', "a list of paths"],
    ["styles", "null", "a list of paths"],
  ];

  // Node keeps a module that it loaded: each case has a site of its own.
  for (const [index, [name, value, expected]] of cases.entries()) {
    assert.equal(await problemOf(`type-${index}`, `export const ${name} = ${value};\n`), `docs-kit: src/lib/extend.mjs: "${name}" must be ${expected}`, `${name} = ${value}`);
  }
});

test("a component name of the kit, or a name that MDX reads as an HTML tag, stops", async () => {
  assert.match(await problemOf("kit-name", 'export const components = { Tabs: "lib/site.mjs" };\n'), /Tabs.*the kit has/);
  assert.match(await problemOf("lower-name", 'export const components = { probe: "lib/site.mjs" };\n'), /probe.*uppercase/);
});

test("an extension file that does not load stops, and the message has the cause", async () => {
  assert.match(await problemOf("broken", 'throw new Error("no such thing");\n'), /does not load: no such thing/);
});

test("docs-kit register prints the problem with no stack trace, and keeps the pages of the earlier run", () => {
  const site = siteWith("command", "export const component = {};\n");
  const page = join(site, "src/pages/1.0/earlier.astro");
  mkdirSync(join(page, ".."), { recursive: true });
  writeFileSync(page, "");
  const result = spawnSync(process.execPath, [COMMAND, "register"], { cwd: site, encoding: "utf8" });

  assert.equal(result.status, 2);
  assert.match(result.stderr, /^docs-kit: src\/lib\/extend\.mjs/);
  assert.doesNotMatch(result.stderr, /\n\s+at /);
  assert.ok(existsSync(page));
});

test("the nimbus options have the parts of the extension after the parts of the kit", () => {
  const plugin = { name: "probe" };
  const render = () => "(probe)";
  const extension = { hastPlugins: [plugin], markdownComponents: { Probe: { revision: "1", render } } };
  const { markdown } = nimbusOptions({ generated: { extension } });

  assert.equal(markdown.hastPlugins.length, 2);
  assert.equal(markdown.hastPlugins[1], plugin);
  assert.deepEqual(Object.keys(markdown.componentMap), ["Since", "Probe"]);
  assert.equal(markdown.componentMap.Probe.render, render);
});

test("the nimbus options of a site with no extension have only the parts of the kit", () => {
  const { markdown } = nimbusOptions({ generated: { extension: {} } });

  assert.equal(markdown.hastPlugins.length, 1);
  assert.deepEqual(Object.keys(markdown.componentMap), ["Since"]);
  assert.equal(markdown.componentMap.Since.render({ attrs: { v: "1.2" }, children: "" }), "(1.2+)");
});
