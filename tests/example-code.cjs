const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const { version } = require("../package.json");

const root = path.resolve(__dirname, "..");
const site = process.argv[2] || pathToFileURL(path.join(root, "site") + path.sep).href;
const pages = ["pages-preview", "walk-pages-demo", "dining-pages-demo", "contract-demo"]
  .flatMap(name => [name, name + "-en"]).concat("lost-and-found-manga", "pdf-peel");
const local = new Set(["camera-demo", "walk-book", "contract"]);

function minimalExample(lang) {
  const file = path.join(root, lang === "ja" ? "README.ja.md" : "README.md");
  return readFileSync(file, "utf8").replaceAll("\r\n", "\n").split("```html\n")[1].split("\n```")[0];
}

async function verify(page, name) {
  const responseErrors = [];
  const requests = [];
  page.on("pageerror", error => responseErrors.push(error.message));
  page.on("request", request => {
    const url = new URL(request.url());
    if (["http:", "https:"].includes(url.protocol) && url.origin !== new URL(site).origin) requests.push(url.href);
  });
  // The file preview normally loads PDF.js remotely. The PDF tests cover the renderer separately.
  if (site.startsWith("file:")) await page.route("https://**/*", route => route.abort());
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { value: {
      async writeText(source) {
        if (window.denyCopy) throw new Error("Clipboard unavailable");
        window.clipboardText = source;
      },
    } });
  });
  await page.goto(new URL(name + ".html", site).href);
  const lang = await page.locator("html").getAttribute("lang");
  const panels = await page.locator("[data-example]").all();
  const main = name.startsWith("pages-preview");
  assert.equal(panels.length, main ? 7 : 1, name);
  assert.equal(await page.locator('script[src="../src/peellib.js"]').count(), 1);
  for (const panel of panels) {
    const id = await panel.getAttribute("data-example");
    const block = panel.locator(".code-content");
    const code = block.locator("pre code");
    const setup = id === "basic" ? page.locator(".code-column .code-setup") : panel.locator(".code-setup");
    const imports = await setup.locator("pre code").textContent();
    const source = await code.textContent();
    assert.ok(source, id);
    const copy = block.locator(".copy-html");
    const show = panel.locator(".show-code");
    const prefix = local.has(id) ? "./src/" : `https://cdn.jsdelivr.net/npm/peellib@${version}/src/`;
    assert.doesNotMatch(source, /<!doctype|<html|<head|<body|<style|<link|<script src|example-code|demoCode\.|file:\/\//i);
    assert.equal(await setup.getAttribute("open"), null);
    assert.ok(imports.includes(`href="${prefix}peellib.css"`), id);
    assert.ok(imports.includes(`src="${prefix}peellib.js"`), id);
    assert.doesNotMatch(imports, /<body|<html|Peellib\.mount/);
    if (local.has(id)) {
      assert.doesNotMatch(imports, /cdn\.jsdelivr\.net/);
      assert.equal(await setup.locator('a[href$=".zip"]').count(), 1);
    } else assert.match(imports, /<!-- .*jsDelivr.* -->/);
    if (id !== "catalog") {
      assert.ok(source.startsWith('<div id="book">'), id);
      assert.equal(source.match(/data-peellib-page/g)?.length, 2, id);
      assert.ok(source.includes('Peellib.mount(document.getElementById("book")'), id);
    }
    if (id === "basic") {
      const readme = minimalExample(lang);
      assert.equal(source.split("\n").length, 7);
      assert.ok(readme.includes('Peellib.mount(document.getElementById("book")'));
      assert.ok(readme.includes('<div id="book">'));
      for (const label of (lang === "ja" ? ["1枚目", "2枚目"] : ["First page", "Second page"])) {
        assert.ok(source.includes(`data-peellib-page>${label}<`));
        assert.ok(readme.includes(`data-peellib-page>${label}<`));
      }
      for (const line of imports.split("\n").filter(line => /^<(link|script) /.test(line))) {
        assert.ok(readme.includes(line), line);
      }
      assert.ok(await copy.isHidden());
      assert.ok(await panel.locator(".code-illustration").evaluate(img => img.naturalWidth > 0));
      await panel.locator(".code-cover").press("Enter");
      await copy.waitFor();
      await panel.locator("[data-peellib-direction=kaeshi]").click();
      await panel.locator(".code-cover").waitFor();
      await panel.locator("[data-peellib-direction=orime]").click();
      await copy.waitFor();
      assert.ok(await code.isVisible());
    } else {
      assert.ok((await panel.locator(".code-note").textContent()).trim(), id);
      if (id === "catalog") {
        assert.match(imports, /peellib-pdf\.js/);
        assert.match(source, /pdf-peel-sample\.pdf/);
        assert.doesNotMatch(source, /sample-data|base64|type="file"/);
      } else {
        const reader = page.locator("#" + id);
        assert.ok(await reader.evaluate(node => node.classList.contains("peellib-mounted")), id);
        if (id === "architecture") {
          await reader.locator("[data-peellib-direction=orime]").click();
          await reader.locator("[data-peellib-page]").first().waitFor({ state: "hidden" });
        }
      }
      assert.equal(await show.getAttribute("aria-expanded"), "false");
      assert.ok(await copy.isHidden());
      await show.click();
      assert.ok(await code.isVisible(), id);
    }
    assert.equal(await copy.innerText(), lang === "ja" ? "コピー" : "Copy");
    await copy.click();
    assert.equal(await page.evaluate(() => window.clipboardText), source, id);
    assert.equal(await copy.getAttribute("data-copied"), "");
    assert.equal(await code.textContent(), source, id);
    await setup.locator("summary").click();
    await setup.locator(".copy-html").click();
    assert.equal(await page.evaluate(() => window.clipboardText), imports, id);
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      const fits = await panel.evaluate(node => {
        const box = node.getBoundingClientRect();
        return box.left >= -1 && box.right <= innerWidth + 1 &&
          document.documentElement.scrollWidth <= innerWidth &&
          [...node.querySelectorAll("button")].every(button => !button.getClientRects().length || button.offsetHeight >= 44);
      });
      assert.ok(fits, `${name} / ${id} at ${width}px`);
    }
    await setup.locator("summary").click();
    assert.ok(await setup.locator(".copy-html").isHidden());
    if (id !== "basic") await show.click();
    if (id === "architecture") {
      await page.evaluate(() => { window.denyCopy = true; });
      await show.click();
      await copy.click();
      assert.equal(await copy.getAttribute("data-copied"), null);
      assert.equal(await show.getAttribute("aria-expanded"), "true");
      assert.ok(await page.evaluate(() => getSelection().toString()) === source);
      assert.ok(await block.locator(".code-status").isVisible());
      await page.evaluate(() => { window.denyCopy = false; });
      await show.click();
    }
  }
  assert.deepEqual(responseErrors, []);
  assert.deepEqual(requests.filter(url => !(site.startsWith("file:") && name === "pdf-peel" &&
    url.startsWith("https://cdn.jsdelivr.net/npm/pdfjs-dist@"))), []);
  console.log("PASS", name, panels.length, "snippets and setup");
}

(async () => {
  const browser = await chromium.launch({ channel: process.env.PEELLIB_BROWSER_CHANNEL || "chrome" });
  try {
    for (const name of pages) {
      const page = await browser.newPage({ reducedMotion: "reduce" });
      page.setDefaultTimeout(15000);
      page.setDefaultNavigationTimeout(30000);
      await verify(page, name);
      await page.close();
    }
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
