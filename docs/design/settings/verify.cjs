// Execute no checkout com Playwright e o navegador correspondente instalados.
const { chromium, webkit } = require("playwright");
const { pathToFileURL } = require("node:url");
const path = require("node:path");
const assert = require("node:assert/strict");
(async () => {
	const browser = await (process.argv.includes("webkit") ? webkit : chromium).launch();
	const errors = [];
	try {
		const p = await browser.newPage({ viewport: { width: 1280, height: 865 } });
		p.setDefaultTimeout(5000);
		p.on("pageerror", (e) => {
			console.error(e);
			errors.push(e);
		});
		p.on("console", (msg) => console.log(msg.text()));
		await p.goto(pathToFileURL(path.join(__dirname, "index.html")).href);
		const click = (a, prefix = "") =>
			p
				.locator(prefix + '[data-do="' + a + '"]')
				.first()
				.click();
		const nav = (a) => click("go:" + a, "nav ");
		const ok = () => p.locator("dialog[open] footer .primary").click();
		const see = async (sel, what) =>
			assert.ok((await p.locator(sel).innerText()).includes(what), what);
		const search = async (text) => {
			await p.keyboard.press("Meta+f");
			await p.fill("#find", text);
			await p.keyboard.press("Enter");
		};
		const check = async (a) =>
			(await p.locator('article [data-do="' + a + '"]').getAttribute("aria-checked")) === "true";
		await click("toggle:codex");
		await click("move:codex");
		await click("place:codex:0");
		await click("palette", "header ");
		await see("dialog .miniTabs .active", "Codex");
		await p.keyboard.press("Tab");
		await see("dialog .miniTabs .active", "Busca local");
		await p.keyboard.press("Escape");
		await p.locator("[data-plugin=codex]").dragTo(p.locator("[data-plugin=claude]"));
		assert.equal(await p.locator("[data-plugin]").last().getAttribute("data-plugin"), "codex");
		for (const a of ["local", "github", "codex", "claude"]) await click("toggle:" + a);
		assert(await check("toggle:claude"));
		await p.reload();
		console.log("Order, preview, last active guard OK");
		await search("esforço");
		assert.equal(await p.evaluate(() => document.activeElement.dataset.key), "effort");
		await p.selectOption("[data-key=effort]", "Alto");
		await click("toggle:codex");
		await click("login");
		await click("missing");
		await ok();
		await ok();
		await see("article", "Conectado");
		await nav("claude");
		await click("go:claude:1");
		await click("catalog");
		await click("install:2");
		await ok();
		assert(!(await check("default:2")));
		await click("default:2");
		assert(await check("default:2"));
		await click("theme");
		await nav("codex");
		await click("go:codex:1");
		assert(!(await check("default:2")));
		await click("go:codex:3");
		await click("connect:5");
		await ok();
		assert(!(await check("default:5")));
		await click("default:5");
		await click("server");
		await ok();
		await see("article", "Design");
		await click("detail:7");
		await click("editServer:7");
		await ok();
		await click("go:codex:4");
		await click("clear:codex");
		await click("close", "dialog[open] ");
		await see("article", "3 conversas");
		console.log("Search, login, skills, MCP, isolation, cancel OK");
		await p.reload();
		await nav("github");
		await click("go:github:1");
		await click("filter");
		await p.fill("[name=name]", "Meus testes");
		await p.fill("[name=value]", "org:lume");
		await ok();
		await see("article", "Meus testes");
		await click("palette", "header ");
		await p.selectOption("[data-key=currentFilter]", "Meus testes");
		await see("#results", "org:lume");
		await p.keyboard.press("Enter");
		await see("dialog", "Simular clone");
		await ok();
		await see("dialog", "Abrir no VS Code");
		await ok();
		await click("go:github:2");
		await click("repo", "article ");
		await p.keyboard.press("Escape");
		await nav("local");
		await click("go:local:1");
		await click("review");
		await click("draft:claude");
		assert.match(await p.inputValue("[name=prompt]"), /pull\/42/);
		await ok();
		await nav("files");
		await click("flag:files");
		await click("samplefile");
		await see("#results", "Orçamento anual");
		await p.keyboard.press("Escape");
		console.log("GitHub, review, files OK");
		await search("proxy");
		await p.selectOption("[data-key=proxy]", "Manual");
		await click("proxy");
		await p.fill("[name=host]", "falha.local");
		await ok();
		await click("test");
		await see("article", "Falha");
		await click("proxy");
		await p.fill("[name=host]", "example.local");
		await ok();
		await click("test");
		await see("article", "bem-sucedida");
		await click("guide");
		await see("dialog", "Organizar");
		await p.keyboard.press("Escape");
		console.log("Proxy and guide OK");
		for (const width of [1080, 390]) {
			await p.setViewportSize({ width, height: 760 });
			for (const id of [
				"general",
				"shortcuts",
				"network",
				"files",
				"plugins",
				"local",
				"github",
				"codex",
				"claude",
			]) {
				if (width < 841) await click("menu", "header ");
				await nav(id);
				for (let j = 0; j < Math.max(1, await p.locator(".tabs button").count()); j++) {
					if (await p.locator(".tabs button").count())
						await p.locator(".tabs button").nth(j).click();
					let overflow = await p.evaluate(() => {
						const a = document.querySelector("article");
						return a.scrollWidth - a.clientWidth;
					});
					if (overflow) errors.push([width, id, j, overflow]);
				}
			}
		}
		assert.deepEqual(errors, []);
		console.log("All sections at both widths OK");
	} finally {
		await browser.close();
	}
})();
