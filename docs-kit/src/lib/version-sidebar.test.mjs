import { test } from "node:test";
import assert from "node:assert/strict";
import { allSidebars, buildVersionSidebar, versionBreadcrumbs } from "./version-sidebar.mjs";

const indexed = [
  { entry: { id: "introduction" }, title: "Introduction", url: "/5.9/introduction/" },
  { entry: { id: "acl" }, title: "Access Control Lists (ACL)", url: "/5.9/acl/" },
  { entry: { id: "application-micro" }, title: "Micro Applications", url: "/5.9/application-micro/" },
];

const items = [
  { label: "Home", collapsed: true, items: ["introduction", "quill"] },
  {
    label: "Core",
    collapsed: true,
    items: [
      { label: "Micro", link: "/5.9/application-micro/" },
      { label: "ADR", collapsed: true, items: ["adr", "adr-actions"] },
      { label: "Datamapper", link: "/5.9/datamapper/" },
    ],
  },
  "acl",
  { label: "Blog", link: "https://blog.phalcon.io/" },
];

test("pages the version does not have are dropped, empty groups too", () => {
  const tree = buildVersionSidebar(items, indexed, "/5.9/acl");
  assert.deepEqual(
    tree.map((item) => [item.type, item.label]),
    [["group", "Home"], ["group", "Core"], ["link", "Access Control Lists (ACL)"], ["external", "Blog"]],
  );
  assert.deepEqual(tree[0].children.map((c) => c.label), ["Introduction"]);
  assert.deepEqual(tree[1].children.map((c) => [c.type, c.label]), [["link", "Micro"]]);
});

test("the current page is marked and groups keep their collapsed flag", () => {
  const tree = buildVersionSidebar(items, indexed, "/5.9/application-micro/");
  assert.equal(tree[1].collapsed, true);
  assert.equal(tree[1].children[0].isCurrent, true);
  assert.equal(tree[2].isCurrent, false);
  // The rail links slashless, whatever form the config carries.
  assert.equal(tree[2].href, "/5.9/acl");
});

test("the sidebar for nimbus has the links of all versions, and a bare name gets the version", () => {
  const sidebars = {
    6: [{ label: "Core", collapsed: true, items: ["adr", { label: "Tests", items: ["unit"] }] }],
    5.9: [{ label: "Services", items: [{ label: "ADR", link: "/5.9/adr/" }] }, { label: "Blog", link: "https://blog.phalcon.io/" }],
  };

  assert.deepEqual(allSidebars(["6", "5.9"], sidebars), [
    { label: "Core", collapsed: true, items: [{ label: "adr", link: "/6/adr" }, { label: "Tests", items: [{ label: "unit", link: "/6/unit" }] }] },
    { label: "Services", items: [{ label: "ADR", link: "/5.9/adr/" }] },
    { label: "Blog", link: "https://blog.phalcon.io/" },
  ]);
});

test("the breadcrumbs start at the introduction of the version, and keep the groups and the label of the sidebar", () => {
  const trail = [{ label: "Home", href: "/" }, { label: "Core" }, { label: "Micro", href: "/5.9/application-micro/" }];

  assert.deepEqual(versionBreadcrumbs(trail, "5.9", indexed), [
    { label: "Home", href: "/5.9/introduction" },
    { label: "Core" },
    { label: "Micro", href: "/5.9/application-micro/" },
  ]);
});

test("a page that the sidebar names with a bare name shows its title", () => {
  const trail = [{ label: "Home", href: "/" }, { label: "acl", href: "/5.9/acl" }];

  assert.deepEqual(versionBreadcrumbs(trail, "5.9", indexed).at(-1), { label: "Access Control Lists (ACL)", href: "/5.9/acl" });
});

test("the breadcrumbs have no version number", () => {
  // The trail of nimbus for a page in no sidebar comes from its address.
  for (const href of ["/5.9", "/5.9/"]) {
    const trail = [{ label: "Home", href: "/" }, { label: "5.9", href }, { label: "Static Analysis", href: "/5.9/static-analysis" }];

    assert.deepEqual(versionBreadcrumbs(trail, "5.9", indexed).map((crumb) => crumb.label), ["Home", "Static Analysis"]);
  }
});

test("the breadcrumbs leave out a group with the name Home, but not a page with this name", () => {
  const group = [{ label: "Home", href: "/" }, { label: "Home" }, { label: "Contributing" }, { label: "Pull Requests", href: "/5.9/pull" }];
  const page = [{ label: "Home", href: "/" }, { label: "Home", href: "/5.9/home" }];

  assert.deepEqual(versionBreadcrumbs(group, "5.9", indexed).map((crumb) => crumb.label), ["Home", "Contributing", "Pull Requests"]);
  assert.deepEqual(versionBreadcrumbs(page, "5.9", indexed).map((crumb) => crumb.href), ["/5.9/introduction", "/5.9/home"]);
});
