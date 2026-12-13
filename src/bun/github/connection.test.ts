import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	getToken: vi.fn<() => Promise<string | null>>(),
	fetch: vi.fn<(url: string, options: RequestInit) => Promise<Response>>(),
	terminal: vi.fn(),
}));

vi.mock("../native/credential-migration", () => ({
	migrateCredential: vi.fn(),
}));
vi.mock("../net/proxy", () => ({ fetchWithProxy: mocks.fetch }));
vi.mock("../codex/codex-cli", () => ({
	getLoginShellPath: async () => "/login/bin:/usr/bin",
}));
vi.mock("../claude/auth", () => ({ runOsascriptTerminal: mocks.terminal }));

let home: string;
let file: string;
let ghToken: string | null;
let installed: boolean;
let connection: typeof import("./connection");
const spawn = vi.fn((args: string[]) => ({
	stdout: new Response(args[0] === "/login/bin/gh" ? ghToken : "").body,
	exited: Promise.resolve(args[0] === "/login/bin/gh" && !ghToken ? 1 : 0),
}));
const which = vi.fn(() => (installed ? "/login/bin/gh" : null));

beforeEach(async () => {
	vi.resetModules();
	vi.clearAllMocks();
	home = await mkdtemp(join(tmpdir(), "aleph-connection-"));
	vi.stubEnv("ALEPH_HOME", home);
	file = join(home, ".aleph", "github-connection.json");
	vi.stubGlobal("Bun", {
		spawn,
		which,
		secrets: { get: mocks.getToken, set: vi.fn() },
	});
	installed = true;
	ghToken = "gh-secret";
	mocks.getToken.mockResolvedValue(null);
	mocks.terminal.mockResolvedValue({ ok: true });
	mocks.fetch.mockImplementation(async (_, { headers }) =>
		Response.json(
			new Headers(headers).get("authorization") === "Bearer gh-secret"
				? { id: 1, login: "ana" }
				: { id: 2, login: "bia" },
		),
	);
	connection = await import("./connection");
});
afterEach(async () => {
	vi.unstubAllEnvs();
	vi.unstubAllGlobals();
	await rm(home, { recursive: true, force: true });
});

