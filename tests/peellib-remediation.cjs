const assert = require("node:assert/strict");
const { readFile } = require("node:fs/promises");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");

const root = path.resolve(__dirname, "..");
const origin = "http://peellib-remediation.test";
const mediaOrigin = "http://peellib-cdn.test";
const pngs = {
  "/red.png": "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC",
  "/blue.png": "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgYPgPAAEDAQAIicLsAAAAAElFTkSuQmCC",
};
const assetFiles = {
  "/peellib.js": ["src/peellib.js", "text/javascript"],
  "/peellib.css": ["src/peellib.css", "text/css"],
  "/audio/paper-lift.wav": ["src/audio/paper-lift.wav", "audio/wav"],
  "/audio/paper-laydown.wav": ["src/audio/paper-laydown.wav", "audio/wav"],
  "/open.wav": ["src/audio/paper-lift.wav", "audio/wav"],
  "/close.wav": ["src/audio/paper-laydown.wav", "audio/wav"],
};

const fixture = `<!doctype html>
<meta charset="utf-8">
<link rel="stylesheet" href="/peellib.css">
<style>
  main { width: min(420px, 95%); margin: 24px auto; }
  article { min-height: 260px; padding: 12px; box-sizing: border-box; }
  article img { display: block; width: 30px; height: 30px; }
</style>
<main>
  <nav id="nav">
    <a href="#one">One</a>
    <a href="#two">Two</a>
    <a href="#three">Three</a>
    <span data-peellib-status></span>
    <label><input type="checkbox" data-peellib-sound> Sound</label>
  </nav>
  <div id="book">
    <article data-peellib-page id="one">
      <h2>Page One</h2>
      <p>Static red page</p>
      <img src="/red.png" alt="Red swatch">
      <form id="settings">
        <label><input id="choice" type="radio" name="choice" checked> Selected</label>
        <label>Note <input id="note" name="note" value="Ordinary form value"></label>
      </form>
      <peel-test-widget></peel-test-widget>
    </article>
    <article data-peellib-page id="two"><h2>Page Two</h2><p>Static blue page</p><img crossorigin="anonymous" src="${mediaOrigin}/blue.png" alt="Blue swatch"></article>
    <article data-peellib-page id="three"><h2>Page Three</h2><p>Static third page</p></article>
  </div>
  <p id="backing-content">Static dedicated backing</p>
</main>
<script src="/peellib.js"></script>
<script>
  window.widgetInstances = 0;
  customElements.define("peel-test-widget", class extends HTMLElement {
    constructor() { super(); window.widgetInstances++; }
  });
  window.stage = document.querySelector("#book");
  window.nav = document.querySelector("#nav");
</script>`;

async function makePage(browser, { noCSS = false, noJS = false, noPointer = false, brokenInit = false, inspectAudio = false } = {}) {
  const page = await browser.newPage({ javaScriptEnabled: !noJS });
  page.setDefaultTimeout(6000);
  const errors = [];
  const requests = [];
  page.on("pageerror", error => errors.push(error));
  page.on("request", request => requests.push(new URL(request.url()).pathname));
  if (noPointer || brokenInit || inspectAudio) {
    await page.addInitScript(({ noPointer, brokenInit, inspectAudio }) => {
      if (noPointer) window.PointerEvent = undefined;
      if (brokenInit) window.matchMedia = () => { throw new Error("Fixture initialization unavailable"); };
      if (inspectAudio) {
        window.playedAudio = [];
        const play = HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play = function (...args) {
          window.playedAudio.push(new URL(this.src).pathname);
          return window.rejectSound ? Promise.reject(new Error("Fixture playback unavailable")) : play.apply(this, args);
        };
      }
    }, { noPointer, brokenInit, inspectAudio });
  }
  await page.route(origin + "/**", async route => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname === "/") return route.fulfill({ body: fixture, contentType: "text/html; charset=utf-8" });
    if ((pathname === "/peellib.css" && noCSS) || pathname === "/missing.wav") return route.abort();
    const asset = assetFiles[pathname];
    if (asset) {
      return route.fulfill({ body: await readFile(path.resolve(root, asset[0])), contentType: asset[1] });
    }
    if (pathname === "/red.png") {
      return route.fulfill({ body: Buffer.from(pngs[pathname], "base64"), contentType: "image/png" });
    }
    return route.abort();
  });
  await page.route(mediaOrigin + "/blue.png", route => route.fulfill({
    body: Buffer.from(pngs["/blue.png"], "base64"),
    contentType: "image/png",
    headers: { "access-control-allow-origin": origin },
  }));
  await page.goto(origin);
  return { page, requests, errors };
}

const handle = (page, direction) => page.locator(`[data-peellib-direction="${direction}"]`);
const chapter = (page, number) => page.waitForFunction(index => {
  const stage = document.querySelector("#book");
  const pages = [...stage.querySelectorAll(":scope > article")];
  return !stage.classList.contains("peellib-turning") &&
    pages.every((item, i) => item.hidden === (i !== index));
}, number - 1);

async function mount(page, options = {}) {
  return page.evaluate(settings => {
    const instance = Peellib.mount(stage, { navigation: nav, ...settings });
    if (instance) window.reader = instance;
    return Boolean(instance);
  }, options);
}

async function move(page, direction, number) {
  await handle(page, direction).click();
  await chapter(page, number);
}

async function startFold(page) {
  const box = await handle(page, "orime").boundingBox();
  assert.ok(box);
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 40, y + 27, { steps: 3 });
  await page.waitForFunction(() => document.querySelector("#book").classList.contains("peellib-turning"));
}

async function endFold(page) {
  await page.mouse.up();
  await chapter(page, 1);
}

