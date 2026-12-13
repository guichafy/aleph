// Run on the exact HTML that the existing Pages workflow will deploy.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pagesOrigin, pagesPath } from "./repository.mjs";

const docs = await readFile("dist/docs/index.html", "utf8");
const path = `${pagesPath}/docs/`;
for (const page of ["dist/index.html", "dist/releases/index.html"]) {
	const html = await readFile(page, "utf8");
	assert.ok(html.includes(`href="${path}"`), `Missing guide link on ${page}`);
}
assert.ok(docs.includes(`href="${pagesOrigin}${path}"`), "Invalid guide canonical URL");
assert.ok(docs.includes(`href="${pagesPath}/releases/"`), "Missing downloads link");
const topics = [...docs.matchAll(/href="#([^"]+)"/g)];
assert.ok(topics.length, "Missing guide index");
for (const [, id] of topics) {
	assert.ok(docs.includes(`id="${id}"`), `Missing guide section #${id}`);
}
console.log(`Verified ${topics.length} guide links at ${path}`);
