import type { ElectrobunConfig } from "electrobun";
import pkg from "./package.json";

const plainDevWatchIgnore =
	process.env.ALEPH_DEV_MODE === "plain" ? ["dist/**", "dist-chat/**"] : [];

export default {
	app: {
		name: "Aleph",
		identifier: "com.ptolomeu.app",
		version: process.env.ALEPH_RELEASE_VERSION ?? pkg.version,
	},
	runtime: {
		exitOnLastWindowClosed: false,
	},
	scripts: {
		postBuild: "scripts/verify-native-wrapper.ts",
	},
	build: {
		mainProcess: "bun",
		bun: {
			entrypoint: "src/bun/index.ts",
		},
		// Vite builds to dist/, we copy from there
		copy: {
			"dist/index.html": "views/mainview/index.html",
			"dist/assets": "views/mainview/assets",
			"dist-chat/index.html": "views/chatview/index.html",
			"dist-chat/assets": "views/chatview/assets",
			"src/bun/native/liboverlay.dylib": "native/liboverlay.dylib",
			"src/bun/mcp/launcher.mjs": "native/mcp-launcher.mjs",
			"src/bun/extensions/launcher.mjs": "native/extension-launcher.mjs",
			"src/bun/extensions/extension-executor.mjs":
				"native/extension-executor.mjs",
			"src/bun/tray-icon.png": "native/tray-icon.png",
		},
		watchIgnore: ["src/bun/tray-icon.png", ...plainDevWatchIgnore],
		mac: {
			bundleCEF: false,
			icons: "aleph.iconset",
		},
		linux: {
			bundleCEF: false,
		},
		win: {
			bundleCEF: false,
		},
	},
} satisfies ElectrobunConfig;
