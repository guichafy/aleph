import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { electrobunViteAliases } from "./.hutch/devkit/api/config/electrobun-vite";

function injectReactDevtools(mode: string): Plugin {
	return {
		name: "inject-react-devtools",
		apply: "build",
		transformIndexHtml: {
			order: "pre",
			handler() {
				if (mode !== "development") return;
				return [
					{
						tag: "script",
						attrs: { src: "http://localhost:8097", async: true },
						injectTo: "head-prepend",
					},
				];
			},
		},
	};
}

export default defineConfig(({ mode }) => ({
	plugins: [injectReactDevtools(mode), tailwindcss(), react()],
	root: "src/chatview",
	resolve: {
		// Electrobun 2 ships its SDK in the Hutch devkit (`electrobun sync`),
		// not in node_modules/electrobun.
		alias: [
			{ find: "@", replacement: path.resolve(__dirname, "./src") },
			...electrobunViteAliases(path.resolve(__dirname, ".hutch/devkit")),
		],
	},
	build: {
		outDir: "../../dist-chat",
		emptyOutDir: mode !== "development",
		minify: mode !== "development",
		sourcemap: mode === "development" ? "inline" : false,
		chunkSizeWarningLimit: 700,
		// Rolldown (Vite 8): codeSplitting replaces Rollup's manualChunks.
		// A single name() group keeps the same id -> chunk mapping; returning
		// nothing leaves the module to the default splitting.
		rolldownOptions: {
			output: {
				codeSplitting: {
					groups: [
						{
							name(id) {
								if (!id.includes("node_modules")) return null;
								if (id.includes("@radix-ui")) return "vendor-radix";
								// Shiki grammars/themes are lazy chunks of their own; keep them
								// out of the markdown vendor chunk.
								if (id.includes("/shiki/") || id.includes("@shikijs")) return;
								if (
									id.includes("streamdown") ||
									id.includes("remark") ||
									id.includes("rehype") ||
									id.includes("micromark") ||
									id.includes("mdast") ||
									id.includes("hast") ||
									id.includes("unified") ||
									id.includes("/marked/")
								) {
									return "vendor-markdown";
								}
								if (
									id.includes("/react-dom/") ||
									id.includes("/react/") ||
									id.includes("/scheduler/")
								) {
									return "vendor-react";
								}
							},
						},
					],
				},
			},
		},
	},
}));
