const assert = require("node:assert/strict");
const { readFile } = require("node:fs/promises");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");

const url = process.argv[2] || pathToFileURL(path.resolve(__dirname, "../site/pdf-peel.html")).href;

async function verify(browser, mobile) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1200, height: 900 },
    isMobile: mobile,
    hasTouch: mobile,
  });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  try {
    await page.goto(url);
    const reader = page.locator(".peellib-pdf");
    const control = name => reader.locator(`[data-peellib-control="${name}"]`);
    const visiblePage = reader.locator(".peellib-pdf-stage article:not([hidden]) img");
    await visiblePage.waitFor();
    const waitForZoom = label => page.waitForFunction(expected =>
      document.querySelector(".peellib-pdf-zoom-level").value === expected, label);
    const viewport = reader.locator(".peellib-pdf-viewport");
    const canvas = reader.locator(".peellib-pdf-zoom-page canvas");
    const canvasWidth = () => canvas.evaluate(element => element.width);
    const position = label => page.waitForFunction(expected =>
      document.querySelector('[data-peellib-control="pageStatus"]').value === expected, label);

    await position("1 / 10");
    assert.equal(await reader.locator("[aria-keyshortcuts]").count(), 0);
    assert.equal(await control("zoomOut").isDisabled(), true);
    await page.locator("#sample").focus();
    await page.keyboard.press("2");
    assert.equal(await viewport.isVisible(), false);
    if (mobile) await control("fitWidth").tap();
    else await control("fitWidth").click();
    await waitForZoom("幅の 100%");
    await canvas.waitFor();
    const fittedPixels = await canvasWidth();
    assert.equal(await viewport.evaluate(element => element.scrollWidth), await viewport.evaluate(element => element.clientWidth));

    if (mobile) await control("zoomIn").tap();
    else await control("zoomIn").click();
    await waitForZoom("幅の 125%");
    await page.waitForFunction(pixels => document.querySelector(".peellib-pdf-zoom-page canvas")?.width > pixels, fittedPixels);
    if (mobile) assert.ok(await control("next").evaluate(element => element.getBoundingClientRect().bottom <= innerHeight));
    if (!mobile) {
      await viewport.evaluate(element => element.scrollTo(0, 0));
      const box = await viewport.boundingBox();
      await page.mouse.move(box.x + 150, box.y + 180);
      await page.mouse.down();
      await page.mouse.move(box.x + 95, box.y + 100, { steps: 5 });
      await page.mouse.up();
      assert.ok(await viewport.evaluate(element => element.scrollLeft > 0 && element.scrollTop > 0));
    }

    await control("next").click();
    await position("2 / 10");
    await page.getByRole("img", { name: "拡大したPDFの2ページ目" }).waitFor();
    await waitForZoom("幅の 125%");
    assert.deepEqual(await viewport.evaluate(element => [element.scrollLeft, element.scrollTop]), [0, 0]);
    await control("previous").click();
    await position("1 / 10");
    await control("zoomOut").click();
    await waitForZoom("幅の 100%");
    await control("fitPage").click();
    await waitForZoom("ページ全体");
    await viewport.waitFor({ state: "hidden" });
    await visiblePage.waitFor();
    assert.deepEqual(errors, []);
    console.log(`PASS PDF zoom at ${mobile ? "mobile" : "desktop"} width`);
  } finally {
    await page.close();
  }
}

async function verifyPaper(browser) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 920 } });
  page.setDefaultTimeout(15000);
  await page.addInitScript(() => {
    window.paperSounds = [];
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      return play.call(this).then(() => {
        if (this.src.includes("/paper-")) window.paperSounds.push(this.src.split("/").pop());
      });
    };
  });
  try {
    await page.goto(url);
    const stage = page.locator(".peellib-pdf-stage");
    const forward = stage.locator("[data-peellib-direction=orime]");
    await stage.locator("article:first-child img").waitFor();
    assert.equal(await page.locator("#paper-backing").inputValue(), "front");
    assert.deepEqual(await page.evaluate(() => window.paperSounds), []);
    const corner = await forward.boundingBox();
    const x = corner.x + corner.width * .6;
    const y = corner.y + corner.height * .6;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 160, y - 60, { steps: 12 });
    const imprint = stage.locator(".peellib-imprint canvas");
    await imprint.waitFor();
    assert.ok(await imprint.evaluate(canvas => {
      const front = canvas.closest(".peellib-pdf-stage").querySelector("article:first-child img");
      const expected = document.createElement("canvas");
      expected.width = canvas.width;
      expected.height = canvas.height;
      expected.getContext("2d").drawImage(front, 0, 0, expected.width, expected.height);
      return expected.toDataURL() === canvas.toDataURL();
    }));
    await page.mouse.move(x, y, { steps: 12 });
    await page.mouse.up();
    await imprint.waitFor({ state: "hidden" });
    await forward.click();
    await page.waitForFunction(() => window.paperSounds.includes("paper-lift.wav"));
    await page.waitForFunction(() => document.querySelector('[data-peellib-control="pageStatus"]').value === "2 / 10");
    const previous = page.locator('[data-peellib-control="previous"]');
    await previous.click();
    await page.waitForFunction(() => window.paperSounds.includes("paper-laydown.wav"));
    await page.waitForFunction(() => document.querySelector('[data-peellib-control="pageStatus"]').value === "1 / 10");
    const sound = page.locator("[data-peellib-sound]");
    await sound.uncheck();
    const soundCount = await page.evaluate(() => window.paperSounds.length);
    await page.locator("#sample").click();
    await stage.locator("article:first-child img").waitFor();
    assert.equal(await sound.isChecked(), false);
    await forward.click();
    await page.waitForFunction(() => document.querySelector('[data-peellib-control="pageStatus"]').value === "2 / 10");
    assert.equal(await page.evaluate(() => window.paperSounds.length), soundCount);
    console.log("PASS PDF demo reflects the first page itself, plays both paper cues, and preserves mute");
  } finally {
    await page.close();
  }
}

