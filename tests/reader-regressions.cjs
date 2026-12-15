// SPDX-License-Identifier: MIT
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");

const root = path.resolve(process.argv[2] || path.join(__dirname, ".."));
const origin = "https://reader.test";
const html = `<!doctype html><html lang="en"><meta charset="utf-8">
  <meta name="viewport" content="width=device-width">
  <style>main{width:340px}article{height:225px}</style>
  <nav id="links"><input type="checkbox" data-peellib-sound>
  <a href="#one">A</a><a href="#two">B</a><output data-peellib-status></output></nav>
  <main id="book"><article data-peellib-page id="one">A</article>
  <article data-peellib-page id="two"><button id="answer">B</button></article></main>
  <div id="catalog"></div></html>`;

// A predictable engine lets the viewer exercise layout and cleanup without a PDF download.
const engine = `
  export const GlobalWorkerOptions = {};
  export function getDocument() {
    const pdf = {
      numPages: 2,
      async getPage(number) {
        return {
          getViewport({ scale }) {
            const [width, height] = window.sizes[number - 1];
            return { width: width * scale, height: height * scale };
          },
          render() {
            window.renders++;
            return { promise: Promise.resolve(), cancel() {} };
          }
        };
      }
    };
    return { promise: Promise.resolve(pdf), async destroy() {} };
  }
`;

async function fixture(browser) {
  const page = await browser.newPage({ viewport: { width: 390, height: 700 }, hasTouch: true,
    isMobile: true, reducedMotion: "no-preference" });
  page.setDefaultTimeout(6000);
  await page.route("**/*", route => {
    const url = route.request().url();
    if (url === origin + "/") return route.fulfill({ contentType: "text/html", body: html });
    if (url === origin + "/lib/build/pdf.min.mjs") return route.fulfill({ contentType: "text/javascript", body: engine });
    return route.abort();
  });
  await page.goto(origin);
  for (const name of ["peellib", "peellib-pdf"]) {
    await page.addStyleTag({ path: path.join(root, "src", name + ".css") });
    await page.addScriptTag({ path: path.join(root, "src", name + ".js") });
  }
  await page.evaluate(() => {
    window.events = [];
    window.sizes = [[200, 300], [200, 300]];
    window.renders = 0;
    window.file = new File(["sample"], "sample.pdf");
    window.toggle = links.querySelector("input");
    window.audio = [];
    window.Audio = class {
      constructor(src) { this.src = src; this.duration = .34; }
      play() { audio.push(this.src); return Promise.resolve(); }
      pause() {}
      load() {}
      removeAttribute() {}
    };
    for (const element of [book, catalog]) {
      element.addEventListener("peellib:error", e => events.push(e.detail.phase));
    }
    window.mount = options => Peellib.mount(book, {
      navigation: links, sound: false,
      onTurnStart() { events.push("start"); },
      onPageChange() { events.push("change"); },
      onTurnComplete() { events.push("complete"); },
      onTurnCancel({ reason }) { events.push(reason); },
      ...options,
    });
  });
  return page;
}

async function renderError(page, mode) {
  const state = await page.evaluate(async mode => {
    const reader = mount({ mode });
    const before = history.length;
    const element = mode === "peel" ? one : book;
    element.getBoundingClientRect = () => {
      delete element.getBoundingClientRect;
      throw new Error("Cannot measure page");
    };
    reader.goTo(1);
    await Promise.resolve();
    return [events, history.length - before, location.hash, reader.index,
      book.classList.contains("peellib-mounted"), one.hidden, two.hidden];
  }, mode);
  assert.deepEqual(state, [["render"], 0, "", 0, false, false, false]);
}

async function zeroArea(page) {
  assert.deepEqual(await page.evaluate(() => {
    const reader = mount({});
    book.style.display = "none";
    reader.goTo(1);
    return [reader.index, events, location.hash];
  }), [1, ["change"], "#two"]);
}

async function destroyDuringTurn(page) {
  const result = await page.evaluate(async () => {
    const reader = mount({
      mode: "flip", sound: true, orime: { durationMs: 340, sound: "cue.wav" },
      onTurnStart() { events.push("start"); reader.destroy(); },
    });
    reader.flip();
    await new Promise(resolve => setTimeout(resolve, 0));
    return [events, audio, reader.index, location.hash];
  });
  assert.deepEqual(result, [["start", "destroy"], [], 0, ""]);
}