async function fallback(browser) {
  for (const settings of [{ noCSS: true }, { noPointer: true }, { brokenInit: true }, { noJS: true }]) {
    const { page, errors } = await makePage(browser, settings);
    if (!settings.noJS) assert.equal(await mount(page), false);
    assert.equal(await page.locator("#book article:visible").count(), 3);
    await page.getByRole("link", { name: "Two" }).click();
    assert.equal(new URL(page.url()).hash, "#two");
    assert.deepEqual(errors, []);
    await page.close();
  }
  const { page } = await makePage(browser);
  assert.equal(await mount(page), true);
  await chapter(page, 1);
  await page.evaluate(() => {
    document.querySelector("#one").getBoundingClientRect = () => { throw new Error("Fixture fold measurement unavailable"); };
  });
  await handle(page, "orime").click();
  await page.waitForFunction(() => !document.querySelector("#book").classList.contains("peellib-mounted"));
  assert.equal(await page.locator("#book article:visible").count(), 3);
  await page.getByRole("link", { name: "Two" }).click();
  assert.equal(new URL(page.url()).hash, "#two");
  await page.close();
  console.log("PASS REM-01 CSS load, missing stylesheet/feature, plain HTML fallback");
}

async function audio(browser) {
  const normal = await makePage(browser, { inspectAudio: true });
  assert.equal(await mount(normal.page), true);
  await move(normal.page, "orime", 2);
  await move(normal.page, "kaeshi", 1);
  assert.deepEqual(await normal.page.evaluate(() => window.playedAudio.slice(0, 2)), [
    "/audio/paper-lift.wav", "/audio/paper-laydown.wav",
  ]);
  assert.deepEqual(normal.errors, []);
  await normal.page.close();

  const custom = await makePage(browser, { inspectAudio: true });
  assert.equal(await mount(custom.page, { orime: { sound: "/open.wav" }, kaeshi: { sound: "/close.wav" } }), true);
  await move(custom.page, "orime", 2);
  await move(custom.page, "kaeshi", 1);
  assert.deepEqual(await custom.page.evaluate(() => window.playedAudio.slice(0, 2)), ["/open.wav", "/close.wav"]);
  assert.deepEqual(custom.errors, []);
  await custom.page.close();

  for (const options of [
    { orime: { sound: "/missing.wav", durationMs: 10 } },
    { orime: { durationMs: 10 } },
    { orime: { durationMs: 0 } },
    { orime: { sound: "/open.wav" }, rejectSound: true },
    { orime: { sound: false }, kaeshi: { sound: false } },
  ]) {
    const { page, errors } = await makePage(browser, { inspectAudio: true });
    if (options.rejectSound) await page.evaluate(() => { window.rejectSound = true; });
    assert.equal(await mount(page, options), true);
    await move(page, "orime", 2);
    await move(page, "kaeshi", 1);
    assert.deepEqual(errors, []);
    if (options.orime.durationMs <= 10 || options.orime.sound === false) {
      assert.equal(await page.evaluate(() => window.playedAudio.includes("/audio/paper-lift.wav")), false);
    }
    await page.close();
  }

  const reduced = await makePage(browser, { inspectAudio: true });
  await reduced.page.emulateMedia({ reducedMotion: "reduce" });
  assert.equal(await mount(reduced.page), true);
  await move(reduced.page, "orime", 2);
  assert.deepEqual(await reduced.page.evaluate(() => window.playedAudio), []);
  assert.deepEqual(reduced.errors, []);
  await reduced.page.close();
  console.log("PASS REM-02 default/custom audio, failed decode/play, short timings, reduced motion");
}

async function inspectFold(page) {
  return page.locator(".peellib-fold").evaluate(fold => {
    const imprint = fold.querySelector(".peellib-imprint");
    const canvases = imprint instanceof HTMLCanvasElement ? [imprint] : [...(imprint?.querySelectorAll("canvas") ?? [])];
    const colors = new Set();
    for (const canvas of canvases) {
      const pixels = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
      for (let i = 0; i < pixels.length; i += 4) {
        if (!pixels[i + 3]) continue;
        if (pixels[i] > 200 && pixels[i + 1] < 55 && pixels[i + 2] < 55) colors.add("red");
        if (pixels[i] < 55 && pixels[i + 1] < 55 && pixels[i + 2] > 200) colors.add("blue");
      }
    }
    return {
      hasImprint: Boolean(imprint),
      colors: [...colors].sort(),
      text: fold.textContent,
      canvasCount: canvases.length,
      backgroundColor: getComputedStyle(fold).backgroundColor,
      textColor: getComputedStyle(fold).color,
      liveElements: fold.querySelectorAll("img, form, input, iframe, video, peel-test-widget").length,
    };
  });
}