async function verifyBindings(browser) {
  const page = await browser.newPage();
  page.setDefaultTimeout(15000);
  try {
    await page.goto(url);
    const pdfBytes = await readFile(path.resolve(__dirname, "../site/pdf-peel-sample.pdf"));
    const result = await page.evaluate(async ({ sample, engine }) => {
      const layout = document.createElement("div");
      layout.innerHTML = `
        <aside><button id="custom-next">Advance</button><output id="custom-position">Original</output></aside>
        <div id="custom-reader"></div><div id="second-reader"></div><div id="empty-reader"></div>
        <div id="error-reader"></div>`;
      document.body.append(layout);
      const source = new File([Uint8Array.fromBase64(sample)], "local-guide.pdf", { type: "application/pdf" });
      const custom = PeellibPdf.mount("#custom-reader", {
        source, pdfjsBaseUrl: engine, buttonTurn: "immediate", numberedShortcuts: true,
        controls: { next: "#custom-next", pageStatus: "#custom-position" },
      });
      const second = PeellibPdf.mount("#second-reader", {
        source, pdfjsBaseUrl: engine, buttonTurn: "immediate", controls: ["previous", "pageStatus", "next"],
      });
      const empty = PeellibPdf.mount("#empty-reader", { source, pdfjsBaseUrl: engine, controls: [] });
      const ready = await Promise.all([custom.ready, second.ready, empty.ready]);
      document.querySelector("#custom-next").click();
      const state = [custom.index, second.index, document.querySelector("#custom-position").value,
        document.querySelectorAll("#custom-reader button.peellib-control").length,
        document.querySelectorAll("#second-reader button.peellib-control").length,
        document.querySelectorAll("#empty-reader button.peellib-control").length];
      document.querySelector("#custom-next").dispatchEvent(new KeyboardEvent("keydown", { key: "2", bubbles: true }));
      const shortcut = [custom.zoom, second.zoom];
      const racing = empty.load(new File(["invalid"], "invalid.pdf", { type: "application/pdf" }));
      const replacement = empty.load(source);
      const reloaded = await Promise.all([racing, replacement]);
      const emptyPages = empty.pageCount;
      const invalid = await empty.load(new File(["invalid"], "invalid.pdf", { type: "application/pdf" }));
      const errorText = document.querySelector("#empty-reader [role=status]").textContent;
      let missing;
      try { PeellibPdf.mount("#error-reader", { source }); }
      catch (error) { missing = error.message; }
      let invalidStatus;
      try {
        PeellibPdf.mount("#error-reader", { source, pdfjsBaseUrl: engine, controls: { pageStatus: "#error-reader" } });
      } catch (error) { invalidStatus = error.message; }
      custom.destroy();
      const restored = [document.querySelector("#custom-position").value, document.querySelector("#custom-next").disabled];
      second.destroy();
      empty.destroy();
      return { ready, state, shortcut, reloaded, emptyPages, invalid, errorText, missing, invalidStatus, restored };
    }, {
      sample: pdfBytes.toString("base64"),
      engine: process.env.PEELLIB_TEST_PDFJS_BASE_URL || "https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/",
    });
    assert.deepEqual(result.ready, [true, true, true]);
    assert.deepEqual(result.state, [1, 0, "2 / 10", 0, 2, 0]);
    assert.deepEqual(result.shortcut, [1, 0]);
    assert.deepEqual(result.reloaded, [false, true]);
    assert.equal(result.emptyPages, 10);
    assert.equal(result.invalid, false);
    assert.match(result.errorText, /PDFを開けませんでした/);
    assert.match(result.missing, /pdfjsBaseUrl/);
    assert.match(result.invalidStatus, /pageStatus/);
    assert.deepEqual(result.restored, ["Original", false]);
    console.log("PASS PDF external and optional controls, independent readers, reload, errors, and cleanup");
  } finally {
    await page.close();
  }
}

(async () => {
  const browser = await chromium.launch({ channel: process.env.PEELLIB_BROWSER_CHANNEL || "chrome" });
  try {
    for (const mobile of [false, true]) await verify(browser, mobile);
    await verifyPaper(browser);
    await verifyBindings(browser);
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
