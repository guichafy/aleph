export type ConnectionMode = "public" | "gh" | "token";
export interface ConnectionStatus {
	mode: ConnectionMode;
	login?: string;
	ghLogin?: string;
	ghInstalled: boolean;
	hasToken: boolean;
	notice?: string;
	generation: number;
}
export type AccountAction = ConnectionMode | "login" | "install";
export type RepoScope =
	{ kind: "all" | "stars" | "local" } | { kind: "org" | "list"; value: string };
export interface RepoSearch {
	scope: RepoScope;
	query: string;
	cursor?: string;
}
export interface RepoChoices {
	kind: "org" | "list";
	cursor?: string;
}
export interface Page<T> {
	items: T[];
	cursor?: string;
}
export interface RepoChoice {
	value: string;
	label: string;
}
export interface RepositoryInfo {
	fullName: string;
	description: string;
	language: string;
	stars: number;
	private: boolean;
	branch: string;
	updatedAt: string;
}
export interface RepoRow {
	id: string;
	ref: string;
	name: string;
	path?: string;
	info?: RepositoryInfo;
}
export interface RepoPreview {
	readme: string;
	truncated?: boolean;
	info?: RepositoryInfo;
}
export type ProjectAction = "clone" | "link" | "open" | "finder" | "unlink";
export interface PreparedProject {
	ticket: string;
	path: string;
	kind: "clone" | "link";
	replaces?: string;
}
export interface CloneState {
	id: string;
	path: string;
	state: "running" | "done" | "error";
	message: string;
}
export interface RepositorySettings {
	scope?: RepoScope["kind"];
	/** Only named organization/list defaults are tied to a login. */
	scopeLogin?: string;
	organization?: string;
	list?: string;
	directory?: string;
	editor?: "vscode" | "finder";
}

export function repositorySettingsFor(
	settings: RepositorySettings = {},
	login?: string,
): RepositorySettings {
	// Older settings did not record the login. Keep them usable until the
	// user chooses a named scope again. Access is still verified by GitHub.
	if (
		!settings.scopeLogin ||
		settings.scopeLogin.toLowerCase() === login?.toLowerCase()
	)
		return settings;
	const { scope, directory, editor } = settings;
	return {
		scope: scope === "org" || scope === "list" ? "all" : scope,
		directory,
		editor,
	};
}

export function validateRepositorySettings(value: unknown): {
	repositories?: RepositorySettings;
} {
	if (!value || typeof value !== "object") return {};
	const { scope, scopeLogin, organization, list, directory, editor } =
		value as Partial<Record<keyof RepositorySettings, unknown>>;
	const repositories: RepositorySettings = {};
	if (typeof scopeLogin === "string" && /^[a-z0-9_-]{1,100}$/i.test(scopeLogin))
		repositories.scopeLogin = scopeLogin;
	if (
		scope === "all" ||
		scope === "local" ||
		scope === "stars" ||
		scope === "org" ||
		scope === "list"
	)
		repositories.scope = scope;
	if (
		typeof organization === "string" &&
		/^[a-z0-9][a-z0-9-]{0,38}$/i.test(organization)
	)
		repositories.organization = organization;
	if (typeof list === "string" && list.length <= 512 && list.trim())
		repositories.list = list;
	if (
		typeof directory === "string" &&
		directory.startsWith("/") &&
		directory.length <= 4096 &&
		!directory.includes("\0")
	)
		repositories.directory = directory;
	if (editor === "vscode" || editor === "finder") repositories.editor = editor;
	return { repositories };
}

export type GitHubRequests = {
	githubChooseDirectory: {
		params: Record<string, never>;
		response: string | null;
	};
	githubConnection: {
		params: { action?: AccountAction };
		response: ConnectionStatus;
	};
	githubRepositories: {
		params: RepoSearch & { generation: number };
		response: Page<RepoRow>;
	};
	githubChoices: {
		params: RepoChoices & { generation: number };
		response: Page<RepoChoice>;
	};
	githubPreview: { params: { ref: string }; response: RepoPreview };
	githubReadmeImage: {
		params: { ref: string; path: string };
		response: string | null;
	};
	githubProject: {
		params: { ref: string; action: ProjectAction };
		response: PreparedProject | null;
	};
	githubConfirmProject: {
		params: { ticket: string };
		response: CloneState | null;
	};
	githubCloneState: {
		params: { cancel?: string };
		response: CloneState | null;
	};
};