async function reflection(browser) {
  for (const mode of ["none", "front", "next", "custom"]) {
    const { page, requests, errors } = await makePage(browser);
    await page.locator("#book img").evaluateAll(images => Promise.all(images.map(image => image.decode())));
    await page.evaluate(mode => {
      document.querySelector("#note").value = "Changed form value";
      window.reader = Peellib.mount(stage, {
        sound: false,
        showThrough: 1,
        backing: { mode, color: "#394a5b", textColor: "#182a3c", content: document.querySelector("#backing-content") },
      });
    }, mode);
    const imageRequests = requests.filter(name => name.endsWith(".png")).length;
    await startFold(page);
    const actual = await inspectFold(page);
    assert.equal(actual.liveElements, 0);
    assert.equal(actual.backgroundColor, "rgb(57, 74, 91)");
    assert.equal(actual.textColor, "rgb(24, 42, 60)");
    if (mode === "front" || mode === "next") {
      assert.equal(actual.hasImprint, true);
      assert.deepEqual(actual.colors, [mode === "front" ? "red" : "blue"]);
      assert.match(actual.text, mode === "front" ? /Static red page/ : /Static blue page/);
      assert.doesNotMatch(actual.text, /form value/);
    } else {
      assert.equal(actual.hasImprint, false);
      if (mode === "custom") assert.ok(actual.text.includes("Static dedicated backing") || await page.locator(".peellib-fold canvas").count());
    }
    assert.equal(await page.locator("#choice").isChecked(), true);
    assert.equal(await page.locator("#note").inputValue(), "Changed form value");
    assert.equal(await page.evaluate(() => window.widgetInstances), 1);
    assert.equal(requests.filter(name => name.endsWith(".png")).length, imageRequests);
    await endFold(page);
    assert.deepEqual(errors, []);
    await page.close();
  }
  console.log("PASS REM-03 static backing, no extra image loads or live DOM, form and component state preserved");
}

async function presets(browser) {
  const variants = [];
  for (const material of ["thinPaper", "cardstock", "sticker", "cottonBroadcloth"]) {
    const { page } = await makePage(browser);
    assert.equal(await mount(page, { material, sound: false }), true);
    await startFold(page);
    const frame = await page.locator("#book").evaluate(stage => {
      const fold = stage.querySelector(".peellib-fold");
      const shadows = [...stage.querySelectorAll("[data-peellib-shadow]")].map(layer => ({
        key: layer.dataset.peellibShadow,
        gradient: getComputedStyle(layer).backgroundImage,
      }));
      return { color: getComputedStyle(fold).backgroundColor, clip: fold.style.clipPath, shadows };
    });
    assert.deepEqual(frame.shadows.map(x => x.key).sort(), ["castShadow", "contactShadow", "selfShadow"]);
    assert.ok(frame.shadows.every(x => x.gradient !== "none"));
    variants.push(JSON.stringify(frame));
    await endFold(page);
    await page.close();
  }
  assert.equal(new Set(variants).size, 4);

  const { page } = await makePage(browser);
  assert.equal(await mount(page, {
    material: "cardstock",
    sound: false,
    shadows: { castShadow: false, selfShadow: { opacity: .5, width: 7 }, contactShadow: false },
    backing: { color: "#394a5b", mode: "none" },
  }), true);
  await startFold(page);
  const layers = await page.locator("#book [data-peellib-shadow]").evaluateAll(nodes => Object.fromEntries(
    nodes.map(node => [node.dataset.peellibShadow, [node.hidden || getComputedStyle(node).display === "none", getComputedStyle(node).backgroundImage]]),
  ));
  assert.ok(!layers.castShadow || layers.castShadow[0] || layers.castShadow[1] === "none");
  assert.ok(!layers.contactShadow || layers.contactShadow[0] || layers.contactShadow[1] === "none");
  assert.match(layers.selfShadow[1], /7px/);
  assert.equal((await inspectFold(page)).backgroundColor, "rgb(57, 74, 91)");
  await endFold(page);
  await page.close();
  console.log("PASS REM-04 four presets, three shadows, per-shadow overrides and backing modes");
}

async function lifecycle(browser) {
  const { page, errors } = await makePage(browser);
  const stageState = () => page.locator("#book").evaluate(stage => ({
    pages: [...stage.querySelectorAll(":scope > article")].map(article => ({
      hidden: article.hidden, inert: article.inert, clipPath: article.style.clipPath,
    })),
    mounted: stage.classList.contains("peellib-mounted"),
    turning: stage.classList.contains("peellib-turning"),
    generated: stage.querySelectorAll(".peellib-fold, [data-peellib-direction]").length,
    markedLinks: document.querySelectorAll("#nav a[aria-current]").length,
    status: document.querySelector("[data-peellib-status]").textContent,
    sound: document.querySelector("[data-peellib-sound]").checked,
  }));
  const original = await stageState();
  assert.equal(await mount(page, { sound: false, wrapAround: true }), true);
  assert.equal(await mount(page, { sound: false }), false);
  await move(page, "kaeshi", 3);
  await handle(page, "kaeshi").focus();
  await page.keyboard.press("ArrowLeft");
  await chapter(page, 2);
  await page.getByRole("link", { name: "One" }).click();
  await chapter(page, 1);
  await page.waitForFunction(() => document.querySelector("#book").classList.contains("peellib-mounted"));
  await startFold(page);
  await page.evaluate(() => window.reader.destroy());
  await page.mouse.up();
  assert.deepEqual(await stageState(), original);
  assert.equal(await page.locator("#book article:visible").count(), 3);
  assert.equal(await mount(page, { sound: false }), true);
  await move(page, "orime", 2);
  await page.evaluate(() => window.reader.destroy());
  assert.equal(await page.locator("#book article:visible").count(), 3);
  await page.evaluate(() => {
    const fold = document.createElement("div");
    const corner = document.createElement("button");
    const previousCorner = document.createElement("button");
    stage.append(fold, corner, previousCorner);
    const pages = [...stage.querySelectorAll(":scope > article")];
    window.attachChanges = 0;
    const legacy = Peellib.attach({ stage, pages, corner, previousCorner, fold, onChange: () => { window.attachChanges++; } });
    legacy.goTo(1, { immediate: true });
    legacy.destroy();
    corner.click();
  });
  assert.equal(await page.locator("#book article:visible").count(), 3);
  assert.equal(await page.evaluate(() => window.attachChanges), 2);
  assert.deepEqual(errors, []);
  await page.close();

  const history = await makePage(browser);
  await history.page.evaluate(() => {
    document.querySelector("#two").id = "二章";
    document.querySelector('#nav a[href="#two"]').href = "#二章";
  });
  assert.equal(await mount(history.page, { sound: false }), true);
  await history.page.getByRole("link", { name: "Two" }).click();
  await chapter(history.page, 2);
  assert.equal(decodeURIComponent(new URL(history.page.url()).hash), "#二章");
  assert.equal(await history.page.getByRole("link", { name: "Two" }).getAttribute("aria-current"), "page");
  await history.page.goBack();
  await chapter(history.page, 1);
  await history.page.goForward();
  await chapter(history.page, 2);
  assert.deepEqual(history.errors, []);
  await history.page.close();

  const reentrant = await makePage(browser);
  await reentrant.page.evaluate(() => {
    const fold = document.createElement("div");
    const corner = document.createElement("button");
    stage.append(fold, corner);
    const pages = [...stage.querySelectorAll(":scope > article")];
    window.redirectedChanges = [];
    const legacy = Peellib.attach({
      stage, pages, corner, fold,
      orime: { durationMs: 50 },
      onChange: index => { window.redirectedChanges.push(index); },
      onTurn({ to }) {
        if (to === 1) legacy.goTo(2);
      },
    });
    legacy.goTo(1);
  });
  await chapter(reentrant.page, 3);
  assert.deepEqual(await reentrant.page.evaluate(() => window.redirectedChanges), [0, 0, 2]);
  assert.deepEqual(reentrant.errors, []);
  await reentrant.page.close();
  console.log("PASS REM-05 keyboard, circulation, cleanup/remount, Unicode navigation and browser history");
}

