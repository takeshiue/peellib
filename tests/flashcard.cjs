// SPDX-License-Identifier: MIT
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");

const directory = path.resolve(process.argv[2] || path.join(__dirname, ".."), "site");
const local = name => pathToFileURL(path.join(directory, name)).href;

async function checkCard(browser, lang, width) {
  const page = await browser.newPage({
    viewport: { width, height: 844 }, hasTouch: true, isMobile: width < 600, reducedMotion: "reduce",
  });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("requestfailed", request => errors.push(request.url()));
  page.on("request", request => {
    if (/^https?:/.test(request.url())) errors.push(request.url());
  });
  await page.context().setOffline(true);
  await page.addInitScript(() => {
    // Detached media elements do not bubble events to the document.
    window.played = [];
    window.Audio = new Proxy(window.Audio, {
      construct(Audio, args) {
        const audio = new Audio(...args);
        audio.addEventListener("playing", () => window.played.push(audio.src));
        return audio;
      },
    });
  });
  const suffix = lang === "ja" ? "" : "-en";
  const sheet = page.locator("#word-demo.peellib-rigid");
  const side = sheet.locator("[data-peellib-page]:not([hidden])");
  const corner = sheet.locator(".peellib-handle:visible");
  const turn = page.locator("figcaption button");
  const fits = async () => {
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.ok(await side.evaluate(el => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1));
  };
  const hole = () => side.evaluate(el => parseFloat(getComputedStyle(el, "::before").left) / el.clientWidth);
  try {
    await page.goto(local("flashcard-blank" + suffix + ".html"));
    await sheet.waitFor();
    assert.equal(await page.locator("html").getAttribute("lang"), lang);
    assert.equal(await sheet.locator("[data-peellib-page]").count(), 2);
    assert.equal(await side.innerText(), "");
    assert.ok(await hole() < .1);
    await fits();
    await corner.tap();
    await page.waitForFunction(() => window.played.length === 1);
    assert.equal(await side.innerText(), "");
    assert.ok(await hole() > .85);
    await page.locator("[data-peellib-sound]").uncheck();
    await turn.tap();
    assert.ok(await hole() < .1);
    // The template must work with content inserted by an integrating page.
    await sheet.locator("strong").evaluateAll(nodes => {
      nodes[0].textContent = "OPEN";
      nodes[1].textContent = "開く";
    });
    await side.tap();
    assert.equal(await side.locator("strong").innerText(), "開く");
    await corner.press("Enter");
    assert.equal(await side.locator("strong").innerText(), "OPEN");
    assert.deepEqual(await page.evaluate(() => window.played), [local("card-pop.wav")]);
    await page.locator("nav a:not([aria-current])").tap();
    await page.waitForURL(local("flashcard" + suffix + ".html"));
    await sheet.waitFor();
    assert.equal(await side.locator("strong").innerText(), "FLIP");
    assert.equal(await side.locator("span").innerText(), "/flɪp/");
    await fits();
    await turn.tap();
    assert.equal(await side.locator("strong").innerText(), lang === "ja" ? "裏返す" : "To turn over");
    assert.equal(await side.locator("span").innerText(), "Flip the postcard over to see the red train by the sea.");
    await fits();
    await side.tap();
    assert.equal(await side.locator("strong").innerText(), "FLIP");
    await page.locator("header a").tap();
    await page.waitForURL(local("flashcard" + (suffix ? "" : "-en") + ".html"));
    assert.notEqual(await page.locator("html").getAttribute("lang"), lang);
    assert.deepEqual(errors, []);
    console.log("PASS", lang, width, "offline template, custom word, sample, audio, mute, language");
  } finally {
    await page.close();
  }
}

(async () => {
  const browser = await chromium.launch({ channel: process.env.PEELLIB_BROWSER_CHANNEL || "chrome" });
  try {
    for (const lang of ["ja", "en"]) {
      for (const width of [320, 390, 1280]) await checkCard(browser, lang, width);
    }
  } finally { await browser.close(); }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
