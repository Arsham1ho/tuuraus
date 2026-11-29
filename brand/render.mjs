// Renders the SVG mark to the PNG sizes browsers and phones ask for.
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
const svg = readFileSync(new URL("./mark.svg", import.meta.url), "utf8");
const browser = await chromium.launch();
const page = await browser.newPage();
for (const [size, file, pad] of [[180, "apple-touch-icon.png", 0], [192, "icon-192.png", 0], [512, "icon-512.png", 0], [512, "icon-maskable-512.png", 64]]) {
  await page.setViewportSize({ width: size, height: size });
  const inner = size - pad * 2;
  await page.setContent(`<body style="margin:0;background:${pad ? "#0b0b0f" : "transparent"};display:grid;place-items:center;width:${size}px;height:${size}px">${svg.replace("<svg ", `<svg width="${inner}" height="${inner}" `)}</body>`);
  await page.screenshot({ path: new URL(`../public/${file}`, import.meta.url).pathname, omitBackground: !pad });
}
// Social preview card, 1200x630
await page.setViewportSize({ width: 1200, height: 630 });
await page.setContent(`<body style="margin:0;width:1200px;height:630px;display:flex;align-items:center;gap:56px;padding:0 110px;box-sizing:border-box;background:radial-gradient(circle at 1px 1px,rgba(20,24,40,.11) 1px,transparent 0) 0 0/22px 22px,radial-gradient(60vw 60vh at 0 0,rgba(96,132,255,.22),transparent 70%),radial-gradient(60vw 60vh at 100% 100%,rgba(255,140,90,.16),transparent 70%),#f2f1ed;font-family:system-ui">
  ${svg.replace("<svg ", '<svg width="220" height="220" ')}
  <div><div style="font:800 92px/1 system-ui;letter-spacing:-.04em;color:#0b0b0f">Tuuraus</div>
  <div style="font:500 34px/1.3 system-ui;color:#4a4a55;margin-top:18px">Siivooja sairastui?<br>Tuuraaja viidessä vaiheessa.</div></div></body>`);
await page.screenshot({ path: new URL("../public/og.png", import.meta.url).pathname });
await browser.close();
console.log("rendered");
