import { readFile } from "node:fs/promises";
import { join } from "node:path";
import {
	DEFAULT_HOTKEY,
	type HotkeyStatus,
	isHotkey,
	type PaletteHotkey,
} from "../shared/local-settings";
import { writeJsonAtomic } from "./atomic-json";
import { alephDataDir } from "./paths";

// Separate from debounced renderer preferences. A successful update means
// Carbon accepted the combination AND it will be restored on the next launch.
const path = () => join(alephDataDir(), "hotkey.json");

export class PaletteShortcut {
	private status: HotkeyStatus = { key: DEFAULT_HOTKEY, available: false };
	private saving = false;
	constructor(
		private register: (key: PaletteHotkey) => boolean,
		private changed: (status: HotkeyStatus) => void,
	) {}

	async start() {
		let key = DEFAULT_HOTKEY;
		try {
			const saved = JSON.parse(await readFile(path(), "utf8"));
			if (isHotkey(saved?.key)) key = saved.key;
		} catch {
			/* first run or a damaged shortcut file */
		}
		this.status = { key, available: this.register(key) };
		this.changed(this.status);
	}

	get() {
		return this.status;
	}

	async set(key: PaletteHotkey): Promise<HotkeyStatus> {
		if (!isHotkey(key)) return { ...this.status, error: "Atalho inválido." };
		if (this.saving)
			return { ...this.status, error: "Aguarde a alteração anterior." };
		if (this.status.key === key && this.status.available) return this.status;
		// Native replacement leaves the previous key registered on conflict.
		if (!this.register(key))
			return {
				...this.status,
				error: "Atalho indisponível. Escolha outra combinação.",
			};
		this.saving = true;
		try {
			await writeJsonAtomic(path(), { key });
			this.status = { key, available: true };
		} catch {
			const previous = this.status.key;
			if (this.register(previous))
				this.status = { key: previous, available: true };
			else this.status = { key, available: true };
			this.changed(this.status);
			return {
				...this.status,
				error: "Não foi possível salvar o atalho para a próxima inicialização.",
			};
		} finally {
			this.saving = false;
		}
		this.changed(this.status);
		return this.status;
	}
}

// The webview can load while the tray is still being initialized.
const ready = Promise.withResolvers<PaletteShortcut>();
export async function startPaletteShortcut(
	register: (key: PaletteHotkey) => boolean,
	changed: (status: HotkeyStatus) => void,
) {
	const shortcut = new PaletteShortcut(register, changed);
	await shortcut.start();
	ready.resolve(shortcut);
}
export const paletteHotkey = ready.promise;
