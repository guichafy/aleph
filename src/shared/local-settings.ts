// Shared by the palette renderer and Bun's settings validator. File search is
// opt-in even when upgrading from a version with no local search preferences.
export interface LocalSettings {
	apps: boolean;
	calc: boolean;
	bookmarks: boolean;
	gh: boolean;
	sess: boolean;
	files: boolean;
	documents: boolean;
	downloads: boolean;
}

export const DEFAULT_LOCAL_SETTINGS: LocalSettings = {
	apps: true,
	calc: true,
	bookmarks: true,
	gh: true,
	sess: true,
	files: false,
	documents: true,
	downloads: true,
};

export function localPreferences(value: unknown): LocalSettings {
	const settings = { ...DEFAULT_LOCAL_SETTINGS };
	if (value && typeof value === "object") {
		for (const key of Object.keys(settings) as (keyof LocalSettings)[]) {
			const flag = (value as Record<string, unknown>)[key];
			if (typeof flag === "boolean") settings[key] = flag;
		}
	}
	return settings;
}

// Stable identifiers on disk. Native code translates the bit mask to Carbon
// modifiers. Space is layout independent, unlike ANSI keyboard positions.
export const HOTKEYS = {
	"cmd-shift": { label: "⌘⇧Espaço", mask: 3 },
	"cmd-option": { label: "⌘⌥Espaço", mask: 5 },
	"cmd-control": { label: "⌘⌃Espaço", mask: 9 },
	"option-shift": { label: "⌥⇧Espaço", mask: 6 },
	"control-option": { label: "⌃⌥Espaço", mask: 12 },
	"control-shift": { label: "⌃⇧Espaço", mask: 10 },
} as const;
export type PaletteHotkey = keyof typeof HOTKEYS;
export const DEFAULT_HOTKEY: PaletteHotkey = "cmd-shift";
export function isHotkey(value: unknown): value is PaletteHotkey {
	return typeof value === "string" && Object.keys(HOTKEYS).includes(value);
}
export interface HotkeyStatus {
	key: PaletteHotkey;
	available: boolean;
	error?: string;
}
export interface FileMatch {
	id: string;
	name: string;
	path: string;
	directory: boolean;
}
