const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");

const site = process.argv[2] || pathToFileURL(path.resolve(__dirname, "../site") + path.sep).href;
const scenes = ["street", "exterior", "structure", "site", "old-town"];
const demos = ["camera", "certificate", "ticket", "product", "quiz"];

async function checkScene(page, index) {
  await page.locator("#architecture:not(.peellib-turning) > #" + scenes[index] + ":not([hidden])").waitFor();
  const selected = page.locator("#sequence [aria-current=page]");
  assert.equal(await selected.getAttribute("href"), "#" + scenes[index]);
  assert.equal(await page.locator(".story").innerText(), await selected.getAttribute("data-story"));
  assert.equal(await page.locator("#sequence-status").textContent(), (index + 1) + " / 5");
  assert.equal(await page.locator(".turn-back").isDisabled(), index === 0);
  assert.equal(await page.locator(".turn-next").isVisible(), index < scenes.length - 1);
  assert.equal(await page.locator(".walk-on").isVisible(), index === scenes.length - 1);
}

async function checkLayout(page, width, height) {
  await page.setViewportSize({ width, height });
  const audit = await page.evaluate(async () => {
    await document.fonts.ready;
    const feature = document.querySelector("#architecture");
    const corner = feature.querySelector("[data-side=right]").getBoundingClientRect();
    const title = document.querySelector("h1");
    const intro = document.querySelector(".library-intro");
    const libraryType = document.documentElement.lang === "ja"
      ? "オープンソースの JavaScript ライブラリーです。"
      : "an open-source JavaScript library";
    const boundary = intro.getBoundingClientRect();
    const note = document.querySelector(".corner-note").getBoundingClientRect();
    const story = document.querySelector(".story").getBoundingClientRect();
    const sheets = [...document.querySelectorAll(".try-sheet")];
    const buttons = [...document.querySelectorAll(".trial figcaption button, #paper-sound")];
    const withinScreen = element => {
      const r = element.getBoundingClientRect();
      return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth && r.height >= 44;
    };
    const visible = [...document.querySelectorAll(".examples .peellib-mounted")];
    const instructions = document.querySelector(".instructions p");
    const photos = [...document.querySelectorAll(".trial img")];
    return {
      fits: document.documentElement.scrollWidth <= innerWidth,
      firstView: sheets.length === 2 && buttons.length === 4 && [...buttons, ...sheets].every(withinScreen) &&
        title.getBoundingClientRect().top >= 0 && title.getBoundingClientRect().bottom <= innerHeight,
      corner: Math.min(corner.width, corner.height) >= 48 && sheets.every(sheet => {
        const handle = sheet.querySelector(".peellib-handle:not([hidden])");
        const image = sheet.querySelector("[data-peellib-page]:not([hidden]) > img");
        const inset = sheet.id === "flip-demo" ? parseFloat(getComputedStyle(image).left) : 0;
        return withinScreen(handle) && handle.clientWidth >= 48 && image.naturalWidth > 0 &&
          Math.abs(image.clientWidth + 2 * inset - sheet.clientWidth) < 2;
      }),
      photos: photos.length === 6 && photos.every(photo => photo.naturalWidth >= 1000 && photo.alt),
      oneLine: instructions.clientHeight < 1.5 * parseFloat(getComputedStyle(instructions).lineHeight) &&
        document.querySelector("#paper-sound").clientHeight <= 45 &&
        buttons.every(el => el.scrollWidth <= el.clientWidth + 1),
      intro: intro.innerText.includes(libraryType) && boundary.height > 0 &&
        document.querySelector("#demo").getBoundingClientRect().bottom <= boundary.top &&
        boundary.bottom <= document.querySelector("#street-demo").getBoundingClientRect().top &&
        document.querySelector("#start").getBoundingClientRect().top > innerHeight,
      title: title.clientHeight < 2.2 * parseFloat(getComputedStyle(title).lineHeight),
      hint: note.top > story.bottom || note.left > story.right,
      singleFace: visible.every(el => Math.abs(el.clientHeight - el.querySelector("[data-peellib-page]:not([hidden])").clientHeight) <= 1),
      controls: [...document.querySelectorAll(".turns button, .sequence a")].every(el => el.clientHeight >= 44),
    };
  });
  assert.ok(Object.values(audit).every(Boolean), width + "px " + JSON.stringify(audit));
}