async function demos(browser) {
  const page = await browser.newPage();
  page.setDefaultTimeout(6500);
  for (const [file, stageSelector] of [
    ["dining-pages-demo.html", "#dining-book"],
    ["walk-pages-demo.html", "#walk-book"],
    ["lost-and-found-manga.html", "#comic"],
    ["pages-preview.html", "#camera-demo"],
  ]) {
    await page.goto(pathToFileURL(path.resolve(root, "site", file)).href);
    const stage = page.locator(stageSelector);
    const forward = stage.locator(":scope > [data-peellib-direction=orime]").first();
    const backward = stage.locator(":scope > [data-peellib-direction=kaeshi]").first();
    await forward.click();
    await stage.locator(":scope > [data-peellib-page]:nth-child(2):not([hidden])").waitFor();
    await backward.click();
    await backward.waitFor({ state: "hidden" });
  }
  await page.close();

  const nested = await makePage(browser);
  await nested.page.evaluate(() => {
    const cards = document.createElement("div");
    cards.id = "photo-peel";
    cards.style.width = "160px";
    cards.innerHTML = '<div data-peellib-page><img src="/red.png" alt="Red"></div><div data-peellib-page><img src="http://peellib-cdn.test/blue.png" alt="Blue"></div>';
    document.querySelector("#one").append(cards);
    Peellib.mount(cards, { sound: false, orime: { size: "24px" }, kaeshi: { size: "24px" } });
  });
  assert.equal(await mount(nested.page, { sound: false }), true);
  const photoForward = nested.page.locator("#photo-peel > [data-peellib-direction=orime]");
  const photoBackward = nested.page.locator("#photo-peel > [data-peellib-direction=kaeshi]");
  const exteriorForward = nested.page.locator("#book > [data-peellib-direction=orime]");
  const exteriorBackward = nested.page.locator("#book > [data-peellib-direction=kaeshi]");
  const activePhoto = () => nested.page.locator("#photo-peel > [data-peellib-page]:visible img").getAttribute("src");
  const neighbor = nested.page.locator("#one > img");
  assert.equal(await activePhoto(), "/red.png");
  await photoForward.click();
  await nested.page.locator("#photo-peel > [data-peellib-page]:first-child").waitFor({ state: "hidden" });
  assert.match(await activePhoto(), /blue\.png$/);
  await chapter(nested.page, 1);
  assert.equal(await neighbor.getAttribute("src"), "/red.png");
  await exteriorForward.click();
  await chapter(nested.page, 2);
  await exteriorBackward.click();
  await chapter(nested.page, 1);
  assert.match(await activePhoto(), /blue\.png$/);
  await photoBackward.click();
  await photoBackward.waitFor({ state: "hidden" });
  assert.equal(await activePhoto(), "/red.png");
  await chapter(nested.page, 1);
  assert.deepEqual(nested.errors, []);
  await nested.page.close();

  const phone = await browser.newPage({ viewport: { width: 390, height: 740 }, hasTouch: true, isMobile: true });
  phone.setDefaultTimeout(6500);
  await phone.goto(pathToFileURL(path.resolve(root, "site/dining-pages-demo.html")).href);
  await phone.locator("#dining-book > [data-peellib-direction=orime][data-level=top]").tap();
  await phone.waitForFunction(() => document.querySelector("[data-peellib-status]").textContent === "2 / 4");
  await phone.locator("#dining-book > [data-peellib-direction=kaeshi][data-level=top]").tap();
  await phone.waitForFunction(() => document.querySelector("[data-peellib-status]").textContent === "1 / 4");
  await phone.locator("#table table").last().scrollIntoViewIfNeeded();
  assert.ok(await phone.evaluate(() => window.scrollY > 0 && !document.querySelector("#dining-book").scrollTop));
  await phone.close();
  console.log("PASS REM-06 four demos, independent nested photo, mobile-width Chrome emulation and outer scrolling");
}

