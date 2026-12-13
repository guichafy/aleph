// @ts-check
import { defineConfig } from "astro/config";
import tailwindcss from "@tailwindcss/vite";

import { pagesOrigin, pagesPath } from "./repository.mjs";

export default defineConfig({
	site: pagesOrigin,
	// GitHub Pages serves project sites at /<repo>; follow the repo name in CI
	// so a rename doesn't silently break every asset path.
	base: pagesPath,
	trailingSlash: "ignore",
	build: {
		assets: "_assets",
	},
	vite: {
		plugins: [tailwindcss()],
	},
});
