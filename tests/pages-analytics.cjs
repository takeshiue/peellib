const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");

const root = path.resolve(process.argv[2]);
const base = "https://takeshiue.github.io/peellib/";
const id = "G-TEST123456";
const tag = "https://www.googletagmanager.com/gtag/js?id=" + id;
const demos = fs.readdirSync(path.join(root, "docs")).filter(file => file.endsWith(".html"));
for (const name of ["index.html", ...demos.map(file => "docs/" + file)]) {
  const html = fs.readFileSync(path.join(root, name), "utf8");
  assert.equal(html.split('data-ga4-id="' + id + '"').length, 2, name);
  assert.equal(html.split('rel="describedby"').length, 2, name);
}

async function setup(browser, locale = "ja-JP") {
  const page = await browser.newPage({ locale, viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
  const errors = [];
  const external = [];
  page.setDefaultTimeout(15000);
  page.on("pageerror", error => errors.push(error.message));
  // No test request may reach Google or the live Pages site.
  await page.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (["takeshiue.github.io", "mirror.test"].includes(url.hostname) && url.pathname.startsWith("/peellib/")) {
      const file = path.join(root, url.pathname.slice("/peellib/".length) || "index.html");
      if (fs.existsSync(file)) return route.fulfill({ path: file });
      return route.fulfill({ status: 404 });
    }
    external.push(url.href);
    if (url.href === tag) return route.fulfill({ contentType: "text/javascript", body: "window.tagLoaded = true" });
    return route.abort();
  });
  return { page, external, errors };
}

async function config(page) {
  await page.waitForFunction(() => window.tagLoaded);
  const commands = await page.evaluate(() => window.dataLayer.map(args => Array.from(args)));
  // Settings queued after js miss the automatic first view on linked destinations.
  assert.deepEqual(commands.map(args => args[0]), ["consent", "set", "js"]);
  const settings = commands[1][1];
  assert.equal(settings.send_page_view, true);
  assert.equal(settings.allow_google_signals, false);
  assert.equal(settings.cookie_path, "/peellib/");
  assert.equal(settings.cookie_prefix, "peellib");
  assert.equal(commands[0][2].ad_storage, "denied");
  assert.doesNotMatch(JSON.stringify(commands), /private|question|secret/);
  return settings;
}

async function run(browser) {
  const { page, external, errors } = await setup(browser);
  await page.goto(base + "?utm_source=chatgpt.com&utm_medium=ai-assistant&token=secret#examples",
    { referer: "https://chatgpt.com/c/private?question=secret" });
  await page.waitForURL(base + "docs/pages-preview.html#examples");
  await page.getByRole("button", { name: "許可する", exact: true }).waitFor();
  assert.deepEqual(external, []);
  assert.equal(await page.evaluate(() => sessionStorage.getItem("peellib.landing.v1")), null);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.getByRole("button", { name: "許可する", exact: true }).click();
  const first = await config(page);
  assert.equal(first.page_referrer, "https://chatgpt.com/");
  assert.equal(first.page_location, base + "docs/pages-preview.html?utm_source=chatgpt.com&utm_medium=ai-assistant");
  assert.deepEqual(external, [tag]);

  await page.goto(base + "docs/flip.html?lang=en&private=secret&utm_campaign=card#private",
    { referer: "https://claude.ai/chat/private" });
  const second = await config(page);
  assert.equal(second.page_location, base + "docs/flip.html?utm_campaign=card&lang=en");
  assert.equal(second.page_referrer, "https://claude.ai/");
  await page.evaluate(() => { document.cookie = "peellib_ga=demo; Path=/peellib/; Secure"; });
  await page.getByRole("button", { name: "Analytics settings" }).click();
  await page.getByRole("button", { name: "Decline" }).click();
  assert.equal(await page.evaluate(key => window[key], "ga-disable-" + id), true);
  assert.ok(!await page.evaluate(() => document.cookie.includes("peellib_ga=")));
  await page.reload();
  await page.getByRole("button", { name: "Analytics settings" }).waitFor();
  assert.deepEqual(external, [tag, tag]);
  assert.deepEqual(errors, []);
  await page.close();
  console.log("PASS JA redirect, AI referrer, safe campaigns, EN direct landing, one view, withdrawal");

  const en = await setup(browser, "en-US");
  await en.page.goto(base, { referer: "https://gemini.google.com/app/private" });
  await en.page.waitForURL(base + "docs/pages-preview-en.html");
  await en.page.getByRole("button", { name: "Decline" }).click();
  assert.deepEqual(en.external, []);
  await en.page.goto(base + "docs/flip.html?lang=en&utm_source=invalid%40private");
  await en.page.getByRole("button", { name: "Analytics settings" }).click();
  await en.page.getByRole("button", { name: "Allow", exact: true }).click();
  const direct = await config(en.page);
  assert.equal(direct.page_referrer, "");
  assert.equal(direct.page_location, base + "docs/flip.html?lang=en");
  assert.deepEqual(en.external, [tag]);
  assert.deepEqual(en.errors, []);
  await en.page.close();
  console.log("PASS EN redirect, decline, new consent, unknown source stays unknown");

  const blocked = await setup(browser);
  await blocked.page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", { get() { throw new Error("blocked"); } });
  });
  await blocked.page.goto(base);
  await blocked.page.waitForURL(base + "docs/pages-preview.html");
  await blocked.page.locator("#peel-demo.peellib-mounted").waitFor();
  assert.equal(await blocked.page.locator("#peellib-analytics").count(), 0);
  assert.deepEqual(blocked.errors, []);
  assert.deepEqual(blocked.external, []);
  await blocked.page.close();
  const copy = await setup(browser);
  await copy.page.goto("https://mirror.test/peellib/docs/flip.html");
  assert.equal(await copy.page.locator("#peellib-analytics").count(), 0);
  assert.deepEqual(copy.external, []);
  await copy.page.close();
  console.log("PASS blocked storage, unrelated host,", demos.length, "instrumented demos");
}

(async () => {
  const browser = await chromium.launch({ channel: process.env.PEELLIB_BROWSER_CHANNEL || "chrome" });
  try { await run(browser); } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
