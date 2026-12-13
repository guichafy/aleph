const { chromium, webkit } = require("playwright");
const { pathToFileURL } = require("node:url");
const path = require("node:path");
const assert = require("node:assert/strict");

async function run(engine) {
	const browser = await engine.launch();
	try {
		const errors = [];
		const p = await browser.newPage({ viewport: { width: 1240, height: 910 } });
		p.setDefaultTimeout(3500);
		p.on("pageerror", (e) => {
			errors.push(e.message);
			console.error(e.message);
		});
		const click = (a) =>
			p
				.locator('[data-do="' + a + '"]')
				.first()
				.click();
		const shot = async (name) => {
			if (engine === chromium && process.argv.includes("--capture")) {
				await p
					.locator(name === "mcp" ? "#modal" : ".window")
					.screenshot({ path: path.resolve(__dirname, "../../superpowers/mockups/devin-" + name + ".png") });
			}
		};
		const search = async (q) => {
			await p.keyboard.press("Meta+f");
			await p.keyboard.type(q);
			await p.keyboard.press("Enter");
		};
		await p.goto(pathToFileURL(path.join(__dirname, "index.html")).href);
		await p.waitForSelector(".prefs");
		assert(
			!(await p
				.locator("body")
				.innerText()
				.then((t) => t.includes("undefined"))),
		);
		await p.click("#theme");
		await shot("configuracoes");
		await click("toggle:devin");
		assert(await p.locator(".notice").isVisible());
		await search("devin modelo");
		assert.equal(await p.evaluate(() => document.activeElement.id), "model");
		await p.selectOption("#model", "1");
		await click("toggle:devin");
		await click("go:plugins");
		assert.match(await p.locator("article").innerText(), /5 de 5 ativos/);
		await search("devin mcp");
		assert(await p.locator(".mcpHead").isVisible());
		await click("back");
		assert(await p.locator(".preview").isVisible());
		await click("forward");
		await shot("servidores");
		await click("go:sessions");
		await shot("sessoes");
		await click("clear");
		await p.keyboard.press("Escape");
		assert.match(await p.locator("article").innerText(), /3 conversas/);
		await click("go:general");
		for (const state of ["missing", "login", "isolated"]) {
			await p.selectOption("#auth", state);
			await click("verify");
			await click("proceed");
		}
		await p.click("#reset");
		await p.click("#theme");
		await click("try");
		await shot("paleta");
		await p.keyboard.press("Enter");
		await shot("chat");
		await click("deny");
		await click("p0");
		await click("resources");
		await p.locator("dialog input").first().check();
		await shot("mcp");
		await click("close");
		await click("p2");
		await search("servidores");
		await click("connect");
		await click("linked");
		await click("try");
		await click("resources");
		assert.equal(await p.locator("dialog input:checked").count(), 0);
		await p.locator("dialog input").last().check();
		await click("save");
		await p.selectOption("#model", "2");
		await p.fill("#msg", "Teste local <em>literal</em>");
		await click("send");
		await click("resources");
		assert.match(await p.locator("dialog").innerText(), /Projetos/);
		await click("close");
		await click("allow");
		await click("stop");
		await p.fill("#msg", "Mensagem da conversa");
		await click("send");
		await click("p0");
		assert.equal(await p.locator(".session").count(), 4);
		assert.match(await p.locator(".session").first().innerText(), /Teste local <em>literal<\/em>/);
		assert.equal(await p.locator("#model").inputValue(), "0");
		await p.keyboard.press("ArrowUp");
		assert.equal(await p.locator(".session.chosen").getAttribute("data-do"), "open3");
		await p.keyboard.press("ArrowDown");
		assert.equal(await p.locator(".session.chosen").getAttribute("data-do"), "open0");
		await click("open1");
		assert.match(await p.locator("#log").innerText(), /Você recusou/);
		await click("p0");
		await click("open0");
		assert.match(await p.locator("#log").innerText(), /Mensagem da conversa/);
		assert.match(await p.locator(".tools").innerText(), /Opus/);
		await click("resources");
		assert.match(await p.locator("dialog").innerText(), /Projetos/);
		await click("close");
		await click("p0");
		await click("resources");
		assert.equal(await p.locator("dialog input:checked").count(), 0);
		await click("close");
		await click("p2");
		await click("go:sessions");
		await click("clear");
		assert.match(await p.locator("dialog").innerText(), /4 conversas/);
		await click("confirmClear");
		assert.match(await p.locator("article").innerText(), /0 conversas/);
		await click("try");
		await p.fill("#msg", "Depois da limpeza");
		await click("send");
		await click("p0");
		assert.equal(await p.locator(".session").count(), 1);
		await p.keyboard.press("ArrowDown");
		assert.equal(await p.locator(".session.chosen").getAttribute("data-do"), "open0");
		await click("p2");
		assert.match(await p.locator("article").innerText(), /1 conversa\b/);
		await p.setViewportSize({ width: 390, height: 800 });
		await p.locator(".prefs aside").waitFor({ state: "hidden" });
		await search("login");
		assert.equal(await p.evaluate(() => document.activeElement.dataset.do), "verify");
		for (const tab of ["general", "mcp", "sessions"]) {
			await p.locator('.tabs [data-do="go:' + tab + '"]').click();
			assert(await p.locator("article").evaluate((e) => e.scrollWidth <= e.clientWidth + 1));
		}
		assert.deepEqual(errors, []);
		console.log(engine.name() + " OK");
	} finally {
		await browser.close();
	}
}
(async () => {
	for (const engine of [chromium, webkit]) await run(engine);
})().catch((err) => {
	console.error(err);
	process.exitCode = 1;
});
