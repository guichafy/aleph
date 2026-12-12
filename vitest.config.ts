import path from "node:path";
import { defineConfig } from "vitest/config";
import { electrobunViteAliases } from "./.hutch/devkit/api/config/electrobun-vite";

export default defineConfig({
	resolve: {
		alias: [
			{ find: "@", replacement: path.resolve(__dirname, "./src") },
			...electrobunViteAliases(path.resolve(__dirname, ".hutch/devkit")),
		],
	},
	test: {
		globals: true,
		exclude: ["test/e2e/**", "node_modules/**", "site/**"],
		coverage: {
			provider: "v8",
			reporter: ["text", "lcov", "html"],
			include: ["src/**/*.{ts,tsx}"],
			exclude: [
				"src/**/*.test.{ts,tsx}",
				"src/**/*.d.ts",
				"src/**/main.tsx",
				"src/**/index.html",
				"src/bun/vitest.setup.ts",
				"src/mainview/vitest.setup.ts",
			],
			// Thresholds sit a few points under measured coverage (2026-12:
			// lines 62.8, statements 61.3, branches 60, functions 59.3) so a
			// real regression fails CI. Raise them as more tests land.
			thresholds: {
				lines: 60,
				functions: 56,
				branches: 57,
				statements: 58,
			},
		},
		projects: [
			{
				extends: true,
				test: {
					name: "node",
					environment: "node",
					include: [
						"src/bun/**/*.test.{ts,tsx}",
						"src/chatview/lib/**/*.test.{ts,tsx}",
						"src/chatview/hooks/**/*.test.{ts,tsx}",
						"scripts/**/*.test.ts",
					],
					setupFiles: ["src/bun/vitest.setup.ts"],
				},
			},
			{
				extends: true,
				test: {
					name: "jsdom",
					environment: "jsdom",
					include: [
						"src/mainview/**/*.test.{ts,tsx}",
						"src/chatview/components/**/*.test.{ts,tsx}",
						"src/components/**/*.test.{ts,tsx}",
						"src/lib/**/*.test.{ts,tsx}",
					],
					setupFiles: ["src/mainview/vitest.setup.ts"],
				},
			},
		],
	},
});
