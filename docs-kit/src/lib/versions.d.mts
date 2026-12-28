/**
 * The version values of src/lib/site.mjs of a site. `PRERELEASES` is an
 * object, not a record: TypeScript gives `export const PRERELEASES = {};` of
 * a site with no pre-release the type `{}`, which has no index signature.
 */
export interface VersionValues {
  SITE_TITLE: string;
  PRODUCT_NAME?: string;
  STABLE_VERSIONS: readonly string[];
  PRERELEASES: object;
  DEPRECATED: readonly string[];
}

export function productName(values: { SITE_TITLE: string; PRODUCT_NAME?: string }): string;
export function stableVersion(values: Pick<VersionValues, "STABLE_VERSIONS">): string;
export function versionTag(version: string, values: Pick<VersionValues, "STABLE_VERSIONS" | "PRERELEASES">): string | undefined;
export function indexedVersions(versions: string[], groups: { slug: string; kind: string; hidden: boolean }[]): string[];
export function llmsVersions(versions: string[], values: Omit<VersionValues, "SITE_TITLE">): { version: string; label: string }[];
export function versionBanner(version: string, values: VersionValues): { content: string; type: "caution" } | null;
