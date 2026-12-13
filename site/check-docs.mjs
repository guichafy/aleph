// Run on the exact HTML that the existing Pages workflow will deploy.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pagesOrigin, pagesPath } from "./repository.mjs";

const pages = [
	["/", "One shortcut for everything", "Um atalho para tudo"],
	["/docs/", "Aleph guide", "Guia do Aleph"],
	["/releases/", "Aleph releases", "Versões do Aleph"],
];

for (const [path, en, br] of pages) {
	const english = pagesPath + path;
	const portuguese = pagesPath + "/pt-br" + path;
	for (const pt of [false, true]) {
		const prefix = pt ? "/pt-br" : "";
		const root = pagesPath + prefix;
		const file = "dist" + prefix + path + "index.html";
		const html = await readFile(file, "utf8");
		const expect = (value) => assert.ok(html.includes(value), file + " missing " + value);
		expect(`<html lang="${pt ? "pt-BR" : "en"}"`);
		expect(pt ? br : en);
		expect(`rel="canonical" href="${pagesOrigin}${root}${path}"`);
		expect(`hreflang="en" href="${pagesOrigin}${english}"`);
		expect(`hreflang="pt-BR" href="${pagesOrigin}${portuguese}"`);
		expect(`hreflang="x-default" href="${pagesOrigin}${english}"`);
		expect(`id="language" href="${pt ? english : portuguese}"`);
		for (const [target] of pages) expect(`href="${root}${target}"`);
		expect(`href="${pagesPath}/latest.json"`);

		if (path === "/") {
			expect(pt ? "Como atualizo o Aleph?" : "How do I update Aleph?");
			expect(pt ? "aba Busca local selecionada" : "Local Search tab selected");
		}
		if (path === "/releases/") {
			const downloads = [...html.matchAll(/<a href="([^"]+\.zip)"[^>]*>([\s\S]*?)<\/a>/g)];
			for (const [, href, label] of downloads) {
				const version = href.match(/\/v([\w.-]+)\/[^/]+-\1-macos-arm64\.zip$/)?.[1];
				assert.ok(version && label.includes(`Aleph v${version}<`), file + " incorrect download " + href);
			}
			assert.equal(downloads.length, (html.match(/<span class="md:hidden">ZIP<\/span>/g) ?? []).length);
		}

		const anchors = [...html.matchAll(/href="#([^"]+)"/g)];
		if (path === "/docs/") {
			assert.ok(anchors.length, "Missing guide index");
			expect(pt ? "Percorrer os resultados" : "Move through results");
			const github = html.match(/<section id="github"[^>]*>([\s\S]*?)<\/section>/)?.[1];
			assert.ok(github, file + " missing GitHub guide");
			for (const step of [
				"GitHub CLI", "Stars", "Listas", "README", "Clonar", "Já tenho um clone",
				"Locais", "Visual Studio Code", pt ? "prévia lateral" : "side panel",
			]) {
				assert.ok(github.includes(step), file + " missing GitHub step " + step);
			}
			const devin = html.match(/<section id="devin"[^>]*>([\s\S]*?)<\/section>/)?.[1];
			assert.ok(devin, file + " missing Devin preview");
			expect('href="#devin"');
			for (const text of [
				pt ? "Prévia do Devin" : "Devin preview",
				pt ? "ainda não está disponível" : "not available in the current release",
				"Agent Client Protocol", "MCP", "Permitir uma vez", "Recusar",
				pt ? "Cada conversa tem uma pasta própria" : "Each conversation has its own folder",
			]) {
				assert.ok(devin.includes(text), file + " missing preview text " + text);
			}
			const images = [...devin.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/g)];
			assert.equal(images.length, 4, file + " missing Devin screens");
			for (const [, src] of images) {
				assert.ok(src.startsWith(pagesPath + "/"), file + " incorrect image base " + src);
				assert.ok(devin.includes(`href="${src}"`), file + " missing full-size preview " + src);
				await readFile("dist" + src.slice(pagesPath.length));
			}
			const shortcuts = [...html.matchAll(/<dt\b[^>]*>(.*?)<\/dt>/gs)]
				.map(([, keys]) => keys.replace(/<[^>]+>/g, "").trim());
			assert.deepEqual(shortcuts, [
				pt ? "⌘⇧Espaço" : "⌘⇧Space", "Tab", "CtrlTab", "↑↓", "Enter", "⌘K", "Esc", "ShiftEnter",
			]);
		}
		for (const [, id] of anchors) expect(`id="${id}"`);
	}
}
console.log("Verified English and Brazilian Portuguese pages at " + pagesPath);