async function weeklyManga(browser) {
  const url = pathToFileURL(path.resolve(root, "site/weekly-manga.html")).href;
  const desktop = await browser.newPage({ viewport: { width: 1280, height: 920 } });
  const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const errors = [];
  for (const page of [desktop, phone]) {
    page.setDefaultTimeout(6500);
    page.on("pageerror", error => errors.push(error.message));
    page.on("requestfailed", request => errors.push(request.url()));
  }
  const waitForPosition = (page, label) => page.waitForFunction(expected =>
    document.querySelector("#page-position").textContent === expected, label);
  try {
    await desktop.goto(url);
    const backing = desktop.locator("#paper-backing");
    assert.deepEqual(await backing.locator("option").evaluateAll(options => options.map(option => option.value)),
      ["none", "front", "next", "fiber"]);
    await backing.selectOption("front");
    const handle = await desktop.locator("#forward").boundingBox();
    const x = handle.x + 17;
    const y = handle.y + 44;
    await desktop.mouse.move(x, y);
    await desktop.mouse.down();
    await desktop.mouse.move(x + 310, y - 30, { steps: 12 });
    await desktop.locator("#sheet").waitFor();
    assert.ok(await desktop.locator("#sheet .reverse .imprint").count() > 0);
    await desktop.mouse.move(x + 3, y, { steps: 12 });
    await desktop.mouse.up();
    await desktop.locator("#sheet").waitFor({ state: "hidden" });
    await waitForPosition(desktop, "表紙");
    await desktop.locator("#forward").click();
    await waitForPosition(desktop, "1–2 / 5");
    await backing.selectOption("fiber");
    await waitForPosition(desktop, "1–2 / 5");
    assert.match(await desktop.locator("#right-page [role=img]").getAttribute("aria-label"), /小包/);
    await desktop.locator("#backward").press("Enter");
    await waitForPosition(desktop, "表紙");

    await phone.goto(url);
    await phone.locator("#single-page [data-peellib-direction=orime]").tap();
    await waitForPosition(phone, "1 / 5");
    await phone.locator("#single-page [data-peellib-direction=kaeshi]").tap();
    await waitForPosition(phone, "表紙");
    assert.deepEqual(errors, []);
  } finally {
    await desktop.close();
    await phone.close();
  }
  console.log("PASS weekly manga spread, reversible drag, keyboard and single-page touch");
}

async function readerControls(browser) {
  const { page, errors } = await makePage(browser);
  await page.evaluate(() => {
    document.querySelector("#book").insertAdjacentHTML("beforebegin",
      '<button id="previous-external" disabled>Back</button><output id="position-external">Ready</output><button id="next-external">Next</button>');
    window.reader = Peellib.mount(document.querySelector("#book"), {
      sound: false,
      buttonTurn: "immediate",
      controls: { previous: "#previous-external", pageStatus: "#position-external", next: "#next-external" },
    });
  });
  const previous = page.locator("#previous-external");
  const next = page.locator("#next-external");
  const status = page.locator("#position-external");
  assert.ok(await previous.isDisabled());
  assert.equal(await status.textContent(), "1 / 3");
  await next.click();
  await next.click();
  assert.equal(await status.textContent(), "3 / 3");
  assert.ok(await next.isDisabled());
  assert.ok(await previous.evaluate(element => element === document.activeElement));
  await page.evaluate(() => reader.setWrapAround(true));
  await next.click();
  assert.equal(await status.textContent(), "1 / 3");
  await page.evaluate(() => reader.destroy());
  assert.equal(await status.textContent(), "Ready");
  assert.ok(await previous.isDisabled());
  assert.ok(await next.isEnabled());

  await page.evaluate(() => Peellib.mount(document.querySelector("#book"), {
    sound: false, buttonTurn: "immediate", controls: ["pageStatus", "next"],
  }));
  const navigation = page.locator("#book + .peellib-controls");
  assert.deepEqual(await navigation.locator("[data-peellib-control]").evaluateAll(elements =>
    elements.map(element => element.dataset.peellibControl)), ["pageStatus", "next"]);
  await navigation.locator("button").click();
  assert.equal(await navigation.locator("output").textContent(), "2 / 3");
  assert.deepEqual(errors, []);
  await page.close();
  console.log("PASS generated and external reader controls, cycling, focus and cleanup");
}

