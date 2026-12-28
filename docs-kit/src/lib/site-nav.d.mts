export const links: { label: string; href: string }[];
export const menus: { label: string; items: { label: string; href: string }[] }[];
export const download: string;
export const github: string;
export const MARK_NAME: RegExp;
export function navTitle(values: { SITE_TITLE: string; SITE_NAV_TITLE?: string }): string;
/** The values of a site: `SITE_MARK` is optional, so a site without it passes its values too. */
export function siteMark(values: object): string | null;
export function siteImages(values: object): string[];
