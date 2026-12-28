import assert from "node:assert/strict";
import { test } from "node:test";

import { sinceLabel, sinceMarkdown, sinceProblems } from "./since.mjs";

test("sinceLabel gives the text of the marker", () => {
  assert.equal(sinceLabel({ v: "6.1" }), "6.1+");
  assert.equal(sinceLabel({ v: "6.1", type: "changed" }), "Changed in 6.1");
});

test("sinceLabel stops for a wrong version or type", () => {
  assert.throws(() => sinceLabel({ v: "6" }), /version/);
  assert.throws(() => sinceLabel({ v: "6.1.0" }), /version/);
  assert.throws(() => sinceLabel({}), /version/);
  assert.throws(() => sinceLabel({ v: "6.1", type: "fixed" }), /type/);
});

test("sinceMarkdown gives the marker in the Markdown copy", () => {
  assert.equal(sinceMarkdown({ attrs: { v: "6.1" }, children: "" }), "(6.1+)");
  assert.equal(sinceMarkdown({ attrs: { v: "6.1", type: "changed" }, children: "" }), "(Changed in 6.1)");
});

test("sinceProblems finds a marker that the folder cannot have", () => {
  const list = [
    { version: "6.9", date: "2026-01-01", php: "" },
    { version: "6.10", date: "2026-02-01", php: "" },
    { version: "6.11.0RC1", date: "2026-03-01", php: "", status: "preview" },
  ];

  assert.deepEqual(sinceProblems('<Since v="6.10" /> a <Since v="6.9" type="changed" /> b', "6", { releases: list }), []);
  assert.deepEqual(sinceProblems("no marker", "6", { releases: list }), []);
  assert.equal(sinceProblems('<Since v="6.11" />', "6", { releases: list }).length, 1, "not released");
  assert.equal(sinceProblems('<Since v="5.24" />', "6", { releases: list }).length, 1, "other major");
  assert.equal(sinceProblems('<Since v="six" />', "6", { releases: list }).length, 1, "no version");
  assert.equal(sinceProblems('<Since v="6.9" type="fixed" />', "6", { releases: list }).length, 1, "no type");
});

test("a folder with a minor refuses only a marker that is newer than the folder", () => {
  assert.deepEqual(sinceProblems('<Since v="4.0" /> a <Since v="6.0" type="changed" /> b', "6.0"), []);
  assert.deepEqual(sinceProblems('<Since v="5.10" />', "5.9"), ['<Since v="5.10" /> is newer than the folder 5.9']);
  assert.deepEqual(sinceProblems('<Since v="3.0" />', "2.2"), ['<Since v="3.0" /> is newer than the folder 2.2']);
});

test("a folder with only a major refuses another major, and with no list of releases it takes each minor", () => {
  assert.deepEqual(sinceProblems('<Since v="5.24" />', "6"), ['<Since v="5.24" /> is not a version of v6']);
  assert.deepEqual(sinceProblems('<Since v="6.99" />', "6"), []);
});
