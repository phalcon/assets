import type { AstroIntegration, AstroUserConfig } from "astro";

/** The extension of a site (src/lib/extend.mjs): each part is optional. A path starts at src/ of the site. */
export interface SiteExtension {
  /** The MDX components of the site: the name and the path of the file. */
  components?: Record<string, string>;
  /** Transforms of the Markdown tree, after the ones of the kit. */
  hastPlugins?: any[];
  /** The Markdown form of a component for the copies of the pages (index.md). */
  markdownComponents?: Record<string, { revision: string; render: (context: any) => string }>;
  /** Lines of _redirects, after the rules of the kit. */
  redirectRules?: (versions: string[]) => string[];
  /** Page redirects: the old address and the new one. */
  redirects?: Record<string, string>;
  /** Scripts of the version pages. */
  scripts?: string[];
  /** Stylesheets of the version pages, after the styles of the kit. */
  styles?: string[];
}

/** The settings of a site, as its astro.config.ts gives them. */
export interface DocsSiteSettings {
  /** The folder of the site: `new URL("./", import.meta.url)`. */
  root: URL;
  /** The module src/lib/site.mjs of the site. */
  values: Record<string, any>;
  /** The module src/versions.generated.mjs of the site. */
  generated: { versions: string[]; sidebars: Record<string, any>; redirects: Record<string, string>; extension: SiteExtension };
  /** The module src/lib/design-checks.mjs of the site (the live design tools). */
  tools: { resolveToken: (css: string, name: string) => string | null };
}

export function nimbusConfig(settings: DocsSiteSettings): any;
export function nimbusOptions(settings: DocsSiteSettings): any;
export function defineDocsSite(settings: DocsSiteSettings, nimbusIntegration: AstroIntegration): AstroUserConfig;
