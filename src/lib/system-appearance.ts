type PaletteTheme = "system" | "light" | "dark";
const key = "aleph.palette.theme";
export function getPaletteTheme(): PaletteTheme {
	try {
		const saved = localStorage.getItem(key);
		if (saved === "light" || saved === "dark") return saved;
	} catch {
		/* The webview may have no persistent origin. */
	}
	return "system";
}
function apply(dark: boolean) {
	document.documentElement.classList.toggle("dark", dark);
	document.documentElement.style.colorScheme = dark ? "dark" : "light";
}
export function setPaletteTheme(theme: PaletteTheme) {
	try {
		localStorage.setItem(key, theme);
	} catch {
		/* Use the choice for this session. */
	}
	document.documentElement.dataset.paletteTheme = theme;
	apply(
		theme === "dark" ||
			(theme === "system" &&
				window.matchMedia("(prefers-color-scheme: dark)").matches),
	);
}

/** Each webview owns its listener. Only the palette has an explicit override. */
export function subscribeSystemAppearance(palette = false): () => void {
	const media = window.matchMedia("(prefers-color-scheme: dark)");
	if (palette)
		document.documentElement.dataset.paletteTheme = getPaletteTheme();
	const update = () => {
		const theme = palette
			? document.documentElement.dataset.paletteTheme
			: "system";
		apply(theme === "dark" || (theme === "system" && media.matches));
	};
	update();
	media.addEventListener("change", update);
	return () => media.removeEventListener("change", update);
}