describe("conta do GitHub", () => {
	it("oferece o gh pelo PATH de login sem conectar nem expor a credencial", async () => {
		vi.stubEnv("GH_TOKEN", "ambient-secret");
		vi.stubEnv("GITHUB_TOKEN", "ambient-secret");
		const status = await connection.connectionStatus();
		expect(status).toMatchObject({
			mode: "public",
			ghInstalled: true,
			ghLogin: "ana",
			hasToken: false,
		});
		expect(which).toHaveBeenCalledWith("gh", { PATH: "/login/bin:/usr/bin" });
		expect(spawn).toHaveBeenCalledWith(
			["/login/bin/gh", "auth", "token", "--hostname", "github.com"],
			expect.objectContaining({ stderr: "ignore" }),
		);
		expect(JSON.stringify(spawn.mock.calls)).not.toContain("ambient-secret");
		expect(mocks.terminal).not.toHaveBeenCalled();
		expect(mocks.fetch).toHaveBeenCalledWith(
			"https://api.github.com/user",
			expect.objectContaining({ redirect: "error" }),
		);
		expect(JSON.stringify(status)).not.toContain("secret");
		expect((await connection.getConnection()).token).toBeNull();
	});
	it("mantém o PAT anterior, reutiliza a conexão e salva apenas modo e ID em arquivo privado", async () => {
		mocks.getToken.mockResolvedValue("manual-secret");
		const [a, b] = await Promise.all([
			connection.getConnection(),
			connection.getConnection(),
		]);
		expect(a).toMatchObject({
			mode: "token",
			login: "bia",
			token: "manual-secret",
		});
		expect(a).toEqual(b);
		expect(mocks.fetch).toHaveBeenCalledTimes(1);
		expect(JSON.parse(await readFile(file, "utf8"))).toEqual({
			mode: "token",
			id: 2,
		});
		expect((await stat(file)).mode & 0o777).toBe(0o600);
		const status = await connection.connectionStatus();
		expect(status).toMatchObject({
			mode: "token",
			login: "bia",
			ghLogin: "ana",
		});
		expect(JSON.stringify(status)).not.toContain("secret");
	});
	it("exige nova escolha ao trocar a conta ativa, mesmo após reiniciar e com PAT salvo", async () => {
		mocks.getToken.mockResolvedValue("manual-secret");
		const original = await connection.changeConnection("gh");
		expect(original).toMatchObject({ mode: "gh", login: "ana" });
		vi.resetModules();
		connection = await import("./connection");
		ghToken = "other-secret";
		const status = await connection.connectionStatus();
		expect(status).toMatchObject({
			mode: "public",
			ghLogin: "bia",
			hasToken: true,
			notice: expect.stringMatching(/mudou/),
		});
		expect((await connection.getConnection()).token).toBeNull();
		expect(await connection.changeConnection("gh")).toMatchObject({
			mode: "gh",
			login: "bia",
		});
	});
	it("não aceita a troca entre a oferta da CLI e o clique", async () => {
		await connection.connectionStatus();
		ghToken = "other-secret";
		expect(await connection.changeConnection("gh")).toMatchObject({
			mode: "public",
			ghLogin: "bia",
			notice: expect.stringMatching(/mudou/),
		});
	});
	it("revalida antes do clone e invalida só quando a credencial ou conta muda", async () => {
		const changed = vi.fn();
		await connection.connectionStatus();
		connection.onConnectionChange(changed);
		const initial = await connection.changeConnection("gh");
		expect((await connection.verifyConnection()).generation).toBe(
			initial.generation,
		);
		expect(changed).toHaveBeenCalledTimes(1);
		ghToken = "rotated-secret";
		mocks.fetch.mockResolvedValueOnce(Response.json({ id: 1, login: "ana" }));
		const next = await connection.verifyConnection();
		expect(next.generation).toBeGreaterThan(initial.generation);
		expect(next.token).toBe("rotated-secret");
		expect(changed).toHaveBeenCalledTimes(2);
		const swapped = await connection.verifyConnection();
		expect(swapped).toMatchObject({ mode: "public", token: null });
		expect(changed).toHaveBeenCalledTimes(3);
		expect(changed).toHaveBeenLastCalledWith(swapped.generation);
	});
	it("desconecta sem remover as credenciais e mantém a escolha após reiniciar", async () => {
		mocks.getToken.mockResolvedValue("manual-secret");
		await connection.changeConnection("gh");
		expect(await connection.changeConnection("public")).toMatchObject({
			mode: "public",
			hasToken: true,
		});
		vi.resetModules();
		connection = await import("./connection");
		expect(await connection.getConnection()).toMatchObject({
			mode: "public",
			token: null,
		});
		expect(JSON.stringify(spawn.mock.calls)).not.toMatch(/logout|delete/);
	});
	it("cancela o acesso imediatamente e descarta uma verificação em curso ao desconectar", async () => {
		await connection.changeConnection("gh");
		const changed = vi.fn();
		connection.onConnectionChange(changed);
		let respond!: (response: Response) => void;
		const pending = new Promise<Response>((resolve) => {
			respond = resolve;
		});
		const started = new Promise<void>((resolve) => {
			mocks.fetch.mockImplementationOnce(() => {
				resolve();
				return pending;
			});
		});
		const verifying = connection.verifyConnection();
		await started;
		const disconnecting = connection.changeConnection("public");
		expect(changed).toHaveBeenCalledTimes(1);
		respond(Response.json({ id: 1, login: "ana" }));
		await expect(verifying).rejects.toThrow(/mudou/);
		expect(await disconnecting).toMatchObject({ mode: "public" });
		expect(mocks.fetch).toHaveBeenCalledTimes(2);
		expect(changed).toHaveBeenCalledTimes(1);
		expect((await connection.getConnection()).token).toBeNull();
	});
	it("ativa o PAT com a identidade já validada mesmo se a rede cair após salvar", async () => {
		const { setToken } = await import("../github-token");
		mocks.fetch
			.mockResolvedValueOnce(Response.json({ id: 2, login: "bia" }))
			.mockRejectedValue(new Error("offline"));
		const response = await setToken("manual-secret", connection.tokenChanged);
		expect(response).toEqual({ ok: true, login: "bia" });
		expect(await connection.getConnection()).toMatchObject({
			mode: "token",
			token: "manual-secret",
			login: "bia",
		});
		expect(JSON.parse(await readFile(file, "utf8"))).toEqual({
			mode: "token",
			id: 2,
		});
		expect(mocks.getToken).not.toHaveBeenCalled();
		expect(mocks.fetch).toHaveBeenCalledTimes(1);
	});
	it("relê o Chaves e distingue substituição manual, remoção e alteração externa", async () => {
		mocks.getToken.mockResolvedValue("manual-secret");
		await connection.tokenChanged({
			id: 2,
			login: "bia",
			token: "manual-secret",
		});
		const first = await connection.getConnection();
		expect(first.mode).toBe("token");
		mocks.getToken.mockResolvedValue("updated-secret");
		await connection.tokenChanged({
			id: 2,
			login: "bia",
			token: "updated-secret",
		});
		expect((await connection.getConnection()).generation).toBeGreaterThan(
			first.generation,
		);
		mocks.getToken.mockResolvedValue("gh-secret");
		expect((await connection.verifyConnection()).mode).toBe("public");
		expect(mocks.getToken).toHaveBeenCalledTimes(1);
		await connection.changeConnection("token");
		mocks.getToken.mockResolvedValue(null);
		await connection.tokenChanged(false);
		expect((await connection.getConnection()).mode).toBe("public");
		await connection.changeConnection("gh");
		await connection.tokenChanged(false);
		expect((await connection.getConnection()).mode).toBe("gh");
	});
	it.each([
		[401, {}, /expir/],
		[403, {}, /permissão/],
		[403, { "x-ratelimit-remaining": "0" }, /limite/i],
		[429, {}, /limite/i],
		[503, {}, /indisponível/],
	] as const)(
		"invalida sem recorrer ao PAT ao receber %s %j",
		async (code, headers, message) => {
			mocks.getToken.mockResolvedValue("manual-secret");
			const initial = await connection.changeConnection("gh");
			mocks.fetch.mockResolvedValueOnce(
				new Response("secret", { status: code, headers }),
			);
			const status = await connection.connectionStatus();
			expect(status).toMatchObject({
				mode: "public",
				notice: expect.stringMatching(message),
			});
			expect(status.generation).toBeGreaterThan(initial.generation);
			expect(JSON.stringify(status)).not.toContain("secret");
			expect((await connection.getConnection()).token).toBeNull();
		},
	);
	it("permite uso local sem rede e recupera a mesma identidade depois", async () => {
		await connection.changeConnection("gh");
		mocks.fetch.mockRejectedValueOnce(new Error("proxy-secret"));
		const status = await connection.connectionStatus();
		expect(status).toMatchObject({
			mode: "public",
			notice: expect.stringMatching(/rede/),
		});
		expect(JSON.stringify(status)).not.toContain("secret");
		expect(await connection.connectionStatus()).toMatchObject({
			mode: "gh",
			login: "ana",
		});
	});
	it("só abre o Terminal e as instruções oficiais por solicitação explícita", async () => {
		installed = false;
		expect(await connection.connectionStatus()).toMatchObject({
			ghInstalled: false,
			mode: "public",
		});
		expect(spawn).not.toHaveBeenCalled();
		await connection.changeConnection("install");
		expect(spawn).toHaveBeenCalledWith(
			["/usr/bin/open", "https://cli.github.com/"],
			expect.anything(),
		);
		installed = true;
		ghToken = null;
		expect(await connection.connectionStatus()).toMatchObject({
			ghInstalled: true,
			mode: "public",
		});
		expect(mocks.terminal).not.toHaveBeenCalled();
		await connection.changeConnection("login");
		expect(mocks.terminal).toHaveBeenCalledWith(
			"gh auth login --hostname github.com --web",
		);
	});
	it("não ativa PAT em caso de arquivo inválido", async () => {
		await connection.changeConnection("public");
		await writeFile(file, JSON.stringify({ mode: "gh", id: "abc" }));
		mocks.getToken.mockResolvedValue("manual-secret");
		vi.resetModules();
		connection = await import("./connection");
		expect(await connection.getConnection()).toMatchObject({
			mode: "public",
			token: null,
		});
	});
});
