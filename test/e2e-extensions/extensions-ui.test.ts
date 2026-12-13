import { expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium, type Page, webkit } from "playwright";

async function openResources(page: Page, section: "Skills" | "MCP") {
	await page
		.getByRole("button", { name: "Configurar recursos da conversa" })
		.click();
	await page
		.getByRole("button", {
			name: new RegExp(`Configurar ${section} da conversa`),
		})
		.click();
}

test("extension management renders, keeps failed drafts, and supports keyboard selection", async () => {
	const build =
		process.env.ALEPH_UI_DIST ??
		(await mkdtemp(join(tmpdir(), "aleph-extension-ui-dist-")));
	const buildProcess = Bun.spawn(
		[
			process.execPath,
			"x",
			"vite",
			"build",
			"--config",
			"test/e2e-extensions/vite.config.ts",
		],
		{
			env: { ...process.env, ALEPH_UI_DIST: build },
			stdout: "pipe",
			stderr: "pipe",
		},
	);
	const [buildOutput, buildError, buildCode] = await Promise.all([
		new Response(buildProcess.stdout).text(),
		new Response(buildProcess.stderr).text(),
		buildProcess.exited,
	]);
	if (buildCode !== 0)
		throw Error(`Extension UI build failed: ${buildOutput}\n${buildError}`);
	const screenshots =
		process.env.ALEPH_UI_SCREENSHOTS ??
		(await mkdtemp(join(tmpdir(), "aleph-extension-screenshots-")));
	await mkdir(screenshots, { recursive: true });
	const server = Bun.serve({
		hostname: "127.0.0.1",
		port: 0,
		async fetch(request) {
			const url = new URL(request.url);
			const path = join(
				build,
				url.pathname === "/" ? "index.html" : url.pathname,
			);
			if (!resolve(path).startsWith(`${resolve(build)}/`))
				return new Response(null, { status: 404 });
			try {
				return new Response(await readFile(path), {
					headers: {
						"Content-Type": path.endsWith(".js")
							? "text/javascript"
							: path.endsWith(".css")
								? "text/css"
								: "text/html",
					},
				});
			} catch {
				return new Response(null, { status: 404 });
			}
		},
	});
	const engine = process.env.ALEPH_UI_BROWSER === "webkit" ? webkit : chromium;
	const browser = await engine.launch({ headless: true });
	try {
		const page = await browser.newPage({
			viewport: { width: 1120, height: 800 },
			reducedMotion: "reduce",
		});
		const errors: string[] = [];
		page.on("pageerror", (error) => errors.push(error.message));
		await page.goto(new URL("?settings", server.url).href);
		const nav = page.getByRole("navigation");
		await nav.getByRole("button", { name: "Plugins", exact: true }).waitFor();
		await page.getByText("3 de 4 ativos").waitFor();
		await page.screenshot({
			animations: "disabled",
			path: join(screenshots, "settings-plugins.png"),
		});
		await page.getByRole("switch", { name: "Habilitar Codex" }).click();
		await page.getByRole("button", { name: "Prévia de Codex" }).click();
		await page
			.getByRole("button", { name: "Configurar aba da prévia" })
			.click();
		await page.getByRole("heading", { name: "Codex", exact: true }).waitFor();
		await page.keyboard.press("Meta+f");
		const search = page.getByRole("combobox", { name: "Buscar ajustes" });
		await search.fill("favoritos do chrome");
		await search.press("Enter");
		expect(
			await page
				.getByRole("switch", { name: "Favoritos do Chrome" })
				.evaluate((el) => el === document.activeElement),
		).toBe(true);
		await page.getByRole("button", { name: "Voltar", exact: true }).click();
		await page.getByRole("heading", { name: "Codex", exact: true }).waitFor();
		await nav.getByRole("button", { name: "GitHub", exact: true }).click();
		await page.getByRole("button", { name: "Repositórios do GitHub" }).click();
		await page.getByLabel("Abrir projetos com").selectOption("finder");
		await page.screenshot({
			animations: "disabled",
			path: join(screenshots, "settings-github.png"),
		});
		await nav.getByRole("button", { name: "Geral", exact: true }).click();
		await page.getByLabel("Aparência").selectOption("light");
		expect(
			await page.evaluate(() => document.documentElement.style.colorScheme),
		).toBe("light");
		await page.setViewportSize({ width: 700, height: 580 });
		await nav.waitFor({ state: "hidden" });
		await page.keyboard.press("Meta+f");
		await search.waitFor();
		await search.fill("esforco");
		await page.getByRole("option", { name: /Esforço de raciocínio/ }).click();
		expect(
			await page
				.getByLabel("Esforço de raciocínio")
				.evaluate((el) => el === document.activeElement),
		).toBe(true);
		await page.keyboard.press("Meta+f");
		await search.fill("spotlight");
		await search.press("Enter");
		const files = page.getByRole("switch", { name: "Ativar o prefixo arq" });
		expect(await files.isChecked()).toBe(false);
		await files.click();
		expect(await files.isChecked()).toBe(true);
		const downloads = page.getByRole("switch", { name: "Downloads" });
		await downloads.click();
		expect(await downloads.isChecked()).toBe(false);
		expect(
			await page.getByRole("switch", { name: "Documentos" }).isChecked(),
		).toBe(true);
		await page.screenshot({
			animations: "disabled",
			path: join(screenshots, "settings-files.png"),
		});
		await page.setViewportSize({ width: 1120, height: 800 });
		await page.goto(server.url.href);
		await page
			.getByRole("heading", { name: "Plugins do Claude", exact: true })
			.waitFor();
		await page
			.locator("summary")
			.filter({ hasText: /Ferramentas de revisão/ })
			.click();
		expect(
			await page
				.getByRole("checkbox", {
					name: /Usar Ferramentas.*Conector proprietário/,
				})
				.isDisabled(),
		).toBe(true);
		await page
			.getByRole("button", {
				name: /Detalhes de Ferramentas.*Conector proprietário/,
			})
			.click();
		await page
			.getByText("Conector proprietário sem endpoint MCP público utilizável.")
			.waitFor();
		await page.waitForTimeout(180);
		await page.screenshot({ path: join(screenshots, "installed-detail.png") });
		await page.getByRole("tab", { name: "Marketplace de Plugins" }).click();
		await page.getByRole("button", { name: /Ferramentas de revisão/ }).click();
		await page.getByRole("button", { name: "Instalar pacote" }).click();
		await page
			.getByRole("alert")
			.filter({ hasText: /Falha ao baixar/ })
			.waitFor();
		await page.waitForTimeout(180);
		await page.screenshot({ path: join(screenshots, "marketplace-error.png") });
		await page.getByRole("button", { name: "MCP do Claude" }).click();
		await page
			.getByRole("button", { name: /Configurar Documentação e referências/ })
			.click();
		await page.getByText("Desconectado", { exact: true }).waitFor();
		await page.getByRole("button", { name: "Obter URI de registro" }).click();
		const uri = page.getByLabel("URI de redirecionamento");
		await uri.waitFor();
		expect(await uri.inputValue()).toBe(
			`http://127.0.0.1/oauth/callback/${"c".repeat(64)}`,
		);
		await uri.scrollIntoViewIfNeeded();
		await page.waitForTimeout(180);
		await page.screenshot({
			path: join(screenshots, "mcp-registration-uri.png"),
		});
		await page.getByRole("button", { name: "Conectar no navegador" }).click();
		await page.getByText("Aguardando no navegador", { exact: true }).waitFor();
		await page.waitForTimeout(180);
		await page.screenshot({ path: join(screenshots, "mcp-oauth.png") });
		await page.getByRole("button", { name: "Cancelar conexão" }).click();
		await page.getByText("Conexão cancelada", { exact: true }).waitFor();
		await page.setViewportSize({ width: 480, height: 780 });
		await page.waitForTimeout(180);
		await page.screenshot({ path: join(screenshots, "mcp-narrow.png") });
		expect(
			await page.evaluate(
				() => document.documentElement.scrollWidth <= innerWidth,
			),
		).toBe(true);
		await page.getByRole("button", { name: "Cancelar edição" }).click();
		await page.getByRole("button", { name: "Novo servidor" }).click();
		await page.getByLabel("Nome", { exact: true }).fill("Rascunho");
		await page.getByLabel("Comando", { exact: true }).fill("runner");
		await page.getByLabel("Argumentos (JSON)").fill("[invalid");
		await page.getByRole("button", { name: "Salvar servidor" }).click();
		await page.getByRole("alert").waitFor();
		expect(
			await page.getByLabel("Argumentos (JSON)").getAttribute("aria-invalid"),
		).toBe("true");
		expect(
			await page
				.getByLabel("Argumentos (JSON)")
				.evaluate((el) => el === document.activeElement),
		).toBe(true);
		expect(await page.getByRole("alert").isVisible()).toBe(true);
		expect(await page.getByLabel("Argumentos (JSON)").inputValue()).toBe(
			"[invalid",
		);
		await page.waitForTimeout(180);
		await page.screenshot({ path: join(screenshots, "mcp-invalid-draft.png") });
		await page.setViewportSize({ width: 900, height: 650 });
		await page.goto(`${server.url.href}?composer`);
		const input = page.getByRole("textbox", { name: "Mensagem para Codex" });
		await input.fill("Revisar projeto");
		const start = page.getByRole("button", { name: "Iniciar conversa" });
		await page.getByText(/OAuth indisponível/).waitFor();
		expect(await start.isDisabled()).toBe(true);
		await openResources(page, "MCP");
		await page.getByText(/sem confirmação a cada chamada/).waitFor();
		await page.waitForTimeout(180);
		await page.screenshot({
			path: join(screenshots, "composer-selection.png"),
		});
		const unavailableOAuth = page.getByRole("checkbox", {
			name: /Documentação e referências/,
		});
		expect(await unavailableOAuth.isChecked()).toBe(true);
		await unavailableOAuth.uncheck();
		expect(await unavailableOAuth.isDisabled()).toBe(true);
		await page.screenshot({
			path: join(screenshots, "oauth-unavailable-selection.png"),
		});
		await page.getByRole("button", { name: "Aplicar", exact: true }).click();
		await page
			.getByRole("button", { name: "Iniciar conversa", disabled: false })
			.waitFor();
		await input.fill("/");
		await page.getByRole("option", { name: /ferramentas:review/ }).waitFor();
		await input.press("ArrowDown");
		await input.press("Enter");
		expect(await input.inputValue()).toBe("/ferramentas:review ");
		await input.press("Shift+Enter");
		expect(await input.inputValue()).toContain("\n");
		await page.waitForTimeout(180);
		await page.screenshot({ path: join(screenshots, "composer-keyboard.png") });

		await page.setViewportSize({ width: 1000, height: 900 });
		await page.goto(`${server.url.href}?composer&claude`);
		await openResources(page, "Skills");
		const builtinSkill = page.getByRole("checkbox", {
			name: "Usar Skill interna debug",
		});
		await builtinSkill.waitFor();
		expect(await builtinSkill.isChecked()).toBe(true);
		const packageSkill = page.getByRole("checkbox", {
			name: /Usar Ferramentas.*Revisar alteração/,
		});
		await packageSkill.waitFor();
		await packageSkill.check();
		await packageSkill.waitFor();
		expect(await packageSkill.isChecked()).toBe(true);
		expect(
			await page
				.getByRole("checkbox", { name: "Usar Revisão local" })
				.isChecked(),
		).toBe(true);
		expect(
			await page
				.getByRole("checkbox", { name: "Usar Revisão importada" })
				.isChecked(),
		).toBe(false);
		expect(await page.getByRole("checkbox", { name: /clear/ }).count()).toBe(0);
		await page.getByRole("button", { name: "Aplicar", exact: true }).click();
		await openResources(page, "Skills");
		expect(await packageSkill.isChecked()).toBe(true);
		expect(await builtinSkill.isChecked()).toBe(true);
		expect(
			await page
				.getByRole("checkbox", { name: "Usar Revisão local" })
				.isChecked(),
		).toBe(true);
		await page.waitForTimeout(180);
		await page.screenshot({
			path: join(screenshots, "claude-skills-selection.png"),
		});
		await page.goto(`${server.url.href}?composer&claude&missing-cli`);
		const inventoryError =
			"Claude Code CLI não encontrado. Instale o CLI para validar os recursos.";
		await page.getByRole("alert").filter({ hasText: inventoryError }).waitFor();
		await page
			.getByRole("textbox", { name: /Mensagem para Claude/ })
			.fill("Revisar projeto");
		expect(await start.isDisabled()).toBe(true);
		await openResources(page, "Skills");
		await page
			.getByRole("dialog")
			.getByRole("alert")
			.filter({ hasText: inventoryError })
			.waitFor();
		expect(
			await page
				.getByRole("tab", { name: "Marketplace de Skills" })
				.isEnabled(),
		).toBe(true);
		expect(
			await page
				.getByRole("button", { name: "Usar seleção como padrão" })
				.isDisabled(),
		).toBe(true);
		await page
			.getByLabel("URL da Skill no GitHub")
			.fill("https://github.com/offline/skill");
		expect(
			await page
				.getByRole("button", { name: "Importar Skill", exact: true })
				.isEnabled(),
		).toBe(true);
		expect(
			await page
				.getByRole("button", { name: "Aplicar", exact: true })
				.isDisabled(),
		).toBe(true);
		await page.waitForTimeout(180);
		await page.screenshot({
			path: join(screenshots, "claude-missing-cli-skills.png"),
		});
		expect(errors).toEqual([]);
		console.log(`Extension UI screenshots: ${screenshots}`);
	} finally {
		await browser.close();
		server.stop(true);
	}
}, 60000);
