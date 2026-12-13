import {
	mkdir,
	mkdtemp,
	realpath,
	rename,
	rm,
	symlink,
	writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_LOCAL_SETTINGS } from "../shared/local-settings";
import { LocalFiles } from "./local-files";
import { loadSettings, saveSettings } from "./settings";

describe("Arquivos do Spotlight", () => {
	let root: string, docs: string;
	async function configure(files = true) {
		await saveSettings({
			...(await loadSettings()),
			local: { ...DEFAULT_LOCAL_SETTINGS, files, downloads: false },
		});
	}
	beforeEach(async () => {
		root = await realpath(await mkdtemp(join(tmpdir(), "aleph-files-")));
		vi.stubEnv("ALEPH_HOME", root);
		docs = join(root, "Documents");
		await mkdir(docs);
		await configure();
	});
	afterEach(async () => {
		vi.unstubAllEnvs();
		await rm(root, { recursive: true, force: true });
	});
	it("pesquisa por nome apenas nas pastas selecionadas, sem aceitar links, caminhos ocultos ou falsos", async () => {
		const valid = join(docs, "Orçamento.pdf"),
			hidden = join(docs, ".orçamento"),
			outside = join(root, "orçamento"),
			link = join(docs, "orçamento-link");
		for (const file of [valid, hidden, outside]) await writeFile(file, "");
		await symlink(outside, link);
		const query = vi.fn(async () => [valid, valid, hidden, outside, link]);
		const service = new LocalFiles(query);
		const result = await service.search("query", "orcamento");
		expect(query).toHaveBeenCalledExactlyOnceWith(
			docs,
			"orcamento",
			expect.any(AbortSignal),
		);
		expect(result).toMatchObject([
			{ name: "Orçamento.pdf", path: valid, directory: false },
		]);
		expect(await service.resolve(valid)).toBeNull();
		expect(await service.resolve(result[0].id)).toBe(valid);
		await rename(valid, `${valid}.bak`);
		await writeFile(valid, "new content");
		expect(await service.resolve(result[0].id)).toBeNull();
	});
	it("limita a vinte resultados, confere a autorização ao abrir e não inicia busca desativada", async () => {
		const files = Array.from({ length: 25 }, (_, n) =>
			join(docs, `folder ${n}`),
		);
		await Promise.all(files.map((file) => mkdir(file)));
		const query = vi.fn(async () => files);
		const service = new LocalFiles(query);
		const result = await service.search("1", "folder");
		expect(result).toHaveLength(20);
		expect(result[0].directory).toBe(true);
		await configure(false);
		expect(await service.resolve(result[0].id)).toBeNull();
		await expect(service.search("2", "folder")).rejects.toThrow(/Spotlight/);
		expect(query).toHaveBeenCalledTimes(1);
	});
	it("descarta respostas de um escopo desativado durante a consulta", async () => {
		const path = join(docs, "private.txt");
		await writeFile(path, "");
		const service = new LocalFiles(async () => {
			await configure(false);
			return [path];
		});
		expect(await service.search("active", "private")).toEqual([]);
	});
	it("informa quando o Spotlight falha sem expor dados do subprocesso", async () => {
		const service = new LocalFiles(async () => {
			throw new Error("sensitive query");
		});
		await expect(service.search("active", "plan")).rejects.toThrow(
			/^Não foi possível consultar o Spotlight/,
		);
	});
	it("ignora consultas inválidas e cancela a anterior quando substituída", async () => {
		const pending = Promise.withResolvers<string[]>();
		const query = vi.fn(
			async (_root: string, _term: string, _signal: AbortSignal) =>
				pending.promise,
		);
		const service = new LocalFiles(query);
		for (const term of ["", "-onlyin", "../foo", "*", "a".repeat(121)])
			expect(await service.search("a", term)).toEqual([]);
		expect(query).not.toHaveBeenCalled();
		const first = service.search("first", "folder");
		await vi.waitFor(() => expect(query).toHaveBeenCalledTimes(1));
		const second = service.search("second", "new");
		expect(query.mock.calls[0][2].aborted).toBe(true);
		expect(service.cancel("first")).toBe(false);
		expect(service.cancel("second")).toBe(true);
		pending.resolve([]);
		expect(await first).toEqual([]);
		expect(await second).toEqual([]);
	});
});
