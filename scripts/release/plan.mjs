import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import semanticRelease from "semantic-release";

// Even a dry run probes push access. Use a disposable local remote so the
// build runner can stay read-only and never needs a GitHub write token.
const remote = join(process.env.RUNNER_TEMP, "plan.git");
execFileSync("git", ["clone", "--bare", "--shared", ".", remote]);
const config = JSON.parse(readFileSync(".releaserc.json", "utf8"));
const analyzer = config.plugins.find(
	(plugin) => plugin[0] === "@semantic-release/commit-analyzer",
);
if (!analyzer) throw new Error("Missing release rules");
const result = await semanticRelease({
	dryRun: true,
	repositoryUrl: remote,
	plugins: [analyzer],
});
if (result) {
	const version = result.nextRelease.version;
	if (!/^\d+\.\d+\.\d+$/.test(version))
		throw new Error("Invalid stable version");
	appendFileSync(process.env.GITHUB_OUTPUT, `version=${version}\n`);
}
