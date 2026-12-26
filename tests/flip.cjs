// SPDX-License-Identifier: MIT
const assert = require("node:assert/strict");
const path = require("node:path");
const { readFileSync } = require("node:fs");
const { pathToFileURL } = require("node:url");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const root = path.resolve(__dirname, "..");

async function fixture(browser) {
  const page = await browser.newPage({ viewport: { width: 400, height: 620 }, hasTouch: true });
  page.setDefaultTimeout(12000);
  await page.setContent('<html lang="en"><style>body{margin:20px} #card{width:360px} article{height:240px}</style>' +
    '<div id="card"><article data-peellib-page style="background:#774433" id="a">Front</article>' +
    '<article data-peellib-page style="background:#325567" id="b"><button id="button">Back</button><input value="before"></article></div></html>');
  await page.addStyleTag({ path: path.join(root, "src/peellib.css") });
  await page.addScriptTag({ path: path.join(root, "src/peellib.js") });
  await page.evaluate(() => {
    window.log = [];
    window.errors = [];
    window.original = card.outerHTML;
    window.clicks = 0;
    button.addEventListener("click", () => clicks++);
    card.addEventListener("peellib:error", event => errors.push(event.detail));
    window.start = (material, config = {}) => {
      window.reader = Peellib.mount(card, {
        mode: "flip", material, sound: false, ...config,
        onTurnStart: e => log.push(["start", e.from, e.to]),
        onPageChange: e => log.push(["change", e.from, e.to]),
        onTurnComplete: e => log.push(["complete", e.from, e.to]),
        onTurnCancel: e => log.push(["cancel", e.reason])
      });
    };
  });
  return page;
}
async function drag(page, fraction, backward = false) {
  const handle = page.locator(".peellib-handle:visible");
  const box = await handle.boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + (backward ? 1 : -1) * 360 * .85 * fraction, y, { steps: 4 });
}
async function idle(page, index) {
  await page.waitForFunction(i => !card.classList.contains("peellib-turning") && reader.index === i, index);
}
async function exercise(browser, material) {
  const page = await fixture(browser);
  const rigid = material === "cardstock";
  await page.evaluate(m => start(m, { wrapAround: true }), material);
  assert.deepEqual(await page.evaluate(() => [reader.index, reader.pageCount, a.inert, b.inert, b.hidden, card.querySelectorAll(".peellib-handle:not([hidden])").length]), [0, 2, false, true, true, 1]);
  await drag(page, .28);
  const during = await page.evaluate(() => {
    const style = el => getComputedStyle(el);
    return [style(a).clipPath, style(b).clipPath, style(a).transform, style(b).transform,
      style(b).backfaceVisibility, card.querySelectorAll("input").length, b.inert];
  });
  assert.equal(during[5], 1);
  assert(during[6]);
  if (rigid) {
    assert.deepEqual(during.slice(0, 2), ["none", "none"]);
    assert.equal(during[4], "hidden");
    assert(during.slice(2, 4).every(t => t.startsWith("matrix3d(")));
  } else {
    assert(during.slice(0, 2).every(t => t.startsWith("polygon(")));
    assert(during.slice(2, 4).every(t => t.startsWith("matrix(")));
  }
  await page.mouse.up();
  await idle(page, 0);
  assert.deepEqual(await page.evaluate(() => log.splice(0)), [["start", 0, 1], ["cancel", "threshold"]]);
  await drag(page, .78);
  await page.mouse.up();
  await idle(page, 1);
  assert.deepEqual(await page.evaluate(() => log.splice(0)), [["start", 0, 1], ["change", 0, 1], ["complete", 0, 1]]);
  assert.deepEqual(await page.evaluate(() => [a.hidden, a.inert, b.inert, getComputedStyle(b).transform]), [true, true, false, "none"]);
  await page.locator("input").fill("kept");
  await page.locator("#button").click();
  await drag(page, .78, true);
  await page.mouse.up();
  await idle(page, 0);
  await page.locator(".peellib-handle:visible").press("ArrowRight");
  await idle(page, 1);
  assert.deepEqual(await page.evaluate(() => [clicks, b.querySelector("input").value, document.activeElement.dataset.peellibDirection]), [1, "kept", "kaeshi"]);
  await page.evaluate(() => reader.flip({ immediate: true }));
  await idle(page, 0);
  await page.evaluate(() => { reader.flip(); reader.refresh(); });
  await idle(page, 0);
  assert.deepEqual(await page.evaluate(() => log.at(-1)), ["cancel", "refresh"]);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.evaluate(() => reader.flip());
  assert.deepEqual(await page.evaluate(() => [reader.index, card.classList.contains("peellib-turning")]), [1, false]);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.evaluate(() => { reader.flip(); reader.destroy(); });
  assert.deepEqual(await page.evaluate(() => [card.outerHTML, errors]), [await page.evaluate(() => original), []]);
  await page.close();
  console.log("PASS", material, "drag, keyboard, state, cancellation, refresh, reduced motion and cleanup");
}
async function badges(browser) {
  const page = await fixture(browser);
  const button = page.locator(".peellib-handle:visible");
  const label = button.locator("span");
  const appearance = () => label.evaluate(el => {
    const style = getComputedStyle(el);
    return [style.backgroundColor, style.opacity, style.borderTop, style.borderRadius,
      style.padding, style.boxShadow, style.fontSize, style.color];
  });
  await page.evaluate(() => start("cardstock"));
  const defaults = await appearance();
  assert.equal(defaults[0], "rgba(255, 254, 243, 0.933)");
  assert.equal(defaults[6], "13px");
  await page.evaluate(() => {
    reader.destroy();
    start("cardstock", {
      badge: { backgroundColor: "#123456", opacity: .7, borderColor: "#ff8800",
        borderRadius: 12, padding: "8px 18px", shadow: false },
      orime: { label: "Read the whole message", fontSize: 16, textColor: "white" },
      kaeshi: { label: "Picture", fontSize: 16, textColor: "white" },
    });
  });
  const expected = ["rgb(18, 52, 86)", "0.7", "1px solid rgb(255, 136, 0)", "12px",
    "8px 18px", "none", "16px", "rgb(255, 255, 255)"];
  assert.deepEqual(await appearance(), expected);
  const box = await label.boundingBox();
  assert(box.width > 72);
  await page.touchscreen.tap(box.x + 5, box.y + box.height / 2);
  await idle(page, 1);
  assert.deepEqual(await appearance(), expected);
  await page.evaluate(() => {
    reader.refresh();
    card.style.width = "320px";
  });
  await page.waitForFunction(() => card.offsetWidth === 320);
  assert.deepEqual(await appearance(), expected);
  await page.evaluate(() => {
    reader.destroy();
    card.removeAttribute("style");
    start("cardstock", { badge: { shadow: "0 2px 3px red", padding: 0, borderRadius: 0, opacity: 0 } });
  });
  const flat = await appearance();
  assert.deepEqual([flat[1], flat[3], flat[4]], ["0", "0px", "0px"]);
  assert.match(flat[5], /^rgb\(255, 0, 0\) 0px 2px 3px( 0px)?$/);
  await page.evaluate(() => {
    reader.destroy();
    start("cardstock", { badge: { backgroundColor: "invalid", borderColor: "invalid",
      padding: -3, opacity: 7, borderRadius: -1, shadow: "invalid" } });
  });
  assert.deepEqual(await appearance(), defaults);
  await page.evaluate(() => {
    reader.destroy();
    start("cardstock", { badge: { visible: false } });
  });
  assert(await label.isHidden());
  assert.equal(await button.getAttribute("aria-label"), "Back");
  await button.tap();
  await idle(page, 1);
  assert(await label.isHidden());
  await button.press("Enter");
  await idle(page, 0);
  await drag(page, .78);
  await page.mouse.up();
  await idle(page, 1);
  for (const [mode, material] of [["peel", "cardstock"], ["flip", "thinPaper"], ["flip", "sticker"], ["flip", "cottonBroadcloth"]]) {
    await page.evaluate(([mode, material]) => {
      reader.destroy();
      start(material, { mode, badge: { visible: false, backgroundColor: "red" } });
    }, [mode, material]);
    assert(await label.isVisible());
    assert.equal(await label.getAttribute("style"), null);
  }
  await page.evaluate(() => reader.destroy());
  assert(await page.evaluate(() => card.outerHTML === original && !errors.length));
  await page.close();
  console.log("PASS optional badges, both faces, long labels, hidden controls and material isolation");
}