async function checkGallery(page, english) {
  const suffix = english ? "-en" : "";
  const expected = ["flip.html" + (english ? "?lang=en" : ""), "lost-and-found-manga.html", "pdf-peel.html",
    ...["contract-demo", "walk-pages-demo", "dining-pages-demo"].map(name => name + suffix + ".html")];
  assert.equal(await page.locator(".examples > article").count(), 11, "gallery count");
  const covers = await page.locator("a.sample-cover").evaluateAll(links => links.map(a => a.getAttribute("href")));
  assert.deepEqual(covers.sort(), expected.sort());
  assert.equal(await page.locator(".examples [data-example]").count(), demos.length);
  assert.equal(await page.locator('#start [data-example="basic"]').count(), 1);
  assert.equal(await page.locator("#start + #options").count(), 1);
  assert.equal(await page.locator('.architecture-source, [data-example="architecture"]').count(), 0);
  await page.locator("#reveal-sound-control input").uncheck();
  for (const name of demos) {
    const stage = page.locator("#" + name + "-demo");
    await stage.locator("[data-side=right]").tap();
    await stage.locator("[data-peellib-page]").nth(1).waitFor();
    await stage.locator("[data-side=left]").tap();
    await stage.locator("[data-peellib-page]").first().waitFor();
  }
}

async function touch(page, direction, distance, expected, id = "architecture") {
  const session = await page.context().newCDPSession(page);
  try {
    const selector = "#" + id + " [data-side=" + (direction === 1 ? "right" : "left") + "]";
    const box = await page.locator(selector).boundingBox();
    const move = (type, dx) => session.send("Input.dispatchTouchEvent", {
      type, touchPoints: type === "touchEnd" ? [] : [
        { x: box.x + box.width / 2 - direction * dx, y: box.y + box.height / 2 },
      ],
    });
    const rigid = await page.locator("#" + id).evaluate(el => el.classList.contains("peellib-rigid"));
    const before = rigid ? await page.evaluate(() => window.requests.length) : 0;
    await move("touchStart", 0);
    await move("touchMove", distance / 2);
    await move("touchMove", distance);
    await page.locator("#" + id + ".peellib-turning").waitFor();
    if (rigid) {
      assert.equal(await page.evaluate(() => window.requests.length), before, "no cue during a drag");
    }
    if (id === "peel-demo") {
      const mirrored = await page.locator("#peel-demo .peellib-imprint").evaluate(el => {
        const canvas = el.querySelector("canvas");
        const matrix = new DOMMatrix(getComputedStyle(el).transform);
        return canvas?.width > 0 && parseFloat(getComputedStyle(el).opacity) >= .6 && matrix.a * matrix.d - matrix.b * matrix.c < 0;
      });
      assert.ok(mirrored, "a distinct, reflected image on the fold");
    }
    await move("touchEnd", distance);
    if (id === "architecture") await checkScene(page, expected);
    else await checkSide(page, id, expected);
  } finally {
    await session.detach();
  }
}

function listenForSounds() {
  window.played = [];
  window.clips = [];
  window.requests = [];
  window.popFaces = [];
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...args) {
    const clip = new URL(this.src).pathname.split("/").pop();
    window.requests.push(clip);
    if (clip === "card-pop.wav") {
      const card = document.querySelector("#flip-demo");
      window.popFaces.push(card.classList.contains("peellib-turning") ? "turning" :
        card.querySelector(".card-details").closest("[data-peellib-page]").hidden ? "front" : "back");
    }
    return Reflect.apply(play, this, args);
  };
  window.Audio = new Proxy(window.Audio, {
    construct(Audio, args) {
      const clip = new Audio(...args);
      window.clips.push(clip);
      clip.addEventListener("playing", () => window.played.push(new URL(clip.src).pathname.split("/").pop()));
      return clip;
    },
  });
}

