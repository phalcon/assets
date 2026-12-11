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
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";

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

const TEMPLATE = readFileSync(new URL("../resources/og/card.html", import.meta.url), "utf8");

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
