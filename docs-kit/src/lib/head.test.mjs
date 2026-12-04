import assert from "node:assert/strict";
import { test } from "node:test";

import { googleAnalytics, iconHead } from "./head.mjs";

test("analytics head elements carry the measurement id", () => {
  const head = googleAnalytics("G-TEST");
  assert.equal(head.length, 2);
  assert.equal(head[0].attrs.src, "https://www.googletagmanager.com/gtag/js?id=G-TEST");
  assert.match(head[1].content, /gtag\('config', 'G-TEST'\)/);
  assert.deepEqual(googleAnalytics(""), []);
});

test("the icon head elements link the copies of phalcon/assets, with the browser bar color", () => {
  // nimbus writes the SVG icon itself, from public/favicon.svg. The ICO has sizes="32x32", so that Chrome takes the
  // SVG when it can.
  assert.deepEqual(iconHead("the-color"), [
    { tag: "link", attrs: { rel: "icon", href: "/favicon.ico", sizes: "32x32" } },
    { tag: "link", attrs: { rel: "apple-touch-icon", href: "/apple-touch-icon.png" } },
    { tag: "link", attrs: { rel: "manifest", href: "/site.webmanifest" } },
    { tag: "meta", attrs: { name: "theme-color", content: "the-color" } },
  ]);
});

test("the icon head elements need a browser bar color", () => {
  assert.throws(() => iconHead(null), /--ph-dark-bg/);
});
