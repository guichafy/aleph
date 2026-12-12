import type { ElectrobunConfig } from "electrobun";

const plainDevWatchIgnore =
	process.env.PTOLEMY_DEV_MODE === "plain"
		? ["dist/**", "dist-chat/**"]
		: [];

export default {
	app: {
		name: "ptolemy",
		identifier: "com.ptolomeu.app",
		version: "0.17.1",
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
			icons: "ptolemy.iconset",
		},
		linux: {
			bundleCEF: false,
		},
		win: {
			bundleCEF: false,
		},
	},
} satisfies ElectrobunConfig;
