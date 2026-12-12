import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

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
	root: "src/mainview",
	resolve: {
		alias: {
			"@": path.resolve(__dirname, "./src"),
		},
	},
	build: {
		outDir: "../../dist",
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
								if (id.includes("@dnd-kit")) return "vendor-dnd";
								if (id.includes("cmdk")) return "vendor-cmdk";
								if (id.includes("posthog-js")) return "vendor-posthog";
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
