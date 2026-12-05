/**
 * The release notes of a kit version: its section of docs-kit/CHANGELOG.md,
 * without the heading. The release workflow (docs-kit-release.yml) gives them
 * to the release of the kit tag.
 *
 *   node docs-kit/scripts/release-notes.mjs <version>
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { releases } from "./changelog.mjs";

const CHANGELOG = fileURLToPath(new URL("../CHANGELOG.md", import.meta.url));

/** The section of a version without its heading, then the link definitions; null when the changelog has no section for the version. */
export function releaseNotes(text, version) {
  const release = releases(text, "docs-kit/CHANGELOG.md").find(({ name }) => name === version);
  if (release === undefined) {
    return null;
  }

  const body = release.lines.slice(1).join("\n").trim();
  const definitions = release.definitions.length > 0 ? `\n\n${release.definitions.join("\n")}` : "";

  return `${body}${definitions}\n`;
}

function main([version]) {
  const notes = releaseNotes(readFileSync(CHANGELOG, "utf8"), version);
  if (notes === null) {
    console.error(`no section for ${version} in docs-kit/CHANGELOG.md`);

    return 1;
  }

  process.stdout.write(notes);

  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
