"use strict";

const magazine = document.querySelector("#magazine");
const singlePage = document.querySelector("#single-page");
const leftPage = document.querySelector("#left-page");
const rightPage = document.querySelector("#right-page");
const sheet = document.querySelector("#sheet");
const shadow = document.querySelector("#cast-shadow");
const forward = document.querySelector("#forward");
const backward = document.querySelector("#backward");
const next = document.querySelector("#next");
const previous = document.querySelector("#previous");
const position = document.querySelector("#page-position");
const directions = document.querySelector("#directions");
const sound = document.querySelector("#sound");
const paperBacking = document.querySelector("#paper-backing");
const narrow = matchMedia("(max-width: 679px)");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
const descriptions = [
  "表紙。海辺の街を見下ろす屋上で、配達人が機械仕掛けのツバメを手にしている。",
  "配達人が屋上で小包を開く。中から機械仕掛けのツバメが姿を現す。",
  "ツバメが飛び立ち、配達人はツバメを追って屋根の間を飛び越える。",
  "海辺の風車を急な雨が襲う。ツバメは風にあおられて落ちていく。",
  "配達人は身を乗り出し、落ちていくツバメを空中でつかまえる。",
  "海辺の街に日が差す。ツバメが飛び去り、屋上に静けさが戻る。",
];
const spreads = [[0, null], [2, 1], [4, 3], [null, 5]];
const firstPage = [0, 1, 3, 5];
const bookOffsets = [25, 0, 0, -25];
const stripCount = 16;
const lift = new Audio("../src/audio/paper-lift.wav");
const laydown = new Audio("../src/audio/paper-laydown.wav");
for (const audio of [lift, laydown]) {
  audio.preload = "auto";
  audio.volume = .48;
}

let spread = 0;
let reader;
let drag;
let turn;
let frameId;

