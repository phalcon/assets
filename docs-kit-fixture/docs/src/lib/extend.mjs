/**
 * The extension of the fixture site: one of each part that the kit reads, so
 * that the build proves each one (README of the kit, "The extension of a site").
 */

export const components = { Probe: "components/Probe.astro" };

/** A transform that gives each thematic break (---) an attribute. */
export const hastPlugins = [
  {
    name: "probe",
    element: {
      filter: ["hr"],
      visit: (node, context) => context.setProperty(node, "data-probe", "on"),
    },
  },
];

export const markdownComponents = {
  Probe: { revision: "1", render: ({ children }) => `(probe) ${children}` },
};

export const redirectRules = () => ["/zero/*  /0/:splat  302"];

/** `/0/` is also a redirect of the kit: the kit rule stays. */
export const redirects = { "/0/": "/0/other", "/0/old/": "/0/introduction" };

export const scripts = ["scripts/probe.ts"];

export const styles = ["styles/probe.css"];
