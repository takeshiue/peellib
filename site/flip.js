// SPDX-License-Identifier: MIT
(() => {
  const english = new URLSearchParams(location.search).get("lang") === "en";
  if (english) {
    document.documentElement.lang = "en";
    for (const element of document.querySelectorAll("[data-en]")) element.textContent = element.dataset.en;
    for (const image of document.querySelectorAll("[data-alt]")) image.alt = image.dataset.alt;
    document.querySelector('meta[name="description"]').content =
      "Flip a New Year’s card, write your own message, and save it as an offline HTML file.";
  }

  /** @param {HTMLElement} sheet */
  function mountCard(sheet) {
    const card = window.Peellib?.mount(sheet, {
      mode: "flip", material: sheet.dataset.material, sound: false,
    });
    if (!card) return;
    // A tap anywhere on the artwork should work without handling a corner click twice.
    sheet.addEventListener("click", event => {
      if (event.target.closest("[data-peellib-page]") && !sheet.classList.contains("peellib-turning")) card.flip();
    });
    return card;
  }

  /** @param {string} path @returns {Promise<string>} */
  async function asset(path) {
    const response = await fetch(path, { mode: "same-origin", redirect: "error", referrerPolicy: "no-referrer" });
    if (!response.ok) throw new Error(path);
    return response.text();
  }

  /** @param {HTMLElement} blank @param {string} message @returns {Promise<Blob>} */
  async function makeFile(blank, message) {
    const [runtime, libraryStyle, cardStyle, image, license] = await Promise.all([
      "../src/peellib.js", "../src/peellib.css", "flip.css", "flip-sunrise.svg", "../LICENSE",
    ].map(asset));
    // Start with a clean document so the gallery's scripts, metrics and referrer never accompany a card.
    const doc = document.implementation.createHTMLDocument(english ? "New Year’s card · Peellib" : "年賀状 · Peellib");
    doc.documentElement.lang = document.documentElement.lang;
    const viewport = document.querySelector('meta[name="viewport"]').cloneNode();
    const policy = doc.createElement("meta");
    policy.httpEquiv = "Content-Security-Policy";
    policy.content = "default-src 'none'; img-src data:; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'";
    const charset = doc.createElement("meta");
    charset.setAttribute("charset", "utf-8");
    doc.head.prepend(charset, policy, viewport);
    const css = doc.createElement("style");
    css.textContent = libraryStyle + "\n" + cardStyle;
    doc.head.append(doc.createComment(license), css);
    doc.body.className = "standalone";
    const main = doc.createElement("main");
    const sheet = blank.cloneNode(true);
    for (const element of sheet.querySelectorAll("[data-en]")) element.removeAttribute("data-en");
    sheet.querySelector("img").src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(image);
    sheet.querySelector(".note-text").textContent = message;
    main.append(sheet);
    const script = doc.createElement("script");
    script.textContent = runtime + '\n(' + mountCard.toString() + ')(document.querySelector(".sheet"));';
    doc.body.append(main, script);
    return new Blob(["<!doctype html>\n", doc.documentElement.outerHTML], { type: "text/html;charset=utf-8" });
  }

  /** @param {HTMLElement} sheet @param {HTMLElement} blank @param {ReturnType<typeof mountCard>} card */
  function enableEditor(sheet, blank, card) {
    const editor = document.querySelector(".maker");
    const input = editor.querySelector("textarea");
    const line = sheet.querySelector(".note-text");
    const status = editor.querySelector('[role="status"]');
    const save = editor.querySelector("#save");
    input.value = line.textContent;
    editor.hidden = false;
    const validate = () => {
      const fits = line.offsetHeight <= 3 * parseFloat(getComputedStyle(line).lineHeight) + 1;
      const valid = fits && input.value.trim().length > 0;
      input.setAttribute("aria-invalid", String(!valid));
      status.textContent = valid ? "" : english
        ? "Write a message that fits in three lines on the card."
        : "カードに3行で収まる長さのひと言を書いてください。";
      return valid;
    };
    input.addEventListener("input", () => {
      line.textContent = input.value;
      validate();
    });
    editor.querySelector("#preview").addEventListener("click", () => {
      if (!validate()) return input.focus();
      card.goTo(1);
      sheet.scrollIntoView({ block: "nearest" });
    });
    // Browsers block file-to-file fetches. The live preview works even when opened from disk.
    if (!["http:", "https:"].includes(location.protocol)) {
      editor.querySelector("#message-help").textContent = english
        ? "Open the online demo to save a copy." : "保存するにはオンラインのデモを開いてください。";
      return;
    }
    save.hidden = false;
    save.addEventListener("click", async () => {
      if (!validate()) return input.focus();
      save.disabled = true;
      try {
        const file = await makeFile(blank, input.value);
        const link = document.createElement("a");
        link.download = "peellib-card-2027.html";
        link.href = URL.createObjectURL(file);
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(link.href), 60000);
        status.textContent = english ? "Check your downloads for peellib-card-2027.html." : "ダウンロード先の peellib-card-2027.html を開いてください。";
      } catch {
        status.textContent = english ? "Could not prepare your card. Check the connection and try again." : "カードを作成できませんでした。接続を確認してもう一度お試しください。";
      } finally {
        save.disabled = false;
      }
    });
  }

  for (const sheet of document.querySelectorAll(".sheet")) {
    // Capture only the original faces, before Peellib adds controls and transient layers.
    const blank = sheet.id === "nenga" ? sheet.cloneNode(true) : null;
    const card = mountCard(sheet);
    if (blank && card) enableEditor(sheet, blank, card);
  }
})();