function pageArt(page, decorative = false, crop = false) {
  const art = document.createElement("div");
  art.className = page === 0 ? "page-art cover" : "page-art";
  if (!decorative) {
    art.role = "img";
    art.setAttribute("aria-label", descriptions[page]);
  }
  art.style.setProperty("--art-x", `${-100 * (page % 3)}%`);
  art.style.setProperty("--art-y", `${-100 * Math.floor(page / 3)}%`);
  const artwork = document.createElement("div");
  artwork.className = "artwork";
  const image = document.createElement("img");
  image.src = "weekly-manga-art.png";
  image.alt = "";
  image.draggable = false;
  if (crop) {
    image.decode().then(() => {
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth / 3;
      canvas.height = image.naturalHeight / 2;
      canvas.getContext("2d").drawImage(image, (page % 3) * canvas.width,
        Math.floor(page / 3) * canvas.height, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
      image.dataset.pageCrop = "";
      image.src = canvas.toDataURL();
    }).catch(() => {});
  }
  artwork.append(image);
  art.append(artwork);

  const lettering = document.createElement("div");
  lettering.className = page === 0 ? "cover-title" : "folio";
  lettering.setAttribute("aria-hidden", "true");
  if (page === 0) {
    lettering.innerHTML = "<span>週刊漫画誌　創刊号</span><strong>風待ち通信</strong>";
  } else {
    lettering.textContent = page;
  }
  art.append(lettering);
  return art;
}

function showPaper(panel, page, thickness) {
  panel.hidden = page === null;
  panel.toggleAttribute("data-cover", page === 0);
  panel.style.setProperty("--stack", `${thickness}px`);
  panel.replaceChildren(...(page === null ? [] : [pageArt(page)]));
}

function updateControls(index, end, label) {
  position.textContent = label;
  next.disabled = index === end;
  previous.disabled = index === 0;
}

function focusAvailable(control, alternative) {
  if (document.activeElement === control && (control.hidden || control.disabled)) {
    alternative.focus({ preventScroll: true });
  }
}

function showSpread() {
  const [left, right] = spreads[spread];
  magazine.style.setProperty("--book-offset", `${bookOffsets[spread]}%`);
  showPaper(leftPage, left, 8 - spread * 2);
  showPaper(rightPage, right, 1 + spread * 2);
  forward.hidden = spread === spreads.length - 1;
  backward.hidden = spread === 0;
  updateControls(spread, spreads.length - 1, ["表紙", "1–2 / 5", "3–4 / 5", "5 / 5"][spread]);
  focusAvailable(forward, backward);
  focusAvailable(backward, forward);
  focusAvailable(next, previous);
  focusAvailable(previous, next);
}

function play(audio) {
  if (!sound.checked || reduceMotion.matches) return;
  audio.currentTime = 0;
  audio.play().catch(() => {});
}

function sliceArt(page, column) {
  const art = pageArt(page, true);
  art.style.width = `${turn.width}px`;
  art.style.left = `${-column * turn.step}px`;
  return art;
}

function makeFace(page, column, reverse) {
  const face = document.createElement("div");
  face.className = reverse ? "strip-face reverse" : "strip-face";
  face.append(sliceArt(page, column));
  return face;
}

function beginTurn(direction) {
  const target = spread + direction;
  if (turn || target < 0 || target >= spreads.length) return false;
  const width = magazine.clientWidth / 2;
  turn = { direction, target, width, step: width / stripCount, progress: 0, strips: [] };
  const side = direction === 1 ? 0 : 1;
  const mode = paperBacking.value;
  sheet.dataset.paperBacking = mode;
  const sourcePage = spreads[spread][side];
  const underPage = spreads[target][side];
  const reversePage = spreads[target][1 - side];
  for (let i = 0; i < stripCount; i++) {
    const strip = document.createElement("div");
    const column = direction === 1 ? stripCount - i - 1 : i;
    strip.className = "strip";
    strip.style.width = `${turn.step + .38}px`;
    strip.style.left = `${width - (direction === 1 ? turn.step : 0)}px`;
    strip.style.transformOrigin = direction === 1 ? `${turn.step}px 50%` : "0 50%";
    const reverse = makeFace(reversePage, stripCount - 1 - column, true);
    const showThrough = mode === "front" ? sourcePage : mode === "next" ? underPage : null;
    if (showThrough !== null) {
      const art = sliceArt(showThrough, stripCount - 1 - column);
      art.classList.add("imprint");
      if (mode === "front") art.style.transform = "scaleX(-1)";
      reverse.append(art);
    }
    strip.append(makeFace(sourcePage, column, false), reverse);
    turn.strips.push(strip);
  }
  showPaper(side === 0 ? leftPage : rightPage, spreads[target][side], side === 0 ? 8 - target * 2 : 1 + target * 2);
  sheet.replaceChildren(...turn.strips);
  sheet.hidden = false;
  shadow.hidden = false;
  magazine.dataset.turning = "";
  drawTurn(0);
  play(lift);
  return true;
}

function drawTurn(progress) {
  turn.progress = progress;
  const { direction, step, strips } = turn;
  const liftAmount = Math.sin(Math.PI * progress);
  const curl = spread === 0 || turn.target === 0 ? .38 : .94;
  let x = 0;
  let y = 0;
  let z = 0;
  for (const [index, strip] of strips.entries()) {
    // Each strip starts where the previous strip ends, so the page bends as a continuous surface.
    const distanceFromSpine = index / (stripCount - 1);
    const angle = Math.PI * progress + liftAmount * curl * (distanceFromSpine - .5);
    const rise = .11 * liftAmount * distanceFromSpine;
    strip.style.transform = `translate3d(${x}px,${y}px,${z}px) rotateY(${direction * angle}rad) skewY(${direction * Math.atan(rise)}rad)`;
    strip.style.setProperty("--shade", liftAmount * (.05 + .23 * (1 - index / stripCount)));
    x -= direction * Math.cos(angle) * step;
    y -= rise * step;
    z += Math.sin(angle) * step;
  }
  const offset = bookOffsets[spread] * (1 - progress) + bookOffsets[turn.target] * progress;
  magazine.style.setProperty("--book-offset", `${offset}%`);
  shadow.style.left = `${22.5 + direction * (progress - .5) * 35}%`;
  shadow.style.opacity = liftAmount * .65;
}

function finishTurn(commit) {
  if (!turn) return;
  if (commit) spread = turn.target;
  turn = undefined;
  sheet.hidden = true;
  sheet.replaceChildren();
  shadow.hidden = true;
  delete magazine.dataset.turning;
  lift.pause();
  if (commit) play(laydown);
  showSpread();
}

function settle(commit) {
  if (reduceMotion.matches) {
    finishTurn(commit);
    return;
  }
  const start = turn.progress;
  const end = commit ? 1 : 0;
  const duration = (commit ? 490 : 310) * Math.max(.28, Math.abs(end - start));
  const startedAt = performance.now();
  function animate(now) {
    const elapsed = Math.min(1, (now - startedAt) / duration);
    drawTurn(start + (end - start) * (1 - (1 - elapsed) ** 2));
    if (elapsed < 1) frameId = requestAnimationFrame(animate);
    else finishTurn(commit);
  }
  frameId = requestAnimationFrame(animate);
}

function turnBy(direction) {
  if (reader) reader.goTo(reader.index + direction);
  else if (!magazine.hidden && !drag && beginTurn(direction)) settle(true);
}

function bindCorner(control, direction) {
  control.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0 || drag || turn) return;
    drag = { id: event.pointerId, x: event.clientX, moved: false };
    control.setPointerCapture(event.pointerId);
  });
  control.addEventListener("pointermove", event => {
    if (event.pointerId !== drag?.id || reduceMotion.matches) return;
    const distance = direction * (event.clientX - drag.x);
    if (!turn && (distance < 6 || !beginTurn(direction))) return;
    drag.moved = true;
    drawTurn(Math.max(0, Math.min(.985, distance / (turn.width * 1.64))));
  });
  function release(event) {
    if (event.pointerId !== drag?.id) return;
    const { moved, x } = drag;
    drag = undefined;
    const released = event.type === "pointerup";
    if (moved) settle(released && turn.progress >= .33);
    else if (released && Math.abs(event.clientX - x) < 12) turnBy(direction);
  }
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) control.addEventListener(event, release);
  control.addEventListener("click", event => {
    if (event.detail === 0 && !drag && event.pointerType !== "touch") turnBy(direction);
  });
}

