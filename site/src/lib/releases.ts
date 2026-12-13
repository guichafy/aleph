import { REPO } from "../../repository.mjs";
// Derived from `site` + `base` in astro.config.mjs (single source of truth).
const PAGES_BASE = `${import.meta.env.SITE.replace(/\/$/, "")}${import.meta.env.BASE_URL.replace(/\/$/, "")}`;

type GitHubAsset = {
	name: string;
	size: number;
};

type GitHubRelease = {
	tag_name: string;
	html_url: string;
	published_at: string | null;
	draft: boolean;
	prerelease: boolean;
	assets: GitHubAsset[];
};

export type ReleaseEntry = {
	version: string;
	publishedAt: string | null;
	htmlUrl: string;
	download: { url: string; size: number } | null;
	prerelease: boolean;
};

export type ReleasesResult = {
	releases: ReleaseEntry[];
	latestVersion: string | null;
	source: "github-api" | "empty";
};

function tagToVersion(tag: string): string | null {
	const m = /^v?(\d+\.\d+\.\d+(?:-[\w.-]+)?)$/.exec(tag.trim());
	return m ? m[1] : null;
}

// Use the same archive for the link, size and home page button. The Pages
// mirror keeps the original file name for older versions.
function macDownload(version: string, assets: GitHubAsset[]): ReleaseEntry["download"] {
	const suffix = `-${version}-macos-arm64.zip`;
	const archive = assets.find((a) => a.name === `aleph${suffix}`) ??
		assets.find((a) => a.name.endsWith(suffix));
	if (!archive) return null;
	return {
		size: archive.size,
		url: `${PAGES_BASE}/v${version}/${encodeURIComponent(archive.name)}`,
	};
}

export async function fetchReleases(limit = 20): Promise<ReleasesResult> {
	const token = process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN;
	const headers: Record<string, string> = {
		Accept: "application/vnd.github+json",
		"X-GitHub-Api-Version": "2022-11-28",
		"User-Agent": "aleph-site",
	};
	if (token) headers.Authorization = `Bearer ${token}`;

	let payload: GitHubRelease[];
	try {
		const res = await fetch(
			`https://api.github.com/repos/${REPO}/releases?per_page=${limit}`,
			{ headers },
		);
		if (!res.ok) {
			console.warn(
				`[releases] GitHub API returned ${res.status}; rendering empty list`,
			);
			return { releases: [], latestVersion: null, source: "empty" };
		}
		payload = (await res.json()) as GitHubRelease[];
	} catch (err) {
		console.warn("[releases] failed to reach GitHub API:", err);
		return { releases: [], latestVersion: null, source: "empty" };
	}

	const entries: ReleaseEntry[] = payload
		.filter((r) => !r.draft)
		.map((r): ReleaseEntry | null => {
			const version = tagToVersion(r.tag_name);
			if (!version) return null;
			return {
				version,
				publishedAt: r.published_at,
				htmlUrl: r.html_url,
				download: macDownload(version, r.assets),
				prerelease: r.prerelease,
			};
		})
		.filter((x): x is ReleaseEntry => x !== null);

	const latestStable = entries.find((e) => !e.prerelease && e.download);
	const latestVersion = latestStable?.version ?? null;

	return { releases: entries, latestVersion, source: "github-api" };
}
