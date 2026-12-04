import type { AstroIntegration, AstroUserConfig } from "astro";

/** The settings of a site, as its astro.config.ts gives them. */
export interface DocsSiteSettings {
  /** The folder of the site: `new URL("./", import.meta.url)`. */
  root: URL;
  /** The module src/lib/site.mjs of the site. */
  values: Record<string, any>;
  /** The module src/versions.generated.mjs of the site. */
  generated: { versions: string[]; sidebars: Record<string, any>; redirects: Record<string, string> };
  /** The module src/lib/design-checks.mjs of the site (the live design tools). */
  tools: { resolveToken: (css: string, name: string) => string | null };
}

export function nimbusConfig(settings: DocsSiteSettings): any;
export const nimbusOptions: any;
export function defineDocsSite(settings: DocsSiteSettings, nimbusIntegration: AstroIntegration): AstroUserConfig;
