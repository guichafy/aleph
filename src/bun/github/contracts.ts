import type { ConnectionMode, RepositoryInfo } from "../../shared/github-rpc";
export interface Connection {
	mode: ConnectionMode;
	generation: number;
	token: string | null;
	login?: string;
}
export interface RemoteRepo extends RepositoryInfo {
	id: string;
}
export interface LocalRepo {
	id: string;
	fullName: string;
	path: string;
}
export interface ProjectTarget {
	id: string;
	fullName: string;
	path?: string;
}
export interface ProjectDependencies {
	choose: (start: string) => Promise<string | null>;
	connection: () => Promise<Connection>;
	verifyRemote: (c: Connection, target: ProjectTarget) => Promise<void>;
}
