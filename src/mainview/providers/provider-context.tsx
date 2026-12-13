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
import { PLUGIN_REGISTRY } from "./registry";
import type { SearchProvider } from "./types";

interface ProviderContextValue {
	providers: SearchProvider[];
	activeProvider: SearchProvider;
	activeIndex: number;
	setIndex: (i: number) => void;
	cycleNext: () => void;
	cyclePrev: () => void;
}

const ProviderContext = createContext<ProviderContextValue | null>(null);

export function ProviderContextProvider({ children }: { children: ReactNode }) {
	const { enabledOrder } = useSettings();

	const providers = useMemo<SearchProvider[]>(() => {
		return enabledOrder
			.map((id) => PLUGIN_REGISTRY[id])
			.filter((p): p is SearchProvider => Boolean(p));
	}, [enabledOrder]);

	// Until a tab is explicitly selected, follow the first persisted provider.
	// Resolve synchronously so removing the last tab never unmounts Settings.
	const [selection, setSelection] = useState<{
		id: string;
		index: number;
	} | null>(null);
	const position = providers.findIndex(
		(provider) => provider.id === selection?.id,
	);
	const activeIndex =
		position >= 0
			? position
			: Math.max(0, Math.min(selection?.index ?? 0, providers.length - 1));
	const activeProvider = providers[activeIndex];
	const setIndex = useCallback(
		(index: number) => {
			if (providers[index]) setSelection({ id: providers[index].id, index });
		},
		[providers],
	);
	useEffect(() => {
		if (!selection) return;
		if (!activeProvider) setSelection(null);
		else if (
			selection.id !== activeProvider.id ||
			selection.index !== activeIndex
		)
			setIndex(activeIndex);
	}, [selection, activeProvider, activeIndex, setIndex]);
	const cycle = useCallback(
		(step: number) => {
			if (!providers.length) return;
			setSelection((previous) => {
				const index =
					((previous?.index ?? 0) + step + providers.length) % providers.length;
				return { id: providers[index].id, index };
			});
		},
		[providers],
	);
	const cycleNext = useCallback(() => cycle(1), [cycle]);
	const cyclePrev = useCallback(() => cycle(-1), [cycle]);
	if (!activeProvider) return null;

	return (
		<ProviderContext.Provider
			value={{
				providers,
				activeProvider,
				activeIndex,
				setIndex,
				cycleNext,
				cyclePrev,
			}}
		>
			{children}
		</ProviderContext.Provider>
	);
}

export function useProvider() {
	const ctx = useContext(ProviderContext);
	if (!ctx)
		throw new Error("useProvider must be used within ProviderContextProvider");
	return ctx;
}
