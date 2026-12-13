import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
import { arch, point } from "../src/lib/aleph-mark";

const glyph = (stroke: string, fill: string, weight = 14) => `
  <path d="${arch}" stroke="${stroke}" stroke-width="${weight}" fill="none" stroke-linecap="round"/>
  <circle cx="${point.cx}" cy="${point.cy}" r="${point.r}" fill="${fill}"/>`;
const mark = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
 <defs>
  <linearGradient id="arc" x1="0" y1="1" x2=".96" y2=".7">
    <stop stop-color="#75efe1"/><stop offset=".48" stop-color="#fbfaff"/><stop offset="1" stop-color="#b5a0ff"/>
  </linearGradient>
 </defs>
${glyph("url(#arc)", "#ffd28a")}
</svg>`;

const tile = (
	small: boolean,
) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
 <defs>
  <radialGradient id="ink" cx=".4" cy="1" r="1.15">
   <stop stop-color="#393878"/><stop offset=".55" stop-color="#171831"/><stop offset="1" stop-color="#302a5c"/>
  </radialGradient>
  <linearGradient id="rim" x2=".26" y2="1">
   <stop stop-color="#b2a5ff"/><stop offset=".6" stop-color="#7569b8"/><stop offset="1" stop-color="#4e4a81"/>
  </linearGradient>
  <radialGradient id="light">
   <stop stop-color="#ffb968" stop-opacity=".56"/><stop offset="1" stop-color="#fd9194" stop-opacity="0"/>
  </radialGradient>
 </defs>
 <rect x="102" y="102" width="820" height="820" rx="186" fill="url(#ink)" stroke="url(#rim)" stroke-width="9"/>
 ${
		small
			? ""
			: `<g transform="translate(512 600)" stroke-width="3" fill="none">
 ${Array.from({ length: 12 }, (_, i) => `<ellipse rx="${100 + i * 26}" ry="${100 + i * 9}" transform="rotate(${i * 15})" stroke="url(#rim)" opacity="${0.56 - i * 0.033}"/>`).join("")}
 <circle r="205" fill="url(#light)"/></g>`
 }
 <g transform="translate(${small ? "192 192" : "218 218"}) scale(${small ? 6.4 : 5.88})">${mark.replace("viewBox=", 'width="100" height="100" viewBox=')}</g>
</svg>`;

// Optical variant for the 22 pt status item. The system supplies the tint.
const template = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 22 22">
 <path d="M3.5 18 9.18 5.28C9.9 3.58 12.1 3.58 12.82 5.28L18.5 18" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/>
 <circle cx="11" cy="14" r="2.25" fill="currentColor"/>
</svg>`;
const icons = "site/public/icons";
await mkdir("aleph.iconset", { recursive: true });
await Bun.write(`${icons}/mark.svg`, mark);
const browser = await chromium.launch();
try {
	const page = await browser.newPage();
	async function render(
		path: string,
		size: number,
		art: string,
		height = size,
	) {
		await page.setViewportSize({ width: size, height });
		await page.setContent(
			`<style>body{margin:0}body>svg{display:block;width:100%;height:100%}</style>${art}`,
		);
		await page.screenshot({ path, omitBackground: true });
	}
	for (const size of [16, 32, 128, 256, 512]) {
		for (const scale of [1, 2]) {
			const px = size * scale;
			await render(
				`aleph.iconset/icon_${size}x${size}${scale === 2 ? "@2x" : ""}.png`,
				px,
				tile(px <= 64),
			);
		}
	}
	await render(`${icons}/icon.png`, 180, tile(false));
	await render(`${icons}/icon-512.png`, 512, tile(false));
	await render("site/public/favicon.png", 48, tile(true));
	await render("src/bun/tray-icon.png", 88, template);
	for (const dark of [false, true]) {
		await render(
			`docs/brand/tray-preview-${dark ? "dark" : "light"}.png`,
			280,
			`<div style="display:grid;place-items:center;height:100%;color:${dark ? "white" : "black"};background:${dark ? "#191b33" : "#f6f6fc"}"><div style="width:44px;height:44px">${template}</div></div>`,
			64,
		);
	}
} finally {
	await browser.close();
}
