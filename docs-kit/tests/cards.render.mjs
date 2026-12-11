// The render test of the social cards: Chrome renders cards with
// resources/og/card.html, and the test measures them in the page, with no help
// from the script of the template. It runs only in the Puppeteer image (the kit
// CI job `kit`), from the root of the repository:
//
//   docker run --rm --shm-size=2g -u "$(id -u):$(id -g)" -e HOME=/repo/.tmp/og \
//     -e TMPDIR=/repo/.tmp/og -e PUPPETEER_CACHE_DIR=/home/pptruser/.cache/puppeteer \
//     -v "$PWD:/repo" -w /repo "ghcr.io/puppeteer/puppeteer:$(jq -r .config.puppeteer docs-kit/package.json)" \
//     node --test docs-kit/tests/cards.render.mjs
//
// The name is not *.test.mjs: `pnpm test` runs in an image with no Chrome.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

import { cardPage } from "../scripts/og-cards.mjs";

/** The space in px that stays between the bottom of the pills and the top of the address line. */
const ADDRESS_GAP = 24;

/** The texts of the cli-options-parser cards (CARD of its docs/src/lib/site.mjs). */
const COP = {
  kicker: "Phalcon · CLI Options Parser",
  pills: ["cop.phalcon.io"],
  text: "The documentation of Phalcon CLI Options Parser.",
};

/** The tokens and the falcon, as scripts/render-og-cards.mjs gives them to a card. */
const DESIGN = {
  falcon: `data:image/svg+xml;base64,${readFileSync(new URL("../resources/og/falcon.svg", import.meta.url)).toString("base64")}`,
  tokens: readFileSync(new URL("../../docs-kit-fixture/docs/src/styles/tokens.css", import.meta.url), "utf8"),
};

/** The widest name in px: the text column beside the falcon. */
const NAME_WIDTH = 600;

/** The site of the stop test: a copy of the fixture site with one page title that cannot fit. */
const STOP_SITE = new URL("../../.tmp/og/stop-site/", import.meta.url);

/** The card layout of the kit: resources/og/card.html, the file that scripts/render-og-cards.mjs reads. */
const TEMPLATE = readFileSync(new URL("../resources/og/card.html", import.meta.url), "utf8");

/** One Chrome and one tab for the measure tests: before() opens them, and after() closes Chrome. */
let browser;
let tab;

/**
 * Renders a card with the cop texts and measures it in the page.
 *
 * @param {{ address: string, tagline?: string, title: string }} card
 * @returns {Promise<{ addressTop: number, nameWidth: number, pillsBottom: number, size: number }>}
 */
async function measure(card) {
  await tab.setContent(cardPage(TEMPLATE, card, DESIGN, COP), { waitUntil: "load" });

  return tab.evaluate(() => {
    const name = document.querySelector("h1 .name");

    return {
      addressTop: document.querySelector(".address").getBoundingClientRect().top,
      nameWidth: name.scrollWidth,
      pillsBottom: document.querySelector(".pills").getBoundingClientRect().bottom,
      size: parseFloat(getComputedStyle(name).fontSize),
    };
  });
}

before(async () => {
  // Chrome keeps its profile in TMPDIR: a folder of the repository, not the system temp folder.
  if (process.env.TMPDIR) {
    mkdirSync(process.env.TMPDIR, { recursive: true });
  }

  // Puppeteer is a package of the Puppeteer image, not of the kit.
  const puppeteer = createRequire("/home/pptruser/package.json")("puppeteer");

  browser = await puppeteer.launch({ args: ["--no-sandbox"] });
  tab = await browser.newPage();
  await tab.setViewport({ deviceScaleFactor: 1, height: 630, width: 1200 });
});

after(async () => {
  await browser?.close();
});

test("a long site title: all the text is above the address line", async () => {
  const box = await measure({
    address: "github.com/phalcon/cli-options-parser",
    tagline: "arguments and options, parsed.",
    title: "cli-options-parser",
  });

  assert.ok(box.pillsBottom + ADDRESS_GAP <= box.addressTop, `the pills end at ${box.pillsBottom}px, the address starts at ${box.addressTop}px`);
  assert.ok(box.nameWidth <= NAME_WIDTH, `the name is ${box.nameWidth}px wide`);
});

// A guard, not a regression test: the old template (before the card-fit change, #236) also passes it. The first test
// is the regression test: the old template fails it.
test("a long page title with no tagline: all the text is above the address line", async () => {
  const box = await measure({
    address: "cop.phalcon.io/latest/flags",
    title: "Phalcon\\Cop\\Parser\\Options\\Flags\\Definition",
  });

  assert.ok(box.pillsBottom + ADDRESS_GAP <= box.addressTop, `the pills end at ${box.pillsBottom}px, the address starts at ${box.addressTop}px`);
  assert.ok(box.nameWidth <= NAME_WIDTH, `the name is ${box.nameWidth}px wide`);
});

test("a short site title keeps 96px", async () => {
  const box = await measure({
    address: "github.com/phalcon/cli-options-parser",
    tagline: "arguments and options, parsed.",
    title: "cop",
  });

  assert.equal(box.size, 96);
});

test("a card that cannot fit stops the render, and the caller exits", () => {
  const fixture = new URL("../../docs-kit-fixture/docs/", import.meta.url);
  const inSite = (path) => fileURLToPath(new URL(path, STOP_SITE));
  const site = fileURLToPath(STOP_SITE);

  rmSync(site, { force: true, recursive: true });
  try {
    mkdirSync(inSite("src/lib"), { recursive: true });
    mkdirSync(inSite("src/styles"), { recursive: true });
    cpSync(new URL("src/lib/site.mjs", fixture), inSite("src/lib/site.mjs"));
    cpSync(new URL("src/styles/tokens.css", fixture), inSite("src/styles/tokens.css"));
    cpSync(new URL("src/content/docs-1.0/", fixture), inSite("src/content/docs-1.0/"), { recursive: true });
    writeFileSync(inSite("src/versions.generated.mjs"), 'export const versions = ["1.0"];\nexport const sidebars = {};\n');
    writeFileSync(inSite("src/content/docs-1.0/too-long.md"), `---\ntitle: "${Array(60).fill("Options").join(" ")}"\n---\n`);

    // The caller catches the error of the render. It exits only when the render closes its Chrome.
    const render = new URL("../scripts/render-og-cards.mjs", import.meta.url).href;
    const script = `import { renderCards } from ${JSON.stringify(render)};
try {
  console.log("rendered " + (await renderCards(${JSON.stringify(site)})));
} catch (error) {
  console.log(error.message);
}`;
    const result = spawnSync(process.execPath, ["--input-type=module", "-e", script], {
      encoding: "utf8",
      env: process.env,
      timeout: 60_000,
    });

    // When the time ends, spawnSync stops the caller and gives ETIMEDOUT. Puppeteer closes Chrome on that signal, so
    // the exit code and the signal of the caller do not show it.
    assert.equal(result.error?.code, undefined, "the caller exits: Chrome of the render is closed");
    assert.match(result.stdout, /og\/too-long\.png: the card does not fit/, result.stdout + result.stderr);
    assert.doesNotMatch(result.stdout, /\d\.\d{2,}px/);
  } finally {
    rmSync(site, { force: true, recursive: true });
  }
});
