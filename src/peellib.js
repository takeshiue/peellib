// SPDX-License-Identifier: MIT
(() => {
  "use strict";

  const scriptURL = document.currentScript?.src;
  const cornerArrows = { "top-left": "↘", "top-right": "↙", "bottom-left": "↗", "bottom-right": "↖" };
  const staticTags = new Set("a abbr article aside b blockquote br caption cite code dd div dl dt em figcaption figure footer h1 h2 h3 h4 h5 h6 header hr i img li main mark ol p picture pre q s section small span strong sub sup table tbody td tfoot th thead time tr u ul".split(" "));
  const imprintModes = new Set(["none", "front", "next", "custom"]);
  const usedControls = new WeakSet();
  const owns = (object, property) => Object.prototype.hasOwnProperty.call(object, property);

  function restoreAttribute(element, name, value) {
    if (value === null) element.removeAttribute(name);
    else element.setAttribute(name, value);
  }

  function bindControls(owner, selection, labels, actions) {
    if (!selection || typeof selection !== "object") throw new TypeError("controls must be an array or object.");
    const doc = owner.ownerDocument;
    const elements = Object.create(null);
    const generated = [];
    const entries = Array.isArray(selection) ? selection.map(name => [name]) : Object.entries(selection);
    for (const [name, target] of entries) {
      if (!owns(labels, name) || owns(elements, name)) throw new TypeError(`Invalid or repeated control: ${String(name)}`);
      let element = target;
      if (Array.isArray(selection)) {
        element = doc.createElement(name === "pageStatus" ? "output" : "button");
        element.className = "peellib-control";
        element.dataset.peellibControl = name;
        if (name === "pageStatus") element.setAttribute("aria-live", "polite");
        else {
          element.type = "button";
          element.textContent = labels[name];
        }
        generated.push(element);
      } else if (typeof target === "string") {
        let matches;
        try { matches = doc.querySelectorAll(target); }
        catch { throw new TypeError(`Invalid selector for ${name}: ${target}`); }
        if (matches.length !== 1) throw new TypeError(`Control ${name} must match one element: ${target}`);
        element = matches[0];
      }
      if (!(element instanceof doc.defaultView.HTMLElement) || element.ownerDocument !== doc ||
          (name !== "pageStatus" && element.localName !== "button") ||
          usedControls.has(element) || Object.values(elements).includes(element)) {
        throw new TypeError(`Invalid or already bound element for ${name}.`);
      }
      elements[name] = element;
    }
    const status = elements.pageStatus;
    if (status && (status.contains(owner) || status.querySelector(".peellib-mounted, .peellib-pdf") ||
        Object.values(elements).some(element => element !== status && (status.contains(element) || element.contains(status))))) {
      throw new TypeError("pageStatus must be a dedicated text element.");
    }
    const lifetime = new AbortController();
    const originals = Object.entries(elements).map(([name, element]) => {
      usedControls.add(element);
      if (name !== "pageStatus") {
        element.addEventListener("click", event => {
          event.preventDefault();
          if (!element.disabled) actions[name]();
        }, { signal: lifetime.signal });
      }
      return {
        element,
        attributes: ["disabled", "aria-pressed", "aria-keyshortcuts"].map(attribute => [attribute, element.getAttribute(attribute)]),
        children: name === "pageStatus" ? [...element.childNodes] : undefined,
      };
    });
    return {
      elements,
      generated,
      destroy() {
        if (lifetime.signal.aborted) return;
        lifetime.abort();
        for (const { element, attributes, children } of originals) {
          usedControls.delete(element);
          if (generated.includes(element)) element.remove();
          else {
            for (const [name, value] of attributes) restoreAttribute(element, name, value);
            if (children) element.replaceChildren(...children);
          }
        }
      },
    };
  }

  function syncControls(elements, index, total, canGoBack, canGoForward) {
    if (!elements) return;
    const { previous, next, pageStatus } = elements;
    const focused = (previous ?? next)?.ownerDocument.activeElement;
    if (previous) previous.disabled = !canGoBack;
    if (next) next.disabled = !canGoForward;
    if (focused === previous && previous?.disabled && next && !next.disabled) next.focus({ preventScroll: true });
    if (focused === next && next?.disabled && previous && !previous.disabled) previous.focus({ preventScroll: true });
    const text = total ? `${index + 1} / ${total}` : "";
    if (pageStatus && pageStatus.textContent !== text) pageStatus.textContent = text;
  }

  function notify(stage, phase, callback, value) {
    if (typeof callback !== "function") return;
    try {
      return callback(value);
    } catch {
      stage.dispatchEvent(new CustomEvent("peellib:error", { detail: { phase } }));
    }
  }

  function staticNodes(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (node.nodeType === Node.TEXT_NODE) return node.textContent.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
        if (node.namespaceURI !== "http://www.w3.org/1999/xhtml" || !staticTags.has(node.localName)) return NodeFilter.FILTER_REJECT;
        return node.localName === "img" ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
      },
    });
    const nodes = root.localName === "img" ? [root] : [];
    if (!staticTags.has(root.localName)) return nodes;
    for (let node = walker.nextNode(); node && nodes.length < 360; node = walker.nextNode()) nodes.push(node);
    return nodes;
  }

  function imageImpression(image) {
    if (!image.complete || !image.naturalWidth || !image.naturalHeight) return;
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 960 / Math.max(image.naturalWidth, image.naturalHeight));
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    try {
      const drawing = canvas.getContext("2d");
      if (!drawing) return;
      drawing.drawImage(image, 0, 0, canvas.width, canvas.height);
      return canvas;
    } catch {
      // A pending or unavailable image can be omitted without changing the page.
    }
  }

  function clip(vertices, distance, keep) {
    return vertices.flatMap((point, index) => {
      const last = vertices[index === 0 ? vertices.length - 1 : index - 1];
      const a = distance(last);
      const b = distance(point);
      const result = [];
      if (keep(a) !== keep(b)) {
        const fraction = a / (a - b);
        result.push([last[0] + fraction * (point[0] - last[0]), last[1] + fraction * (point[1] - last[1])]);
      }
      if (keep(b)) result.push(point);
      return result;
    });
  }

  function polygon(points) {
    return points.length >= 3
      ? `polygon(${points.map(([x, y]) => `${x}px ${y}px`).join(", ")})`
      : "polygon(0 0, 0 0, 0 0)";
  }

  function foldGeometry(width, height, nx, ny, midpoint, drape = 0) {
    const distance = ([px, py]) => px * nx + py * ny - midpoint;
    const rect = [[0, 0], [width, 0], [width, height], [0, height]];
    const visible = clip(rect, distance, d => d >= 0);
    const revealed = clip(rect, distance, d => d <= 0);
    const depth = drape > 0 ? Math.max(0, ...revealed.map(point => -distance(point))) : 0;
    const sag = drape * Math.min(1, depth / 65);
    // A sampled edge lets loose material sag without moving the crease.
    const contour = sag ? revealed.flatMap(([x, y], i) => {
      const [nextX, nextY] = revealed[(i + 1) % revealed.length];
      return Array.from({ length: 8 }, (_, step) => [x + (nextX - x) * step / 8, y + (nextY - y) * step / 8]);
    }) : revealed;
    const reverse = contour.map(point => {
      const offset = 2 * distance(point);
      const across = sag ? Math.max(0, Math.min(1, -offset / (2 * depth))) : 0;
      const drop = sag * (Math.sin(Math.PI * across) + .27 * across);
      return [point[0] - offset * nx, point[1] - offset * ny + drop];
    });
    return { visible, revealed, reverse, sag };
  }

  function paintFold({ front, fold, imprint, width, height, nx, ny, midpoint, drape = 0, backColor, backTextColor, backImage }) {
    const { visible, revealed, reverse, sag } = foldGeometry(width, height, nx, ny, midpoint, drape);
    front.style.clipPath = polygon(visible);
    fold.style.clipPath = polygon(reverse);
    const angle = Math.atan2(nx, -ny);
    if (backColor !== undefined || backImage !== undefined) {
      fold.style.backgroundColor = backColor ?? "#f1edde";
      fold.style.backgroundImage = `var(--peellib-back-lighting, linear-gradient(${angle}rad, #ffffff24 18%, transparent 67%, #00000026)), ${backImage ?? "none"}`;
    } else {
      fold.style.backgroundImage = `var(--peellib-fold-lighting, linear-gradient(${angle}rad, #fffef8 18%, var(--peellib-fold-mid, #f1edde) 67%, var(--peellib-fold-dark, #c4bbaa)))`;
    }
    if (backTextColor !== undefined) fold.style.color = backTextColor;
    if (imprint) {
      const diagonal = -2 * nx * ny;
      imprint.style.transform = `matrix(${1 - 2 * nx * nx}, ${diagonal}, ${diagonal}, ${1 - 2 * ny * ny}, ${2 * midpoint * nx}, ${2 * midpoint * ny})`;
    }
    fold.hidden = reverse.length < 3;
    return { revealedClip: polygon(revealed), folded: reverse, tipSag: sag * .27 };
  }

  // The two faces stay in their original DOM positions, including form state and event listeners.
  function paintFlip({ width, height, sx, sy, progress }, rigid, set) {
    const angle = Math.PI * progress;
    const lift = Math.sin(angle);
    if (rigid) {
      // Rotate about the centre. A narrow third plane keeps the card visible edge-on.
      const perspective = width * 2.6;
      const scale = 1 - width * lift / (2 * perspective);
      const view = `perspective(${perspective}px) scale(${scale}) rotateY(${-sx * angle}rad)`;
      set("--peellib-face-transform", view);
      set("--peellib-reverse-transform", `${view} rotateY(180deg)`);
      set("--peellib-edge-transform", `${view} translateX(${sx * 50}%) rotateY(90deg)`);
      set("--peellib-brightness", String(1 - .19 * lift));
      return;
    }
    const tilt = Math.min(.26, .22 * width / height) * lift;
    const nx = -sx * Math.cos(tilt);
    const ny = -sy * Math.sin(tilt);
    const low = Math.min(0, width * nx) + Math.min(0, height * ny);
    const distance = (Math.abs(width * nx) + Math.abs(height * ny)) * progress;
    const midpoint = low + distance;
    const { visible, revealed, reverse } = foldGeometry(width, height, nx, ny, midpoint);
    const dx = sx * width * progress * progress;
    const diagonal = -2 * nx * ny;
    const reflect = `matrix(${1 - 2 * nx * nx},${diagonal},${diagonal},${1 - 2 * ny * ny},${2 * midpoint * nx + dx},${2 * midpoint * ny})`;
    // The reverse is printed facing outwards, so its text reads normally after the turn.
    set("--peellib-face-transform", `translateX(${dx}px)`);
    set("--peellib-reverse-transform", `${reflect} translateX(100%) scaleX(-1)`);
    set("--peellib-face-clip", polygon(visible));
    set("--peellib-reverse-clip", polygon(revealed.map(([x, y]) => [width - x, y])));
    set("--peellib-crease-clip", polygon(reverse.map(([x, y]) => [x + dx, y])));
    set("--peellib-angle", `${Math.atan2(nx, -ny)}rad`);
    set("--peellib-line", `${distance + dx * nx}px`);
    set("--peellib-lift", String(lift));
  }

  function makeImprint(page, opacity) {
    const imprint = document.createElement("div");
    imprint.className = "peellib-imprint";
    imprint.inert = true;
    imprint.setAttribute("aria-hidden", "true");
    Object.assign(imprint.style, {
      position: "absolute", inset: "0 0 auto", width: "100%",
      background: "transparent", opacity, pointerEvents: "none", transformOrigin: "0 0",
    });
    const origin = page.getBoundingClientRect();
    let images = 0;
    for (const node of staticNodes(page)) {
      const isText = node.nodeType === Node.TEXT_NODE;
      const css = getComputedStyle(isText ? node.parentElement : node);
      if (css.visibility !== "visible") continue;
      let box;
      let projected;
      if (isText) {
        const range = document.createRange();
        range.selectNodeContents(node);
        box = range.getBoundingClientRect();
        if (!box.width || !box.height) continue;
        projected = document.createElement("span");
        projected.textContent = node.textContent;
        Object.assign(projected.style, {
          fontFamily: css.fontFamily, fontSize: css.fontSize, fontWeight: css.fontWeight,
          fontStyle: css.fontStyle, lineHeight: css.lineHeight, letterSpacing: css.letterSpacing,
          color: css.color, whiteSpace: "pre-wrap",
        });
      } else {
        if (images >= 24) continue;
        box = node.getBoundingClientRect();
        if (!box.width || !box.height) continue;
        projected = imageImpression(node);
        if (!projected) continue;
        images += 1;
        Object.assign(projected.style, { objectFit: css.objectFit, objectPosition: css.objectPosition });
      }
      Object.assign(projected.style, {
        position: "absolute", left: `${box.left - origin.left}px`, top: `${box.top - origin.top}px`,
        width: `${box.width + (isText ? 1 : 0)}px`, height: `${box.height}px`, overflow: "hidden",
      });
      imprint.append(projected);
    }
    return imprint;
  }

  function makeBackingContent(content) {
    if (typeof content !== "string" && content?.nodeType !== Node.ELEMENT_NODE) return;
    const panel = document.createElement("div");
    panel.className = "peellib-backing-content";
    panel.inert = true;
    panel.setAttribute("aria-hidden", "true");
    if (typeof content === "string") panel.textContent = content;
    else {
      let images = 0;
      for (const node of staticNodes(content)) {
        if (node.nodeType === Node.TEXT_NODE) {
          panel.append(node.textContent);
        } else if (images < 8) {
          const image = imageImpression(node);
          if (image) {
            panel.append(image);
            images += 1;
          }
        }
      }
    }
    return panel;
  }

  function cornerNormal(position) {
    return [position.endsWith("right") ? 1 : -1, position.startsWith("bottom") ? 1 : -1];
  }

  function oppositeCorner(position) {
    const [level, side] = position.split("-");
    return `${level === "top" ? "bottom" : "top"}-${side === "left" ? "right" : "left"}`;
  }

  function matchingCorner(position, controls) {
    const opposite = oppositeCorner(position);
    const sameLevel = position.startsWith("top") ? "top" : "bottom";
    return controls.find(control => control.position === opposite)?.position
      ?? controls.find(control => control.position.startsWith(sameLevel))?.position
      ?? controls[0]?.position ?? opposite;
  }

  function angleBetween(from, to) {
    const delta = to - from;
    return Math.atan2(Math.sin(delta), Math.cos(delta));
  }

  function resolveCornerSize(value, width, height) {
    const shorterSide = Math.min(width, height);
    const match = typeof value === "string" && /^([+-]?(?:\d+(?:\.\d*)?|\.\d+))(px|%)?$/.exec(value.trim());
    const amount = match ? Number(match[1]) : value;
    const pixels = match && match[2] === "%" ? shorterSide * amount / 100 : amount;
    return Number.isFinite(pixels) ? Math.min(Math.max(0, pixels), shorterSide / 2) : 0;
  }

  function attach({ stage, pages: pageSource, corner, previousCorner, forwardControls, returnControls, fold, onChange, onTurn, onFold, onFlip, onLifecycle, requestTurn, isDestroyPending, orime, kaeshi, wrapAround, showThrough = 0, remainingCorner = 0, drape = 0, backColor, backTextColor, backImage, backingContent }) {
    // Keep the committed order even when the caller edits the source array in place.
    let pages = [...pageSource];
    const firstPosition = owns(cornerArrows, orime?.corner) ? orime.corner : "top-right";
    const returnPosition = owns(cornerArrows, kaeshi?.corner) ? kaeshi.corner : oppositeCorner(firstPosition);
    const forward = forwardControls ?? [{ button: corner, position: firstPosition }];
    const backward = returnControls ?? (previousCorner ? [{ button: previousCorner, position: returnPosition }] : []);
    let opacity;
    let cornerSize;
    let imprintSource = "front";
    setShowThrough(showThrough);
    setRemainingCorner(remainingCorner);
    setDrape(drape);
    let index = 0;
    let turn;
    let drag;
    let animation = 0;
    let suppressClick;
    const lifetime = new AbortController();
    const listenerOptions = { signal: lifetime.signal };
    const originals = new Map();
    const initialFoldStyle = fold.getAttribute("style");
    const initialFoldHidden = fold.getAttribute("hidden");
    const initialAriaDisabled = backward.map(({ button }) => button.getAttribute("aria-disabled"));
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    // A lifecycle hook can request teardown before the deferred cleanup runs.
    const closing = () => lifetime.signal.aborted || isDestroyPending?.();
    const nextIndex = () => pages.length < 2 ? -1 : index + 1 < pages.length ? index + 1 : wrapAround !== false ? 0 : -1;
    const previousIndex = () => pages.length < 2 ? -1 : index > 0 ? index - 1 : wrapAround === true ? pages.length - 1 : -1;

    function setWrapAround(value) {
      if (lifetime.signal.aborted) return;
      wrapAround = value;
      for (const { button } of backward) button.setAttribute("aria-disabled", String(previousIndex() < 0));
    }

    function setShowThrough(value) {
      opacity = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
    }

    function setRemainingCorner(size) {
      cornerSize = size;
    }

    function setDrape(value) {
      drape = Number.isFinite(value) ? Math.max(0, value) : 0;
    }

    function setImprintSource(source) {
      if (imprintModes.has(source)) imprintSource = source;
    }

    function select(target, nextPages = pages) {
      const oldPage = pages[index];
      pages = nextPages;
      const restoreFocus = oldPage !== pages[target] && oldPage?.contains(document.activeElement) && pages.includes(oldPage);
      index = target;
      for (const [pageIndex, page] of pages.entries()) {
        if (!originals.has(page)) originals.set(page, {
          hidden: page.getAttribute("hidden"), inert: page.getAttribute("inert"), hadClass: page.hasAttribute("class"),
        });
        page.hidden = pageIndex !== index;
        page.inert = pageIndex !== index;
      }
      for (const { button } of backward) button.setAttribute("aria-disabled", String(previousIndex() < 0));
      notify(stage, "change", onChange, index);
      if (restoreFocus) {
        const control = forward.find(({ button }) => !button.hidden) ?? backward.find(({ button }) => !button.hidden);
        control?.button.focus({ preventScroll: true });
      }
    }

    function transition(target, returning, animated) {
      return { from: index, to: target, direction: returning ? "back" : "forward", animated };
    }

    function finish(commit, reason, selectPage = true) {
      cancelAnimationFrame(animation);
      animation = 0;
      if (!turn) return;
      const { target, front, frontClip, back, imprint, dedicated, stopSound, info } = turn;
      turn = undefined;
      if (!onFlip) front.style.clipPath = frontClip;
      front.classList.remove("peellib-front");
      back.classList.remove("peellib-under");
      fold.hidden = true;
      imprint?.remove();
      dedicated?.remove();
      stage.classList.remove("peellib-turning", "peellib-returning");
      notify(stage, "sound-stop", stopSound);
      notify(stage, "fold", onFold, null);
      if (selectPage && !lifetime.signal.aborted && !turn) select(commit ? target : index);
      if (info) {
        if (commit) onLifecycle?.("complete", info);
        else if (selectPage) onLifecycle?.("cancel", { ...info, reason });
      }
      return info;
    }

    function resetFold() {
      turn.front.style.clipPath = turn.frontClip;
      fold.hidden = true;
      notify(stage, "fold", onFold, null);
    }

    function follow(x, y) {
      const { width } = turn;
      const length = Math.hypot(x, y);
      turn.x = x;
      turn.y = y;
      if (length < 1) {
        resetFold();
        return;
      }
      const nx = x / length;
      const ny = y / length;
      const midpoint = (width + x / 2) * nx + y / 2 * ny;
      renderFold(nx, ny, midpoint);
    }

    function pathAngle(progress) {
      return onFlip ? 0 : turn.angle + turn.rotation * progress;
    }

    function followProgress(progress, direction = pathAngle(progress)) {
      turn.progress = progress;
      if (onFlip) {
        onFlip(turn);
        return;
      }
      turn.direction = direction;
      if (progress === 0 && !turn.preview) {
        resetFold();
        return;
      }
      const { width, height, preview, remnant } = turn;
      const nx = Math.cos(direction);
      const ny = Math.sin(direction);
      // The rectangle's projected edges keep the fold continuous while its direction changes.
      const lo = Math.min(0, width * nx) + Math.min(0, height * ny);
      const hi = Math.max(0, width * nx) + Math.max(0, height * ny);
      const initialDepth = preview / Math.SQRT2;
      renderFold(nx, ny, lo + initialDepth + (hi - lo - initialDepth - remnant / Math.SQRT2) * progress);
    }

    function followPointer(x, y, distance, returning) {
      if (onFlip) {
        const travel = Math.hypot(x / turn.width, y / turn.height);
        followProgress(Math.min(1, travel / .85));
        return;
      }
      if (returning) {
        const progress = Math.max(0, 1 - distance / Math.min(turn.width * .65, 320));
        const angle = pathAngle(progress);
        const steering = angleBetween(angle, Math.atan2(-y, -x)) * Math.min(1, distance / 55);
        followProgress(progress, angle + steering);
        return;
      }
      const initial = pathAngle(0);
      const direction = initial + angleBetween(initial, Math.atan2(y, x)) * Math.min(1, distance / 55);
      const span = Math.abs(turn.width * Math.cos(direction)) + Math.abs(turn.height * Math.sin(direction))
        - (turn.preview + turn.remnant) / Math.SQRT2;
      followProgress(Math.min(1, distance / (2 * span)), direction);
    }

    function renderFold(nx, ny, midpoint) {
      const { width, height, front, imprint, dedicated } = turn;
      const frame = paintFold({ front, fold, imprint, width, height, nx, ny, midpoint, drape, backColor, backTextColor, backImage });
      if (dedicated && frame.folded.length) {
        const center = frame.folded.reduce(([x, y], [nextX, nextY]) => [x + nextX, y + nextY], [0, 0]);
        dedicated.style.left = `${center[0] / frame.folded.length}px`;
        dedicated.style.top = `${center[1] / frame.folded.length}px`;
      }
      notify(stage, "fold", onFold, { ...frame, width, height, nx, ny, midpoint });
    }

    function begin(target, returning, position) {
      const { width, height, top } = stage.getBoundingClientRect();
      if (!width || !height) return "no-area";
      const restore = returning && !onFlip;
      const front = pages[restore ? target : index];
      const back = pages[restore ? index : target];
      const frontClip = front.style.clipPath;
      stage.classList.add("peellib-turning");
      stage.classList.toggle("peellib-returning", returning);
      front.classList.add("peellib-front");
      back.classList.add("peellib-under");
      front.hidden = false;
      back.hidden = false;
      if (onFlip) {
        const [sx, sy] = cornerNormal(position);
        turn = { target, front, frontClip, back, width, height, returning, sx, sy };
        fold.hidden = false;
        followProgress(0);
        return "started";
      }
      const span = Math.min(height, Math.max(300, window.innerHeight - Math.max(top, 0)));
      // The diagonal crosses the left and bottom edges one remnant-length from their corner.
      const legacyRemnant = resolveCornerSize(cornerSize, width, span);
      const diagonalTravel = width + span - legacyRemnant;
      const peeledX = legacyRemnant ? -diagonalTravel : -width * 2.2;
      const peeledY = legacyRemnant ? diagonalTravel : span * 2.2;
      turn = { target, front, frontClip, back, width, height: span, returning, peeledX, peeledY, x: 0, y: 0 };
      const current = turn;
      if (imprintSource === "custom") {
        turn.dedicated = makeBackingContent(backingContent);
        if (turn.dedicated) fold.append(turn.dedicated);
      } else if (opacity > 0 && imprintSource !== "none") {
        turn.imprint = makeImprint(imprintSource === "next" ? back : front, opacity);
        fold.append(turn.imprint);
      }
      if (orime && kaeshi) {
        const [sx, sy] = cornerNormal(returning ? matchingCorner(position, forward) : position);
        const [tx, ty] = cornerNormal(returning ? position : backward.length ? matchingCorner(position, backward) : returnPosition);
        const angle = Math.atan2(-sy, -sx);
        const preview = resolveCornerSize(orime.size, width, height);
        const remnant = resolveCornerSize(cornerSize, width, height);
        Object.assign(turn, { height, angle, rotation: angleBetween(angle, Math.atan2(ty, tx)), preview, remnant, progress: 0, direction: angle });
        if (returning) followProgress(1);
      } else if (returning) follow(peeledX, peeledY);
      return turn === current ? "started" : "stopped";
    }

    function recover(commit) {
      drag = undefined;
      finish(commit && !onLifecycle, "render-error");
      stage.dispatchEvent(new CustomEvent("peellib:error", { detail: { phase: "render" } }));
    }

    function startTurn(target, returning, position) {
      try {
        const state = begin(target, returning, position);
        if (state !== "started") return state;
        turn.info = transition(target, returning, true);
        onLifecycle?.("start", turn.info);
        return closing() || !turn ? "stopped" : "started";
      } catch {
        recover(false);
        return "stopped";
      }
    }

    function animate(commit, duration, reason) {
      const current = turn;
      const { x, y, returning, peeledX, peeledY, progress: from, direction } = turn;
      turn.commit = commit;
      turn.cancelReason = reason;
      const endsPeeled = onFlip ? commit : commit !== returning;
      const endX = endsPeeled ? peeledX : 0;
      const endY = endsPeeled ? peeledY : 0;
      const steering = onFlip || from === undefined ? 0 : angleBetween(pathAngle(from), direction);
      const start = performance.now();
      if (commit) {
        const stop = notify(stage, "sound", onTurn, { from: index, to: turn.target, returning, durationMs: duration, completesAt: start + duration });
        if (turn !== current) {
          notify(stage, "sound-stop", stop);
          return;
        }
        turn.stopSound = stop;
      }
      function step(now) {
        if (turn !== current) return;
        try {
          const t = Math.min((now - start) / duration, 1);
          const progress = (1 - Math.cos(Math.PI * t)) / 2;
          if (from === undefined) follow(x + (endX - x) * progress, y + (endY - y) * progress);
          else {
            const position = from + (Number(endsPeeled) - from) * progress;
            followProgress(position, pathAngle(position) + steering * (1 - progress));
          }
          if (turn !== current) return;
          if (t < 1) animation = requestAnimationFrame(step);
          else finish(commit, reason);
        } catch {
          if (turn === current) recover(commit);
        }
      }
      if (turn) animation = requestAnimationFrame(step);
    }

    function goTo(target, { immediate = false, returning = target < index } = {}, controlPosition) {
      if (lifetime.signal.aborted || !Number.isInteger(target) || target < 0 || target >= pages.length) return;
      drag = undefined;
      finish(false, "superseded");
      if (closing() || target === index) return;
      const options = returning ? kaeshi : orime;
      const specified = Number(options?.durationMs ?? 1200);
      const duration = Number.isFinite(specified) ? specified : 1200;
      const position = controlPosition ?? (returning ? backward[0]?.position ?? returnPosition : forward[0].position);
      if (immediate || reduceMotion?.matches || duration <= 0) {
        const info = transition(target, immediate ? target < index : returning, false);
        if (!immediate) onLifecycle?.("start", info);
        if (closing()) {
          if (!immediate) onLifecycle?.("cancel", { ...info, reason: "destroy" });
          return;
        }
        select(target);
        onLifecycle?.(immediate ? "change" : "complete", info);
        return;
      }
      const state = startTurn(target, returning, position);
      if (state === "started") animate(true, duration);
      else if (state === "no-area" && !closing() && !turn) {
        const info = transition(target, returning, false);
        select(target);
        onLifecycle?.("change", info);
      }
    }

    function release(event, control, target, returning, position) {
      if (closing() || drag?.id !== event.pointerId) return;
      const { distance, x, y } = drag;
      drag = undefined;
      if (!turn) {
        // An immediate Flip on pointerup would send the following native click to the new face.
        if (onFlip) return;
        const tap = Math.hypot(event.clientX - x, event.clientY - y) < 7;
        if (event.type === "pointerup" && event.pointerType === "touch" && tap) {
          suppressClick = control;
          (requestTurn ?? goTo)(target(), { returning }, position);
        }
        return;
      }
      const commit = event.type === "pointerup" && (onFlip ? turn.progress >= .5 : distance >= Math.min(105, turn.width * .24));
      const options = turn.returning ? kaeshi : orime;
      const duration = commit ? options?.settleMs : options?.cancelMs;
      const reason = event.type === "pointerup" ? "threshold" : "pointer-cancel";
      if (duration === 0) finish(commit, reason);
      else animate(commit, Number.isFinite(duration) && duration > 0 ? duration : commit ? 620 : 270, reason);
    }

    function bind({ button: control, position }, target, returning) {
      control.addEventListener("pointerdown", event => {
        if (closing() || !event.isPrimary || event.button !== 0 || turn || drag || target() < 0 || target() === index) return;
        suppressClick = undefined;
        drag = { id: event.pointerId, control, x: event.clientX, y: event.clientY, distance: 0 };
        notify(stage, "pointer", () => control.setPointerCapture(event.pointerId));
      }, listenerOptions);
      control.addEventListener("pointermove", event => {
        if (closing() || drag?.id !== event.pointerId || reduceMotion?.matches) return;
        const x = event.clientX - drag.x;
        const y = event.clientY - drag.y;
        let pointerX;
        let pointerY;
        if (orime && kaeshi) {
          const [dx, dy] = cornerNormal(position);
          pointerX = Math.max(0, -x * dx) * -dx;
          pointerY = Math.max(0, -y * dy) * -dy;
          drag.distance = Math.hypot(pointerX, pointerY);
        } else if (returning) {
          const { width, height } = stage.getBoundingClientRect();
          drag.distance = resolveCornerSize(cornerSize, width, height)
            ? Math.hypot(Math.max(0, x), Math.min(0, y)) : Math.max(0, x);
        } else drag.distance = Math.hypot(Math.min(0, x), Math.max(0, y));
        if (!turn && (drag.distance < 7 || startTurn(target(), returning, position) !== "started")) return;
        suppressClick = control;
        try {
          if (turn.progress !== undefined) {
            followPointer(pointerX, pointerY, drag.distance, returning);
          } else if (returning) {
            const remaining = 1 - Math.min(1, drag.distance / Math.min(turn.width * .65, 320));
            follow(turn.peeledX * remaining, turn.peeledY * remaining);
          } else follow(Math.min(0, x), Math.max(0, y));
        } catch {
          recover(false);
        }
      }, listenerOptions);
      for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) {
        control.addEventListener(event, pointer => release(pointer, control, target, returning, position), listenerOptions);
      }
      control.addEventListener("click", event => {
        if (event.detail && suppressClick === control) {
          suppressClick = undefined;
          return;
        }
        if (!turn) (requestTurn ?? goTo)(target(), { returning }, position);
      }, listenerOptions);
    }
    for (const control of forward) bind(control, nextIndex, false);
    for (const control of backward) bind(control, previousIndex, true);
    window.addEventListener("resize", () => {
      if (closing() || !turn) return;
      if (drag) {
        drag = undefined;
        finish(false, "resize");
      } else finish(turn.commit, turn.cancelReason);
    }, listenerOptions);
    select(0);
    function stopTurn(reason) {
      if (drag) suppressClick = drag.control;
      if (drag?.control.hasPointerCapture?.(drag.id)) {
        notify(stage, "pointer", () => drag.control.releasePointerCapture(drag.id));
      }
      drag = undefined;
      return finish(false, reason, false);
    }

    function restorePages(remaining) {
      for (const [page, state] of originals) {
        if (remaining?.has(page)) continue;
        restoreAttribute(page, "hidden", state.hidden);
        restoreAttribute(page, "inert", state.inert);
        if (!state.hadClass && !page.classList.length) page.removeAttribute("class");
        originals.delete(page);
      }
    }

    function refresh(source = pageSource) {
      if (lifetime.signal.aborted) return;
      const nextPages = [...source];
      const remaining = new Set(nextPages);
      if (remaining.size !== nextPages.length || nextPages.some(page => !(page instanceof Element))) {
        throw new TypeError("Pages must be distinct elements.");
      }
      pageSource = source;
      const info = stopTurn("refresh");
      restorePages(remaining);
      // Prefer the next surviving page in the old order, then the closest previous one.
      let selected;
      for (const [i, page] of pages.entries()) {
        if (!remaining.has(page)) continue;
        selected = page;
        if (i >= index) break;
      }
      const target = selected ? nextPages.indexOf(selected) : Math.min(Math.max(index, 0), nextPages.length - 1);
      select(target, nextPages);
      if (info) onLifecycle?.("cancel", { ...info, reason: "refresh" });
    }

    function destroy() {
      if (lifetime.signal.aborted) return;
      lifetime.abort();
      const info = stopTurn("destroy");
      restorePages();
      restoreAttribute(fold, "style", initialFoldStyle);
      restoreAttribute(fold, "hidden", initialFoldHidden);
      backward.forEach(({ button }, index) => restoreAttribute(button, "aria-disabled", initialAriaDisabled[index]));
      if (info) onLifecycle?.("cancel", { ...info, reason: "destroy" });
    }
    return { goTo, refresh, setShowThrough, setRemainingCorner, setWrapAround, setDrape, setImprintSource, destroy };
  }

  function styleCorner(button, position, size, { label, arrow, textColor = "#52625c", font = "system-ui, sans-serif", fontSize = 13 }) {
    const [level, side] = position.split("-");
    button.classList.add("peellib-handle");
    button.dataset.level = level;
    button.dataset.side = side;
    const text = button.querySelector("span");
    text.textContent = [arrow ? cornerArrows[position] : "", label].filter(Boolean).join(" ");
    button.style.setProperty("--peellib-size", `${size}px`);
    button.style.setProperty("--peellib-ink", textColor);
    button.style.setProperty("--peellib-font", font);
    button.style.setProperty("--peellib-font-size", `${fontSize}px`);
    button.style.setProperty("--peellib-letter-count", String(Math.max(1, Array.from(text.textContent).length)));
  }

  function styleBadge(text, badge) {
    // Hiding the label must leave the named button available to pointers and keyboards.
    if (badge.visible === false) {
      text.hidden = true;
      return;
    }
    const { style } = text;
    if (typeof badge.backgroundColor === "string") style.backgroundColor = badge.backgroundColor;
    if (Number.isFinite(badge.opacity)) style.opacity = String(Math.min(1, Math.max(0, badge.opacity)));
    if (typeof badge.borderColor === "string" && CSS.supports("color", badge.borderColor)) {
      style.border = `1px solid ${badge.borderColor}`;
    }
    for (const key of ["borderRadius", "padding"]) {
      const value = badge[key];
      if (Number.isFinite(value) && value >= 0) style[key] = `${value}px`;
      else if (typeof value === "string") style[key] = value;
    }
    if (badge.shadow === false) style.boxShadow = "none";
    else if (typeof badge.shadow === "string") style.boxShadow = badge.shadow;
  }

  const materials = {
    thinPaper: { color: "#f8f1e1", edge: .5, edgeColor: "#c4b8a5", drape: 0, through: .18, duration: [360, 300], light: [20, 41], shadow: [[.44, 19], [.36, 18], [.46, 23, 5]] },
    cardstock: { color: "#e7d8c2", edge: 3, edgeColor: "#8c755a", drape: 0, through: 0, duration: [440, 360], light: [38, 89], shadow: [[.59, 29], [.54, 37], [.62, 37, 8]] },
    sticker: { color: "#e3e7e0", edge: 1, edgeColor: "#969b91", drape: 0, through: 0, duration: [300, 240], light: [23, 28], shadow: [[.57, 16], [.49, 20], [.55, 31, 6]] },
    cottonBroadcloth: { color: "#e2ddc3", edge: 1, edgeColor: "#8c8b70", drape: 22, through: 0, duration: [400, 320], light: [39, 83], shadow: [[.48, 27], [.36, 42], [.43, 36, 9]] },
  };

  function resourceURL(value, base, kind) {
    if (typeof value !== "string" || !value.trim()) return;
    try {
      const url = new URL(value, base);
      if (url.username || url.password) return;
      if (["http:", "https:", "file:"].includes(url.protocol)) return url.href;
      if (kind === "base") return;
      if (url.protocol === "blob:") return url.href;
      if (kind === "image" && /^data:image\/(?:png|jpeg|webp|gif|avif)[;,]/i.test(url.href)) return url.href;
      if (kind === "audio" && /^data:audio\/[\w.+-]+[;,]/i.test(url.href)) return url.href;
    } catch {
      // Invalid asset URLs are an optional setting and leave the effect off.
    }
  }

  function backingImage(value) {
    if (typeof value !== "string") return "none";
    const css = /^url\(\s*(?:"([^"]*)"|'([^']*)'|([^'")]*))\s*\)$/i.exec(value.trim());
    const source = resourceURL(css ? css[1] ?? css[2] ?? css[3] : value, document.baseURI, "image");
    return source && value.trim() !== "none" ? `url(${JSON.stringify(source)})` : "none";
  }

  function makeSounds(sound, directions, audioBase, toggle) {
    const base = audioBase ? resourceURL(audioBase, document.baseURI, "base") : scriptURL ? resourceURL("audio/", scriptURL, "base") : undefined;
    return directions.map(({ sound: choice }, index) => {
      if (choice === false || (choice === undefined && !sound && !toggle)) return;
      const url = typeof choice === "string" ? resourceURL(choice, document.baseURI, "audio")
        : base && new URL(index ? "paper-laydown.wav" : "paper-lift.wav", base.endsWith("/") ? base : base + "/").href;
      return createAudio(url);
    });
  }

  function createAudio(url) {
    if (!url) return;
    const audio = new Audio(url);
    audio.preload = "auto";
    return audio;
  }

  function playTurnSound(audio, durationMs) {
    const rate = audio?.duration * 1000 / durationMs;
    if (!(rate >= .25 && rate <= 4)) return;
    audio.playbackRate = rate;
    audio.currentTime = 0;
    audio.play()?.catch(() => {});
    return () => audio.pause();
  }

  function foldShadows(fold, preset, options, setVariable) {
    const keys = [["castShadow", "cast"], ["selfShadow", "self"], ["contactShadow", "contact"]];
    const layers = keys.map(([name, key], index) => {
      const layer = document.createElement("div");
      layer.dataset.peellibShadow = name;
      layer.setAttribute("aria-hidden", "true");
      layer.hidden = true;
      const defaults = preset.shadow[index];
      const choice = options?.[name];
      const opacity = Number.isFinite(choice?.opacity) ? Math.min(1, Math.max(0, choice.opacity)) : defaults[0];
      const width = Number.isFinite(choice?.width) ? Math.max(0, choice.width) : defaults[1];
      setVariable(`--peellib-${key}-alpha`, choice === false ? "0" : String(opacity));
      setVariable(`--peellib-${key}-width`, `${width}px`);
      if (key === "contact") {
        const height = Number.isFinite(choice?.height) ? Math.max(0, choice.height) : defaults[2];
        setVariable("--peellib-contact-height", `${height}px`);
      }
      return layer;
    });
    fold.append(layers[1]);
    return {
      layers: [layers[0], layers[2]],
      draw(frame) {
        layers.forEach((layer, index) => { layer.hidden = !frame || options?.[keys[index][0]] === false; });
        if (!frame) return;
        const { width, height, nx, ny, midpoint, revealedClip, tipSag } = frame;
        const minimum = Math.min(0, width * nx) + Math.min(0, height * ny);
        const span = Math.abs(width * nx) + Math.abs(height * ny);
        const x = nx < 0 ? width : 0;
        const y = ny < 0 ? height : 0;
        const travel = 2 * (midpoint - x * nx - y * ny);
        setVariable("--peellib-angle", `${Math.atan2(nx, -ny)}rad`);
        setVariable("--peellib-line", `${(midpoint - minimum) / span * 100}%`);
        setVariable("--peellib-tip-x", `${x + travel * nx}px`);
        setVariable("--peellib-tip-y", `${y + travel * ny + tipSag}px`);
        layers[0].style.clipPath = revealedClip;
      },
    };
  }

  function mount(stage, options = {}) {
    if (!stage?.classList || stage.classList.contains("peellib-mounted") || !window.PointerEvent || !window.AbortController ||
        !window.CSS?.supports("clip-path", "polygon(0 0, 100% 0, 0 100%)") ||
        getComputedStyle(stage).getPropertyValue("--peellib-css-ready").trim() !== "1") return;
    const readPages = () => [...stage.children].filter(page => page.hasAttribute("data-peellib-page"));
    let pages = readPages();
    const flip = options.mode === "flip";
    const validFaces = list => {
      if (!flip || list.length === 2) return true;
      stage.dispatchEvent(new CustomEvent("peellib:error", {
        detail: { phase: "configuration", reason: "invalid-face-count", count: list.length },
      }));
      return false;
    };
    if (!validFaces(pages)) return;
    if (pages.length < 2) return;

    const { navigation: navElement, orime: forward, kaeshi: backward, sound = true, audioBase, backing = {}, shadows = {},
      material: selected = "thinPaper", showThrough, drape, edge, edgeColor, lighting } = options;
    const navigation = navElement?.querySelectorAll ? navElement : undefined;
    let wrapAround = !flip && options.wrapAround === true;
    const material = owns(materials, selected) ? selected : "thinPaper";
    const preset = materials[material];
    const rigid = flip && material === "cardstock";
    const english = /^en\b/i.test(stage.closest("[lang]")?.lang ?? "");
    const frontLabel = flip ? (english ? "Back" : "裏へ") : (english ? "Peel" : "めくる");
    const backLabel = flip ? (english ? "Front" : "表へ") : (english ? "Back" : "貼り戻す");
    const handle = { size: flip ? 72 : "10%", settleMs: 240, cancelMs: 160, arrow: !rigid };
    const defaultCorner = flip ? "bottom-right" : "top-right";
    const orime = { ...handle, corner: defaultCorner, durationMs: flip ? 660 : preset.duration[0], label: frontLabel, ...forward };
    const kaeshi = { ...handle, corner: "auto", durationMs: flip ? 660 : preset.duration[1], label: backLabel, ...backward };
    for (const direction of [orime, kaeshi]) {
      for (const key of ["settleMs", "cancelMs"]) {
        if (!Number.isFinite(direction[key]) || direction[key] < 0) direction[key] = handle[key];
      }
    }
    if (!owns(cornerArrows, orime.corner)) orime.corner = defaultCorner;
    if (!owns(cornerArrows, kaeshi.corner)) kaeshi.corner = "auto";
    const forwardPositions = orime.corners === undefined ? [orime.corner] : orime.corners;
    const validPositions = positions => Array.isArray(positions) && positions.length > 0 && positions.length <= 4 &&
      Array.from(positions).every(position => typeof position === "string" && owns(cornerArrows, position));
    const configurationError = (reason, corner) => {
      const detail = { phase: "configuration", reason };
      if (corner) detail.corner = corner;
      stage.dispatchEvent(new CustomEvent("peellib:error", { detail }));
    };
    if (!validPositions(forwardPositions)) {
      configurationError("invalid-corners");
      return;
    }
    const reverseCorner = position => position.replace(/left|right/, side => side === "left" ? "right" : "left");
    const returnPositions = kaeshi.corners === undefined
      ? kaeshi.corner === "auto" ? forwardPositions.map(flip ? reverseCorner : oppositeCorner) : [kaeshi.corner]
      : kaeshi.corners;
    if (!validPositions(returnPositions)) {
      configurationError("invalid-corners");
      return;
    }
    const positions = [...forwardPositions, ...returnPositions];
    const duplicate = positions.find((position, index) => positions.indexOf(position) !== index);
    if (duplicate) {
      configurationError("duplicate-corner", duplicate);
      return;
    }
    const mode = imprintModes.has(backing?.mode) ? backing.mode : (backing?.opacity ?? showThrough ?? preset.through) > 0 ? "front" : "none";
    const opacity = backing?.opacity ?? showThrough ?? (mode === "front" || mode === "next" ? preset.through || .18 : 0);
    const specifiedColor = backing?.color ?? getComputedStyle(stage).getPropertyValue("--back-color").trim();
    const color = CSS.supports("color", specifiedColor) ? specifiedColor : preset.color;
    const image = backingImage(backing?.image);
    const edgeWidth = Number.isFinite(edge) ? Math.max(0, edge) : preset.edge;
    const edgeInk = typeof edgeColor === "string" && CSS.supports("color", edgeColor) ? edgeColor : preset.edgeColor;
    const lightStart = Number.isFinite(lighting?.highlight) ? Math.max(0, lighting.highlight) : preset.light[0];
    const lightEnd = Number.isFinite(lighting?.spread) ? Math.max(lightStart, lighting.spread) : Math.max(lightStart, preset.light[1]);
    const makeHandle = (name, label) => {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.peellibDirection = name;
      button.setAttribute("aria-label", label);
      const text = document.createElement("span");
      text.setAttribute("aria-hidden", "true");
      if (rigid && options.badge) styleBadge(text, options.badge);
      button.append(text);
      return button;
    };
    const forwardControls = forwardPositions.map(position => ({ position, button: makeHandle("orime", orime.label || frontLabel) }));
    const returnControls = returnPositions.map(position => ({ position, button: makeHandle("kaeshi", kaeshi.label || backLabel) }));
    const controls = [...forwardControls, ...returnControls];
    const fold = document.createElement("div");
    fold.className = "peellib-fold";
    fold.dataset.peellibMaterial = material;
    fold.hidden = true;
    fold.setAttribute("aria-hidden", "true");
    const chapterLinks = [...(navigation?.querySelectorAll("a[href^='#']") ?? [])];
    const status = navigation?.querySelector("[data-peellib-status]");
    const soundToggle = navigation?.querySelector("[data-peellib-sound]");
    const initialSelection = chapterLinks.map(link => link.getAttribute("aria-current"));
    const initialStatus = status ? [...status.childNodes] : [];
    const initialSound = soundToggle?.checked;
    const lifetime = new AbortController();
    const listenerOptions = { signal: lifetime.signal };
    const originalVariables = new Map();
    const originalStyle = stage.hasAttribute("style");
    const originalClass = stage.hasAttribute("class");
    let controller;
    let observer;
    let visual;
    let sounds = [];
    let completionSounds = [];
    let busy = false;
    let active = 0;
    let syncedPages = pages;
    let pageHadFocus = pages[0].contains(document.activeElement);
    let addedTabIndex = false;
    let followingHistory = false;
    let initializing = true;
    let notifying = false;
    let queuedMove;
    let queuedRefresh = false;
    let queuedDestroy = false;
    let flushScheduled = false;
    let externalControls;
    let externalNavigation;

    if (options.controls !== undefined) {
      try {
        externalControls = bindControls(stage, options.controls,
          { previous: english ? "← Previous" : "← 前へ", next: english ? "Next →" : "次へ →", pageStatus: "" },
          { previous: () => moveBy(-1), next: () => moveBy(1) });
      } catch (error) {
        stage.dispatchEvent(new CustomEvent("peellib:error", {
          detail: { phase: "configuration", reason: "invalid-controls", message: error.message },
        }));
        return;
      }
    }

    function moveBy(direction) {
      if (pages.length < 2 || busy || stage.classList.contains("peellib-turning")) return;
      const target = active + direction;
      if (!wrapAround && (target < 0 || target >= pages.length)) return;
      goTo((target + pages.length) % pages.length,
        { returning: direction < 0, immediate: options.buttonTurn === "immediate" });
    }

    function setVariable(name, value) {
      if (!originalVariables.has(name)) originalVariables.set(name, [stage.style.getPropertyValue(name), stage.style.getPropertyPriority(name)]);
      stage.style.setProperty(name, value);
    }

    function flushAfterHooks() {
      if (flushScheduled) return;
      flushScheduled = true;
      setTimeout(() => {
        flushScheduled = false;
        const move = queuedMove;
        const shouldRefresh = queuedRefresh;
        const shouldDestroy = queuedDestroy;
        queuedMove = undefined;
        queuedRefresh = false;
        queuedDestroy = false;
        if (shouldDestroy) destroy();
        else if (shouldRefresh) refresh();
        else if (move && !lifetime.signal.aborted) {
          followingHistory = move.followingHistory;
          try {
            controller.goTo(...move.args);
          } finally {
            followingHistory = false;
          }
        }
      }, 0);
    }

    function refresh() {
      if (lifetime.signal.aborted || queuedDestroy) return;
      if (notifying) {
        queuedRefresh = true;
        flushAfterHooks();
        return;
      }
      queuedRefresh = false;
      queuedMove = undefined;
      const next = readPages();
      if (!validFaces(next)) {
        destroy();
        return;
      }
      pages = next;
      controller.refresh(pages);
    }

    function goTo(...args) {
      const [index] = args;
      if (lifetime.signal.aborted || queuedDestroy || !Number.isInteger(index) || index < 0 || index >= pages.length) return;
      if (!notifying) {
        queuedMove = undefined;
        controller.goTo(...args);
        return;
      }
      queuedMove = { args, followingHistory };
      flushAfterHooks();
    }

    function invokeHook(name, info) {
      try {
        const callback = options[name];
        if (typeof callback === "function") callback({ ...info });
      } catch {
        stage.dispatchEvent(new CustomEvent("peellib:error", { detail: { phase: "hook", hook: name } }));
      }
    }

    function stopCompletionSounds() {
      for (const audio of completionSounds) audio?.pause();
    }

    function playCompletionSound(direction) {
      if (queuedDestroy || !(soundToggle?.checked ?? sound)) return;
      const audio = completionSounds[Number(direction === "back")];
      if (!audio) return;
      try {
        audio.currentTime = 0;
        audio.play()?.catch(() => {});
      } catch {
        // An unavailable cue leaves the completed turn in place.
      }
    }

    function publishLifecycle(phase, info) {
      if (initializing) return;
      const wasNotifying = notifying;
      notifying = true;
      try {
        if (phase === "start") {
          stopCompletionSounds();
          invokeHook("onTurnStart", info);
        } else if (phase === "cancel") {
          invokeHook("onTurnCancel", info);
        } else {
          invokeHook("onPageChange", info);
          if (phase === "complete") {
            invokeHook("onTurnComplete", info);
            playCompletionSound(info.direction);
          }
        }
      } finally {
        notifying = wasNotifying;
      }
    }

    function destroy() {
      if (lifetime.signal.aborted) return;
      if (notifying) {
        queuedDestroy = true;
        flushAfterHooks();
        return;
      }
      lifetime.abort();
      observer?.disconnect();
      externalControls?.destroy();
      externalNavigation?.remove();
      for (const audio of [...sounds, ...completionSounds]) {
        if (!audio) continue;
        notify(stage, "sound-stop", () => {
          audio.pause();
          audio.removeAttribute("src");
          audio.load();
        });
      }
      stage.classList.remove("peellib-mounted");
      if (flip) stage.classList.remove("peellib-flip");
      if (rigid) stage.classList.remove("peellib-rigid");
      if (addedTabIndex && stage.getAttribute("tabindex") === "-1") stage.removeAttribute("tabindex");
      for (const node of [fold, ...controls.map(control => control.button), ...(visual?.layers ?? [])]) node.remove();
      for (const [name, [value, priority]] of originalVariables) {
        if (value) stage.style.setProperty(name, value, priority);
        else stage.style.removeProperty(name);
      }
      chapterLinks.forEach((link, index) => restoreAttribute(link, "aria-current", initialSelection[index]));
      if (status && status !== externalControls?.elements.pageStatus) status.replaceChildren(...initialStatus);
      if (soundToggle) soundToggle.checked = initialSound;
      controller?.destroy();
      if (!originalClass && !stage.classList.length) stage.removeAttribute("class");
      if (!originalStyle && stage.getAttribute("style") === "") stage.removeAttribute("style");
    }

    function syncPage(index) {
      const refreshed = pages !== syncedPages;
      const changed = syncedPages[active] !== pages[index];
      const ownsHash = refreshed && navigation && active >= 0 && findPage(location.hash, syncedPages) === active;
      syncedPages = pages;
      active = index;
      busy = false;
      const focused = document.activeElement;
      const lostPageFocus = changed && pageHadFocus && focused === document.body;
      if (changed) pageHadFocus = false;
      const canGoForward = pages.length > 1 && (wrapAround || index < pages.length - 1);
      const canGoBack = pages.length > 1 && (wrapAround || index > 0);
      for (const { button } of forwardControls) button.hidden = !canGoForward;
      for (const { button } of returnControls) button.hidden = !canGoBack;
      if (controls.some(({ button }) => button === focused && button.hidden)) {
        const replacement = controls.find(({ button }) => !button.hidden && button.dataset.level === focused.dataset.level)
          ?? controls.find(({ button }) => !button.hidden);
        replacement?.button.focus({ preventScroll: true });
      }
      for (const link of chapterLinks) {
        if (index >= 0 && findPage(link.hash) === index) link.setAttribute("aria-current", "page");
        else link.removeAttribute("aria-current");
      }
      if (status && status !== externalControls?.elements.pageStatus) status.textContent = pages.length ? `${index + 1} / ${pages.length}` : "";
      syncControls(externalControls?.elements, index, pages.length, canGoBack, canGoForward);
      const { previous, next } = externalControls?.elements ?? {};
      const lostControl = pages.length < 2 && (focused === previous || focused === next ||
        controls.some(({ button }) => button === focused));
      if (refreshed && (lostPageFocus || lostControl)) {
        if (!stage.hasAttribute("tabindex")) {
          stage.tabIndex = -1;
          addedTabIndex = true;
        }
        stage.focus({ preventScroll: true });
      }
      const id = pages[index]?.id;
      if (changed && navigation && !followingHistory) {
        const linked = id && chapterLinks.some(link => findPage(link.hash) === index);
        const hash = linked ? "#" + encodeURIComponent(id) : "";
        if (refreshed && (ownsHash || !location.hash) && hash !== location.hash) {
          notify(stage, "history", () => history.replaceState(history.state, "", location.href.split("#")[0] + hash));
        } else if (!refreshed && linked && findPage(location.hash) !== index) {
          notify(stage, "history", () => history.pushState(null, "", hash));
        }
      }
    }
    function resize() {
      const { width, height } = stage.getBoundingClientRect();
      const forwardSize = resolveCornerSize(orime.size, width, height);
      const returnSize = resolveCornerSize(kaeshi.size, width, height);
      for (const { button, position } of forwardControls) styleCorner(button, position, forwardSize, orime);
      for (const { button, position } of returnControls) styleCorner(button, position, returnSize, kaeshi);
    }
    const findPage = (hash, list = pages) => list.findIndex(page => page.id && ("#" + page.id === hash || "#" + encodeURIComponent(page.id) === hash));
    function syncHistory() {
      const index = location.hash ? findPage(location.hash) : 0;
      if (index < 0) return;
      followingHistory = true;
      try {
        goTo(index, { immediate: true });
      } finally {
        followingHistory = false;
      }
    }
    function onKey(event) {
      if (pages.length < 2 || event.defaultPrevented || event.repeat || busy || stage.classList.contains("peellib-turning") ||
          !["ArrowLeft", "ArrowRight"].includes(event.key) || !event.target.closest("a, .peellib-handle")) return;
      const returning = event.key === "ArrowLeft";
      const index = active + (returning ? -1 : 1);
      if (!wrapAround && (index < 0 || index >= pages.length)) return;
      event.preventDefault();
      const associatedControls = returning ? returnControls : forwardControls;
      const position = associatedControls.find(({ button }) => button === event.target)?.position;
      goTo((index + pages.length) % pages.length, { returning }, position);
    }
    try {
      if (externalControls?.generated.length) {
        externalNavigation = document.createElement("nav");
        externalNavigation.className = "peellib-controls";
        externalNavigation.setAttribute("aria-label", english ? "Page navigation" : "ページ移動");
        externalNavigation.append(...externalControls.generated);
        stage.after(externalNavigation);
      }
      if (!flip) visual = foldShadows(fold, preset, shadows, setVariable);
      setVariable("--back-color", color);
      setVariable("--back-image", image);
      setVariable("--peellib-edge", `${edgeWidth}px`);
      setVariable("--peellib-edge-color", edgeInk);
      setVariable("--peellib-light", `${lightStart}px`);
      setVariable("--peellib-shine", `${lightEnd}px`);
      stage.append(...(visual?.layers ?? []), fold, ...controls.map(control => control.button));
      stage.classList.add("peellib-mounted");
      if (flip) stage.classList.add("peellib-flip");
      if (rigid) stage.classList.add("peellib-rigid");
      if (soundToggle) soundToggle.checked = sound;
      sounds = notify(stage, "sound-load", () => makeSounds(sound, [orime, kaeshi], audioBase, soundToggle)) ?? [];
      completionSounds = [orime, kaeshi].map(({ completeSound }) => {
        try {
          return createAudio(resourceURL(completeSound, document.baseURI, "audio"));
        } catch {
          return undefined;
        }
      });
      soundToggle?.addEventListener("change", () => {
        if (!soundToggle.checked) stopCompletionSounds();
      }, listenerOptions);
      controller = attach({
        stage, pages, forwardControls, returnControls, fold, orime, kaeshi, wrapAround,
        showThrough: opacity, remainingCorner: kaeshi.size, drape: drape ?? preset.drape,
        backColor: color, backTextColor: backing?.textColor, backImage: image, backingContent: backing?.content,
        onFold: visual?.draw,
        onFlip: flip ? turn => paintFlip(turn, rigid, setVariable) : undefined,
        onLifecycle: publishLifecycle,
        isDestroyPending: () => queuedDestroy,
        requestTurn: goTo,
        onTurn({ returning, durationMs }) {
          busy = true;
          const choice = (returning ? kaeshi : orime).sound;
          if (choice === false || !(soundToggle?.checked ?? (choice !== undefined || sound))) return;
          return playTurnSound(sounds[Number(returning)], durationMs);
        },
        onChange: syncPage,
      });
      controller.setImprintSource(mode);
      stage.addEventListener("peellib:error", event => {
        if (event.detail?.phase === "render") queueMicrotask(destroy);
      }, listenerOptions);
      resize();
      if (typeof ResizeObserver === "function") {
        observer = new ResizeObserver(resize);
        observer.observe(stage);
      } else window.addEventListener("resize", resize, listenerOptions);
      navigation?.addEventListener("click", event => {
        const link = event.target.closest("a[href^='#']");
        if (!link || !chapterLinks.includes(link) || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        const index = findPage(link.hash);
        if (index < 0) return;
        event.preventDefault();
        goTo(index, { immediate: true });
      }, listenerOptions);
      for (const { button } of controls) button.addEventListener("keydown", onKey, listenerOptions);
      // Removing a focused page can move focus to the body before refresh runs.
      document.addEventListener("focusin", event => {
        pageHadFocus = pages[active]?.contains(event.target);
      }, listenerOptions);
      navigation?.addEventListener("keydown", onKey, listenerOptions);
      if (navigation) window.addEventListener("hashchange", syncHistory, listenerOptions);
      syncHistory();
      initializing = false;
    } catch {
      destroy();
      stage.dispatchEvent(new CustomEvent("peellib:error", { detail: { phase: "mount" } }));
      return;
    }
    return {
      ...controller,
      goTo,
      refresh,
      ...(flip ? { flip: ({ immediate = false } = {}) => goTo(1 - active, { immediate }) } : {}),
      get index() { return active; },
      get pageCount() { return pages.length; },
      setWrapAround(value) {
        if (lifetime.signal.aborted) return;
        wrapAround = !flip && value === true;
        controller.setWrapAround(wrapAround);
        syncPage(active);
      },
      destroy,
    };
  }

  window.Peellib = { attach, mount, paintFold, resolveCornerSize, styleCorner, bindControls, syncControls };
})();