async function fallback(browser) {
  const page = await fixture(browser);
  await page.evaluate(() => {
    const extra = a.cloneNode();
    extra.removeAttribute("id");
    card.append(extra);
    start("cardstock");
    if (reader !== undefined || card.classList.contains("peellib-mounted")) throw Error("invalid face count");
    extra.remove();
    start("thinPaper");
    window.removed = b;
    removed.remove();
    reader.refresh();
  });
  assert.deepEqual(await page.evaluate(() => [a.hidden, a.inert, removed.hidden, card.classList.contains("peellib-mounted"), errors.map(e => [e.reason,e.count])]),
    [false, false, false, false, [["invalid-face-count", 3], ["invalid-face-count", 1]]]);
  await page.close();
  console.log("PASS invalid face count and restored HTML");
}

async function examples(browser, lang, width) {
  const mobile = width <= 390;
  const page = await browser.newPage({ viewport: { width, height: 844 }, hasTouch: mobile, isMobile: mobile });
  const errors = [];
  page.setDefaultTimeout(12000);
  page.on("pageerror", error => errors.push(error.message));
  page.on("requestfailed", request => errors.push(request.url()));
  const url = pathToFileURL(path.join(root, "site/flip.html"));
  if (lang === "en") url.searchParams.set("lang", lang);
  if (width !== 390) await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(url.href);
  assert.deepEqual(await page.evaluate(() => [
    document.documentElement.lang, document.querySelectorAll(".peellib-flip").length,
    document.querySelectorAll(".peellib-rigid").length, [...document.images].every(image => image.naturalWidth > 0),
    document.documentElement.scrollWidth <= innerWidth
  ]), [lang, 4, 3, true, true]);
  for (const id of ["nenga", "postcard", "business", "quiz"]) {
    const sheet = page.locator("#" + id);
    const front = sheet.locator("[data-peellib-page]").first();
    const back = sheet.locator("[data-peellib-page]").last();
    const button = sheet.locator(".peellib-handle:visible");
    const open = async el => mobile ? el.tap() : el.click();
    assert.equal(await button.getAttribute("aria-label"), lang === "en" ? "Back" : "裏へ");
    await open(button);
    await front.waitFor({ state: "hidden" });
    assert.equal(await button.getAttribute("aria-label"), lang === "en" ? "Front" : "表へ");
    assert.deepEqual(await back.evaluate(el => [
      getComputedStyle(el).transform, el.inert, el.scrollWidth <= el.clientWidth + 1, el.scrollHeight <= el.clientHeight + 1,
    ]), ["none", false, true, true], id + " back");
    await open(back);
    await back.waitFor({ state: "hidden" });
    assert.deepEqual(await front.evaluate(el => [el.hidden, el.inert, getComputedStyle(el).transform]), [false, false, "none"]);
  }
  assert.deepEqual(errors, []);
  await page.close();
  console.log("PASS four cards, both sides,", lang, width, mobile ? "touch" : "mouse");
}

