/** The version values of src/lib/site.mjs of a site. */
export interface VersionValues {
  SITE_TITLE: string;
  STABLE_VERSIONS: string[];
  PRERELEASES: Record<string, string>;
  DEPRECATED: string[];
}

export function stableVersion(values: Pick<VersionValues, "STABLE_VERSIONS">): string;
export function versionTag(version: string, values: Pick<VersionValues, "STABLE_VERSIONS" | "PRERELEASES">): string | undefined;
export function indexedVersions(versions: string[], groups: { slug: string; kind: string; hidden: boolean }[]): string[];
export function llmsVersions(versions: string[], values: Omit<VersionValues, "SITE_TITLE">): { version: string; label: string }[];
export function versionBanner(version: string, values: VersionValues): { content: string; type: "caution" } | null;
