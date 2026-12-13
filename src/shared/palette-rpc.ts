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