async function refreshPages(browser) {
  const { page, errors } = await makePage(browser);
  await page.evaluate(() => {
    window.third = document.querySelector("#three");
    third.remove();
    window.reader = Peellib.mount(stage, { navigation: nav, sound: false, controls: ["previous", "pageStatus", "next"] });
    reader.goTo(1, { immediate: true });
    stage.append(third);
    reader.refresh();
  });
  async function check(index, count, id) {
    const state = await page.evaluate(() => {
      const panels = [...stage.querySelectorAll(":scope > [data-peellib-page]")];
      const controls = document.querySelector(".peellib-controls");
      const handleHidden = direction => stage.querySelector(`[data-peellib-direction="${direction}"]`).hidden;
      return [
        reader.index, reader.pageCount, panels.filter(panel => !panel.hidden).map(panel => panel.id),
        panels.every(panel => panel.hidden === panel.inert),
        nav.querySelector("[data-peellib-status]").textContent, controls.querySelector("output").textContent,
        nav.querySelector("[aria-current]")?.hash, ...[...controls.querySelectorAll("button")].map(b => b.disabled),
        handleHidden("kaeshi"), handleHidden("orime"),
      ];
    });
    const status = count ? `${index + 1} / ${count}` : "";
    const first = index <= 0, last = index === count - 1;
    assert.deepEqual(state, [index, count, id ? [id] : [], true, status, status, id && "#" + id, first, last, first, last]);
  }
  await check(1, 3, "two");
  await move(page, "orime", 3);
  await check(2, 3, "three");
  await page.evaluate(() => {
    reader.goTo(1, { immediate: true });
    window.firstPage = document.querySelector("#one");
    firstPage.remove();
    reader.refresh();
  });
  await check(0, 2, "two");
  assert.deepEqual(await page.evaluate(() => [firstPage.hidden, firstPage.inert]), [false, false]);
  await page.evaluate(() => {
    stage.prepend(firstPage);
    const nested = document.createElement("span");
    nested.dataset.peellibPage = "";
    third.append(nested);
    reader.refresh();
  });
  await check(1, 3, "two");
  await page.evaluate(() => {
    document.querySelector("#two").remove();
    reader.refresh();
  });
  await check(1, 2, "three");
  assert.equal(new URL(page.url()).hash, "#three");
  await page.evaluate(() => {
    reader.setWrapAround(true);
    third.remove();
    reader.refresh();
  });
  await check(0, 1, "one");
  await page.evaluate(() => {
    firstPage.remove();
    reader.refresh();
    reader.goTo(0);
  });
  await check(-1, 0);
  await page.evaluate(() => {
    reader.setWrapAround(false);
    third.hidden = third.inert = true;
    stage.append(firstPage, third);
    reader.refresh();
    reader.goTo(1, { immediate: true });
    stage.prepend(third);
    reader.refresh();
  });
  await check(0, 2, "three");
  await page.evaluate(() => {
    const extra = document.createElement("article");
    extra.dataset.peellibPage = "";
    stage.prepend(extra);
    reader.refresh();
    extra.remove();
    third.remove();
    reader.refresh();
  });
  await check(0, 1, "one");
  assert.deepEqual(await page.evaluate(() => {
    reader.destroy();
    reader.refresh();
    return [firstPage.hidden, firstPage.inert, third.hidden, third.inert];
  }), [false, false, true, true]);
  assert.deepEqual(errors, []);
  await page.close();
  console.log("PASS REF-01 refresh, page identity, controls, empty stage and attribute restoration");
}

async function refreshDuringTurn(browser) {
  const { page, errors } = await makePage(browser);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.evaluate(() => {
    window.events = [];
    window.reader = Peellib.mount(stage, {
      sound: false,
      onTurnStart() { if (window.refreshOnStart) reader.refresh(); },
      onTurnCancel({ reason }) { events.push(reason); },
      onPageChange() { events.push("change"); },
    });
  });
  await startFold(page);
  await page.evaluate(() => {
    document.querySelector("#two").remove();
    reader.refresh();
  });
  await endFold(page);
  assert.deepEqual(await page.evaluate(() => [events, reader.pageCount, stage.querySelector(".peellib-fold").hidden]),
    [["refresh"], 2, true]);
  await page.evaluate(() => { window.refreshOnStart = true; reader.goTo(1); });
  await page.waitForFunction(() => events.length === 2);
  await page.evaluate(() => { window.refreshOnStart = false; });
  await move(page, "orime", 2);
  assert.deepEqual(await page.evaluate(() => events), ["refresh", "refresh", "change"]);
  assert.deepEqual(await page.evaluate(() => {
    events.length = 0;
    reader.goTo(0);
    document.querySelector("#three").remove();
    reader.refresh();
    return [events, reader.index, reader.pageCount, stage.querySelector(".peellib-fold").hidden];
  }), [["refresh"], 0, 1, true]);
  assert.deepEqual(errors, []);
  await page.close();
  console.log("PASS REF-02 refresh during drag and turn hooks");
}

async function refreshFocus(browser) {
  const { page, errors } = await makePage(browser);
  assert.equal(await page.evaluate(() => {
    const one = stage.firstElementChild;
    one.querySelector("#note").focus();
    const reader = Peellib.mount(stage, { sound: false });
    one.remove();
    reader.refresh();
    const restored = document.activeElement === stage;
    reader.destroy();
    stage.prepend(one);
    return restored;
  }), true);
  const results = await page.evaluate(() => {
    const [one, two, three] = stage.children;
    const previous = document.createElement("button");
    const next = document.createElement("button");
    const pageStatus = document.createElement("output");
    pageStatus.textContent = "Ready";
    stage.after(previous, pageStatus, next);
    const reader = Peellib.mount(stage, { sound: false, controls: { previous, next, pageStatus } });
    const forward = stage.querySelector("[data-peellib-direction=orime]");
    const back = stage.querySelector("[data-peellib-direction=kaeshi]");
    const focus = [];
    function removeWhileFocused(element, ...removed) {
      element.focus();
      for (const item of removed) item.remove();
      reader.refresh();
      focus.push(document.activeElement === stage);
    }
    removeWhileFocused(forward, two, three);
    const single = [previous.disabled, next.disabled, pageStatus.textContent, back.getAttribute("aria-disabled")];
    stage.append(two);
    reader.refresh();
    removeWhileFocused(next, one, two);
    const empty = [previous.disabled, next.disabled, pageStatus.textContent, back.getAttribute("aria-disabled")];
    stage.append(one, two, three);
    reader.refresh();
    removeWhileFocused(document.querySelector("#note"), one);
    const outside = nav.querySelector("a");
    outside.focus();
    two.remove();
    reader.refresh();
    const untouched = document.activeElement === outside;
    stage.append(one, two);
    reader.refresh();
    reader.goTo(1, { immediate: true });
    const note = one.querySelector("#note");
    note.focus();
    one.removeAttribute("data-peellib-page");
    reader.refresh();
    const keptInput = document.activeElement === note;
    reader.destroy();
    return { focus, single, empty, untouched, keptInput, restored: [stage.getAttribute("tabindex"), previous.disabled, next.disabled, pageStatus.textContent] };
  });
  assert.deepEqual(results, {
    focus: [true, true, true], single: [true, true, "1 / 1", "true"], empty: [true, true, "", "true"],
    untouched: true, keptInput: true, restored: [null, false, false, "Ready"],
  });
  assert.deepEqual(errors, []);
  await page.close();
  console.log("PASS REF-03 refresh focus, external controls and cleanup");
}

