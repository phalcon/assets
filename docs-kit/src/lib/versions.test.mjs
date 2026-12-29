import assert from "node:assert/strict";
import { test } from "node:test";

import { indexedVersions, llmsVersions, productName, stableVersion, versionBanner, versionTag } from "./versions.mjs";

/** The version values of a site, as src/lib/site.mjs of a site has them. */
function siteValues(stable, prereleases = {}, deprecated = [], title = "Phalcon Crest") {
  return { SITE_TITLE: title, STABLE_VERSIONS: stable, PRERELEASES: prereleases, DEPRECATED: deprecated };
}

test("the stable version is the first of the stable releases", () => {
  assert.equal(stableVersion(siteValues(["6.0", "5.20"])), "6.0");
});

test("the banners name the site title", () => {
  assert.match(
    versionBanner("6.0", siteValues(["5.0"], { "6.0": "in development" })).content,
    /documentation for Phalcon Crest <strong>6\.0<\/strong>/,
  );
  assert.match(versionBanner("4.0", siteValues(["5.0"])).content, /documentation for Phalcon Crest <strong>4\.0<\/strong>/);
});

test("the banner names the title of another site", () => {
  const values = siteValues(["5.0"], { "6.0": "alpha" }, ["4.0"], "Phalcon Migrations");

  assert.ok(versionBanner("6.0", values).content.includes("Phalcon Migrations <strong>6.0</strong> (alpha)"));
});

test("the product name is PRODUCT_NAME, or the title of the site", () => {
  assert.equal(productName({ SITE_TITLE: "Phalcon Crest" }), "Phalcon Crest");
  assert.equal(productName({ SITE_TITLE: "Phalcon Crest", PRODUCT_NAME: "" }), "Phalcon Crest");
  assert.equal(productName({ SITE_TITLE: "Phalcon Documentation", PRODUCT_NAME: "Phalcon" }), "Phalcon");
});

test("the banners name the product, not the title of its documentation", () => {
  const values = { ...siteValues(["5"], { "7": "alpha" }, [], "Phalcon Documentation"), PRODUCT_NAME: "Phalcon" };

  assert.match(versionBanner("4", values).content, /documentation for Phalcon <strong>4<\/strong>/);
  assert.match(versionBanner("7", values).content, /documentation for Phalcon <strong>7<\/strong> \(alpha\)/);
});

test("stable versions have no banner; others point to the stable release", () => {
  const prereleases = { "6.0": "beta" };
  assert.equal(versionBanner("5.20", siteValues(["5.20"], prereleases)), null);
  const older = versionBanner("5.19", siteValues(["5.20"], prereleases));
  assert.equal(older.type, "caution");
  assert.match(older.content, /The current stable release is <a href="\/5.20">5.20<\/a>/);
  const beta = versionBanner("6.0", siteValues(["5.20"], prereleases));
  assert.equal(beta.type, "caution");
  assert.match(beta.content, /6.0<\/strong> \(beta\)\. <a href="\/5.20">5.20<\/a> remains/);
});

test("with two stable releases, an older 5.x points to 5.20 and nothing shows on either stable", () => {
  const values = siteValues(["6.0", "5.20"]);
  assert.equal(versionBanner("6.0", values), null);
  assert.equal(versionBanner("5.20", values), null);
  assert.match(versionBanner("5.19", values).content, /<a href="\/5.20">5.20<\/a>/);
  assert.match(versionBanner("4.2", values).content, /<a href="\/6.0">6.0<\/a>/);
});

test("a deprecated version has no banner of ours; nimbus shows its own", () => {
  assert.equal(versionBanner("3.4", siteValues(["5.20"], {}, ["3.4"])), null);
  assert.match(versionBanner("3.4", siteValues(["5.20"])).content, /<a href="\/5.20">5.20<\/a>/);
});

test("picker tags: latest for the first stable, stable for the others, the pre-release tag otherwise", () => {
  assert.equal(versionTag("6.0", siteValues(["6.0", "5.20"])), "latest");
  assert.equal(versionTag("5.20", siteValues(["6.0", "5.20"])), "stable");
  assert.equal(versionTag("5.19", siteValues(["6.0", "5.20"])), undefined);
  assert.equal(versionTag("7.0", siteValues(["6.0", "5.20"], { "7.0": "alpha" })), "alpha");
});

test("llms.txt versions: the first stable version first, then the others newest first, with their tags", () => {
  const versions = ["6.0", "5.22", "5.21", "4.2", "3.4"];
  assert.deepEqual(llmsVersions(versions, siteValues(["5.22"], { "6.0": "RC" }, ["4.2", "3.4"])), [
    { version: "5.22", label: "5.22 (latest)" },
    { version: "6.0", label: "6.0 (RC)" },
    { version: "5.21", label: "5.21" },
    { version: "4.2", label: "4.2 (deprecated)" },
    { version: "3.4", label: "3.4 (deprecated)" },
  ]);
});

test("llms.txt versions: the other stable versions get the stable tag", () => {
  assert.deepEqual(llmsVersions(["6.0", "5.22", "5.21"], siteValues(["6.0", "5.22"])), [
    { version: "6.0", label: "6.0 (latest)" },
    { version: "5.22", label: "5.22 (stable)" },
    { version: "5.21", label: "5.21" },
  ]);
});

test("llms.txt versions: only the versions with an index group that is not hidden, in the order of versions", () => {
  const groups = [
    { slug: "3.4", kind: "version", hidden: false },
    { slug: "5.21", kind: "version", hidden: true },
    { slug: "5.22", kind: "version", hidden: false },
    { slug: "6.0", kind: "secondary", hidden: false },
    { slug: "guide", kind: "primary", hidden: false },
  ];
  assert.deepEqual(indexedVersions(["6.0", "5.22", "5.21", "3.4"], groups), ["5.22", "3.4"]);
});

test("llms.txt versions: a stable version with no index is not listed", () => {
  assert.deepEqual(llmsVersions(["6.0", "5.21"], siteValues(["5.22"], { "6.0": "RC" })), [
    { version: "6.0", label: "6.0 (RC)" },
    { version: "5.21", label: "5.21" },
  ]);
});

test("a site with one stable version: no banner, and the latest tag in llms.txt", () => {
  const values = siteValues(["1.0"]);
  assert.equal(versionBanner("1.0", values), null);
  assert.deepEqual(
    llmsVersions(["1.0"], values).map((entry) => entry.label),
    ["1.0 (latest)"],
  );
});
