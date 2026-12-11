/**
 * Renders the social cards of a site into dist/ after the build: dist/og.png
 * (the site card) and dist/og/<slug>.png (one card for each page name, the same
 * for every version). The cards and their text are in scripts/og-cards.mjs and
 * the values of the site, the layout in resources/og/card.html of the kit.
 * Fails when a card does not fit (cardFits of scripts/og-cards.mjs): the title
 * beside the falcon (two lines, or three lines at 56px and less), and all the
 * text above the address line.
 *
 * Run in the Puppeteer image, in the folder of the site, after the build:
 *
 *   docker run --rm --shm-size=2g -u "$(id -u):$(id -g)" -e HOME=/docs/node_modules/.cache/og \
 *     -e TMPDIR=/docs/node_modules/.cache/og -e PUPPETEER_CACHE_DIR=/home/pptruser/.cache/puppeteer \
 *     -v "$PWD:/docs" -w /docs "ghcr.io/puppeteer/puppeteer:$(jq -r .config.puppeteer node_modules/@phalcon/docs-kit/package.json)" \
 *     node node_modules/@phalcon/docs-kit/bin/docs-kit.mjs cards
 */
import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { stableVersion } from "../src/lib/versions.mjs";
import { cardFits, cardPage, pageCards, pageSlug, pageTitle, siteCard } from "./og-cards.mjs";
import { loadSite } from "./site.mjs";

const KIT_ROOT = fileURLToPath(new URL("../", import.meta.url));

/**
 * @param {string} siteRoot - The folder of the site (docs/).
 * @returns {Promise<number>} The count of the cards.
 */
export async function renderCards(siteRoot) {
  const { values, versions } = await loadSite(siteRoot);
  // Puppeteer is a package of the Puppeteer image, not of the kit.
  const puppeteer = createRequire("/home/pptruser/package.json")("puppeteer");

  /** The pages of every version: the folder src/content/docs-<version>/ and the title of each page. */
  const pages = versions.flatMap((version) => {
    const folder = join(siteRoot, `src/content/docs-${version}`);

    return readdirSync(folder, { recursive: true })
      .filter((file) => /\.mdx?$/.test(file))
      .map((file) => ({
        slug: pageSlug(file),
        title: pageTitle(readFileSync(join(folder, file), "utf8")),
        version,
      }));
  });
  const untitled = pages.filter((page) => page.title === null);

  if (untitled.length > 0) {
    const list = untitled.map((page) => `${page.version}/${page.slug}`).join(", ");

    throw new Error(`pages with no title, or a title that the card list cannot read (one line: "…", '…' or plain): ${list}`);
  }

  const host = new URL(values.SITE_URL).host;
  const cards = [siteCard(values), ...pageCards(pages, versions, stableVersion(values), host)];
  const template = readFileSync(join(KIT_ROOT, "resources/og/card.html"), "utf8");
  const design = {
    falcon: `data:image/svg+xml;base64,${readFileSync(join(KIT_ROOT, "resources/og/falcon.svg")).toString("base64")}`,
    tokens: readFileSync(join(siteRoot, "src/styles/tokens.css"), "utf8"),
  };

  // Chrome keeps its profile in TMPDIR: a folder of the repository, not the system temp folder.
  if (process.env.TMPDIR) {
    mkdirSync(process.env.TMPDIR, { recursive: true });
  }

  const browser = await puppeteer.launch({ args: ["--no-sandbox"] });
  const tab = await browser.newPage();

  await tab.setViewport({ deviceScaleFactor: 1, height: 630, width: 1200 });

  for (const card of cards) {
    const file = join(siteRoot, "dist", card.file);

    await tab.setContent(cardPage(template, card, design, values.CARD), { waitUntil: "load" });

    // The script of the template makes a long name smaller; at its smallest size the card must fit too.
    const box = await tab.evaluate(() => window.cardBox());

    if (!cardFits(box)) {
      throw new Error(
        `${card.file}: the card does not fit (the name ${box.nameWidth}x${box.nameHeight}px at ${box.size}px; `
          + `the pills end at ${box.pillsBottom}px, the address starts at ${box.addressTop}px)`,
      );
    }

    mkdirSync(dirname(file), { recursive: true });
    await tab.screenshot({ path: file });
  }

  await browser.close();

  return cards.length;
}
