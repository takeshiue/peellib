// SPDX-License-Identifier: MIT
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const root = path.resolve(process.argv[2] || path.join(__dirname, ".."));
const read = file => readFileSync(path.join(root, file), "utf8");
const { version } = JSON.parse(read("package.json"));

async function checkExamples(browser, lang) {
  const doc = read(lang === "en" ? "SPECIFICATION.md" : "SPECIFICATION.ja.md");
  assert.ok(doc.startsWith("# Peellib " + version));
  const [, html] = doc.match(/```html\n([\s\S]*?)\n```/);
  const snippets = Array.from(doc.matchAll(/```js\n([\s\S]*?)\n```/g), match => match[1]);
  const replacement = pattern => {
    const script = snippets.find(source => pattern.test(source));
    assert.ok(script, lang + " missing example " + pattern);
    return html.replace(/<script>[\s\S]*?<\/script>/, () => "<script>" + script + "</script>");
  };
  const page = await browser.newPage({ hasTouch: true, isMobile: true,
    viewport: { width: 360, height: 760 }, reducedMotion: "reduce" });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  const sources = {
    "/book": [html, "text/html"],
    "/card": [replacement(/mode: "flip"(?![\s\S]*badge:)/), "text/html"],
    "/album": [replacement(/reader\.refresh\(\)/), "text/html"],
    "/badge": [replacement(/badge:/), "text/html"],
    "/src/peellib.js": [read("src/peellib.js"), "text/javascript"],
    "/src/peellib.css": [read("src/peellib.css"), "text/css"],
  };
  await page.route("**/*", route => {
    const [body, contentType] = sources[new URL(route.request().url()).pathname] || [];
    return body ? route.fulfill({ body, contentType }) : route.abort();
  });
  await page.goto("https://peellib.test/album");
  assert.deepEqual(await page.evaluate(() => [reader.pageCount, typeof reader.flip]), [3, "undefined"]);
  const next = page.locator('[data-peellib-control="next"]');
  const status = page.locator('[data-peellib-control="pageStatus"]');
  for (const index of [1, 2, 0]) {
    await next.tap({ timeout: 3000 });
    assert.equal(await page.evaluate(() => reader.index), index);
    assert.equal(await status.textContent(), (index + 1) + " / 3");
  }
  await page.locator('[data-peellib-control="previous"]').tap();
  assert.equal(await page.evaluate(() => reader.index), 2);
  for (const kind of ["book", "card", "badge"]) {
    await page.goto("https://peellib.test/" + kind);
    const card = kind !== "book";
    const handle = page.locator(".peellib-handle:visible");
    assert.deepEqual(await page.evaluate(() => [
      reader.index, reader.pageCount, typeof reader.flip, book.classList.contains("peellib-rigid")
    ]), [0, 2, card ? "function" : "undefined", card]);
    assert.equal(await handle.getAttribute("data-level"), card ? "bottom" : "top");
    if (kind === "badge") {
      assert.equal(await handle.locator("span").evaluate(label => getComputedStyle(label).opacity), "0.7");
    }
    await handle.tap();
    assert.equal(await page.evaluate(() => reader.index), 1);
    await handle.tap();
    assert.equal(await page.evaluate(() => reader.index), 0);
  }
  assert.deepEqual(await page.evaluate(() => {
    reader.destroy();
    const states = [];
    for (const mode of ["peel", "Flip", "flip"]) {
      const item = Peellib.mount(book, { mode, sound: false, material: "cardstock", orime: { corner: "typo" } });
      const handle = book.querySelector(".peellib-handle:not([hidden])");
      states.push([typeof item.flip, handle.dataset.level, handle.dataset.side]);
      item.destroy();
    }
    const events = [];
    book.addEventListener("peellib:error", e => events.push([e.detail.reason, e.detail.count]));
    const old = Peellib.mount(book, { mode: "flip", sound: false });
    const second = book.querySelectorAll("article")[1];
    second.remove();
    old.refresh();
    book.append(second);
    const restored = [second.hidden, second.inert, book.classList.contains("peellib-mounted")];
    const next = Peellib.mount(book, { mode: "flip", sound: false });
    next.flip({ immediate: true });
    return [states, events, restored, next.index];
  }), [
    [["undefined", "top", "right"], ["undefined", "top", "right"], ["function", "bottom", "right"]],
    [["invalid-face-count", 1]], [false, false, false], 1,
  ]);
  assert.deepEqual(errors, []);
  await page.close();
  console.log("PASS", version, lang, "Peel, wrapping album, Flip, badge, defaults, invalid options and remount");
}
(async () => {
  const browser = await chromium.launch({ channel: process.env.PEELLIB_BROWSER_CHANNEL || "chrome" });
  try {
    for (const lang of ["en", "ja"]) await checkExamples(browser, lang);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
