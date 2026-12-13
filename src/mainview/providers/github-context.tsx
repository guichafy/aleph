import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useState,
} from "react";
import { useSettings } from "../settings/settings-context";
import type { CustomFilter, GitHubSubType } from "./github/types";

interface GitHubContextValue {
	activeSubType: GitHubSubType;
	setSubType: (s: GitHubSubType) => void;
	customFilters: CustomFilter[];
	lastSearchCached: boolean | null;
	setLastSearchCached: (cached: boolean | null) => void;
}

const GitHubContext = createContext<GitHubContextValue | null>(null);

const DEFAULT_SUBTYPE: GitHubSubType = { kind: "native", type: "repos" };

export function GitHubProvider({ children }: { children: ReactNode }) {
	const { settings } = useSettings();
	const customFilters = useMemo(
		() => settings?.github?.customFilters ?? [],
		[settings],
	);
	const [activeSubType, setActiveSubType] =
		useState<GitHubSubType>(DEFAULT_SUBTYPE);
	const [lastSearchCached, setLastSearchCached] = useState<boolean | null>(
		null,
	);

	// Se o filtro ativo foi deletado, volta ao default
	useEffect(() => {
		if (activeSubType.kind !== "custom") return;
		const stillExists = customFilters.some(
			(f) => f.id === activeSubType.filter.id,
		);
		if (!stillExists) setActiveSubType(DEFAULT_SUBTYPE);
	}, [activeSubType, customFilters]);

	const setSubType = useCallback((s: GitHubSubType) => {
		setActiveSubType(s);
	}, []);

	return (
		<GitHubContext.Provider
			value={{
				activeSubType,
				setSubType,
				customFilters,
				lastSearchCached,
				setLastSearchCached,
			}}
		>
			{children}
		</GitHubContext.Provider>
	);
}

export function useGitHub() {
	const ctx = useContext(GitHubContext);
	if (!ctx) throw new Error("useGitHub must be used within GitHubProvider");
	return ctx;
}