async function checkSide(page, id, side) {
  const sheet = page.locator("#" + id);
  await page.waitForFunction(({ id, side }) => {
    const stage = document.getElementById(id);
    const face = stage.querySelectorAll("[data-peellib-page]")[side];
    return !stage.classList.contains("peellib-turning") && !face.hidden;
  }, { id, side });
  assert.equal(await sheet.locator("[data-peellib-page]:visible").count(), 1);
  const label = page.locator('button[aria-controls="' + id + '"] span');
  if (id === "peel-demo") {
    assert.equal(await page.locator("#peel-count").textContent(), (side + 1) + " / 5");
    assert.equal(await page.locator(".peel-prev").isDisabled(), side === 0);
    assert.equal((await label.textContent()) === await label.getAttribute("data-restart"), side === 4);
    assert.equal(await sheet.locator("[data-side=right]").isVisible(), side < 4);
  } else {
    assert.equal((await label.textContent()) === await label.getAttribute("data-return"), side === 1);
  }
}

async function checkTrials(page, reduced) {
  const original = page.url();
  const peel = page.locator("#peel-demo");
  const next = page.locator(".peel-next");
  const sound = page.locator("#paper-sound input");
  const flip = page.locator("#flip-demo");
  const flipButton = page.locator('button[aria-controls="flip-demo"]');
  const lift = "paper-lift.wav";
  const down = "paper-laydown.wav";
  const pop = "card-pop.wav";
  async function checkAudio(expected) {
    // Both requests and actual playback matter when browser autoplay is restricted.
    assert.deepEqual(await page.evaluate(() => window.requests), expected);
    if (expected.length) await page.waitForFunction(count => window.played.length >= count, expected.length);
    assert.deepEqual(await page.evaluate(() => window.played), expected);
  }
  await page.waitForFunction(() => window.clips.filter(clip => clip.readyState >= 2 && clip.src.includes("/src/audio/")).length >= 4);
  await page.waitForFunction(() => window.clips.some(clip => clip.readyState >= 2 && clip.src.endsWith("/card-pop.wav")));
  assert.equal(await sound.isChecked(), true);
  assert.equal(await flip.evaluate(el => el.matches(".peellib-rigid") && parseFloat(getComputedStyle(el).getPropertyValue("--peellib-edge")) >= 3), true);
  await checkSide(page, "peel-demo", 0);
  await checkAudio([]);
  if (!reduced) {
    await touch(page, 1, 32, 0, "peel-demo");
    await touch(page, 1, 32, 0, "flip-demo");
    await checkAudio([]);
  }
  await flip.tap();
  await checkSide(page, "flip-demo", 1);
  assert.ok(await flip.locator(".photographer").isVisible());
  await checkAudio([pop]);
  await flipButton.press("Enter");
  await checkSide(page, "flip-demo", 0);
  await checkAudio([pop, pop]);

  await peel.tap();
  await checkSide(page, "peel-demo", 1);
  await checkAudio([pop, pop, lift]);
  await next.press("Enter");
  await checkSide(page, "peel-demo", 2);
  await peel.locator("[data-side=right]").tap();
  await checkSide(page, "peel-demo", 3);
  if (reduced) await peel.locator("[data-side=right]").tap();
  else await touch(page, 1, 185, 4, "peel-demo");
  await checkSide(page, "peel-demo", 4);
  await checkSide(page, "flip-demo", 0);
  const cues = [pop, pop, lift, lift, lift, lift];
  await checkAudio(cues);
  await next.tap();
  await checkSide(page, "peel-demo", 0);
  cues.push(down);
  await checkAudio(cues);

  await sound.tap();
  assert.equal(await sound.isChecked(), false);
  assert.equal(await page.locator("#paper-sound b:visible").innerText(), "OFF");
  await peel.tap();
  await checkSide(page, "peel-demo", 1);
  await flipButton.tap();
  await checkSide(page, "flip-demo", 1);
  await checkSide(page, "peel-demo", 1);
  await flip.locator("[data-side=left]").tap();
  await checkSide(page, "flip-demo", 0);
  await page.locator(".peel-prev").press("Enter");
  await checkSide(page, "peel-demo", 0);
  await checkAudio(cues);
  await sound.tap();
  assert.equal(await sound.isChecked(), true);
  assert.equal(await page.locator("#paper-sound b:visible").innerText(), "ON");
  if (!reduced) {
    await touch(page, 1, 185, 1, "flip-demo");
    await touch(page, -1, 185, 0, "flip-demo");
    cues.push(pop, pop);
    await checkAudio(cues);
    await touch(page, 1, 185, 1, "peel-demo");
    await touch(page, -1, 185, 0, "peel-demo");
  } else {
    await peel.tap();
    await checkSide(page, "peel-demo", 1);
    await peel.locator("[data-side=left]").tap();
    await checkSide(page, "peel-demo", 0);
  }
  await checkAudio([...cues, lift, down]);
  assert.deepEqual(await page.evaluate(() => window.popFaces), reduced ? ["back", "front"] : ["back", "front", "back", "front"]);
  assert.equal(page.url(), original);
  console.log("PASS", reduced ? "reduced" : "animated", "five photos, restart, back, independent faces, card completion sound, Peel audio on / off / on");
}

