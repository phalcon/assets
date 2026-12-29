/** The rail of a version: the sidebar of src/sidebar/<version>.mjs of the site, with the pages that the version has. */
export function buildVersionSidebar(items: unknown, indexed: unknown[], currentSlug: string): any;

/** The one sidebar that nimbus gets: the sidebars of all versions. */
export function allSidebars(versions: string[], sidebars: Record<string, any>): any[];

/** The breadcrumbs of a page of a version, from the ones of nimbus (getBreadcrumbs). */
export function versionBreadcrumbs(trail: { label: string; href?: string }[], version: string, indexed: unknown[]): { label: string; href?: string }[];
