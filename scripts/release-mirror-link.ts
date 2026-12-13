import { pagesOrigin, pagesPath } from "../site/repository.mjs";

// semantic-release appends stdout to the notes before publishing the release.
const version = process.argv[2];
const zip = `aleph-${version}-macos-arm64.zip`;
console.log(
	`**Download direto (mirror GitHub Pages):** ${pagesOrigin}${pagesPath}/v${version}/${zip}`,
);
