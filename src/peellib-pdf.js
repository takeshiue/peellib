// SPDX-License-Identifier: MIT
(() => {
  "use strict";

  const mounted = new WeakSet();
  const zoomSteps = [0, 1, 1.25, 1.5, 2, 2.5, 3];
  const labels = {
    fitPage: "ページ全体",
    fitWidth: "幅に合わせる",
    zoomIn: "さらに拡大する",
    zoomOut: "一段戻す",
    previous: "← 前へ",
    pageStatus: "",
    next: "次へ →",
  };
  const zoomKeys = { "1": "fitPage", "2": "fitWidth", "3": "zoomIn", "4": "zoomOut" };

  function httpUrl(value, base, option) {
    if (typeof value !== "string" || !value.trim()) throw new TypeError(`${option} を指定してください。`);
    let url;
    try { url = new URL(value, base); }
    catch { throw new TypeError(`${option} のURLが正しくありません。`); }
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      throw new TypeError(`${option} にはHTTPまたはHTTPSのURLを指定してください。`);
    }
    return url;
  }

  function mount(target, options = {}) {
    const roots = typeof target === "string" ? document.querySelectorAll(target) : [target];
    const root = roots[0];
    if (roots.length !== 1 || !(root instanceof HTMLElement)) throw new TypeError("表示先を1つ指定してください。");
    if (mounted.has(root)) throw new Error("この表示先にはPDFビューアーがすでにあります。");
    if (!window.Peellib?.bindControls) throw new Error("対応する peellib.js を先に読み込んでください。");

    const doc = root.ownerDocument;
    const base = httpUrl(options.pdfjsBaseUrl, doc.baseURI, "pdfjsBaseUrl");
    if (!base.pathname.endsWith("/")) base.pathname += "/";
    if (base.search || base.hash) throw new TypeError("pdfjsBaseUrl にフォルダーのURLを指定してください。");
    const asset = path => new URL(path, base).href;
    const lifetime = new AbortController();
    const events = { signal: lifetime.signal };
    const soundToggle = options.navigation?.querySelector("[data-peellib-sound]");

    const view = doc.createElement("section");
    view.className = "peellib-pdf";
    view.setAttribute("aria-label", "PDFビューアー");
    view.tabIndex = 0;
    view.innerHTML = `
      <div class="peellib-controls peellib-pdf-zoom-controls" role="group" aria-label="拡大操作" hidden></div>
      <div class="peellib-pdf-frame">
        <div class="peellib-pdf-stage" aria-label="PDFのページ" hidden></div>
        <div class="peellib-pdf-viewport" role="region" aria-label="拡大したPDFページ" tabindex="0" hidden>
          <div class="peellib-pdf-zoom-page"></div>
        </div>
        <p class="peellib-pdf-message" role="status" hidden></p>
      </div>
      <nav class="peellib-controls peellib-pdf-navigation" aria-label="ページ移動" hidden></nav>
      <a class="peellib-pdf-fallback" hidden>PDFを開く</a>`;
    const stage = view.querySelector(".peellib-pdf-stage");
    const zoomBar = view.querySelector(".peellib-pdf-zoom-controls");
    const navigation = view.querySelector(".peellib-pdf-navigation");
    const zoomViewport = view.querySelector(".peellib-pdf-viewport");
    const zoomPage = view.querySelector(".peellib-pdf-zoom-page");
    const message = view.querySelector(".peellib-pdf-message");
    const fallback = view.querySelector(".peellib-pdf-fallback");
    const zoomLevel = doc.createElement("output");
    zoomLevel.className = "peellib-pdf-zoom-level";
    zoomLevel.setAttribute("aria-live", "polite");

    let library;
    let active;
    let zoomStep = 0;
    let zoomJob;
    let pan;
    let ready = Promise.resolve(false);
    let backing = "none";

    const actions = {
      fitPage: () => setZoom(0),
      fitWidth: () => setZoom(1),
      zoomIn: () => setZoom(zoomStep ? zoomStep + 1 : 2),
      zoomOut: () => setZoom(zoomStep - 1),
      previous: () => moveBy(-1),
      next: () => moveBy(1),
    };
    const controls = window.Peellib.bindControls(root,
      options.controls === undefined ? Object.keys(labels) : options.controls, labels, actions);
    for (const element of controls.generated) {
      const parent = Object.values(zoomKeys).includes(element.dataset.peellibControl) ? zoomBar : navigation;
      parent.append(element);
      parent.hidden = false;
    }
    if (!zoomBar.hidden) zoomBar.append(zoomLevel);
    root.append(view);
    mounted.add(root);

    function updateControls() {
      const total = active?.pages ? active.pages.length : 0;
      const index = active?.reader?.index ?? 0;
      const { fitPage, fitWidth, zoomIn, zoomOut } = controls.elements;
      window.Peellib.syncControls(controls.elements, index, total,
        Boolean(active?.reader && index > 0), Boolean(active?.reader && index < total - 1));
      if (fitPage) {
        fitPage.disabled = !total;
        fitPage.setAttribute("aria-pressed", String(zoomStep === 0));
      }
      if (fitWidth) {
        fitWidth.disabled = !total;
        fitWidth.setAttribute("aria-pressed", String(zoomStep === 1));
      }
      if (zoomIn) zoomIn.disabled = !total || zoomStep === zoomSteps.length - 1;
      if (zoomOut) zoomOut.disabled = !total || zoomStep === 0;
      const text = total ? zoomStep ? `幅の ${zoomSteps[zoomStep] * 100}%` : "ページ全体" : "";
      if (zoomLevel.value !== text) zoomLevel.value = text;
    }

    function placeholder(parent, text) {
      const status = doc.createElement("span");
      status.textContent = text;
      parent.replaceChildren(status);
    }

    function renderCanvas(pdfPage, scale) {
      const viewport = pdfPage.getViewport({ scale });
      const canvas = doc.createElement("canvas");
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      return { canvas, task: pdfPage.render({ canvas, viewport }) };
    }

    async function renderPage(session, index) {
      const page = session.pages[index];
      if (!page || session.renders.has(index)) return;
      const job = {};
      session.renders.set(index, job);
      const isCurrent = () => active === session && session.renders.get(index) === job;
      try {
        const pdfPage = await session.pdf.getPage(index + 1);
        if (!isCurrent()) return;
        const size = pdfPage.getViewport({ scale: 1 });
        const { canvas, task } = renderCanvas(pdfPage, Math.min(2.6, 1500 / Math.max(size.width, size.height)));
        job.task = task;
        await task.promise;
        if (!isCurrent()) return;
        const image = doc.createElement("img");
        image.alt = "";
        image.draggable = false;
        image.style.width = `${Math.min(100, 100 * size.width / size.height / session.ratio)}%`;
        image.src = canvas.toDataURL();
        await image.decode();
        if (isCurrent()) page.replaceChildren(image);
      } catch {
        if (isCurrent()) placeholder(page, "このページを描画できませんでした。");
      }
    }

    function renderNear(session, index) {
      for (const [page, job] of session.renders) {
        if (Math.abs(page - index) <= 1) continue;
        session.renders.delete(page);
        job.task?.cancel();
        placeholder(session.pages[page], "ページを描画しています。");
      }
      for (const page of [index, index + 1, index - 1]) void renderPage(session, page);
    }

    async function renderZoom(session, index) {
      const width = zoomViewport.clientWidth;
      if (!width) return;
      const samePage = zoomJob?.session === session && zoomJob.index === index;
      zoomJob?.task?.cancel();
      const job = { session, index, width };
      zoomJob = job;
      if (!samePage) {
        const preview = session.pages[index].querySelector("img")?.cloneNode();
        if (preview) {
          preview.removeAttribute("style");
          zoomPage.replaceChildren(preview);
        } else placeholder(zoomPage, "拡大表示を描画しています。");
      }
      try {
        const pdfPage = await session.pdf.getPage(index + 1);
        if (zoomJob !== job) return;
        const size = pdfPage.getViewport({ scale: 1 });
        const scale = width / size.width * zoomSteps[zoomStep];
        const oldWidth = zoomPage.offsetWidth;
        const oldHeight = zoomPage.offsetHeight;
        const centerX = oldWidth ? (zoomViewport.scrollLeft + width / 2) / oldWidth : .5;
        const centerY = oldHeight ? (zoomViewport.scrollTop + zoomViewport.clientHeight / 2) / oldHeight : 0;
        zoomPage.style.width = `${Math.round(size.width * scale)}px`;
        zoomPage.style.height = `${Math.round(size.height * scale)}px`;
        zoomViewport.scrollLeft = samePage ? centerX * zoomPage.offsetWidth - width / 2 : 0;
        zoomViewport.scrollTop = samePage ? centerY * zoomPage.offsetHeight - zoomViewport.clientHeight / 2 : 0;
        // Limit the backing canvas independently of the displayed zoom.
        const resolution = Math.min(scale * devicePixelRatio, Math.sqrt(8_000_000 / (size.width * size.height)),
          4096 / Math.max(size.width, size.height));
        const { canvas, task } = renderCanvas(pdfPage, resolution);
        job.task = task;
        await task.promise;
        if (zoomJob === job) {
          canvas.setAttribute("aria-label", `拡大したPDFの${index + 1}ページ目`);
          canvas.role = "img";
          zoomPage.replaceChildren(canvas);
        }
      } catch {
        if (zoomJob === job) placeholder(zoomPage, "拡大表示を描画できませんでした。");
      }
    }

    function clearZoom() {
      zoomStep = 0;
      zoomJob?.task?.cancel();
      zoomJob = undefined;
      zoomViewport.hidden = true;
      zoomPage.replaceChildren();
      zoomPage.removeAttribute("style");
    }

    function setZoom(step) {
      if (!active?.pages || step < 0 || step >= zoomSteps.length || step === zoomStep) return;
      const index = active.reader?.index ?? 0;
      stage.hidden = step > 0;
      if (step) {
        zoomStep = step;
        zoomViewport.hidden = false;
        if (stage.classList.contains("peellib-turning")) active.reader.goTo(index, { immediate: true });
        void renderZoom(active, index);
      } else clearZoom();
      updateControls();
    }

    function moveBy(direction) {
      if (!active?.reader || stage.classList.contains("peellib-turning")) return;
      active.reader.goTo(active.reader.index + direction,
        { immediate: zoomStep > 0 || options.buttonTurn === "immediate" });
    }

    function setBacking(mode) {
      if (!["none", "front", "next", "fiber"].includes(mode)) return;
      backing = mode;
      stage.dataset.paperBacking = mode;
      active?.reader?.setImprintSource(mode === "fiber" ? "none" : mode);
    }

    function dispose(session, preserveSound = false) {
      const checked = soundToggle?.checked;
      session?.reader?.destroy();
      if (soundToggle && preserveSound) soundToggle.checked = checked;
      session?.renders.forEach(job => job.task?.cancel());
      if (session?.task) {
        session.task.destroy().catch(() => {});
        session.task = undefined;
      }
    }

    function pdfLibrary() {
      library ??= import(asset("build/pdf.min.mjs")).then(pdfjs => {
        pdfjs.GlobalWorkerOptions.workerSrc = asset("build/pdf.worker.min.mjs");
        return pdfjs;
      }).catch(error => {
        library = undefined;
        throw new Error(`PDF.jsを読み込めません。pdfjsBaseUrlを確認してください。 ${base.href}`, { cause: error });
      });
      return library;
    }

    async function open(source) {
      if (lifetime.signal.aborted) return false;
      const old = active;
      const session = { renders: new Map() };
      active = session;
      clearZoom();
      dispose(old, true);
      stage.hidden = true;
      stage.replaceChildren();
      message.hidden = false;
      message.textContent = "PDFを読み込んでいます。";
      fallback.hidden = true;
      fallback.removeAttribute("href");
      updateControls();

      try {
        const file = source instanceof File;
        const url = file ? undefined : httpUrl(source, doc.baseURI, "source").href;
        if (url) fallback.href = url;
        const [pdfjs, data] = await Promise.all([pdfLibrary(), file ? source.arrayBuffer() : undefined]);
        if (active !== session) return false;
        session.task = pdfjs.getDocument({
          ...(file ? { data } : { url }),
          cMapUrl: asset("cmaps/"),
          standardFontDataUrl: asset("standard_fonts/"),
          wasmUrl: asset("wasm/"),
          iccUrl: asset("iccs/"),
          disableWorkerRendering: true,
        });
        session.pdf = await session.task.promise;
        if (active !== session) return false;
        const first = await session.pdf.getPage(1);
        if (active !== session) return false;
        const size = first.getViewport({ scale: 1 });
        session.ratio = size.width / size.height;
        stage.style.setProperty("--peellib-pdf-ratio", session.ratio);
        stage.setAttribute("aria-label", file ? source.name : "PDFのページ");
        const pages = doc.createDocumentFragment();
        session.pages = Array.from({ length: session.pdf.numPages }, (_, index) => {
          const page = doc.createElement("article");
          page.className = "peellib-pdf-page";
          page.dataset.peellibPage = "";
          page.setAttribute("aria-label", `${index + 1}ページ`);
          placeholder(page, "ページを描画しています。");
          pages.append(page);
          return page;
        });
        stage.append(pages);
        stage.hidden = false;
        if (session.pages.length > 1) {
          session.reader = window.Peellib.mount(stage, {
            sound: soundToggle?.checked ?? (options.sound === true),
            navigation: options.navigation,
            material: "thinPaper",
            backing: { mode: backing === "fiber" ? "none" : backing, opacity: .24 },
            drape: 10,
            orime: { corner: "bottom-right", size: 54, label: "めくる" },
            kaeshi: { corner: "bottom-left", size: 54, label: "戻る" },
            onPageChange: ({ to }) => {
              updateControls();
              renderNear(session, to);
              if (zoomStep) void renderZoom(session, to);
            },
          });
          if (!session.reader) {
            for (const page of session.pages.slice(1)) page.hidden = true;
            message.textContent = "めくり操作を使えないため、1ページ目を表示しています。";
            fallback.hidden = !url;
          }
        }
        if (session.reader || session.pages.length === 1) message.hidden = true;
        updateControls();
        renderNear(session, 0);
        return true;
      } catch (error) {
        if (active !== session) return false;
        dispose(session);
        session.pages = undefined;
        session.reader = undefined;
        stage.hidden = true;
        if (error.name === "PasswordException") message.textContent = "パスワードで保護されたPDFは開けません。";
        else if (/version.*Worker|Worker.*version/i.test(error.message)) {
          message.textContent = "PDF.js本体とワーカーのバージョンを揃えてください。";
        } else if (/worker/i.test(error.message) && /fetch|import|load/i.test(error.message)) {
          message.textContent = "PDF.jsのワーカーを読み込めません。配置先とサイトの読み込み制限を確認してください。";
        } else if (error instanceof TypeError || error.cause) message.textContent = error.message;
        else message.textContent = "PDFを開けませんでした。PDFのURLやファイルを確認してください。";
        fallback.hidden = !fallback.hasAttribute("href");
        updateControls();
        root.dispatchEvent(new CustomEvent("peellib:error", {
          detail: { phase: "pdf-load", message: message.textContent },
        }));
        return false;
      }
    }

    function load(source) {
      ready = open(source);
      return ready;
    }

    if (options.numberedShortcuts) {
      function onKey(event) {
        const name = zoomKeys[event.key];
        if (!Object.hasOwn(zoomKeys, event.key) || !active?.pages || event.defaultPrevented || event.repeat ||
            event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
            event.target.closest("input, select, textarea, [contenteditable]")) return;
        event.preventDefault();
        actions[name]();
      }
      for (const [key, name] of Object.entries(zoomKeys)) {
        const button = controls.elements[name];
        if (button) button.setAttribute("aria-keyshortcuts", key);
      }
      view.addEventListener("keydown", onKey, events);
      for (const element of Object.values(controls.elements)) {
        if (!view.contains(element)) element.addEventListener("keydown", onKey, events);
      }
    }

    const resize = () => {
      if (zoomStep && active?.pages && zoomViewport.clientWidth !== zoomJob?.width) {
        void renderZoom(active, active.reader?.index ?? 0);
      }
    };
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(resize) : undefined;
    if (observer) observer.observe(zoomViewport);
    else window.addEventListener("resize", resize, events);
    zoomViewport.addEventListener("pointerdown", event => {
      const rect = zoomViewport.getBoundingClientRect();
      if (event.pointerType !== "mouse" || event.button !== 0 || event.clientX >= rect.left + zoomViewport.clientWidth ||
          event.clientY >= rect.top + zoomViewport.clientHeight) return;
      zoomViewport.setPointerCapture(event.pointerId);
      pan = { id: event.pointerId, x: event.clientX + zoomViewport.scrollLeft, y: event.clientY + zoomViewport.scrollTop };
    }, events);
    zoomViewport.addEventListener("pointermove", event => {
      if (pan?.id !== event.pointerId) return;
      zoomViewport.scrollLeft = pan.x - event.clientX;
      zoomViewport.scrollTop = pan.y - event.clientY;
    }, events);
    zoomViewport.addEventListener("lostpointercapture", () => { pan = undefined; }, events);

    updateControls();
    if (options.source !== undefined) load(options.source);
    return {
      ...actions,
      load,
      setBacking,
      get ready() { return ready; },
      get index() { return active?.reader?.index ?? 0; },
      get pageCount() { return active?.pages?.length ?? 0; },
      get zoom() { return zoomSteps[zoomStep]; },
      destroy() {
        if (lifetime.signal.aborted) return;
        lifetime.abort();
        observer?.disconnect();
        clearZoom();
        const old = active;
        active = undefined;
        dispose(old);
        controls.destroy();
        view.remove();
        mounted.delete(root);
      },
    };
  }

  window.PeellibPdf = { mount };
})();