async function checkPairContent(page, english) {
  const pair = page.locator("#flip-examples");
  assert.equal(await pair.locator(".peellib-rigid").count(), 2);
  for (const id of ["postcard-demo", "word-demo"]) {
    assert.equal(await pair.locator("#" + id + " > [data-peellib-page]").count(), 2, id + " faces");
  }
  assert.match(await pair.locator(".post-letter").textContent(), english ? /red train/ : /赤い電車/);
  assert.ok(await pair.locator(".post-view img").evaluateAll(images =>
    images.length === 1 && images[0].naturalWidth >= 1200 && images[0].alt), "postcard photo");
  assert.deepEqual(await pair.locator("#word-demo strong").allTextContents(),
    ["FLIP", english ? "To turn over" : "裏返す"], "one word and its meaning");
}

async function checkPair(page, english, reduced) {
  await checkPairContent(page, english);
  const original = page.url();
  const start = await page.evaluate(() => window.requests.length);
  const sound = page.locator("#paper-sound input");
  const ids = ["postcard-demo", "word-demo"];
  for (const id of ids) {
    const sheet = page.locator("#" + id);
    await sheet.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await checkSide(page, id, 0);
    if (reduced) {
      await sheet.tap();
      await checkSide(page, id, 1);
    } else {
      await touch(page, 1, 32, 0, id);
      await touch(page, 1, 205, 1, id);
    }
    await checkSide(page, ids.find(other => other !== id), 0);
    await page.locator('button[aria-controls="' + id + '"]').press("Enter");
    await checkSide(page, id, 0);
  }
  const cues = Array(4).fill("card-pop.wav");
  await page.waitForFunction(count => window.played.length >= count, start + cues.length);
  assert.deepEqual(await page.evaluate(i => window.played.slice(i), start), cues);
  await sound.uncheck();
  for (const id of ids) {
    for (const side of [1, 0]) {
      await page.locator("#" + id).tap();
      await checkSide(page, id, side);
    }
  }
  assert.deepEqual(await page.evaluate(i => window.requests.slice(i), start), cues);
  await sound.check();
  assert.equal(page.url(), original);
  console.log("PASS", reduced ? "reduced" : "animated", "postcard and one flashcard, independent turns, sound and mute");
}