async function destroyDuringCancel(page) {
  const result = await page.evaluate(async () => {
    const reader = mount({
      mode: "flip",
      onTurnCancel({ reason }) { events.push(reason); reader.destroy(); },
    });
    reader.flip();
    reader.flip();
    await new Promise(resolve => setTimeout(resolve, 0));
    return [events, reader.index];
  });
  assert.deepEqual(result, [["start", "superseded"], 0]);
}

async function soundAndControls(page) {
  await page.evaluate(() => {
    window.reader = mount({ mode: "flip", material: "cardstock", sound: true,
      orime: { durationMs: 340, sound: "start.wav", completeSound: "done.wav" },
      controls: ["previous", "pageStatus", "next"] });
  });
  await page.locator('[data-peellib-control="next"]').click();
  await page.waitForFunction(() => reader.index === 1);
  assert.deepEqual(await page.evaluate(() => [audio, location.hash, links.querySelector("output").value,
    document.querySelector('[data-peellib-control="previous"]').textContent]),
  [[origin + "/start.wav", origin + "/done.wav"], "#two", "2 / 2", "← Previous"]);
  assert.deepEqual(await page.evaluate(() => {
    toggle.click();
    reader.flip({ immediate: true });
    const old = two;
    old.replaceWith(old.cloneNode(true));
    reader.refresh();
    reader.flip({ immediate: true });
    return [old.hidden, old.inert, reader.index, reader.pageCount, audio.length];
  }), [false, false, 1, 2, 2]);
}

async function instantTap(page) {
  for (const reducedMotion of ["no-preference", "reduce"]) {
    await page.emulateMedia({ reducedMotion });
    await page.evaluate(() => {
      history.replaceState(null, "", "/");
      window.hits = 0;
      answer.style.cssText = "display:block;width:100%;height:100%";
      answer.onclick = () => hits++;
      window.reader = mount({ mode: "flip", orime: { durationMs: matchMedia("(prefers-reduced-motion: reduce)").matches ? 660 : 0 } });
    });
    await page.locator(".peellib-handle:visible").tap();
    assert.deepEqual(await page.evaluate(() => [reader.index, hits]), [1, 0]);
    await page.evaluate(() => reader.destroy());
  }
}

async function interruptDrag(page) {
  for (const material of ["sticker", "cottonBroadcloth"]) {
    await page.evaluate(material => {
      history.replaceState(null, "", "/");
      book.onpointerdown = event => { window.dragId = event.pointerId; };
      window.reader = mount({ mode: "flip", material,
        orime: { corners: ["top-right", "bottom-right"], settleMs: 0, cancelMs: 0 } });
    }, material);
    const handle = page.locator('[data-peellib-direction="orime"][data-level="top"]');
    const box = await handle.boundingBox();
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    for (const action of ["resize", "pointer-cancel", "threshold", "complete"]) {
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x - (action === "complete" ? 204 : 40), y);
      await page.evaluate(action => {
        if (action === "resize") window.dispatchEvent(new Event("resize"));
        if (action === "pointer-cancel") {
          document.querySelector('[data-peellib-direction="orime"][data-level="top"]')
            .dispatchEvent(new PointerEvent("pointercancel", { pointerId: dragId }));
        }
      }, action);
      await page.mouse.up();
      assert.deepEqual(await page.evaluate(() => [events.at(-1), reader.index, book.classList.contains("peellib-turning")]),
        [action, Number(action === "complete"), false]);
    }
    await page.evaluate(() => reader.destroy());
  }
}

