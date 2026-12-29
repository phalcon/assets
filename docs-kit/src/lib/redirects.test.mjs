import assert from "node:assert/strict";
import { test } from "node:test";

import { pageRedirects, redirectLines, staticFirst } from "./redirects.mjs";

test("staticFirst writes the rules without a * first, and each group keeps its order", () => {
  assert.deepEqual(staticFirst(["/b/*  /c/:splat  302", "/z    /y  301", "/a/*  /d  301", "/x    /w/*  302"]), [
    "/z    /y  301",
    "/x    /w/*  302",
    "/b/*  /c/:splat  302",
    "/a/*  /d  301",
  ]);
});

test("with no rules of the site, _redirects has the 4 rules of the kit", () => {
  assert.deepEqual(redirectLines("5.0", ["5.0"]), [
    "/          /5.0/introduction  301",
    "/latest    /5.0/introduction  301",
    "/latest/   /5.0/introduction  301",
    "/latest/*  /5.0/:splat        301",
  ]);
});

test("the rules of the site with no * come before each rule with a *", () => {
  const lines = redirectLines("5", ["6", "5"], (versions) => ["/old/*  /5/:splat  302", ...versions.map((version) => `/${version}/x  /y  301`)]);

  assert.deepEqual(lines.map((line) => line.split(/\s+/)[0]), ["/", "/latest", "/latest/", "/6/x", "/5/x", "/latest/*", "/old/*"]);
});

test("a site with no redirects has the root and the root of each version", () => {
  assert.deepEqual(pageRedirects("5", { "/6": "/6/introduction", "/5": "/5/introduction" }), {
    "/": "/5/introduction",
    "/5": "/5/introduction",
    "/6": "/6/introduction",
  });
});

test("the root of a version has one rule, the rule of the kit, also when the site has it with an end slash", () => {
  assert.deepEqual(pageRedirects("5", { "/5": "/5/introduction" }, { "/": "/5/other", "/5/": "/5/other", "/5/loader/": "/5/autoload" }), {
    "/": "/5/introduction",
    "/5": "/5/introduction",
    "/5/loader/": "/5/autoload",
  });
});
