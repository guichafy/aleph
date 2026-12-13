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
export type GitHubRequests = {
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
