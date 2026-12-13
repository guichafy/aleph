import pkg from "../package.json" with { type: "json" };

// Actions knows the current remote, even on a fork or after a repository rename.
export const REPO =
	process.env.GITHUB_REPOSITORY ??
	new URL(pkg.repository.url).pathname.slice(1).replace(/\.git$/, "");

const [owner, project] = REPO.split("/");
export const pagesOrigin = `https://${owner.toLowerCase()}.github.io`;
export const pagesPath = `/${project}`;
