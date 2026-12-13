import type { FileMatch, HotkeyStatus, PaletteHotkey } from "./local-settings";
export interface AppEntry {
	name: string;
	path: string;
	usageId?: string;
}
export interface BookmarkEntry {
	name: string;
	url: string;
	usageId?: string;
}
export interface UsageScore {
	frequency: number;
	affinity: number;
}
export interface PaletteUsage {
	enabled: boolean;
	scores: Record<string, UsageScore>;
}

export type PaletteRequests = {
	getPaletteHotkey: { params: void; response: HotkeyStatus };
	setPaletteHotkey: { params: { key: PaletteHotkey }; response: HotkeyStatus };
	searchLocalFiles: {
		params: { requestId: string; term: string };
		response: FileMatch[];
	};
	cancelLocalFiles: { params: { requestId: string }; response: boolean };
	openLocalFile: { params: { id: string; reveal: boolean }; response: boolean };
	listApps: { params: void; response: AppEntry[] };
	listChromeBookmarks: {
		params: void;
		response: { bookmarks: BookmarkEntry[] };
	};
	revealApp: { params: { path: string }; response: boolean };
	paletteUsage: { params: { abbreviation: string }; response: PaletteUsage };
	recordPaletteUse: {
		params: { id: string; abbreviation: string };
		response: boolean;
	};
	configurePaletteUsage: {
		params: { enabled: boolean } | { clear: true };
		response: boolean;
	};
};