async function pdfSound(page) {
  for (const checked of [false, true]) {
    const result = await page.evaluate(async checked => {
      toggle.checked = checked;
      const viewer = PeellibPdf.mount(catalog, { pdfjsBaseUrl: "/lib/", navigation: links,
        ...(!checked && { sound: true }) });
      const initial = toggle.checked;
      const loaded = await viewer.load(file);
      const first = toggle.checked;
      toggle.click();
      const reloaded = await viewer.load(file);
      const next = toggle.checked;
      viewer.destroy();
      return [initial, loaded, first, reloaded, next, toggle.checked];
    }, checked);
    assert.deepEqual(result, [!checked, true, !checked, true, checked, checked]);
    assert.equal(await page.evaluate(async checked => {
      const viewer = PeellibPdf.mount(catalog, { pdfjsBaseUrl: "/lib/", source: file, navigation: links, sound: checked });
      await viewer.ready;
      toggle.click();
      await viewer.load(file);
      viewer.destroy();
      return toggle.checked;
    }, checked), checked);
  }
}

async function pdfLayout(page) {
  await page.evaluate(() => {
    window.viewer = PeellibPdf.mount(catalog, { pdfjsBaseUrl: "/lib/", buttonTurn: "immediate" });
  });
  for (const size of [[0, 100], [100, -1], [Infinity, 100], [100, NaN]]) {
    assert.deepEqual(await page.evaluate(async size => {
      sizes[0] = size;
      return [await viewer.load(file), viewer.pageCount, events.at(-1), renders];
    }, size), [false, 0, "pdf-load", 0]);
  }
  assert.equal(await page.evaluate(async () => {
    sizes = [[200, 900], [0, 300]];
    return viewer.load(file);
  }), true);
  await page.locator(".peellib-pdf-stage article").nth(1).getByText("This page could not be rendered.").waitFor({ state: "attached" });
  await page.evaluate(() => viewer.zoomIn());
  const viewport = page.locator(".peellib-pdf-viewport");
  await viewport.locator("canvas").waitFor();
  const scrolled = await viewport.evaluate(element => {
    element.scrollTop = element.scrollHeight;
    element.scrollLeft = element.scrollWidth;
    return element.scrollTop > 0 && element.scrollLeft > 0;
  });
  assert.ok(scrolled);
  await page.evaluate(() => viewer.next());
  await viewport.getByText("The zoomed page could not be rendered.").waitFor();
  assert.deepEqual(await viewport.evaluate(element => {
    const note = element.querySelector("span").getBoundingClientRect();
    const bounds = element.getBoundingClientRect();
    return [element.scrollLeft, element.scrollTop, element.firstElementChild.style.cssText,
      note.top >= bounds.top && note.bottom <= bounds.bottom, renders];
  }), [0, 0, "", true, 2]);
  await page.evaluate(() => viewer.previous());
  await viewport.locator("canvas").waitFor();
  assert.equal(await page.evaluate(() => viewer.index), 0);
}

async function media(page) {
  const result = await page.evaluate(() => {
    const run = (image, sound) => {
      history.replaceState(null, "", "/");
      audio.length = 0;
      const reader = mount({ sound: true, backing: { image }, orime: { durationMs: 0, completeSound: sound } });
      reader.goTo(1);
      const values = [book.style.getPropertyValue("--back-image"), audio.length];
      reader.destroy();
      return values;
    };
    const png = "data:image/png;base64,AA==";
    const wav = "data:audio/wav;base64,AA==";
    return [run(wav, png), run("https://user@reader.test/image", "https://user@reader.test/audio"),
      run(png, wav), run("paper.webp", "done.wav")];
  });
  assert.deepEqual(result.slice(0, 2), [["none", 0], ["none", 0]]);
  assert.match(result[2][0], /data:image\/png/);
  assert.match(result[3][0], /paper\.webp/);
  assert.deepEqual(result.slice(2).map(values => values[1]), [1, 1]);
}

async function run() {
  const browser = await chromium.launch({ channel: process.env.PEELLIB_BROWSER_CHANNEL || "chrome" });
  const checks = { peel: page => renderError(page, "peel"), flip: page => renderError(page, "flip"),
    zeroArea, destroyDuringTurn, destroyDuringCancel, soundAndControls, instantTap, interruptDrag, pdfSound, pdfLayout, media };
  try {
    for (const [name, check] of Object.entries(checks)) {
      const page = await fixture(browser);
      const errors = [];
      page.on("pageerror", e => errors.push(e.message));
      try {
        await check(page);
        assert.deepEqual(errors, []);
        console.log("PASS", name);
      } catch (error) {
        console.error("FAIL", name, error.stack);
        process.exitCode = 1;
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