function showSingle(index) {
  updateControls(index, descriptions.length - 1, index ? `${index} / 5` : "表紙");
  focusAvailable(next, previous);
  focusAvailable(previous, next);
}

function mountSingle(index) {
  const enabled = sound.checked;
  reader?.destroy();
  sound.checked = enabled;
  const mode = paperBacking.value;
  singlePage.dataset.paperBacking = mode;
  reader = window.Peellib?.mount(singlePage, {
    sound: enabled,
    navigation: sound.parentElement,
    material: "thinPaper", drape: 12,
    backing: { mode: mode === "fiber" ? "none" : mode, opacity: .24 },
    orime: { corner: "bottom-left", label: "めくる", size: 48, durationMs: 440 },
    kaeshi: { corner: "bottom-right", label: "戻る", size: 48, durationMs: 390 },
    onPageChange: ({ to }) => showSingle(to),
  });
  if (reader && index) reader.goTo(index, { immediate: true });
  showSingle(reader?.index ?? 0);
}

function layout() {
  if (narrow.matches) {
    cancelAnimationFrame(frameId);
    drag = undefined;
    finishTurn(false);
    magazine.hidden = true;
    singlePage.hidden = false;
    directions.textContent = "ページの左下をつまんで右へ。右下の角から前のページへ戻れます。";
    if (!singlePage.children.length) {
      for (const page of descriptions.keys()) {
        const art = pageArt(page, false, true);
        art.dataset.peellibPage = "";
        singlePage.append(art);
      }
    }
    mountSingle(firstPage[spread]);
  } else {
    if (reader) {
      spread = firstPage.findLastIndex(page => page <= reader.index);
      const enabled = sound.checked;
      reader.destroy();
      reader = undefined;
      sound.checked = enabled;
    }
    singlePage.hidden = true;
    magazine.hidden = false;
    directions.textContent = "左下の角を右へドラッグ。途中で引き戻すと、紙が元に戻ります。";
    showSpread();
  }
}

bindCorner(forward, 1);
bindCorner(backward, -1);
next.addEventListener("click", () => turnBy(1));
previous.addEventListener("click", () => turnBy(-1));
paperBacking.addEventListener("change", () => {
  if (reader) mountSingle(reader.index);
});
sound.addEventListener("change", () => {
  if (!sound.checked) {
    lift.pause();
    laydown.pause();
  }
});
magazine.addEventListener("keydown", event => {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  turnBy(event.key === "ArrowLeft" ? 1 : -1);
});
narrow.addEventListener("change", layout);
layout();