async function savedCard(browser, lang) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  page.setDefaultTimeout(7000);
  const unexpected = [];
  const assets = new Set(["site/flip.html", "site/flip.js", "site/flip.css", "site/flip-sunrise.svg",
    "site/pages-mini/walk-history.webp", "src/peellib.css", "src/peellib.js", "LICENSE"]);
  await page.route("**/*", route => {
    const request = route.request();
    const url = new URL(request.url());
    const name = url.pathname.slice(1);
    if (url.origin !== "https://example.test" || !assets.has(name) || request.method() !== "GET" ||
        url.search !== (name === "site/flip.html" ? "?lang=" + lang : "")) {
      unexpected.push(name);
      return route.abort();
    }
    return route.fulfill({ path: path.join(root, name) });
  });
  await page.goto("https://example.test/site/flip.html?lang=" + lang);
  await page.click(".maker summary");
  await page.fill("#message", "1\n2\n3\n4");
  await page.click("#save");
  assert.equal(await page.getAttribute("#message", "aria-invalid"), "true");
  const text = "海へ & <b>sunrise</b>\n</script>";
  await page.fill("#message", text);
  await page.click("#preview");
  await page.locator("#nenga:not(.peellib-turning) .greeting:not([hidden])").waitFor();
  assert.equal(await page.textContent("#nenga .note-text"), text);
  const [download] = await Promise.all([page.waitForEvent("download"), page.click("#save")]);
  const html = readFileSync(await download.path(), "utf8");
  assert.match(html, /MIT License/);
  assert.doesNotMatch(html, /<textarea|data-ga4-id|analytics\.js|<b>sunrise/);
  await page.context().setOffline(true);
  await page.goto("about:blank");
  await page.setContent(html);
  assert.equal(await page.locator(".sheet").count(), 1);
  assert.equal(await page.locator("html").getAttribute("lang"), lang);
  assert.ok(await page.locator("img").evaluate(image => image.naturalWidth > 0));
  await page.click(".sunrise");
  await page.locator(".sheet:not(.peellib-turning) .greeting:not([hidden])").waitFor();
  assert.equal(await page.textContent(".note-text"), text);
  await page.click(".peellib-handle:visible");
  await page.locator(".sheet:not(.peellib-turning) .sunrise:not([hidden])").waitFor();
  assert.deepEqual(unexpected, []);
  await page.close();
  console.log("PASS saved card, message validation, escaping, offline turns", lang);
}

(async () => {
  const browser = await chromium.launch({ channel: process.env.PEELLIB_BROWSER_CHANNEL || "chrome" });
  try {
    await badges(browser);
    for (const material of ["thinPaper", "cardstock"]) await exercise(browser, material);
    await fallback(browser);
    for (const lang of ["ja", "en"]) {
      for (const width of [320, 390, 1280]) await examples(browser, lang, width);
      await savedCard(browser, lang);
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