async function verify(browser, english) {
  const suffix = english ? "-en" : "";
  const url = new URL("pages-preview" + suffix + ".html", site).href;
  const options = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
  const page = await browser.newPage({ ...options, reducedMotion: "reduce" });
  await page.addInitScript(listenForSounds);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("response", response => { if (response.status() >= 400) errors.push(response.url()); });
  page.on("request", request => {
    const resource = new URL(request.url());
    if (resource.protocol.startsWith("http") && resource.origin !== new URL(site).origin) errors.push(request.url());
  });
  await page.goto(url);
  await checkScene(page, 0);
  assert.deepEqual(await page.locator(".trial h2").allTextContents(), ["Peel", "Flip"]);
  const title = await page.locator("h1").innerText();
  assert.match(title, english ? /Peel and flip\s*images and pages/ : /画像やページを\s*めくる。裏返す。/);
  await page.locator("#options").evaluate(el => { el.open = true; });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const sizes = [[320, 568], [360, 640], [375, 667], [412, 732], [768, 1024],
    [844, 390], [1024, 768], [1366, 620], [1440, 900], [390, 844]];
  for (const [width, height] of sizes) await checkLayout(page, width, height);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await checkTrials(page, true);
  await checkPair(page, english, true);
  await page.locator("#architecture").scrollIntoViewIfNeeded();
  await page.locator(".turn-next").press("Enter");
  await checkScene(page, 1);
  await page.locator("#sequence a").nth(1).press("ArrowRight");
  await checkScene(page, 2);
  await page.locator("#architecture [data-side=right]").tap();
  await checkScene(page, 3);
  await page.locator(".turn-next").tap();
  await checkScene(page, 4);
  await page.locator(".walk-on").tap();
  await page.waitForURL(new URL("walk-pages-demo" + suffix + ".html#corner-history", site).href);
  await page.locator("#corner-history:not([hidden])").waitFor();
  await page.goBack();
  await checkScene(page, 4);
  await page.locator(".turn-back").tap();
  await checkScene(page, 3);
  await page.locator('#sequence a[href="#street"]').tap();
  await checkScene(page, 0);
  await page.locator('.masthead a[href="#examples"]').tap();
  await checkGallery(page, english);
  await page.locator(".language").tap();
  await page.waitForSelector(english ? "html[lang=ja]" : "html[lang=en]");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(url);
  await page.evaluate(() => window.scrollTo(0, 0));
  await checkTrials(page, false);
  await checkPair(page, english, false);
  await page.locator("#architecture").scrollIntoViewIfNeeded();
  await touch(page, 1, 38, 0);
  await touch(page, 1, 155, 1);
  await touch(page, -1, 155, 0);
  assert.deepEqual(errors, []);
  await page.close();

  const fallback = await browser.newPage({ ...options, javaScriptEnabled: false });
  await fallback.goto(url);
  assert.deepEqual(await fallback.locator("#architecture [data-peellib-page]:visible").evaluateAll(items => items.map(el => el.id)), scenes);
  assert.equal(await fallback.locator(".turns").isHidden(), true);
  assert.equal(await fallback.locator(".trial [data-peellib-page]:visible").count(), 7);
  assert.equal(await fallback.locator(".trial button:visible, .instructions:visible").count(), 0);
  assert.equal(await fallback.locator("#flip-examples [data-peellib-page]:visible").count(), 4);
  assert.equal(await fallback.locator("#flip-examples button:visible, #flip-examples .collection-title > span:visible").count(), 0);
  assert.equal(await fallback.locator("a.sample-cover:visible").count(), 6);
  await fallback.close();
  console.log("PASS", english ? "en" : "ja", "layout, gallery, scene navigation, link, history, keyboard, touch and fallback");
}

(async () => {
  const browser = await chromium.launch({ channel: process.env.PEELLIB_BROWSER_CHANNEL || "chrome" });
  try {
    for (const english of [false, true]) await verify(browser, english);
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
