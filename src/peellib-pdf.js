// SPDX-License-Identifier: MIT
(() => {
  "use strict";

  const mounted = new WeakSet();
  const maxBytes = 50 * 1024 * 1024;
  const maxPages = 500;
  const pinnedBase = "https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/";
  class ReaderError extends Error {}

  function checkSize(bytes, text) {
    if (bytes > maxBytes) throw new ReaderError(text("50 MiB以下のPDFを指定してください。", "Choose a PDF of 50 MiB or less."));
  }

  async function readPdf(url, signal, text) {
    const response = await fetch(url, { signal });
    if (!response.ok || !response.body) throw new ReaderError(text("PDFを取得できませんでした。", "The PDF could not be downloaded."));
    checkSize(Number(response.headers.get("content-length")), text);
    let size = 0;
    // A response can omit Content-Length or expand during decompression.
    const limited = response.body.pipeThrough(new TransformStream({
      transform(chunk, controller) {
        size += chunk.byteLength;
        if (size > maxBytes) controller.terminate();
        else controller.enqueue(chunk);
      },
    }));
    const data = await new Response(limited).arrayBuffer();
    checkSize(size, text);
    return data;
  }

  async function verifiedBytes(path, signal) {
    if (!Object.hasOwn(integrityByPath, path) || !("integrity" in Request.prototype)) throw new Error();
    const response = await fetch(pinnedBase + path, {
      integrity: integrityByPath[path], signal, credentials: "omit", redirect: "error", referrerPolicy: "no-referrer",
    });
    if (!response.ok) throw new Error();
    return new Uint8Array(await response.arrayBuffer());
  }

  const zoomSteps = [0, 1, 1.25, 1.5, 2, 2.5, 3];
  const zoomKeys = { "1": "fitPage", "2": "fitWidth", "3": "zoomIn", "4": "zoomOut" };

  function httpUrl(value, base, option, text) {
    if (typeof value !== "string" || !value.trim()) throw new TypeError(text(`${option} を指定してください。`, `Specify ${option}.`));
    let url;
    try { url = new URL(value, base); }
    catch { throw new TypeError(text(`${option} のURLが正しくありません。`, `Invalid URL for ${option}.`)); }
    if (url.username || url.password || (url.protocol !== "https:" && url.protocol !== "http:")) {
      throw new TypeError(text(`${option} にはHTTPまたはHTTPSのURLを指定してください。`, `Use an HTTP or HTTPS URL for ${option}.`));
    }
    return url;
  }

  function mount(target, options = {}) {
    const roots = typeof target === "string" ? document.querySelectorAll(target) : [target];
    const root = roots[0];
    const english = /^en\b/i.test(root?.closest?.("[lang]")?.lang ?? document.documentElement.lang);
    const text = (ja, en) => english ? en : ja;
    if (roots.length !== 1 || !(root instanceof HTMLElement)) throw new TypeError(text("表示先を1つ指定してください。", "Specify one PDF container."));
    if (mounted.has(root)) throw new Error(text("この表示先にはPDFビューアーがすでにあります。", "This container already has a PDF viewer."));
    if (!window.Peellib?.bindControls) throw new Error(text("対応する peellib.js を先に読み込んでください。", "Load a compatible peellib.js first."));

    const doc = root.ownerDocument;
    const base = httpUrl(options.pdfjsBaseUrl, doc.baseURI, "pdfjsBaseUrl", text);
    if (!base.pathname.endsWith("/")) base.pathname += "/";
    if (base.search || base.hash) throw new TypeError(text("pdfjsBaseUrl にフォルダーのURLを指定してください。", "Set pdfjsBaseUrl to a directory URL."));
    const pinned = base.href === pinnedBase;
    if (!pinned && base.origin !== doc.location.origin) {
      throw new TypeError(text("pdfjsBaseUrl は同一オリジンのフォルダーを指定してください。", "Use a same-origin directory for pdfjsBaseUrl."));
    }
    const asset = path => new URL(path, base).href;
    const lifetime = new AbortController();
    const events = { signal: lifetime.signal };
    const soundToggle = options.navigation?.querySelector("[data-peellib-sound]");
    const initialSound = soundToggle?.checked;
    const labels = {
      fitPage: text("ページ全体", "Fit page"),
      fitWidth: text("幅に合わせる", "Fit width"),
      zoomIn: text("さらに拡大する", "Zoom in"),
      zoomOut: text("一段戻す", "Zoom out"),
      previous: text("← 前へ", "← Previous"),
      pageStatus: "",
      next: text("次へ →", "Next →"),
    };

    function part(tag, name, hidden = false, label) {
      const element = doc.createElement(tag);
      element.className = name;
      element.hidden = hidden;
      if (label) element.setAttribute("aria-label", label);
      return element;
    }
    const view = part("section", "peellib-pdf", false, text("PDFビューアー", "PDF viewer"));
    view.tabIndex = 0;
    const zoomBar = part("div", "peellib-controls peellib-pdf-zoom-controls", true, text("拡大操作", "Zoom controls"));
    zoomBar.setAttribute("role", "group");
    const frame = part("div", "peellib-pdf-frame");
    const stage = part("div", "peellib-pdf-stage", true, text("PDFのページ", "PDF pages"));
    const zoomViewport = part("div", "peellib-pdf-viewport", true, text("拡大したPDFページ", "Zoomed PDF page"));
    zoomViewport.setAttribute("role", "region");
    zoomViewport.tabIndex = 0;
    const zoomPage = part("div", "peellib-pdf-zoom-page");
    zoomViewport.append(zoomPage);
    const message = part("p", "peellib-pdf-message", true);
    message.setAttribute("role", "status");
    frame.append(stage, zoomViewport, message);
    const navigation = part("nav", "peellib-controls peellib-pdf-navigation", true, text("ページ移動", "Page navigation"));
    const fallback = part("a", "peellib-pdf-fallback", true);
    fallback.textContent = text("PDFを開く", "Open PDF");
    view.append(zoomBar, frame, navigation, fallback);
    const zoomLevel = doc.createElement("output");
    zoomLevel.className = "peellib-pdf-zoom-level";
    zoomLevel.setAttribute("aria-live", "polite");

    let library;
    let workerUrl;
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
    // The outer viewer owns the checkbox across successive document readers.
    if (soundToggle) soundToggle.checked = options.sound === true;

    function updateControls() {
      const total = active?.pages ? active.pages.length : 0;
      const index = active?.index ?? 0;
      const { fitPage, fitWidth, zoomIn, zoomOut } = controls.elements;
      window.Peellib.syncControls(controls.elements, index, total, index > 0, index < total - 1);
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
      const percent = zoomSteps[zoomStep] * 100;
      const level = total ? zoomStep ? text(`幅の ${percent}%`, `${percent}% of width`) : labels.fitPage : "";
      if (zoomLevel.value !== level) zoomLevel.value = level;
    }

    function placeholder(parent, text) {
      const status = doc.createElement("span");
      status.textContent = text;
      parent.replaceChildren(status);
    }

    function pageViewport(pdfPage, scale = 1) {
      const viewport = pdfPage.getViewport({ scale });
      const { width, height } = viewport;
      if (![width, height, width / height].every(value => Number.isFinite(value) && value > 0)) {
        throw new ReaderError(text("PDFのページ寸法が正しくありません。", "The PDF page dimensions are invalid."));
      }
      return viewport;
    }

    function renderCanvas(pdfPage, scale) {
      const viewport = pageViewport(pdfPage, scale);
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
        const size = pageViewport(pdfPage);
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
        if (isCurrent()) placeholder(page, text("このページを描画できませんでした。", "This page could not be rendered."));
      }
    }

    function showPage(session, index) {
      session.index = index;
      if (!session.reader) {
        session.pages.forEach((page, i) => { page.hidden = page.inert = i !== index; });
      }
      updateControls();
      for (const [page, job] of session.renders) {
        if (Math.abs(page - index) <= 1) continue;
        session.renders.delete(page);
        job.task?.cancel();
        placeholder(session.pages[page], text("ページを描画しています。", "Rendering page…"));
      }
      for (const page of [index, index + 1, index - 1]) void renderPage(session, page);
      if (zoomStep) void renderZoom(session, index);
    }

    function usePlainPages(session) {
      const checked = soundToggle?.checked;
      session.reader?.destroy();
      session.reader = undefined;
      if (soundToggle) soundToggle.checked = checked;
      message.textContent = text("めくり効果を停止しました。ページを直接切り替えます。", "The page turn effect has stopped. Use the page controls to navigate.");
      message.hidden = false;
      fallback.hidden = !fallback.hasAttribute("href");
      showPage(session, session.index);
    }

    stage.addEventListener("peellib:error", event => {
      if (event.detail?.phase === "render" && active?.reader) usePlainPages(active);
    }, events);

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
        } else placeholder(zoomPage, text("拡大表示を描画しています。", "Rendering the zoomed page…"));
      }
      try {
        const pdfPage = await session.pdf.getPage(index + 1);
        if (zoomJob !== job) return;
        const size = pageViewport(pdfPage);
        const scale = width / size.width * zoomSteps[zoomStep];
        if (!Number.isFinite(scale) || !Number.isFinite(size.height * scale)) throw new RangeError("Invalid zoom scale");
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
          canvas.setAttribute("aria-label", text(`拡大したPDFの${index + 1}ページ目`, `Zoomed PDF page ${index + 1}`));
          canvas.role = "img";
          zoomPage.replaceChildren(canvas);
        }
      } catch {
        if (zoomJob !== job) return;
        // A failure can occur before the new page resets the old zoom geometry.
        zoomPage.removeAttribute("style");
        placeholder(zoomPage, text("拡大表示を描画できませんでした。", "The zoomed page could not be rendered."));
        zoomViewport.scrollTo(0, 0);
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
      const index = active.index;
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
      if (!active?.pages || stage.classList.contains("peellib-turning")) return;
      const target = active.index + direction;
      if (target < 0 || target >= active.pages.length) return;
      if (!active.reader) return showPage(active, target);
      active.reader.goTo(target,
        { immediate: zoomStep > 0 || options.buttonTurn === "immediate" });
    }

    function setBacking(mode) {
      if (!["none", "front", "next", "fiber"].includes(mode)) return;
      backing = mode;
      stage.dataset.paperBacking = mode;
      active?.reader?.setImprintSource(mode === "fiber" ? "none" : mode);
    }

    function dispose(session, preserveSound = false) {
      session?.download.abort();
      const checked = soundToggle?.checked;
      session?.reader?.destroy();
      if (soundToggle && preserveSound) soundToggle.checked = checked;
      session?.renders.forEach(job => job.task?.cancel());
      if (session?.task) {
        session.task.destroy().catch(() => {});
        session.task = undefined;
      }
    }

    async function loadLibrary() {
      if (!pinned) {
        const pdfjs = await import(asset("build/pdf.min.mjs"));
        pdfjs.GlobalWorkerOptions.workerSrc = asset("build/pdf.worker.min.mjs");
        return pdfjs;
      }
      // Run only the bytes checked by fetch, without a second CDN request.
      const [main, worker] = await Promise.all([
        verifiedBytes("build/pdf.min.mjs", lifetime.signal),
        verifiedBytes("build/pdf.worker.min.mjs", lifetime.signal),
      ]);
      const scriptUrl = bytes => URL.createObjectURL(new Blob([bytes], { type: "text/javascript" }));
      const moduleUrl = scriptUrl(main);
      try {
        const pdfjs = await import(moduleUrl);
        lifetime.signal.throwIfAborted();
        workerUrl = scriptUrl(worker);
        pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
        return pdfjs;
      } finally {
        URL.revokeObjectURL(moduleUrl);
      }
    }

    function pdfLibrary() {
      library ??= loadLibrary().catch(() => {
        library = undefined;
        throw new ReaderError(text("PDF.jsを読み込めません。配置とバージョンを確認してください。", "PDF.js could not be loaded. Check its location and version."));
      });
      return library;
    }

    async function open(source) {
      if (lifetime.signal.aborted) return false;
      const old = active;
      const session = { index: 0, renders: new Map(), download: new AbortController() };
      active = session;
      clearZoom();
      dispose(old, true);
      stage.hidden = true;
      stage.removeAttribute("aria-label");
      stage.replaceChildren();
      message.hidden = false;
      message.textContent = text("PDFを読み込んでいます。", "Loading PDF…");
      fallback.hidden = true;
      fallback.removeAttribute("href");
      updateControls();

      try {
        const file = source instanceof File;
        const url = file ? undefined : httpUrl(source, doc.baseURI, "source", text).href;
        if (file) checkSize(source.size, text);
        else fallback.href = url;
        const [pdfjs, data] = await Promise.all([pdfLibrary(), file ? source.arrayBuffer() : readPdf(url, session.download.signal, text)]);
        if (active !== session) return false;
        const resources = pinned ? {
          useWorkerFetch: false,
          useWasm: false,
          BinaryDataFactory: class {
            async fetch({ kind, filename }) {
              const directory = kind === "cMapUrl" ? "cmaps" : kind === "standardFontDataUrl" ? "standard_fonts" : "";
              try {
                return await verifiedBytes(`${directory}/${filename}`, session.download.signal);
              } catch (error) {
                // PDF.js can silently substitute fonts after a failed request.
                failLoad(session, new ReaderError(text("PDFの補助データを確認できないため、表示を停止しました。", "The viewer stopped because PDF resources could not be verified.")));
                throw error;
              }
            }
          },
        } : {
          cMapUrl: asset("cmaps/"),
          standardFontDataUrl: asset("standard_fonts/"),
          wasmUrl: asset("wasm/"),
          iccUrl: asset("iccs/"),
        };
        session.task = pdfjs.getDocument({ data, ...resources, disableWorkerRendering: true });
        session.pdf = await session.task.promise;
        if (active !== session) return false;
        if (session.pdf.numPages > maxPages) throw new ReaderError(text("500ページ以下のPDFを指定してください。", "Choose a PDF with up to 500 pages."));
        const first = await session.pdf.getPage(1);
        if (active !== session) return false;
        const size = pageViewport(first);
        session.ratio = size.width / size.height;
        stage.style.setProperty("--peellib-pdf-ratio", session.ratio);
        stage.setAttribute("aria-label", file ? source.name : text("PDFのページ", "PDF pages"));
        const pages = doc.createDocumentFragment();
        session.pages = Array.from({ length: session.pdf.numPages }, (_, index) => {
          const page = doc.createElement("article");
          page.className = "peellib-pdf-page";
          page.dataset.peellibPage = "";
          page.setAttribute("aria-label", text(`${index + 1}ページ`, `Page ${index + 1}`));
          placeholder(page, text("ページを描画しています。", "Rendering page…"));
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
            orime: { corner: "bottom-right", size: 54, label: text("めくる", "Peel") },
            kaeshi: { corner: "bottom-left", size: 54, label: text("戻る", "Back") },
            onPageChange: ({ to }) => showPage(session, to),
          });
        }
        message.hidden = true;
        if (!session.reader && session.pages.length > 1) usePlainPages(session);
        else showPage(session, 0);
        return true;
      } catch (error) {
        failLoad(session, error);
        return false;
      }
    }

    function failLoad(session, error) {
      if (active !== session) return;
      active = undefined;
      clearZoom();
      dispose(session, true);
      stage.hidden = true;
      stage.replaceChildren();
      stage.removeAttribute("aria-label");
      message.hidden = false;
      if (error instanceof ReaderError) message.textContent = error.message;
      else if (error?.name === "PasswordException") message.textContent = text("パスワードで保護されたPDFは開けません。", "Password-protected PDFs are not supported.");
      else if (/version.*Worker|Worker.*version/i.test(error?.message)) {
        message.textContent = text("PDF.js本体とワーカーのバージョンを揃えてください。", "Use matching versions of PDF.js and its worker.");
      } else if (/worker/i.test(error?.message) && /fetch|import|load/i.test(error.message)) {
        message.textContent = text("PDF.jsのワーカーを読み込めません。配置先とサイトの読み込み制限を確認してください。", "The PDF.js worker could not be loaded. Check its location and site policy.");
      } else message.textContent = text("PDFを開けませんでした。PDFのURLやファイルを確認してください。", "The PDF could not be opened. Check the URL or file.");
      fallback.hidden = !fallback.hasAttribute("href");
      updateControls();
      root.dispatchEvent(new CustomEvent("peellib:error", {
        detail: { phase: "pdf-load", message: message.textContent },
      }));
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
        void renderZoom(active, active.index);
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
      get index() { return active?.index ?? 0; },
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
        if (soundToggle) soundToggle.checked = initialSound;
        if (workerUrl) URL.revokeObjectURL(workerUrl);
        controls.destroy();
        view.remove();
        mounted.delete(root);
      },
    };
  }

  // Generated from the pdfjs-dist 6.5.438 archive pinned in pages.yml.
  const integrityByPath = {
    "build/pdf.min.mjs": "sha384-6MTG6VynDVMfHzijur0VKc9BdrA6HaXHZd+pK6iGWh2acDj3CibR0CRwHizMoy1N",
    "build/pdf.worker.min.mjs": "sha384-/+r9qqXFj/8aZJ0d2yiuf6sqAR9T1UyN6NdZoI8cMvzccicdUNx62wDS8JsPedce",
    "cmaps/78-EUC-H.bcmap": "sha384-8B6vD8ASBkrE04TBihkzPoSYkGcFVNMpC4RoZ1qavGI0IFXU+XcWakJ0N1XWQLWv",
    "cmaps/78-EUC-V.bcmap": "sha384-rxU7UYCGw7/R7lqb2p5xiKR0UmQlhNlRqOc+VnxGZEsXXF7Zt5+xB4DqbhGck5Id",
    "cmaps/78-H.bcmap": "sha384-M3bQU0krRT5gIjmwyxHEM2lyI0O/t+GTRSqcZMcS/lZxhPParHHYgEpczfIMSBYH",
    "cmaps/78-RKSJ-H.bcmap": "sha384-2SA/uE0gZO4HcuN9jtydZpCYgJtLw2Hq2OnyPUQo3zGoHfpa/1Jz5eXfLMYocDiu",
    "cmaps/78-RKSJ-V.bcmap": "sha384-1LcCp8oJK0iFL/+Ha5gzvpWsdsykFK+w96mWKpLWgz08uYnQGCOsIDpQVi13+OnS",
    "cmaps/78-V.bcmap": "sha384-P0VyOgY4Ffsoj1tye80VIZqAj996SVigJGD3/9m74FTfAolFuhK1hgxK6H+lKkKN",
    "cmaps/78ms-RKSJ-H.bcmap": "sha384-3DjRISiyRrEDW060N3N3srouRgpwmCbDniXKs0L7eW3J2m8w1dJkq8D15TzQET0Q",
    "cmaps/78ms-RKSJ-V.bcmap": "sha384-aKIdS+//HisDO3GTtOZrwM2GRcQK7nkneNyQNaQx9jK6NuDO3gAb2jA9Nq76OErb",
    "cmaps/83pv-RKSJ-H.bcmap": "sha384-D3GKP+GEUxEqeWXwkUgywR0D1QgCpVN/h9pQnK1vJJNXEooQbQWeBkjYUUrsorlL",
    "cmaps/90ms-RKSJ-H.bcmap": "sha384-PjtOTO3WUQy74FR7SHefX6xmAgmdJACrZBs/iTJlX2B9fyv3gFTKR6APCQel+i1d",
    "cmaps/90ms-RKSJ-V.bcmap": "sha384-llMp9Lfjog3JkuQXMdQUCW1IO7CQlbnjpDqOdfC6sXhMnDCbnXG23/GvC/nGiPAE",
    "cmaps/90msp-RKSJ-H.bcmap": "sha384-c4YhMwPTWr6U51a02eIutBXrNNycwwMpSnYzsxj1pEUGRRZMvzSdpWveM8Fz5Ywe",
    "cmaps/90msp-RKSJ-V.bcmap": "sha384-8AvrB/sX3MYVRDB16x85V2BNGJMJgmD0IVLLjLrHhzVsMTHbdzlV1txBt1hgN/L8",
    "cmaps/90pv-RKSJ-H.bcmap": "sha384-SU/suP3vsDFBG5+pemn6lRxj5f0Wsx1AGP0vCaehwK7e98M0A1OC6lPAnrmK7kBG",
    "cmaps/90pv-RKSJ-V.bcmap": "sha384-6TvU5o54TstkIwQyayTdXLMMdtU098FZSgoNJMCd1C2nEq4pLsLoHlQ2trQEOqM+",
    "cmaps/Add-H.bcmap": "sha384-6bwkfNX12glSIpifymnQSFXGC+gz/RDOUsy5Zt+qocJgym1kCJhwB59RUgfPYDtT",
    "cmaps/Add-RKSJ-H.bcmap": "sha384-K2jXqB/PB/ZxBPcXB2goz1TILBl2ql6oHqlEhutpI1XaJjxrokrFkNEtLMXfFBTm",
    "cmaps/Add-RKSJ-V.bcmap": "sha384-y+tRS0ctCt0Y0NGRX1z0iQY2VUbM7vy7XKu5it413mRIAA56o2qaV5OuOTJZVK5c",
    "cmaps/Add-V.bcmap": "sha384-6Q4zibzS4sa383EG7EZN1JpN9rRxajcOQtlNRzEsgn3NiDwAk9HAL2uuBLtrfmmH",
    "cmaps/Adobe-CNS1-0.bcmap": "sha384-xxfpE8AkFruin6qpih7cweqA104gW/9e6d6vVZpNHP93LEzMAMhHsCHSAUCAqAu/",
    "cmaps/Adobe-CNS1-1.bcmap": "sha384-s2ll5MC07mTNR1t8LBmDG3bYVpuynWW5NQLDq5rOcBcmW0Kj3RTFwr62Z5H1m/pD",
    "cmaps/Adobe-CNS1-2.bcmap": "sha384-+4h8sHCryN+ReTr8Os+L+uTOxyYkZbpFRRbXfAhkxZI25OmPthEXXyq8K2Zanqnr",
    "cmaps/Adobe-CNS1-3.bcmap": "sha384-yQEx1OFne5UJYhA8IdMAr+qy2b1ynxhseG6K9rc6Jazf2OJHt2uW4SgCe5RjCgAO",
    "cmaps/Adobe-CNS1-4.bcmap": "sha384-mwEwYfoB6Noa88hx24xARbeJGsv08147T5KfGpkyTP6L9gptiDk7D9JRlT68dupE",
    "cmaps/Adobe-CNS1-5.bcmap": "sha384-HZ6gUxxxoldVB6i+7+8hW7FQcpci8hpabavZrh/uTHWgWoosxSWUt8MggCkv1igt",
    "cmaps/Adobe-CNS1-6.bcmap": "sha384-JPMDiJidCKKf8tTXTMsEa5YerxgAGHz2hqT5IPaoXmIngj9/j02hb8TogGPr0a6f",
    "cmaps/Adobe-CNS1-UCS2.bcmap": "sha384-3m+/r3MIe9HvJU8VEW2g1m32EXJeZ1CgJYhh3GUeKtL9OuHaBzFFgF/iLaq3pKNB",
    "cmaps/Adobe-GB1-0.bcmap": "sha384-8i/f5q2ZZEQCocpvrq8QqgXPqskgqDG8zX1pS2oXfA2Z5eKyrv+Lw+LXmFONke5x",
    "cmaps/Adobe-GB1-1.bcmap": "sha384-1LeOuFkpT/WOIPSpgXZigGnP1S6naJIeMqEO63WPZcdHo5Ntm4w2S5KSfJ7g1sGP",
    "cmaps/Adobe-GB1-2.bcmap": "sha384-GuF2/g0GS0Nm0cAPpx9RqiFasJo3YbFRctZpSgr4/C815na9kQZF6u7M0LPSUkW6",
    "cmaps/Adobe-GB1-3.bcmap": "sha384-tTENQIe2VYWVHc0dAOAoK1ASwzsBcihCrDEVRY4a2Sp55sAVGRaIFMtAvcLKogtr",
    "cmaps/Adobe-GB1-4.bcmap": "sha384-+AnxKWZHVuKBi2v494bOc5TZOtn/vEOvNuZp3/JWIZJ7Ja8zbqA7Fb4odcKF+QZM",
    "cmaps/Adobe-GB1-5.bcmap": "sha384-MO/WiKCBYlEGiPE2Wclq1+WKcG4jymU89z0qlavPuMyGSWWH7F0g8lT9DAKq75wH",
    "cmaps/Adobe-GB1-UCS2.bcmap": "sha384-uvmIdRV3d02CQx2dFRd+8xfoe/YM8os1M2mRgKFHfvPjS17xRIem3b2gBSmwjeXt",
    "cmaps/Adobe-Japan1-0.bcmap": "sha384-U21Nm0B+8E7cIHpq0rDskzxBpYluGhytD9bcS4lQT3zJS+s7oNB08q0p4Ja01Xen",
    "cmaps/Adobe-Japan1-1.bcmap": "sha384-DwsnJ7Sz2wfX30+wCxF1FRGy4ywsoWpZTioycURibIzyKXgX3CrYhhhzmdbw2xwm",
    "cmaps/Adobe-Japan1-2.bcmap": "sha384-rt0ND1rS/5CPYSlXM68eHiBOo4HV+HdEBt9ULqsGzsX2Y8dxGNDKdY27gIRgRtXk",
    "cmaps/Adobe-Japan1-3.bcmap": "sha384-N+YRuyNNWC64V1tj+k4UTZlG5cJK89Z6u9Y1CO0pcrWBcwiAN6dl4zXdM2L76WOz",
    "cmaps/Adobe-Japan1-4.bcmap": "sha384-H2NXj3SYMwVUIQet7XbBNhBofcINQowKlS9g1BGbeH5+9ocR/hJBG3vWQrKg0fez",
    "cmaps/Adobe-Japan1-5.bcmap": "sha384-WHXMjP5U/85P1YHPEwZqcHTAavoNcNUOpuDJUqJGdW5gDEMx3aTgJ/oScmGNHSFB",
    "cmaps/Adobe-Japan1-6.bcmap": "sha384-4SR9rLXxgKjUWEX6PoWmgpX8UhsrVuW67v4lWdSpigFkkodQkzDvEtVulOnRHDSm",
    "cmaps/Adobe-Japan1-UCS2.bcmap": "sha384-wS+irksdKerRFJHmjNjXHSkLRlZoW5NfB4vkB8Dit5Q6jVhxN0aE2oiRCWXcPTN2",
    "cmaps/Adobe-Korea1-0.bcmap": "sha384-cC0VD+8w6OFd203zWU5XGQ8jYBH4oNtX6DZgQMJvHhu2d4R9vZ8F+4aZF1kKMCyE",
    "cmaps/Adobe-Korea1-1.bcmap": "sha384-YDlQ/iYyeXvDpxVdX84FsA6SPiKMSyQfJAUi3aEswMcD1Ax00AdX5UuhDpB8wBUn",
    "cmaps/Adobe-Korea1-2.bcmap": "sha384-fWGI6XAIEKD2Gut0vAsXxDozZcxK/TMFbFachdn2Wh4RiOkV+4S/sjOP89TyR4N0",
    "cmaps/Adobe-Korea1-UCS2.bcmap": "sha384-r8n3zEEO/QlILeNq+WIbMKJsrbbHCxy41rmTsjwJjkv8bsZt0upG1vM0SV4x1MRd",
    "cmaps/B5-H.bcmap": "sha384-ujW3iHwnkfjuFquZzCECJvhmtp/kHS3HH7kNv9b6pMdymi5AFSOc6gefwxwsGEg4",
    "cmaps/B5-V.bcmap": "sha384-NYmfvVSWLZZUwT9M7B3vycqNylfxwHIqf7qb18t5RGHbk6G11/jk0vABh80ibxl/",
    "cmaps/B5pc-H.bcmap": "sha384-Z8Szc3QTJ+GUE1OBKBIAIuf77HtjdLMyteWwJZrDhAj69o3lHdc0Ogw98QcNciSh",
    "cmaps/B5pc-V.bcmap": "sha384-Rz7VegfbOGns51uzh+mVm1db2JmD/o3wQjzG2pQvK1koKH5dJLskKgasPiPC4X0J",
    "cmaps/CNS-EUC-H.bcmap": "sha384-w4KgKL1wmevzXSMLByamX+Mp0pGjJiYDoSuXhoN0HSN+P0cP7uy3TmFOCYf7GHeI",
    "cmaps/CNS-EUC-V.bcmap": "sha384-CPhfsEGmmYa+1oPRdYRW1QCgM0W7eN0PqPnLAZQPL8mijxP/LW9O+QYmUucYDOAq",
    "cmaps/CNS1-H.bcmap": "sha384-nstHNZyico6s+zEL01IHNwvvwXfPWWsSYs2vZqX3vaXzsX2YGt8xjlenaO5Qg400",
    "cmaps/CNS1-V.bcmap": "sha384-7UeazIQpayNsyDicD3GBXZ92pgQ+ohnLfkFGf1rzUuSfMBiYFvtUQ6IwczC1Q1Cx",
    "cmaps/CNS2-H.bcmap": "sha384-8+E63gog+bkwikrlUdoDFB/jdrzBNeF6CH3jspdyVaGtaibZoiP5VmQxMdjfh3LT",
    "cmaps/CNS2-V.bcmap": "sha384-TVVDa5hUCr9pJu5IvTDA55wvu0CT8Qru0t8HwBG84EdhPkxrrhaTP2ILxTfk8mV4",
    "cmaps/ETHK-B5-H.bcmap": "sha384-oq5RCa2j83hntvOTPwKIO/C2ILrFwjHfOkfJJUr1yWooX7EeVCj8dUlPrSAWRD5u",
    "cmaps/ETHK-B5-V.bcmap": "sha384-Ul/jOXe2mKXkM9vgAlVbT7hx8fqRIZgQ13pfe1ryZ0k1bUvzPKdc+SRz+bpfPJkG",
    "cmaps/ETen-B5-H.bcmap": "sha384-0I8o/FGl5r8lqNbFuAW5TKI8zK6tX9qDIM0uhEObi2+nWwv11LraWIMgnkuEol/P",
    "cmaps/ETen-B5-V.bcmap": "sha384-nAmmuv3wJ83SmTgWEkhlKbvsqqocCMI/OoEhMLXlxJNrvaQtPVnvkcnFQb59g8iQ",
    "cmaps/ETenms-B5-H.bcmap": "sha384-8TQoCwX6lHpAFM/4j+qlAA8bYIKCGkuViKR/pLzRGjePhAQ45h69w9YMQHHr4YPh",
    "cmaps/ETenms-B5-V.bcmap": "sha384-oEQfAmKz9LGSWIQu6hgld55MAYbRy5EUIJQBoBtvAyJWpq4bim6e1MQOE4QQqEep",
    "cmaps/EUC-H.bcmap": "sha384-jmkcqE+wwKRL9DGgdEyGQl1sErFES5xCD2dymo4mZntOaR7X5RQvcb7ddAh7MGY8",
    "cmaps/EUC-V.bcmap": "sha384-3fyoDJkZ5quOua5yjH9pX/gMnPs3Mk01eG4ktpueBjupM6Sv6srpVBMQyNuUO0/A",
    "cmaps/Ext-H.bcmap": "sha384-2+G5uSgr+kAoBbo4FadCWTIIkv9NJaO9QyZwEObRL8Yi2XBbNCBvYJpaToPiluFD",
    "cmaps/Ext-RKSJ-H.bcmap": "sha384-Q2gjI+pkrcSseH7mstiTjxBCm7ZnyJR5QJhsxkbTgT23/pHtJv0jRjfSEMBMfWQC",
    "cmaps/Ext-RKSJ-V.bcmap": "sha384-Xns5m3HMzddZLf7eqQqtvVGklGdlrfR+nkNW4aFaTyuVvriX6KI+YAd5EgNPrhYf",
    "cmaps/Ext-V.bcmap": "sha384-VHYIfjknsbVTAkJbefUzTnpElVngd0hArdlM5oX3BQ7Pkwrx7gsLaPeMtuunI7jK",
    "cmaps/GB-EUC-H.bcmap": "sha384-qMXvbOJsMUDPr+k/WqIJI7yyrzxGTj3jo39low9ExMLCQi/7NecVhXceWPB3Vf5C",
    "cmaps/GB-EUC-V.bcmap": "sha384-06AHNjPFmBM5fxzMwWi6cv1LrxvpU3H85mLsrOXX5zc7DuATQjkS0HElaEY1WTja",
    "cmaps/GB-H.bcmap": "sha384-nTllRLObXZy8+kTZvqRN2P8QdjIoKnClkkIMfjqFz8zMjmqpm5defc7y78/e2jpm",
    "cmaps/GB-V.bcmap": "sha384-bk/R6DBENNCPPfgNOQ6acm6KZoK/tgXgBE3bdd+gX48BBCn9e/npo4U5vlCuowdL",
    "cmaps/GBK-EUC-H.bcmap": "sha384-7gX3Is10m+IqbecaqAahl6idOKCBAioUSnJhveaQ5VyTSE9io7JEsriRrij5nwpb",
    "cmaps/GBK-EUC-V.bcmap": "sha384-91G450RiLpBAb21UeUj1j5Q1NDo1lhkWBLdePk5dNGsU4hhDYJBHM85mC7yyER59",
    "cmaps/GBK2K-H.bcmap": "sha384-8oPLeXgv0PJB08gFj+9bKQxkEz+EwqMhXxa2J6n/pgUL601wiF3CGS+CHavijlqY",
    "cmaps/GBK2K-V.bcmap": "sha384-4XCBYFvzj1KnOtF1homoQYZtVVhHrqN+2cELorhWf6h75tWeJQJDLf3H1eXPvOMJ",
    "cmaps/GBKp-EUC-H.bcmap": "sha384-WWuHmpRzpd9j3tkwLDZAsBY724p2rvG0CH0ux8p5CN5vrgQ0yqSKqD4DiAVLudzP",
    "cmaps/GBKp-EUC-V.bcmap": "sha384-XW8bvo0v5HdwpcJjOYDcXsBzuSsuiuyRu3vsnvp2jLugASrn4ol1Q5csvXafd76L",
    "cmaps/GBT-EUC-H.bcmap": "sha384-hkfJMYWX4IaLDCDybqf0CN7j6X7ogJyFASF4K6J5YB1J5do/WJFYas9TERa4GjBg",
    "cmaps/GBT-EUC-V.bcmap": "sha384-P8qwNaV7WF/eQuwXif3nmBXhPNvVgOD5hFDlIrcrVbtXjOaDa/4/Mpg839fB+xLP",
    "cmaps/GBT-H.bcmap": "sha384-rlfHNqYZrMzWfGZE2azYKfGFoE8LQN22/bqngUT8NbPIoN1EmIfwtQj0/Bm8pa+r",
    "cmaps/GBT-V.bcmap": "sha384-RD0prNkqT9CPWoMCc+0NgaWk3x0lfRLz+xyME2bPLUXHUfViPH7OxRJ0+MHb+ZNr",
    "cmaps/GBTpc-EUC-H.bcmap": "sha384-zHEw6Q0LuVRTMx1EIl3d+FQDFsPzzk1XSzx7EeQyPhtPRnN0slZhNhfgGXpGkjh0",
    "cmaps/GBTpc-EUC-V.bcmap": "sha384-DighYhKZ28A3I8nLvEW2fHqxjwYcaBwZcHeMbDyqUyHARqtSK9a7jat5GaDsx5VN",
    "cmaps/GBpc-EUC-H.bcmap": "sha384-BBgUxa1B3GRglfXp/kz3XeCCqVdqeE9yfK3hOfmZV9xFTZt8a983F7fjs7rgo8Ob",
    "cmaps/GBpc-EUC-V.bcmap": "sha384-OOtZq/IEByCkeURoC8YO+YXhQorzI1nOuk6AZ3+jdmIa5XWv9LWqDRiQZS0Wtpx/",
    "cmaps/H.bcmap": "sha384-2z29ZXhVauHcWmvCGiOHG5wfYFxmRWe+Fs92dd60ryggqIz4RNYHDeRsGfp5EoIn",
    "cmaps/HKdla-B5-H.bcmap": "sha384-4DFCjab3aXH28vF6MSv4vFzKU1KTQLeowjxL7aTZkossWGeme0FrXMho9tRWgnhk",
    "cmaps/HKdla-B5-V.bcmap": "sha384-6E/oi9Rni+QjFMc9vUAhnbbMlusGpqgWZLeu5kLGg7kPISVowi55PUn3p06XJBNm",
    "cmaps/HKdlb-B5-H.bcmap": "sha384-U7xF7olms9SkYUD1MV8lXwFEImf3tbz/ZpFgSi9566tBYscj9Yv0ITuuEv82OeXs",
    "cmaps/HKdlb-B5-V.bcmap": "sha384-3FPYjQfzMa0+JXgjs0B0yAqrr5cCGbnhdDBc13dZeVamAegS3cQT27hnxTHp7wat",
    "cmaps/HKgccs-B5-H.bcmap": "sha384-AGRVXiMC0TaT2Pfk07dZjDnsyZ46rpXowy/NZiJDEW772UfqqdCTPfQoBXstr8We",
    "cmaps/HKgccs-B5-V.bcmap": "sha384-sKj7GwA11AR2fzOwAYKCE0bxbCeUvV/wBKr9ppSotxytYZ1qgov0K64SVjt6yqh3",
    "cmaps/HKm314-B5-H.bcmap": "sha384-hbAztH0BjRDlmmWxheoZfdepoHYiUZTmnKEbpNu0uXxaiWen9ob5Sndi36sqXUsm",
    "cmaps/HKm314-B5-V.bcmap": "sha384-uwnypWbj//ibGb09x2goaL1nE9gRDu0aOUsz2IjbXW3GY6TrTt2w1IUghk0XR6P3",
    "cmaps/HKm471-B5-H.bcmap": "sha384-UOt9v5SJLwgv+TM70jvDGJ/0EiBItDqzt0YPZ37QSkuA63ETHtGQAg15HilDUSaZ",
    "cmaps/HKm471-B5-V.bcmap": "sha384-3nAoSE/x1JiyRQD/fXeC6pnSDNGh09dZRRSQElXztVpy4dAULDKukKEEcmJeOlrQ",
    "cmaps/HKscs-B5-H.bcmap": "sha384-irZXcokm44IWPYY01gyJeEk9zOloUkPcbzp81HWaRhhkLpzbJmWhNRRm9rdrW8C5",
    "cmaps/HKscs-B5-V.bcmap": "sha384-rp6ChLFBjhNiyNCMzhEg1TxT9YX6qMlujSLsotYqzEdN2SETEVWjQn2i49hBMlKI",
    "cmaps/Hankaku.bcmap": "sha384-jW+Udt+F3TtPrVtKNRGHBCCq0sPrZZZscYCK6joOdXBEBHUJ8zTjB/bptucpxOtj",
    "cmaps/Hiragana.bcmap": "sha384-7UpkYbTYizupOpADUNf2ykUIlZXqxkA7mJESWHUus6koTpHhcFYSdLlfuQvwvsUV",
    "cmaps/KSC-EUC-H.bcmap": "sha384-2jFjHKcm3t+2zrXfdeAYFGbnwbsctRGfAGCefT7gXcnQsIi4/wYdlS7fHM0pjuCT",
    "cmaps/KSC-EUC-V.bcmap": "sha384-+CPny7Le/dZ8Vju2eYcXn5TT9vJE7w+M9GS646DomgvjUn1O2cD6XNiI3L98q+CU",
    "cmaps/KSC-H.bcmap": "sha384-MS/G+jdp9hV0UkdoW8oMcinfwxx0cY+avCwAtGEfIaSj13s8HcK5UxSABFKlepUV",
    "cmaps/KSC-Johab-H.bcmap": "sha384-9d8R2AutwS4ohq5NExzFCyM2a7JQmg6w32v7ZQEda4cBW95KF5BDIN8qz+Ure6Vt",
    "cmaps/KSC-Johab-V.bcmap": "sha384-o4WHEntb0cvfqfWWo9jZEEMQMyDmL1JS68vp/LwP+3M94x1aMjhmkhQIUK6LzKNd",
    "cmaps/KSC-V.bcmap": "sha384-l3j5borauK8zQe7w8PYyRiKqm2ZQzIpjBYQpmVFeeaxwWtYEADjRcEWEY9biGyLc",
    "cmaps/KSCms-UHC-H.bcmap": "sha384-+ZA53I3YyE1k6ljm7qFT/Mtq5Ljhq1PceE+ccbMu0KHEx6QyTCqqTXo3GO0KNTSl",
    "cmaps/KSCms-UHC-HW-H.bcmap": "sha384-d5/tsF1WhNnIqVhMIO9a85yZpfnMVjVT41vxoMlF4CSIlN/AqaAO8Ch4kG3kQDNm",
    "cmaps/KSCms-UHC-HW-V.bcmap": "sha384-OJHx4XuAYtAKfPLMVteFf4oYzUC0zOehLk4iPduYy7mGe3tFiPmm1P59r2GplbvH",
    "cmaps/KSCms-UHC-V.bcmap": "sha384-bKrkCgyan5WlqxOWMPB6/86KgeQD3kJc36yrhiTYWjsoIBhQWdipVkXgX+4eXiAs",
    "cmaps/KSCpc-EUC-H.bcmap": "sha384-CjCeGhCAxw6LAYN2cyb9zM53bqpkCs9TeB9toCMk1aIAbP1sMJKUTkAExgqfiWld",
    "cmaps/KSCpc-EUC-V.bcmap": "sha384-tX9NFhUx3PYmzwQiZE6Na9tGiMlrScVrwRHTGu3LkSL3N26LIMl4r0Qv6OlvWIHY",
    "cmaps/Katakana.bcmap": "sha384-xbEyxLYADvzR3F2fNwOpAvklb8jw/v91LxtDMpXgBq2hkkmzarBL3oKlZsdbK0/6",
    "cmaps/NWP-H.bcmap": "sha384-VxCi+Za5w1XiUU5EbU5/i6BD7MW7flKI3JbtbkJ2JBnGY4m3tSglM/hRWR+SG/kz",
    "cmaps/NWP-V.bcmap": "sha384-awkSvoFHeSxy+EqdvxfeJtr96NaSsXWViq5KPER2IohSlbUdHorCaiTX6sRH4LBl",
    "cmaps/RKSJ-H.bcmap": "sha384-KBniGp3RbHcQtuAbEmRTQbKuTgUqsQnu4HqRcetn1N+zrio1Jq4fk6jRjTLhTZOx",
    "cmaps/RKSJ-V.bcmap": "sha384-0cSBlFNIL82P0K7IeH4Z8tBpcKTl8AlQFXx8fwos7Y7OuvKKPiJIcEne14gHlUKX",
    "cmaps/Roman.bcmap": "sha384-LYyb7QZC3UkMBge1KoYwte2THSTzpke8GGj8mLiSOYWR60G3gc/+ZUJW6pKeY5Y9",
    "cmaps/UniCNS-UCS2-H.bcmap": "sha384-eQ4ss4a0f0SgKIywq851x7lj0G9Y5YCfxjEneGn+CGaRTAjh0vbVx44A9lYDsCEM",
    "cmaps/UniCNS-UCS2-V.bcmap": "sha384-w+MdlCEfGbfYG2NpuIizPuj08796yhd2DSVhVEyL7MboWirpT1cVtWKHopGTvuvS",
    "cmaps/UniCNS-UTF16-H.bcmap": "sha384-0PVjQr1OHNr1NYdbueRyw5v2cxGOu3RYzWg7+0fEYspgQokH+SYCdXUxf1OZEGvM",
    "cmaps/UniCNS-UTF16-V.bcmap": "sha384-ykcZUfvLGdWy16QL42vBYC3vcMJxspueIwEO/lrux23jzaxyJa5eTwyApJAeAmD9",
    "cmaps/UniCNS-UTF32-H.bcmap": "sha384-YQSQ2nctkf9YKn6JodJVYjJOFw3+6zXTb6hgPCQLnhPo+FPn7zjCRiUboSepRZ+8",
    "cmaps/UniCNS-UTF32-V.bcmap": "sha384-cwQa5n2/rCE7gmyF8MWdD4QE9pTcxy2Ge/aPYlIGpZ7k2dVgu+dv8elJUzktsQoK",
    "cmaps/UniCNS-UTF8-H.bcmap": "sha384-zXXYr/GS8PdKwXAq+6eHYqxUrZMLzZQTNCeMK6SXTT7/3rnrUOpPVO3oTELb6g01",
    "cmaps/UniCNS-UTF8-V.bcmap": "sha384-z00x5n0gCWK5SXFL3/GXzzS/UUC+/UsH/cn8fVDSxX9Pss0+ftvBv1yA7RdfQI/S",
    "cmaps/UniGB-UCS2-H.bcmap": "sha384-Jncx+oPLDTsMgJLuMUwsVMxvH7ey73pgCwh6KVWs04J+xeY/XSuHPIhuIUVRy4RE",
    "cmaps/UniGB-UCS2-V.bcmap": "sha384-vC72sa/HdCDUJ4qRUzCKlYqgtgimDfGnL1GMiESftPz96eEv4J+8O0+EQaLwLIER",
    "cmaps/UniGB-UTF16-H.bcmap": "sha384-8M1AMiQGtYSzenqVCs6v+HEumANIJEn/IjyT14AA7ih4g5qh1j7VF6eSrUO7AbwH",
    "cmaps/UniGB-UTF16-V.bcmap": "sha384-LJaBOgk4basvJLKv4R6Barp9zy+kuMA/nFkm4Nel7E2KEmDM2TX8uBDNcaKyKcYR",
    "cmaps/UniGB-UTF32-H.bcmap": "sha384-OdZsHL/VFBw658s9OPxdmWj9tuAREzz4B1dmGA8YHnvXYYa50bC+mxklxq+HZBcV",
    "cmaps/UniGB-UTF32-V.bcmap": "sha384-ZGL0/xlz551/PmQ6MjQeOOL/G0b/zYALZrMEK3vpEctyCSGxEYzSzMOmm3GeCUIB",
    "cmaps/UniGB-UTF8-H.bcmap": "sha384-Sgyv57o+S3ToNawz1A+qUIdIbrl0yGwiJmvzhVJGcTIWB70mzD34+4D/qJ29FrQ3",
    "cmaps/UniGB-UTF8-V.bcmap": "sha384-C/lPY4zS8+UGOlVbm4S5hsQlCp/OILBOD5fJ0vaQ5E0MmXMMmpnEI6ONtB1xiruy",
    "cmaps/UniJIS-UCS2-H.bcmap": "sha384-Fw1zGgORjx4yVeQatjWWpQ0Ud0xeLkJ0AkByIvr3UqN29ruvy5rcxjEaImLDmyh/",
    "cmaps/UniJIS-UCS2-HW-H.bcmap": "sha384-yennmJD7F1jLwpOETm61qPPKQrOV464NfWiwUpZdpNt/tjFjc+r/Em1LDu55ZIke",
    "cmaps/UniJIS-UCS2-HW-V.bcmap": "sha384-lGlS1DJWaEk/s0snduM40zvtH9WA4L4yn2/kfgg1IdEKq+heAzAGnV/Jn0itjrP8",
    "cmaps/UniJIS-UCS2-V.bcmap": "sha384-hoB6S+3o2Fs3rpa11DwGbUpFtorKgRmBTQO7phIN5Uc7JWep6NrP+G8GVtLMLIyP",
    "cmaps/UniJIS-UTF16-H.bcmap": "sha384-ztT/ZbS8hKGexc6RxF1R8KGPg9WoIGpSLwUHKNU+AXlw8skHaIY+cgJl/t42e6HC",
    "cmaps/UniJIS-UTF16-V.bcmap": "sha384-1lfpv46njGzq5uivjb18zvj8cDIYzNi/j8KMVR/HLF3iOP4ZyXegzHvqIKx5kOe8",
    "cmaps/UniJIS-UTF32-H.bcmap": "sha384-PwB+EUuLwKvzM4E4kevzWtPUWYxTjwHwqFX5/+p7XZ2ODhj7bNylb385rw4x4CPM",
    "cmaps/UniJIS-UTF32-V.bcmap": "sha384-BGEN+0n/o4NGn8IXsskTkUWLywfDcwg68vjNNvZXRI5me2mo9Hth/lTmaklo924O",
    "cmaps/UniJIS-UTF8-H.bcmap": "sha384-2hkuXt2bQdvy9HuP0Nt/cjYr1cIGOCGfBLJc0HYFSTzqwKI+6Fv1nXpgcvgxrFjE",
    "cmaps/UniJIS-UTF8-V.bcmap": "sha384-Lp5Njg8EvbFb3N2eA9nI+ltMxtZaHz2QGVK9pfSkg2SS1tJoUNTUNvBIGR1jLWHu",
    "cmaps/UniJIS2004-UTF16-H.bcmap": "sha384-pRbYs7KtV1GOGowissFi9D2Cm9Bm6Kh0orb4DD3dGd75eQHq3QxbclGf13Q39zzd",
    "cmaps/UniJIS2004-UTF16-V.bcmap": "sha384-Evba09q6h3mMykLsSTc9P0HVtRZ8YPJBRsN3xwTfgA+VLaqv5HlmpNo2uw24C70C",
    "cmaps/UniJIS2004-UTF32-H.bcmap": "sha384-gcjv/nXsA0d0l3K6vad5p//3RcIeqFiHq0zdxa/TAaCkqDGFDkkg2Fqlm1pimxJG",
    "cmaps/UniJIS2004-UTF32-V.bcmap": "sha384-8KzWLQDOvw9twJMhNIXrDdma6kTvoM0/QHHnQ/HUHNKWLMs6tOupKfP/bsVcnHH/",
    "cmaps/UniJIS2004-UTF8-H.bcmap": "sha384-wCYNhg06wMCEZHY3iTYn45YPRMH0Dd4A7jS9uwT++ty9CRL6jgQZiotFevjvyjI0",
    "cmaps/UniJIS2004-UTF8-V.bcmap": "sha384-3o5ZaZyG13+dUcOQJJrHNHmurkOYRV1TBJo9m8sSOA8L+zLYM7DfAs24tbJfP8Cy",
    "cmaps/UniJISPro-UCS2-HW-V.bcmap": "sha384-hy0trTVSPth2Vev1Bs6v3hd5dUdst3zUdcEm1DfYX/jdL1+fBcOQZ6eLLGLSK51K",
    "cmaps/UniJISPro-UCS2-V.bcmap": "sha384-ECtDXpQTOu5mMIWvadk9g/3sruRTwd07rCY7vbQCfUY536EEf1XfIxw898L/sFIK",
    "cmaps/UniJISPro-UTF8-V.bcmap": "sha384-2NWWYtJJk/UtkQYIkJTS31UEf3/eeaEjHmluV6g7NDX0Q7rxHjcA+3QXYkLdnEEH",
    "cmaps/UniJISX0213-UTF32-H.bcmap": "sha384-B9sJWIXGIYVdN300fqhqaBdzhpFiQnjkLcA4/3q9qTo0iSk9h5Eivuqqo6sauaXu",
    "cmaps/UniJISX0213-UTF32-V.bcmap": "sha384-HsweVuFQSb942ffesTp7wa9f0feQsz+koYXflM6SrymNBC/DDAedvosDGl1cnQS5",
    "cmaps/UniJISX02132004-UTF32-H.bcmap": "sha384-OZiyhIxSwLLCJ/QdcLFT+en4GLJhnfwU8Kh3iGEaVyjJQOTPA7KOlpvysRw1WsFy",
    "cmaps/UniJISX02132004-UTF32-V.bcmap": "sha384-DEaWkTTBZZvDhFKXjHhm6UVOJX8gS44+5zPIbEkNCDk2vlJd9wN+EcyPciStmuYk",
    "cmaps/UniKS-UCS2-H.bcmap": "sha384-7iBCXD/Ly38v4o21mJjohuYE5nf095K9EVdaUYBrYnqWtc7hPpQNpk6hna5Tzoso",
    "cmaps/UniKS-UCS2-V.bcmap": "sha384-7uH4hP5QJQu3oko5av5Bm5hV7GfknEq90KRqzKUsAVROY7shzfElcpJsDJwcTFNk",
    "cmaps/UniKS-UTF16-H.bcmap": "sha384-8gtCkFNsu0qyaLRihQ5jtsVeKL7bz+ElDaf12YIvj9YpfX1Y1oDlx4P+3lm23oCP",
    "cmaps/UniKS-UTF16-V.bcmap": "sha384-4NAvC0ogl6ummYEYH9buaj+ry8w8mXMWwp9o1E/tXax9f3vhhqCul1qEkJQI7zlu",
    "cmaps/UniKS-UTF32-H.bcmap": "sha384-cqnnt3Fo8SwehjRiGzNNs0KAHBulT/bQOKjj3Dvo2vboD1jbtJ2rZOCo4dk7tbv5",
    "cmaps/UniKS-UTF32-V.bcmap": "sha384-NT6s/0GoahIosLTXp5IEMdPeh++E+h9whZQA9QHVyx/Rl0NIv9hST94qNlP0epVe",
    "cmaps/UniKS-UTF8-H.bcmap": "sha384-EySjPDrRnXAEsJh+87Rh+iFWlysf1qXNWwn4ZczbQ+xsGxXk1/wBN9KNijLBkC+0",
    "cmaps/UniKS-UTF8-V.bcmap": "sha384-e+QYmkfdYvgYuVIsP/vx4EuPCvG+h22HD4eXbQTNQDXSw+i3Ig45SZ1292myvL64",
    "cmaps/V.bcmap": "sha384-FsbgYCUylaeQqHlmvz3et6RkJQKzEo1QNow4hUHzCXrxcJDnys/1s6Xbe35h6dlw",
    "cmaps/WP-Symbol.bcmap": "sha384-xxb3ANBVDdxqKBJCY4OMTGuf/4/G+F3ECxnuALhv32QWgqThFkaQmoCOHwXTxjno",
    "standard_fonts/FoxitDingbats.pfb": "sha384-J6D0tuQ7hS4r7c36w4Knq9lCvK5fVNcMVS42w1akJ6d50IRQpIiDUHAx9p5Qauy7",
    "standard_fonts/FoxitFixed.pfb": "sha384-G+pbNzvaEqW9j5UWUdLjo+D48ORIOVf1HvsdEYtoeNQ0q1yk4FrRlUjY/Q6RmM/p",
    "standard_fonts/FoxitFixedBold.pfb": "sha384-4/tnth9xUAxEYByFlQTurvox7hqAD46o8O4eI5JYnZjjystXeppy3lxk0IdoHI4+",
    "standard_fonts/FoxitFixedBoldItalic.pfb": "sha384-ZcJjm20tGM1nvRa8TZqMhFWp34Aip6omaLitE4yxR+iARdaNTs37QISKnM7v9nl5",
    "standard_fonts/FoxitFixedItalic.pfb": "sha384-deS6b1EpY8X1tcrH0HsEJvbVmGoBPbHVTneyT2S3lBBUOjMt+6Dyvb752+6F5Z78",
    "standard_fonts/FoxitSerif.pfb": "sha384-YTEXSjTC9vufA43meRBWaR6NQf4MfeQa6R4flRDqmCaUdX6BCIt+dCpU6Yt8l289",
    "standard_fonts/FoxitSerifBold.pfb": "sha384-meAHQWDB3WCH/yUJJYdOy7OEEhtqiezV9hLWqbhoyhMe4HlFAki3L6Vt8dsZ5QqQ",
    "standard_fonts/FoxitSerifBoldItalic.pfb": "sha384-kp+DLlatORDKvJCvG9IhLhxrJlJ1bQO7CB1rzb/TvZz7QcmZGe+Q1Hb83wnMtkTD",
    "standard_fonts/FoxitSerifItalic.pfb": "sha384-Lk8/p/Z/E9/+hQygIXI0znAyvgUFLjUgfCm5/L82Gpe2Ds8Oh2TfTcvWjAc47QU0",
    "standard_fonts/FoxitSymbol.pfb": "sha384-1x+uMu5vnYoPajnjcUnXfxbInC1i0XOCSLKWzG2C1EIR8nhRyq+pRm5sWWt9ooWL",
    "standard_fonts/LiberationSans-Bold.ttf": "sha384-w8/QMz3l1Xz5nCx5NPZBqeE0IWqmwbhgmcFxRZonV/prVmW+ukvR9EYm9U9VbWIK",
    "standard_fonts/LiberationSans-BoldItalic.ttf": "sha384-qSHhJ4sqYPkb27gHdv84/OV2MG4MLV5YuG0/U/9UhYaAOFKcKI4+W+SqBJYQLQDc",
    "standard_fonts/LiberationSans-Italic.ttf": "sha384-OrFSN+or3P623tOOCiYSeqJndYCnPspnIgrP8yzTlKodcGSo+CyFOqep1ejZN0Qk",
    "standard_fonts/LiberationSans-Regular.ttf": "sha384-SD1vkNhYglih2fyROhymiRHqSpxDyrVyUJZrd0ysZzYzvgy7TwGlYGz847vWirSD",
  };

  window.PeellibPdf = { mount };
})();
