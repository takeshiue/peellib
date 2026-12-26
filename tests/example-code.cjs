const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
// Version 0.6.0 has no Git tag. These bytes match the four files served by jsDelivr.
const version = "0.6.0";
const publishedCommit = "b9d925b13aa376d8a66d2c21b983e08402c7d4b6";
const published = `https://cdn.jsdelivr.net/npm/peellib@${version}/src/`;

const root = path.resolve(__dirname, "..");
const site = process.argv[2] || pathToFileURL(path.join(root, "site") + path.sep).href;
const pages = ["pages-preview", "walk-pages-demo", "dining-pages-demo", "contract-demo"]
  .flatMap(name => [name, name + "-en"]).concat("lost-and-found-manga", "pdf-peel");
const local = new Set(["camera-demo", "walk-book", "contract"]);
const released = new Map();

// The copied HTML pins published bytes, even when the working tree has changed.
function publishedFile(file) {
  if (!released.has(file)) {
    const folder = process.env.PEELLIB_PUBLISHED_SRC;
    released.set(file, folder ? readFileSync(path.join(folder, file))
      : execFileSync("git", ["show", `${publishedCommit}:src/${file}`], { cwd: root }));
  }
  return released.get(file);
}

function readExamples(lang) {
  const file = path.join(root, lang === "ja" ? "README.ja.md" : "README.md");
  const markdown = readFileSync(file, "utf8").replaceAll("\r\n", "\n");
  const sections = markdown.split(/^## /m);
  const example = heading => {
    const section = sections.find(text => text.startsWith(heading + " ") || text.startsWith(heading + ": "));
    assert.ok(section, heading);
    return section.split("```html\n")[1].split("\n```")[0];
  };
  const numbered = n => example((lang === "ja" ? "サンプル" : "Example ") + n);
  const gallery = numbered(3);
  return {
    basic: numbered(1),
    ticket: numbered(2),
    gallery,
    buttons: gallery.replace(/<output[\s\S]*?<\/script>/, () => numbered(4)),
    flashcard: example("Flip"),
  };
}

function bodyOf(html) {
  return html.split("<body>\n")[1].split("\n</body>")[0].replace(/^  /gm, "");
}

async function checkGallery(page, preview, buttons) {
  const photos = await page.locator("#peel-demo [data-peellib-page] img").evaluateAll(
    images => images.map(img => img.getAttribute("src")));
  assert.equal(photos.length, 5);
  const book = preview.locator("#book.peellib-mounted");
  const counter = preview.locator("#peel-count");
  const previous = await page.locator(".peel-prev").getAttribute("aria-label");
  const next = await page.locator(".peel-next span").textContent();
  const restart = await page.locator(".peel-next span").getAttribute("data-restart");
  const button = name => preview.getByRole("button", { name, exact: true });
  const checkPhoto = async index => {
    assert.equal(await counter.innerText(), (index + 1) + " / " + photos.length);
    const photo = book.locator("img[data-peellib-page]:visible");
    assert.equal(await photo.getAttribute("src"), photos[index]);
    assert.ok(await photo.evaluate(img => img.naturalWidth > 0));
  };
  await checkPhoto(0);
  if (buttons) {
    assert.equal(await preview.locator("#previous").innerText(), previous);
    assert.ok(await preview.locator("#previous").isDisabled());
  }
  for (let i = 1; i < photos.length; i++) {
    if (buttons) assert.equal(await preview.locator("#next").innerText(), next);
    await (buttons ? preview.locator("#next") : button(next)).click();
    await checkPhoto(i);
  }
  if (buttons) {
    await button(restart).click();
    await checkPhoto(0);
    await preview.locator("#next").click();
    await preview.locator("#previous").click();
    await checkPhoto(0);
  } else {
    await button(previous).click();
    await checkPhoto(photos.length - 2);
  }
}

async function checkTicket(page, preview, lang) {
  const book = preview.locator("#book.peellib-mounted");
  const sides = await page.locator("#ticket-demo [data-peellib-page] strong").allTextContents();
  const visible = book.locator("[data-peellib-page]:visible");
  assert.equal(await visible.innerText(), sides[0]);
  await preview.waitForFunction(() => window.clips.filter(clip => clip.readyState >= 2).length >= 2);
  await book.getByRole("button", { name: lang === "ja" ? "めくる" : "Peel" }).click();
  await preview.waitForFunction(() => window.played.length >= 2);
  assert.deepEqual(await preview.evaluate(() => window.played), ["drum-roll.wav", "winner.wav"]);
  assert.equal(await visible.innerText(), sides[1]);
  await book.getByRole("button", { name: lang === "ja" ? "戻す" : "Back" }).click();
  await book.locator("[data-peellib-page]").first().waitFor({ state: "visible" });
  await preview.waitForSelector("#book:not(.peellib-turning)");
  assert.equal(await visible.innerText(), sides[0]);
  assert.equal(await preview.evaluate(() => window.played.length), 2);
}

async function runCopiedFile(page, source, lang, id) {
  const flashcard = id === "flashcard";
  const ticket = id === "ticket";
  const preview = await page.context().browser().newPage({
    reducedMotion: ticket ? "no-preference" : "reduce",
    viewport: { width: 390, height: 844 },
  });
  preview.setDefaultTimeout(12000);
  const loaded = [];
  const folder = "https://example.test/my-site/";
  const expectedImage = folder + (id === "photo" ? "my-photo.webp" : "cat.webp");
  if (ticket) await preview.addInitScript(() => {
    // Detached audio elements do not bubble playback events to the document.
    window.played = [];
    window.clips = [];
    window.Audio = new Proxy(window.Audio, {
      construct(Audio, args) {
        const audio = new Audio(...args);
        window.clips.push(audio);
        audio.addEventListener("playing", () => window.played.push(audio.src.split("/").pop()));
        return audio;
      },
    });
  });
  await preview.route("**/*", route => {
    const url = route.request().url();
    if (url === folder + "demo.html") return route.fulfill({ contentType: "text/html; charset=utf-8", body: source });
    if (url === expectedImage) {
      const image = id === "photo" ? "hero-photos/fuji.webp" : "pages-mini/paper-kitten.webp";
      return route.fulfill({ path: path.join(root, "site", image) });
    }
    if (url.startsWith(folder + "hero-photos/") && url.endsWith(".webp")) {
      return route.fulfill({ path: path.join(root, "site", url.slice(folder.length)) });
    }
    for (const file of ["drum-roll.wav", "winner.wav"]) {
      if (url === "https://takeshiue.github.io/peellib/docs/reveal-demos/" + file) {
        return route.fulfill({ path: path.join(root, "site/reveal-demos", file) });
      }
    }
    for (const file of ["peellib.css", "peellib.js", "audio/paper-lift.wav", "audio/paper-laydown.wav"]) {
      if (url === (flashcard ? folder : published) + file) {
        loaded.push(file);
        if (flashcard) return route.fulfill({ path: path.join(root, "src", file) });
        return route.fulfill({ body: publishedFile(file), headers: { "access-control-allow-origin": "*" },
          contentType: file.endsWith(".css") ? "text/css" : file.endsWith(".js") ? "text/javascript" : "audio/wav" });
      }
    }
    return route.abort();
  });
  try {
    await preview.goto(folder + "demo.html");
    assert.ok(loaded.includes("peellib.css") && loaded.includes("peellib.js"));
    if (ticket) return await checkTicket(page, preview, lang);
    if (id === "gallery" || id === "buttons") return await checkGallery(page, preview, id === "buttons");
    if (flashcard) {
      const card = preview.locator("#card.peellib-rigid");
      const side = card.locator("[data-peellib-page]:visible");
      assert.equal(await side.innerText(), "FLIP");
      await card.getByRole("button", { name: lang === "ja" ? "意味を見る" : "Show meaning" }).click();
      assert.equal(await side.innerText(), lang === "ja" ? "裏返す" : "To turn over");
      await card.getByRole("button", { name: lang === "ja" ? "単語に戻る" : "Show word" }).click();
      assert.equal(await side.innerText(), "FLIP");
      return;
    }
    const book = preview.locator("#book.peellib-mounted");
    const face = book.locator("img[data-peellib-page]");
    assert.ok(await face.isVisible());
    assert.equal(await face.evaluate(img => img.currentSrc), expectedImage);
    assert.ok(await face.evaluate(img => img.naturalWidth > 0 && img.alt.length > 0));
    await book.getByRole("button", { name: lang === "ja" ? "めくる" : "Peel", exact: true }).click();
    assert.equal(await book.locator("[data-peellib-page]:visible").innerText(), lang === "ja" ? "にゃー！" : "Meow!");
    await book.getByRole("button", { name: lang === "ja" ? "戻る" : "Back", exact: true }).click();
    assert.ok(await face.isVisible());
  } finally {
    await preview.close();
  }
}

async function checkInstall(page, lang) {
  const github = "https://github.com/takeshiue/peellib";
  const actions = page.locator(".library-intro + .start-actions a");
  assert.deepEqual(await actions.evaluateAll(links => links.map(a => a.getAttribute("href"))), ["#start", github]);
  await actions.first().tap();
  await page.waitForURL(/#start$/);
  const install = page.locator(".install-options");
  assert.equal(await install.locator("a").first().getAttribute("href"), "https://www.npmjs.com/package/peellib");
  assert.equal(await install.locator("a").last().getAttribute("href"),
    github + (lang === "ja" ? "/blob/main/README.ja.md#インストール" : "#installation"));
  assert.equal(await install.locator("code").textContent(), "npm install peellib");
  assert.ok(await page.locator(".code-cover").isVisible());
  await install.locator("button").tap();
  assert.equal(await page.evaluate(() => window.clipboardText), "npm install peellib");
  await page.evaluate(() => { window.denyCopy = true; });
  await install.locator("button").press("Enter");
  assert.equal(await page.evaluate(() => getSelection().toString()), "npm install peellib");
  await page.evaluate(() => { window.denyCopy = false; });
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
  const examples = main && readExamples(lang);
  if (main) await checkInstall(page, lang);
  assert.equal(await page.locator('script[src="../src/peellib.js"]').count(), 1);
  for (const panel of panels) {
    const id = await panel.getAttribute("data-example");
    const block = panel.locator(".code-content");
    const code = block.locator("pre code");
    const setup = panel.locator(".code-setup");
    const source = await code.textContent();
    const standalone = id === "basic" || id === "flashcard";
    const imports = standalone ? source : await setup.locator("pre code").textContent();
    assert.ok(source, id);
    const copy = block.locator(".copy-html");
    const show = panel.locator(".show-code");
    const prefix = id === "flashcard" ? "" : local.has(id) ? "./src/" : published;
    assert.ok(imports.includes(`href="${prefix}peellib.css"`), id);
    assert.ok(imports.includes(`src="${prefix}peellib.js"`), id);
    if (prefix === published) {
      const files = id === "catalog" ? ["peellib", "peellib-pdf"] : ["peellib"];
      for (const name of files) {
        for (const file of [name + ".css", name + ".js"]) {
          const digest = createHash("sha384").update(publishedFile(file)).digest("base64");
          assert.ok(imports.includes(`${prefix}${file}" integrity="sha384-${digest}" crossorigin="anonymous"`), id);
        }
      }
    }
    if (!standalone) {
      assert.doesNotMatch(source, /<!doctype|<html|<head|<body|<style|<link|<script src|example-code|demoCode\.|file:\/\//i);
      assert.equal(await setup.getAttribute("open"), null);
      assert.doesNotMatch(imports, /<body|<html|Peellib\.mount/);
      if (local.has(id)) {
        assert.doesNotMatch(imports, /cdn\.jsdelivr\.net/);
        assert.equal(await setup.locator('a[href$=".zip"]').count(), 1);
      } else assert.match(imports, /<!-- .*jsDelivr.* -->/);
      if (id !== "catalog") assert.ok(source.startsWith('<div id="book">'), id);
    }
    if (id !== "catalog") {
      assert.equal(source.match(/data-peellib-page/g)?.length, 2, id);
      const target = id === "flashcard" ? "card" : "book";
      assert.ok(source.includes(`Peellib.mount(document.getElementById("${target}")`), id);
    }
    if (id === "basic") {
      assert.equal(bodyOf(examples.basic), source);
      assert.equal(await panel.locator("pre, .code-setup").count(), 1);
      assert.equal(await panel.locator(".copy-html").count(), 1);
      assert.match(source, /^<link rel="stylesheet"/);
      assert.doesNotMatch(source, /<!doctype|<html|<head|<body|file:\/\//i);
      assert.equal(source.match(/Peellib\.mount/g)?.length, 1);
      assert.ok(await copy.isHidden());
      const cover = panel.locator(".code-illustration");
      assert.ok(await cover.evaluate(img => img.naturalWidth >= 1200));
      assert.equal(await page.locator('#start a[download="cat.webp"], #start a[href*="paper-kitten"]').count(), 0);
      assert.equal(await cover.getAttribute("src"), "pages-mini/paper-kitten.webp");
      assert.ok(source.includes('src="cat.webp"'));
      assert.doesNotMatch(source, /127\.0\.0\.1|localhost|paper-kitten/);
      const toggle = page.locator(".view-source");
      await toggle.tap();
      assert.equal(await toggle.getAttribute("aria-expanded"), "true");
      assert.ok(await code.isVisible());
      await toggle.press("Enter");
      assert.ok(await cover.isVisible());
      await panel.locator(".code-cover").press("Enter");
      await copy.waitFor();
      await panel.locator("[data-peellib-direction=kaeshi]").tap();
      assert.ok(await cover.isVisible(), "Back tap should leave the kitten visible");
      await panel.locator(".code-cover").waitFor();
      await panel.locator("[data-peellib-direction=orime]").click();
      await copy.waitFor();
      assert.ok(await code.isVisible());
    } else if (id === "flashcard") {
      assert.equal(examples.flashcard, source);
      assert.match(source, /mode: "flip"/);
      assert.doesNotMatch(source, /jsdelivr|npmjs/);
      await page.locator(".card-use a").tap();
      await copy.waitFor();
      const suffix = lang === "ja" ? "" : "-en";
      const templates = page.locator("#flashcard-guide .guide-files a");
      assert.deepEqual(await templates.evaluateAll(links => links.map(a => a.getAttribute("href"))),
        ["flashcard-blank" + suffix + ".html", "flashcard" + suffix + ".html"]);
      for (const file of ["peellib.css", "peellib.js"]) {
        assert.equal(await page.locator(`#flashcard-guide a[download="${file}"]`).getAttribute("href"), "../src/" + file);
      }
    } else {
      if (id === "ticket-demo") {
        assert.ok(bodyOf(examples.ticket).endsWith(source));
        for (const line of imports.split("\n").filter(line => !line.startsWith("<!--"))) {
          assert.ok(examples.ticket.includes(line), line);
        }
        assert.match(source, /durationMs: 1560, settleMs: 1020/);
      }
      assert.ok((await panel.locator(".code-note").textContent()).trim(), id);
      if (id === "catalog") {
        assert.match(imports, /peellib-pdf\.js/);
        assert.match(source, /pdf-peel-sample\.pdf/);
        assert.doesNotMatch(source, /sample-data|base64|type="file"/);
      } else {
        const reader = page.locator("#" + id);
        assert.ok(await reader.evaluate(node => node.classList.contains("peellib-mounted")), id);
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
    if (standalone) {
      await runCopiedFile(page, await page.evaluate(() => window.clipboardText), lang, id);
    } else {
      await setup.locator("summary").click();
      await setup.locator(".copy-html").click();
      assert.equal(await page.evaluate(() => window.clipboardText), imports, id);
    }
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      const fits = await panel.evaluate(node => {
        const box = node.getBoundingClientRect();
        return box.left >= -1 && box.right <= innerWidth + 1 &&
          document.documentElement.scrollWidth <= innerWidth &&
          [...node.querySelectorAll("button")].every(button => !button.getClientRects().length || button.offsetHeight >= 44);
      });
      assert.ok(fits, `${name} / ${id} at ${width}px`);
      if (id === "basic") {
        const stable = await panel.evaluate(node => {
          const box = node.getBoundingClientRect();
          const pre = node.querySelector("pre");
          return Math.abs(box.height - box.width * 2 / 3) <= 1 && pre.clientHeight > 0 &&
            (pre.scrollHeight <= pre.clientHeight || getComputedStyle(pre).overflowY === "auto");
        });
        assert.ok(stable, `${name} kitten cover size and scrollable code at ${width}px`);
      }
    }
    if (standalone) {
      await page.evaluate(() => { window.denyCopy = true; });
      await copy.click();
      assert.equal(await page.evaluate(() => getSelection().toString()), source);
      assert.ok(await block.locator(".code-status").isVisible());
      await page.evaluate(() => { window.denyCopy = false; });
    } else {
      await setup.locator("summary").click();
      assert.ok(await setup.locator(".copy-html").isHidden());
      await show.click();
    }
    if (id === "camera-demo") {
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
  if (main) {
    await runCopiedFile(page, examples.basic.replace("cat.webp", "my-photo.webp"), lang, "photo");
    for (const id of ["ticket", "gallery", "buttons"]) await runCopiedFile(page, examples[id], lang, id);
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
      const page = await browser.newPage({ reducedMotion: "reduce", hasTouch: name.startsWith("pages-preview") });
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
