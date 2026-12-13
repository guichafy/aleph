import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as githubToken from "./github-token";

const migrate = vi.hoisted(() => vi.fn());
vi.mock("./native/credential-migration", () => ({
	migrateCredential: migrate,
}));
const key = {
	service: "com.aleph.app.github.pat",
	name: process.env.USER ?? "aleph",
};
const secrets = { get: vi.fn(), set: vi.fn(), delete: vi.fn() };
const fetch = vi.fn();
const spawn = vi.fn();

beforeEach(() => {
	vi.resetAllMocks();
	vi.stubGlobal("Bun", { secrets, spawn });
	vi.stubGlobal("fetch", fetch);
	fetch.mockImplementation(async () => Response.json({ id: 42, login: "ana" }));
});
afterEach(() => {
	vi.unstubAllGlobals();
});

describe("github-token", () => {
	it("consulta o serviço do Aleph sem guardar uma cópia obsoleta", async () => {
		secrets.get.mockResolvedValueOnce("ghp_abcdef").mockResolvedValueOnce(null);
		expect(await githubToken.getToken()).toBe("ghp_abcdef");
		expect(await githubToken.getToken()).toBeNull();
		expect(migrate).toHaveBeenCalledWith(
			"github.pat",
			key.name,
			process.env.USER ?? "ptolomeu",
			false,
		);

		expect(secrets.get).toHaveBeenCalledWith(key);
	});
	it("valida uma vez, grava no Chaves sem subprocessos e encaminha a identidade apenas ao Bun", async () => {
		const saved = vi.fn();
		const result = await githubToken.setToken(" ghp_new ", saved);
		expect(result).toEqual({ ok: true, login: "ana" });
		expect(fetch).toHaveBeenCalledTimes(1);
		expect(fetch).toHaveBeenCalledWith(
			"https://api.github.com/user",
			expect.objectContaining({
				headers: expect.objectContaining({ Authorization: "Bearer ghp_new" }),
				redirect: "error",
			}),
		);
		expect(secrets.set).toHaveBeenCalledWith({ ...key, value: "ghp_new" });
		expect(saved).toHaveBeenCalledWith({
			id: 42,
			login: "ana",
			token: "ghp_new",
		});
		expect(saved).toHaveBeenCalledAfter(secrets.set);
		expect(spawn).not.toHaveBeenCalled();
	});
	it.each(["", "  ", "bad\nheader", "a".repeat(5000)])(
		"rejeita uma credencial malformada antes de enviar",
		async (token) => {
			expect(await githubToken.setToken(token)).toMatchObject({ ok: false });
			expect(fetch).not.toHaveBeenCalled();
			expect(secrets.set).not.toHaveBeenCalled();
		},
	);
	it.each([
		new Response("", { status: 401 }),
		Response.json({ login: "ana" }),
		Response.json({ id: 0, login: "ana" }),
		Response.json({ id: 42, login: "\n" }),
	])("não persiste sem confirmar a identidade", async (response) => {
		fetch.mockResolvedValue(response);
		const saved = vi.fn();
		expect(await githubToken.setToken("ghp_new", saved)).toMatchObject({
			ok: false,
		});
		expect(secrets.set).not.toHaveBeenCalled();
		expect(saved).not.toHaveBeenCalled();
	});
	it("oculta mensagens do proxy e do Chaves", async () => {
		const saved = vi.fn();
		const failure = new Error("https://user:secret@proxy.example.com");
		fetch.mockRejectedValueOnce(failure);
		secrets.set.mockRejectedValueOnce(failure);
		for (const reason of [/rede/, /Chaves/]) {
			const result = await githubToken.setToken("ghp_new", saved);
			expect(result).toMatchObject({
				ok: false,
				error: expect.stringMatching(reason),
			});
			expect(JSON.stringify(result)).not.toContain("secret");
		}
		expect(saved).not.toHaveBeenCalled();
		secrets.get.mockRejectedValue(failure);
		secrets.delete.mockRejectedValue(failure);
		await expect(githubToken.getToken()).rejects.toThrow(
			/^Não foi possível ler o token do Chaves\.$/,
		);
		await expect(githubToken.deleteToken()).rejects.toThrow(
			/^Não foi possível remover o token do Chaves\.$/,
		);
	});
	it("avisa quando o token foi salvo mas a conexão falhou, sem propagar dados internos", async () => {
		const saved = vi.fn().mockRejectedValue(new Error("private-path-secret"));
		const result = await githubToken.setToken("ghp_new", saved);
		expect(result).toMatchObject({
			ok: false,
			error: expect.stringMatching(/salvo.*conectar/),
		});
		expect(JSON.stringify(result)).not.toContain("secret");
	});
	it("remove o token do Chaves e aceita uma segunda exclusão", async () => {
		secrets.delete.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
		await githubToken.deleteToken();
		await githubToken.deleteToken();
		expect(migrate).toHaveBeenCalledWith(
			"github.pat",
			key.name,
			process.env.USER ?? "ptolomeu",
			true,
		);
		expect(secrets.delete).toHaveBeenCalledWith(key);
	});
	it("informa a existência e o login sem retornar o segredo", async () => {
		secrets.get.mockResolvedValueOnce(null).mockResolvedValue("ghp_ok");
		expect(await githubToken.getStatus()).toEqual({
			hasToken: false,
			account: key.name,
		});
		expect(fetch).not.toHaveBeenCalled();
		expect(await githubToken.getStatus()).toEqual({
			hasToken: true,
			account: key.name,
			login: "ana",
		});
		fetch.mockRejectedValueOnce(new Error("proxy-secret"));
		expect(await githubToken.getStatus()).toEqual({
			hasToken: true,
			account: key.name,
		});
	});
});