async function refreshHistory(browser) {
  const { page, errors } = await makePage(browser);
  const states = await page.evaluate(() => {
    const [one, two, three] = stage.children;
    nav.querySelector('[href="#three"]').remove();
    history.replaceState({ keep: 1 }, "", "?view=book#two");
    const reader = Peellib.mount(stage, { navigation: nav, sound: false });
    const length = history.length;
    const state = () => [location.search + location.hash, history.length - length, history.state?.keep];
    two.remove();
    reader.refresh();
    const result = [state()];
    three.remove();
    reader.refresh();
    result.push(state());
    one.remove();
    reader.refresh();
    result.push(state());
    stage.append(two, one);
    reader.refresh();
    result.push(state());
    history.replaceState(history.state, "", "#outside");
    two.remove();
    reader.refresh();
    result.push(state());
    return result;
  });
  assert.deepEqual(states, ["", "#one", "", "#two", "#outside"].map(hash => ["?view=book" + hash, 0, 1]));
  assert.deepEqual(errors, []);
  await page.close();
  console.log("PASS REF-04 refresh hash ownership, empty and refill without new history");
}

async function refreshAttachedPages(browser) {
  const { page, errors } = await makePage(browser);
  const states = await page.evaluate(() => {
    const pages = [...stage.children];
    const [one, two, three] = pages;
    const corner = document.createElement("button");
    const previousCorner = document.createElement("button");
    previousCorner.setAttribute("aria-disabled", "true");
    const fold = document.createElement("div");
    stage.append(corner, previousCorner, fold);
    const reader = Peellib.attach({ stage, pages, corner, previousCorner, fold });
    const visible = () => [...stage.querySelectorAll("article:not([hidden])")].map(el => el.id);
    reader.goTo(1, { immediate: true });
    pages.shift().remove();
    reader.refresh();
    const result = [visible()];
    stage.append(one);
    const replacement = [two, three, one];
    reader.refresh(replacement);
    replacement.reverse();
    reader.refresh();
    result.push(visible());
    replacement.pop().remove();
    reader.refresh();
    result.push(visible());
    for (const invalid of [[one, null], [one, one]]) {
      try { reader.refresh(invalid); }
      catch (error) { result.push(error.name); }
    }
    reader.refresh();
    result.push(visible());
    result.push(previousCorner.getAttribute("aria-disabled"));
    reader.destroy();
    result.push(previousCorner.getAttribute("aria-disabled"));
    return result;
  });
  assert.deepEqual(states, [["two"], ["two"], ["three"], "TypeError", "TypeError", ["three"], "false", "true"]);
  assert.deepEqual(errors, []);
  await page.close();
  console.log("PASS REF-05 attach refresh with mutated and replacement arrays");
}

async function multipleCorners(browser) {
  const { page, errors } = await makePage(browser);
  const options = {
    sound: false,
    orime: { corners: ["top-right", "bottom-right"] },
    kaeshi: { corners: ["top-left", "bottom-left"] },
  };
  await page.evaluate(() => {
    window.configurationErrors = [];
    stage.addEventListener("peellib:error", event => configurationErrors.push(event.detail));
  });
  for (const invalid of [
    { orime: { corners: ["top-right", "top-right"] } },
    { ...options, kaeshi: { corners: ["top-left", "top-right"] } },
    { ...options, kaeshi: { corners: [] } },
  ]) {
    assert.equal(await mount(page, invalid), false);
    assert.equal(await page.locator("#book > button").count(), 0);
    assert.equal(await page.locator("#book > article:visible").count(), 3);
  }
  assert.deepEqual(await page.evaluate(() => configurationErrors), [
    { phase: "configuration", reason: "duplicate-corner", corner: "top-right" },
    { phase: "configuration", reason: "duplicate-corner", corner: "top-right" },
    { phase: "configuration", reason: "invalid-corners" },
  ]);

  assert.equal(await mount(page, options), true);
  const at = (direction, level) => page.locator(`#book > [data-peellib-direction="${direction}"][data-level="${level}"]`);
  assert.equal(await page.locator('#book > [data-peellib-direction="kaeshi"]:visible').count(), 0);
  await at("orime", "top").press("Enter");
  await chapter(page, 2);

  async function dragCorner(handle, xDirection, yDirection, target) {
    const box = await handle.boundingBox();
    const x = box.x + (xDirection > 0 ? 6 : box.width - 6);
    const y = box.y + (yDirection > 0 ? 6 : box.height - 6);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + xDirection * 145, y + yDirection * 100, { steps: 10 });
    await page.locator("#book.peellib-turning > .peellib-fold").waitFor();
    await page.mouse.up();
    await chapter(page, target);
  }

  await dragCorner(at("orime", "bottom"), -1, -1, 3);
  assert.equal(await page.locator('#book > [data-peellib-direction="orime"]:visible').count(), 0);
  await dragCorner(at("kaeshi", "bottom"), 1, -1, 2);
  await at("kaeshi", "top").press("Enter");
  await chapter(page, 1);
  await page.evaluate(() => reader.setWrapAround(true));
  await at("kaeshi", "top").press("Enter");
  await chapter(page, 3);
  await page.evaluate(() => reader.destroy());
  assert.equal(await page.locator("#book > button").count(), 0);
  assert.equal(await mount(page, { sound: false, orime: options.orime }), true);
  assert.equal(await handle(page, "kaeshi").count(), 2);
  assert.deepEqual(await handle(page, "kaeshi").evaluateAll(buttons => buttons.map(button => button.dataset.side)), ["left", "left"]);
  assert.deepEqual(errors, []);
  await page.close();
  console.log("PASS REM-08 distinct corners, validation, keyboard, dragging, circulation, and cleanup");
}

