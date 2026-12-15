"use strict";

(() => {
  const english = document.documentElement.lang === "en";
  const text = (ja, en) => english ? en : ja;
  // The published Peel release is available before the local Flip build ships.
  const cdn = "https://cdn.jsdelivr.net/npm/peellib@0.5.4/src/";
  const integrity = {
    "peellib.css": "sha384-OLjjZmDSZfBJJCb8cxMqnaul7D3oTTtjBvCkXx0SQikZ3E6u3FIQZlyaW1fs0YIA",
    "peellib.js": "sha384-STyXuNhqf+6MKCfgiDmK+hwhDNrR0rYr7T0d35kZNy/MlDEXvUEKg3bIPO7apdXx",
    "peellib-pdf.css": "sha384-JklKRvG5KNp3s0MphkuyK9hPFrWhJTaaCO2vztj82kdBWOmeE1bXvAvlMByGcsnh",
    "peellib-pdf.js": "sha384-qUjrRhHFOorTGp28trYRmhaAcf1wNYHcfKFKu3xEur40w41D5ZYmZFu5/RH1qlBU",
  };
  const localExamples = new Set(["camera-demo", "contract", "walk-book"]);

  function el(tag, className, value) {
    const node = document.createElement(tag);
    node.className = className;
    if (value) node.textContent = value;
    return node;
  }

  function highlight(code, source) {
    // Code copied by the reader must stay inert and match the visible text exactly.
    // Separate lines give the folded projection one text rectangle per line.
    for (const token of source.split(/(\n|https:\/\/[^"\s]+|<\/?[a-zA-Z][\w-]*)/g)) {
      if (token.startsWith("https://")) code.append(el("span", "code-url", token));
      else if (token.startsWith("<")) code.append(el("span", "code-tag", token));
      else code.append(token);
    }
  }

  function coverExample(panel, content) {
    const toggle = panel.closest(".setup").querySelector(".view-source");
    const showCode = toggle.textContent;
    const cover = el("button", "code-cover");
    cover.type = "button";
    cover.setAttribute("aria-controls", content.id);
    const image = el("img", "code-illustration");
    image.alt = "";
    image.draggable = false;
    image.src = "pages-mini/paper-kitten.webp";
    cover.append(image, el("strong", "", text("コードを見る", "View code")));
    cover.dataset.peellibPage = content.dataset.peellibPage = "";
    panel.prepend(cover);
    const reader = window.Peellib?.mount(panel, {
      navigation: document.getElementById("paper-sound"),
      orime: { label: text("めくる", "Peel"), size: "28%" },
      kaeshi: { corner: "top-left", label: text("戻る", "Back"), size: "52px" },
      backing: { mode: "next", opacity: .8, color: "#e0e9fb" },
      onPageChange({ to }) {
        toggle.setAttribute("aria-expanded", String(to === 1));
        toggle.textContent = to === 1 ? text("猫に戻す", "Show kitten") : showCode;
      },
    });
    if (reader) {
      toggle.hidden = false;
      toggle.addEventListener("click", () => reader.goTo(1 - reader.index, { immediate: true }));
      // A touch on Back can reveal the cover before the browser dispatches its click.
      let startedOnCorner = false;
      panel.addEventListener("pointerdown", event => {
        if (event.isPrimary) startedOnCorner = Boolean(event.target.closest(".peellib-handle"));
      });
      cover.addEventListener("click", event => {
        if (startedOnCorner && event.detail > 0) return;
        reader.goTo(1);
      });
    } else {
      // Missing styles or an unsupported browser must never lock the example behind the cover.
      cover.remove();
      content.removeAttribute("data-peellib-page");
    }
  }

  function enableCopy(copy, code, status, focusTarget, command = false) {
    const label = copy.textContent;
    copy.hidden = false;
    let timer;
    copy.addEventListener("click", async () => {
      clearTimeout(timer);
      delete copy.dataset.copied;
      copy.textContent = label;
      status.textContent = "";
      try {
        await navigator.clipboard.writeText(code.textContent);
        copy.dataset.copied = "";
        copy.textContent = text("コピーしました", "Copied");
        status.textContent = command ? text("コマンドをコピーしました。", "Command copied.") : text("HTMLをコピーしました。", "HTML copied.");
        status.classList.add("visually-hidden");
        timer = setTimeout(() => {
          delete copy.dataset.copied;
          copy.textContent = label;
          status.textContent = "";
        }, 2400);
      } catch {
        focusTarget.focus({ preventScroll: true });
        const range = document.createRange();
        range.selectNodeContents(code);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        status.classList.remove("visually-hidden");
        status.textContent = text("選択した内容を端末のコピー操作でコピーしてください。",
          "Use your device’s Copy command to copy the selection.");
      }
    });
  }

  function codeBlock(source, title) {
    const block = el("div", "code-block");
    const tools = el("div", "code-tools");
    const copy = el("button", "copy-html", text("コピー", "Copy"));
    copy.type = "button";
    tools.append(el("span", "code-file", title), copy);
    const status = el("span", "code-status");
    status.setAttribute("role", "status");
    const pre = el("pre", "");
    pre.tabIndex = 0;
    const code = el("code", "");
    highlight(code, source);
    pre.append(code);
    block.append(status, tools, pre);
    enableCopy(copy, code, status, pre);
    return block;
  }

  function setup(id, sourceCode) {
    const local = localExamples.has(id);
    const base = local ? "./src/" : cdn;
    const files = id === "catalog" ? ["peellib", "peellib-pdf"] : ["peellib"];
    const attributes = file => local ? "" : ` integrity="${integrity[file]}" crossorigin="anonymous"`;
    const lines = [
      local ? text("<!-- 手元のファイルを使うため、src と同じ階層に HTML を置きます。 -->",
        "<!-- Keep the HTML next to src to use the downloaded files. -->")
        : text("<!-- 事前のインストールを省くため、Peellib を jsDelivr から読み込みます。 -->",
          "<!-- Load Peellib from jsDelivr so no local installation is needed. -->"),
      ...files.map(name => `<link rel="stylesheet" href="${base}${name}.css"${attributes(name + ".css")}>`),
      ...files.map(name => `<script src="${base}${name}.js"${attributes(name + ".js")}></script>`),
    ];
    // Single-line pages need enough room for two independent corner targets.
    if (id !== "catalog" && !sourceCode.includes("<img ")) {
      lines.push("<style>#book > [data-peellib-page] { min-height: 12rem; padding: 2rem; }</style>");
    }
    const details = el("details", "code-setup example-code");
    const method = local ? text("ローカル", "local files") : "jsDelivr";
    details.append(el("summary", "", text("初回の読み込み", "One-time setup") + " · " + method));
    if (local) {
      const zip = el("a", "", text("ZIPをダウンロード", "Download ZIP"));
      zip.href = "https://github.com/takeshiue/peellib/archive/1f4509079984b9c8f7ce7f111a2e2cd768f2d522.zip";
      details.append(zip);
    }
    details.append(codeBlock(lines.join("\n"), "<head>"));
    return details;
  }

  const command = document.querySelector(".install-command");
  if (command) {
    const code = command.querySelector("code");
    enableCopy(command.querySelector("button"), code, command.querySelector("[role=status]"), code, true);
  }

  for (const panel of document.querySelectorAll("[data-example]")) {
    const id = panel.dataset.example;
    const original = panel.querySelector("pre");
    const content = codeBlock(original.textContent, "HTML");
    content.id = "code-" + id;
    content.classList.add("code-content");
    original.replaceWith(content);
    if (id === "basic") {
      // The short example remains readable when scripts or library styles are unavailable.
      coverExample(panel, content);
    } else if (id !== "flashcard") {
      const open = el("button", "show-code");
      open.type = "button";
      const body = el("div", "code-body");
      body.id = "example-" + id;
      body.append(...panel.children, setup(id, original.textContent));
      open.setAttribute("aria-controls", body.id);
      const expand = visible => {
        open.textContent = visible ? text("閉じる", "Hide code") : text("コードを見る", "View code");
        open.setAttribute("aria-expanded", String(visible));
        body.hidden = !visible;
      };
      open.addEventListener("click", () => expand(body.hidden));
      panel.append(open, body);
      expand(false);
    }
    panel.hidden = false;
  }
})();
