import assert from "node:assert/strict";
import { test } from "node:test";

import { cardFits, cardPage, fitMessage, pageCards, pageSlug, pageTitle, siteCard } from "./og-cards.mjs";

/** The card texts of a site (CARD of src/lib/site.mjs). */
const CARD = {
  kicker: "Phalcon · Crest",
  pills: ["crest.phalcon.io"],
  tagline: "the command line of Phalcon.",
  text: "The documentation of Phalcon Crest.",
  title: "crest",
};

/** The measures of a card that fits: a name of two lines at 96px, the pills 24px above the address. */
const FITS = { addressTop: 554, nameHeight: 202, nameWidth: 600, pillsBottom: 530, size: 96 };

test("the site card has the title and the tagline of the values, and the address of the repository", () => {
  assert.deepEqual(siteCard({ CARD, REPOSITORY: "https://github.com/phalcon/crest" }), {
    address: "github.com/phalcon/crest",
    file: "og.png",
    tagline: "the command line of Phalcon.",
    title: "crest",
  });
});

const ORDER = ["6.0", "5.22", "5.21", "3.4"];
const page = (version, slug, title) => ({ slug, title, version });

test("pageTitle reads the title of the front matter", () => {
  assert.equal(pageTitle('---\ntitle: "Dependency Injection / Service Location"\n---\n\nText.\n'), "Dependency Injection / Service Location");
});

test("pageTitle decodes the escapes of the YAML string and drops the Markdown bold", () => {
  assert.equal(pageTitle('---\ntitle: "Abstract class **Phalcon\\\\Acl**"\n---\n'), "Abstract class Phalcon\\Acl");
});

test("pageTitle gives null for a page with no title", () => {
  assert.equal(pageTitle("---\ndescription: \"No title\"\n---\n"), null);
  assert.equal(pageTitle("No front matter.\n"), null);
});

test("pageCards takes the title and the address of the stable version, also when a newer version has the page", () => {
  const pages = [page("6.0", "di", "DI (6.0)"), page("5.22", "di", "Dependency Injection"), page("5.21", "di", "DI (5.21)")];

  assert.deepEqual(pageCards(pages, ORDER, "5.22", "crest.phalcon.io"), [
    { address: "crest.phalcon.io/latest/di", file: "og/di.png", title: "Dependency Injection" },
  ]);
});

test("pageCards takes the newest version that has the page when the stable version does not", () => {
  const pages = [page("3.4", "volt", "Volt (3.4)"), page("6.0", "volt", "Volt (6.0)"), page("3.4", "old", "Old")];

  assert.deepEqual(pageCards(pages, ORDER, "5.22", "crest.phalcon.io"), [
    { address: "crest.phalcon.io/3.4/old", file: "og/old.png", title: "Old" },
    { address: "crest.phalcon.io/6.0/volt", file: "og/volt.png", title: "Volt (6.0)" },
  ]);
});

test("pageCards gives one card for each page name, in the order of the files, also in a folder", () => {
  const pages = [page("5.22", "api/phalcon_acl", "Phalcon\\Acl"), page("5.21", "api/phalcon_acl", "Acl"), page("5.22", "acl", "ACL")];

  assert.deepEqual(pageCards(pages, ORDER, "5.22", "crest.phalcon.io").map((card) => card.file), ["og/acl.png", "og/api/phalcon_acl.png"]);
});

test("pageSlug gives the page id of Astro: the file with no extension, and a folder for its index", () => {
  assert.equal(pageSlug("di.mdx"), "di");
  assert.equal(pageSlug("api/phalcon_acl.md"), "api/phalcon_acl");
  assert.equal(pageSlug("api/index.mdx"), "api");
});

test("pageSlug gives the page id in lowercase, as the slugger of Astro", () => {
  assert.equal(pageSlug("Tutorial/Vokuro.md"), "tutorial/vokuro");
  assert.equal(pageSlug("Api/Index.mdx"), "api");
});

test("pageTitle reads a plain title and a title in single quotes", () => {
  // AGENT.md shows a plain title; YAML allows each of the three forms.
  assert.equal(pageTitle("---\ntitle: My page\n---\n"), "My page");
  assert.equal(pageTitle("---\ntitle: 'It''s here'\n---\n"), "It's here");
});

test("pageTitle reads a title with spaces after it, and a file with CRLF line ends", () => {
  assert.equal(pageTitle('---\r\ntitle: "My page"  \r\n---\r\n'), "My page");
});

test("pageTitle decodes the YAML escapes of a title in double quotes", () => {
  assert.equal(pageTitle('---\ntitle: "A \\x41 \\u00e9 \\"q\\""\n---\n'), 'A A é "q"');
});

test("cardPage puts the fields into the template, with the characters of HTML escaped", () => {
  const template = "{{kicker}}|{{name}}|{{tagline}}|{{text}}|{{pills}}|{{address}}|{{tokens}}|{{falcon}}";
  const card = { address: "crest.phalcon.io/latest/a", title: 'A & B <C> "D" Phalcon\\E' };

  assert.equal(
    cardPage(template, card, { falcon: "F", tokens: "T" }, CARD),
    'Phalcon · Crest|A &amp; B &lt;C&gt; &quot;D&quot; Phalcon\\<wbr>E||The documentation of Phalcon Crest.|'
      + '<span class="pill">crest.phalcon.io</span>|crest.phalcon.io/latest/a|T|F',
  );
});

test("cardFits: a name that fits, with the pills 24px above the address, fits", () => {
  assert.equal(cardFits(FITS), true);
});

test("cardFits: pills less than 24px above the address do not fit", () => {
  assert.equal(cardFits({ ...FITS, pillsBottom: 531 }), false);
});

test("cardFits: a name wider than 600px, or higher than two lines (three at 56px and less), does not fit", () => {
  assert.equal(cardFits({ ...FITS, nameWidth: 601 }), false);
  assert.equal(cardFits({ ...FITS, nameHeight: 203 }), false);
  assert.equal(cardFits({ ...FITS, nameHeight: 177, size: 56 }), true);
  assert.equal(cardFits({ ...FITS, nameHeight: 177, size: 58 }), false);
});

test("cardPage puts the fit rule into the page, and the rule works there", () => {
  const page = cardPage("{{fits}}", { address: "a", title: "t" }, { falcon: "F", tokens: "T" }, CARD);
  const rule = new Function(`return (${page});`)();

  assert.equal(rule(FITS), true);
  assert.equal(rule({ ...FITS, pillsBottom: 531 }), false);
});

test("the stop message of a card shows the measures with at most one decimal", () => {
  const box = { addressTop: 560, nameHeight: 303.59375, nameWidth: 600, pillsBottom: 534.671875, size: 56 };

  assert.equal(
    fitMessage("og/long.png", box),
    "og/long.png: the card does not fit (the name 600x303.6px at 56px; the pills end at 534.7px, the address starts at 560px)",
  );
});