async function turnHooks(browser) {
  const { page, errors, requests } = await makePage(browser, { inspectAudio: true });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.evaluate(() => {
    window.events = [];
    window.hookErrors = [];
    stage.addEventListener("peellib:error", event => hookErrors.push(event.detail));
    const record = (name, info) => events.push({ name, ...info, index: reader.index });
    window.reader = Peellib.mount(stage, {
      navigation: nav,
      orime: { sound: false, completeSound: "open.wav" },
      kaeshi: { sound: false, completeSound: "close.wav" },
      onTurnStart: info => record("start", info),
      onPageChange(info) {
        record("change", info);
        if (window.queueMoves) {
          window.queueMoves = false;
          reader.goTo(0, { immediate: true });
          reader.goTo(2, { immediate: true });
          reader.goTo(50);
        }
        info.direction = "back";
        if (window.failHook) throw new Error("fixture");
      },
      onTurnComplete: info => record("complete", info),
      onTurnCancel: info => record("cancel", info),
    });
  });
  assert.deepEqual(await page.evaluate(() => [reader.index, reader.pageCount, events.length]), [0, 3, 0]);

  await startFold(page);
  assert.deepEqual(await page.evaluate(() => [reader.index, events[0].name]), [0, "start"]);
  await endFold(page);
  assert.deepEqual(await page.evaluate(() => events.splice(0).map(event => [event.name, event.reason])), [
    ["start", undefined], ["cancel", "threshold"],
  ]);
  assert.deepEqual(await page.evaluate(() => playedAudio), []);

  await page.evaluate(() => { window.failHook = true; });
  await move(page, "orime", 2);
  assert.deepEqual(await page.evaluate(() => events.splice(0).map(event => [event.name, event.index, event.direction, event.animated])), [
    ["start", 0, "forward", true], ["change", 1, "forward", true], ["complete", 1, "forward", true],
  ]);
  assert.deepEqual(await page.evaluate(() => [playedAudio, hookErrors]), [
    ["/open.wav"], [{ phase: "hook", hook: "onPageChange" }],
  ]);
  await page.evaluate(() => { window.failHook = false; });
  await move(page, "kaeshi", 1);
  assert.deepEqual(await page.evaluate(() => playedAudio), ["/open.wav", "/close.wav"]);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.locator("[data-peellib-sound]").uncheck();
  await page.evaluate(() => { events.length = 0; window.queueMoves = true; });
  await handle(page, "orime").press("Enter");
  await chapter(page, 3);
  assert.deepEqual(await page.evaluate(() => events.splice(0).map(event => [event.name, event.index, event.animated])), [
    ["start", 0, false], ["change", 1, false], ["complete", 1, false], ["change", 2, false],
  ]);
  assert.deepEqual(await page.evaluate(() => playedAudio), ["/open.wav", "/close.wav"]);
  await page.evaluate(async () => {
    reader.goTo(0, { immediate: true });
    window.queueMoves = true;
    reader.goTo(1);
    reader.goTo(0, { immediate: true });
    await new Promise(resolve => setTimeout(resolve, 0));
  });
  assert.equal(await page.evaluate(() => reader.index), 0);
  await page.evaluate(() => {
    reader.destroy();
    window.reader = Peellib.mount(stage, {
      navigation: nav,
      orime: { completeSound: "ftp://invalid.example/no-request.wav", sound: false },
      onTurnStart() { reader.destroy(); },
      onTurnCancel(info) { events.push(info.reason); },
    });
  });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.evaluate(() => { reader.goTo(0, { immediate: true }); events.length = 0; });
  await handle(page, "orime").press("Enter");
  await page.waitForFunction(() => !stage.classList.contains("peellib-mounted"));
  assert.deepEqual(await page.evaluate(() => events), ["destroy"]);
  assert.equal(requests.includes("/no-request.wav"), false);

  await page.evaluate(() => {
    history.replaceState(null, "", location.pathname);
    events.length = 0;
    window.reader = Peellib.mount(stage, {
      orime: { durationMs: 0, completeSound: "open.wav" },
      onPageChange() {
        events.push("change");
        reader.destroy();
      },
      onTurnComplete() { events.push("complete"); },
    });
  });
  await handle(page, "orime").press("Enter");
  await page.waitForFunction(() => !stage.classList.contains("peellib-mounted"));
  assert.deepEqual(await page.evaluate(() => [events, playedAudio]), [
    ["change", "complete"], ["/open.wav", "/close.wav"],
  ]);
  assert.deepEqual(errors, []);
  await page.close();
  console.log("PASS REM-09 turn hooks, current index, cancellation, reentry, completion audio and cleanup");
}

(async () => {
  const browser = await chromium.launch({ channel: process.env.PEELLIB_BROWSER_CHANNEL || "chrome" });
  try {
    for (const test of [fallback, audio, reflection, presets, lifecycle, demos, weeklyManga, readerControls,
      refreshPages, refreshDuringTurn, refreshFocus, refreshHistory, refreshAttachedPages, multipleCorners, turnHooks]) {
      try {
        await test(browser);
      } catch (error) {
        console.error(`FAIL ${test.name}`, error);
        process.exitCode = 1;
      }
    }
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
