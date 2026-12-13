import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
	getPaletteTheme,
	setPaletteTheme,
	subscribeSystemAppearance,
} from "./system-appearance";

let dark = false;
let listeners: Set<() => void>;
beforeEach(() => {
	dark = false;
	listeners = new Set();
	document.documentElement.className = "";
	Object.defineProperty(window, "matchMedia", {
		configurable: true,
		value: vi.fn(() => ({
			get matches() {
				return dark;
			},
			addEventListener: (_type: string, fn: () => void) => listeners.add(fn),
			removeEventListener: (_type: string, fn: () => void) =>
				listeners.delete(fn),
		})),
	});
});
it("inherits light initially and reacts to the OS changing to dark", () => {
	const cleanup = subscribeSystemAppearance();
	expect(document.documentElement.classList.contains("dark")).toBe(false);
	expect(document.documentElement.style.colorScheme).toBe("light");
	dark = true;
	for (const fn of listeners) fn();
	expect(document.documentElement.classList.contains("dark")).toBe(true);
	expect(document.documentElement.style.colorScheme).toBe("dark");
	cleanup();
});
it("inherits dark immediately and cleans up its listener", () => {
	dark = true;
	const cleanup = subscribeSystemAppearance();
	expect(document.documentElement.classList.contains("dark")).toBe(true);
	expect(listeners.size).toBe(1);
	cleanup();
	expect(listeners.size).toBe(0);
});

afterEach(() => {
	localStorage.removeItem("aleph.palette.theme");
	delete document.documentElement.dataset.paletteTheme;
});

it("restores a palette override until the user switches back to system appearance", () => {
	setPaletteTheme("dark");
	const release = subscribeSystemAppearance(true);
	expect(getPaletteTheme()).toBe("dark");
	for (const fn of listeners) fn();
	expect(document.documentElement).toHaveClass("dark");
	setPaletteTheme("system");
	expect(document.documentElement.style.colorScheme).toBe("light");
	dark = true;
	for (const fn of listeners) fn();
	expect(document.documentElement).toHaveClass("dark");
	release();
	expect(listeners.size).toBe(0);
});

it("ignores palette overrides in the chat webview", () => {
	setPaletteTheme("dark");
	const release = subscribeSystemAppearance();
	expect(document.documentElement).not.toHaveClass("dark");
	release();
});
