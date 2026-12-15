const assert = require("node:assert/strict");
const { existsSync } = require("node:fs");
const { readFile } = require("node:fs/promises");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");

const url = process.argv[2] || pathToFileURL(path.resolve(__dirname, "../site/pdf-peel.html")).href;
const cdn = "https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/";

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
        <div id="error-reader"></div>
        <div id="sound-nav"><input type="checkbox" data-peellib-sound></div>
        <div id="sound-reader" lang="en"></div>`;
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
      const navigation = layout.querySelector("#sound-nav");
      const toggle = navigation.querySelector("input");
      const viewer = PeellibPdf.mount("#sound-reader", { source, pdfjsBaseUrl: engine, navigation, sound: true });
      const sound = [await viewer.ready, toggle.checked, layout.querySelector("#sound-reader [data-peellib-control=next]").textContent];
      toggle.click();
      sound.push(await viewer.load(source), toggle.checked);
      toggle.click();
      sound.push(await viewer.load(source), toggle.checked);
      viewer.destroy();
      sound.push(toggle.checked);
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
      return { ready, sound, state, shortcut, reloaded, emptyPages, invalid, errorText, missing, invalidStatus, restored };
    }, {
      sample: pdfBytes.toString("base64"),
      engine: process.env.PEELLIB_TEST_PDFJS_BASE_URL || (url.startsWith("file:") ? cdn : "./pdfjs/"),
    });
    assert.deepEqual(result.ready, [true, true, true]);
    assert.deepEqual(result.sound, [true, true, "Next →", true, false, true, true, false]);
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

async function verifyAssetsAndRecovery(browser) {
  const page = await browser.newPage({ reducedMotion: "no-preference" });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  const requested = new Set();
  let reject;
  try {
    await page.route(cdn + "**", route => {
      const name = route.request().url().slice(cdn.length);
      requested.add(name);
      const headers = { "access-control-allow-origin": "*" };
      if (name === reject?.name) {
        return route.fulfill({ headers: { ...headers, location: cdn + "unexpected" }, status: reject.status, body: "different asset" });
      }
      const file = path.resolve(__dirname, "../site/pdfjs", name);
      if (!existsSync(file)) return route.continue();
      return route.fulfill({ path: file, headers });
    });
    await page.setContent('<main id="viewer"></main><input type="file">');
    for (const name of ["peellib", "peellib-pdf"]) {
      await page.addStyleTag({ path: path.resolve(__dirname, "../src", name + ".css") });
      await page.addScriptTag({ path: path.resolve(__dirname, "../src", name + ".js") });
    }
    await page.locator("input").setInputFiles(path.resolve(__dirname, "pdf-cmap-font.pdf"));
    await page.evaluate(base => {
      const root = document.querySelector("#viewer");
      window.failures = [];
      root.addEventListener("peellib:error", event => failures.push(event.detail));
      window.reader = PeellibPdf.mount(root, { pdfjsBaseUrl: base, buttonTurn: "immediate" });
    }, cdn);
    const load = () => page.evaluate(() => reader.load(document.querySelector("input").files[0]));
    const stage = page.locator(".peellib-pdf-stage");
    const image = stage.locator("article:not([hidden]) img").first();
    const button = name => page.locator(`[data-peellib-control="${name}"]`);
    const position = () => page.evaluate(() => [reader.index, reader.pageCount,
      document.querySelector('[data-peellib-control="pageStatus"]').value]);
    await load();
    await image.waitFor();
    const cmap = "cmaps/UniJIS-UCS2-H.bcmap";
    const font = "standard_fonts/FoxitSymbol.pfb";
    assert.ok(requested.has(cmap) && requested.has(font));
    await button("next").click();
    await stage.evaluate(el => {
      el.getBoundingClientRect = () => { throw new Error("Fixture fold measurement unavailable"); };
      try { el.querySelector('[data-peellib-direction="orime"]').click(); }
      finally { delete el.getBoundingClientRect; }
    });
    assert.ok(!await stage.evaluate(el => el.classList.contains("peellib-mounted")));
    assert.deepEqual(await position(), [1, 3, "2 / 3"]);
    assert.equal(await stage.locator("article:visible").count(), 1);
    await button("next").click();
    assert.deepEqual(await position(), [2, 3, "3 / 3"]);
    assert.ok(await button("next").isDisabled());
    await button("fitWidth").click();
    await button("previous").click();
    await page.locator(".peellib-pdf-zoom-page canvas").waitFor();
    await button("fitPage").click();
    assert.deepEqual(await position(), [1, 3, "2 / 3"]);
    for (const [name, status] of [[cmap, 200], [font, 200], [cmap, 302], [cmap, 404]]) {
      reject = { name, status };
      await load();
      await page.waitForFunction(() => reader.pageCount === 0);
      assert.ok(await stage.isHidden());
      assert.ok(await button("next").isDisabled());
      assert.match(await page.locator(".peellib-pdf-message").textContent(), /補助データ/);
    }
    assert.ok(!requested.has("unexpected"));
    reject = undefined;
    await load();
    await image.waitFor();
    assert.ok(await stage.evaluate(el => el.classList.contains("peellib-mounted")));
    assert.deepEqual(await position(), [0, 3, "1 / 3"]);
    assert.equal(await page.evaluate(() => failures.length), 4);
    await page.evaluate(() => reader.destroy());
    assert.deepEqual(errors, []);
    console.log("PASS PDF-04/05 CMap and font integrity, turn recovery, zoom and reload");
  } finally {
    await page.close();
  }
}

async function verifySecurity(browser) {
  const page = await browser.newPage();
  const origin = "https://peellib.test";
  const requests = [];
  const engine = `
    export const GlobalWorkerOptions = {};
    export function getDocument() {
      window.opens++;
      const pdf = {
        numPages: window.total,
        getPage() {
          window.reads++;
          return { getViewport: () => ({ width: 2, height: 3 }), render: () => ({ promise: Promise.resolve(), cancel() {} }) };
        }
      };
      return { promise: Promise.resolve(pdf), async destroy() {} };
    }`;
  try {
    await page.route("**/*", route => {
      const address = route.request().url();
      if (address === origin + "/") return route.fulfill({ contentType: "text/html", body: '<div id="viewer"></div>' });
      requests.push(address);
      if (address === origin + "/lib/build/pdf.min.mjs") return route.fulfill({ contentType: "text/javascript", body: engine });
      if (address.startsWith(cdn)) return route.fulfill({
        contentType: "text/javascript", headers: { "access-control-allow-origin": "*" }, body: engine,
      });
      return route.abort();
    });
    await page.goto(origin);
    for (const name of ["peellib", "peellib-pdf"]) {
      await page.addStyleTag({ path: path.resolve(__dirname, "../src", name + ".css") });
      await page.addScriptTag({ path: path.resolve(__dirname, "../src", name + ".js") });
    }
    const result = await page.evaluate(async cdn => {
      const root = document.querySelector("#viewer");
      const mount = pdfjsBaseUrl => PeellibPdf.mount(root, { pdfjsBaseUrl });
      const errors = [];
      root.addEventListener("peellib:error", e => errors.push(e.detail.message));
      const file = new File(["sample"], "sample.pdf");
      const rejected = [];
      for (const url of ["https://other.test/", cdn + "other/", "/lib/?private-marker"]) {
        try { mount(url); } catch (error) { rejected.push(error.name); }
      }
      const integrity = [];
      const moduleRequests = [];
      const originalFetch = window.fetch;
      window.fetch = (url, init) => {
        integrity.push(init.integrity);
        const request = originalFetch(url, init);
        moduleRequests.push(request.then(() => "accepted", () => "rejected"));
        return request;
      };
      const failures = [];
      for (const base of [cdn, "/private-marker/"]) {
        const reader = mount(base);
        failures.push([await reader.load(file), root.querySelector("[role=status]").textContent, errors.at(-1)]);
        reader.destroy();
      }
      const reader = mount("/lib/");
      window.opens = window.reads = 0;
      window.total = 500;
      const limit = 50 * 1024 * 1024;
      const sizedFile = size => new class extends File { get size() { return size; } }(["sample"], "sample.pdf");
      const limits = [await reader.load(sizedFile(limit + 1)), window.opens];
      limits.push(await reader.load(sizedFile(limit)), reader.pageCount);
      window.total = 501;
      const reads = window.reads;
      limits.push(await reader.load(file), reader.pageCount, window.reads - reads);
      window.total = 1;
      window.fetch = async () => new Response("test", { headers: { "Content-Length": String(limit + 1) } });
      limits.push(await reader.load("/declared.pdf"));
      const chunk = new Uint8Array(1024 * 1024);
      window.fetch = async () => new Response(new ReadableStream({
        start(controller) {
          for (let i = 0; i < 51; i++) controller.enqueue(chunk);
          controller.close();
        },
      }));
      limits.push(await reader.load("/stream.pdf"), window.opens);
      window.fetch = async () => { throw new TypeError("private-marker"); };
      failures.push([await reader.load("/private-marker.pdf"), root.querySelector("[role=status]").textContent, errors.at(-1)]);
      let cancelled = false;
      window.fetch = (_, { signal }) => new Promise((_, reject) => {
        signal.addEventListener("abort", () => { cancelled = true; reject(signal.reason); });
      });
      const pending = reader.load("/pending.pdf");
      const loaded = await reader.load(file);
      const recovered = [await pending, cancelled, loaded, reader.pageCount];
      reader.destroy();
      return { rejected, integrity, modules: await Promise.all(moduleRequests), failures, errors, limits, recovered };
    }, cdn);
    assert.deepEqual(result.rejected, ["TypeError", "TypeError", "TypeError"]);
    assert.equal(requests.filter(address => address.startsWith(cdn)).length, 2);
    assert.equal(new Set(result.integrity).size, 2);
    for (const hash of result.integrity) assert.match(hash, /^sha384-/);
    assert.deepEqual(result.modules, ["rejected", "rejected"]);
    for (const [ok, message, event] of result.failures) {
      assert.equal(ok, false);
      assert.equal(message, event);
      assert.doesNotMatch(message, /private-marker|https?:/);
    }
    assert.deepEqual(result.limits, [false, 0, true, 500, false, 0, 0, false, false, 2]);
    assert.equal(result.errors.filter(text => text.includes("50 MiB")).length, 3);
    assert.equal(result.errors.filter(text => text.includes("500ページ")).length, 1);
    assert.deepEqual(result.recovered, [false, true, true, 1]);
    console.log("PASS PDF-01/02/03 module integrity, input limits, cancellation and safe errors");
  } finally {
    await page.close();
  }
}

(async () => {
  const browser = await chromium.launch({ channel: process.env.PEELLIB_BROWSER_CHANNEL || "chrome" });
  try {
    await verifySecurity(browser);
    await verifyAssetsAndRecovery(browser);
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
