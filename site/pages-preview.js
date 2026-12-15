// SPDX-License-Identifier: MIT
(() => {
  "use strict";
  if (!window.Peellib) return;

  const english = document.documentElement.lang === "en";
  const paperSound = document.getElementById("paper-sound");
  const soundToggle = paperSound.querySelector("input");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function paperCue(name) {
    const url = "../src/audio/paper-" + name + ".wav";
    // An instant turn has no animation interval in which to play the usual paper sound.
    return reducedMotion ? { sound: false, completeSound: url } : { sound: url };
  }

  function enableTrial(sheet, action, turn) {
    // A fast corner drag can otherwise swallow the next tap as a stop-scroll gesture.
    sheet.addEventListener("touchmove", event => {
      if (event.cancelable && event.target.closest(".peellib-handle") && sheet.classList.contains("peellib-turning")) {
        event.preventDefault();
      }
    }, { passive: false });

    function activate() {
      if (!sheet.classList.contains("peellib-turning")) turn();
    }

    // An instant turn can hide the corner on pointerup and retarget its click to the new photo.
    let startedOnCorner = false;
    sheet.addEventListener("pointerdown", event => {
      if (event.isPrimary) startedOnCorner = Boolean(event.target.closest(".peellib-handle"));
    });
    sheet.addEventListener("click", event => {
      if (startedOnCorner && event.detail > 0) return;
      if (event.target.closest("[data-peellib-page]")) activate();
    });
    action.addEventListener("click", activate);
    action.hidden = false;
    document.querySelector(".instructions").hidden = false;
  }

  function mountPhotos() {
    const sheet = document.getElementById("peel-demo");
    const photos = sheet.querySelectorAll("[data-peellib-page] img");
    const previous = document.querySelector(".peel-prev");
    const action = document.querySelector(".peel-next");
    const label = action.querySelector("span");
    const initialLabel = label.textContent;
    const corner = { size: "35%", arrow: false, settleMs: 320 };

    function showPhoto(index) {
      const last = index === photos.length - 1;
      label.textContent = last ? label.dataset.restart : initialLabel;
      action.classList.toggle("returning", last);
      // Use the same photo in the resting corner as the one revealed during a drag.
      sheet.style.setProperty("--front-photo", 'url("' + photos[index].src + '")');
      sheet.style.setProperty("--next-photo", last ? "none" : 'url("' + photos[index + 1].src + '")');
    }

    const reader = Peellib.mount(sheet, {
      material: "thinPaper",
      backing: { mode: "front", opacity: .66, color: "#fffefa" },
      navigation: paperSound,
      controls: { previous, pageStatus: "#peel-count" },
      orime: { ...corner, label: initialLabel, durationMs: 820, ...paperCue("lift") },
      kaeshi: { ...corner, label: previous.getAttribute("aria-label"), durationMs: 620, ...paperCue("laydown") },
      onPageChange: ({ to }) => showPhoto(to),
    });
    if (!reader) return;
    showPhoto(reader.index);
    previous.hidden = false;
    enableTrial(sheet, action, () => reader.goTo((reader.index + 1) % photos.length));
  }

  function mountCard(sheet) {
    const caption = sheet.closest("figure").querySelector("figcaption");
    const action = caption.querySelector("button");
    const label = action.querySelector("span");
    const destination = caption.querySelector(".destination");
    const initialLabel = label.textContent;
    const initialDestination = destination?.textContent;
    // Only a completed turn should sound like a rigid card settling into place.
    const corner = {
      size: "30%", arrow: false, durationMs: 650, settleMs: 320,
      sound: false, completeSound: "card-pop.wav",
    };
    const reader = Peellib.mount(sheet, {
      mode: "flip", material: "cardstock", edge: 5, edgeColor: "#b6a897",
      navigation: paperSound,
      orime: { ...corner, label: initialLabel },
      kaeshi: { ...corner, label: label.dataset.return },
      onPageChange({ to }) {
        if (destination) destination.textContent = to ? destination.dataset.return : initialDestination;
        label.textContent = to ? label.dataset.return : initialLabel;
        action.classList.toggle("returning", to === 1);
      },
    });
    if (reader) enableTrial(sheet, action, () => reader.flip());
  }

  mountPhotos();
  document.querySelectorAll("#flip-demo, .flip-sheet").forEach(mountCard);

  const sequence = document.getElementById("sequence");
  const story = document.querySelector(".story");
  function showStory() {
    story.textContent = sequence.querySelector('[aria-current="page"]').dataset.story;
  }
  const peel = english ? "Peel" : "めくる";
  const back = english ? "Back" : "戻る";
  const feature = Peellib.mount(document.getElementById("architecture"), {
    orime: { size: "28%", durationMs: 630, label: peel, arrow: false },
    kaeshi: { size: "21%", durationMs: 500, label: back, arrow: false },
    navigation: sequence,
    controls: { previous: ".turn-back", next: ".turn-next" },
    onPageChange: showStory,
  });
  if (feature) {
    showStory();
    document.querySelector(".turns").hidden = false;
  }

  const corners = {
    orime: { size: "16%", label: peel },
    kaeshi: { size: "16%", label: english ? "Back" : "貼り戻す" },
    navigation: paperSound,
  };
  Peellib.mount(document.getElementById("certificate-demo"), {
    ...corners, material: "cardstock",
    backing: {
      mode: "custom", color: "#f3eddf",
      content: english ? "Certificate of authenticity · AT-024" : "作品証明書 · AT-024",
    },
  });
  Peellib.mount(document.getElementById("camera-demo"), corners);

  const revealSound = document.getElementById("reveal-sound-control");
  const standardTurn = { size: "24%", durationMs: 500, settleMs: 280, sound: false };
  const lotteryTurn = {
    ...standardTurn,
    durationMs: 1560,
    settleMs: 1020,
    sound: "reveal-demos/drum-roll.wav",
  };

  for (const book of document.querySelectorAll(".reveal-book")) {
    const { backColor = "#e5e9f2", completeSound, result } = book.dataset;
    const turn = book.id === "ticket-demo" ? lotteryTurn : standardTurn;
    const announcement = book.parentElement.querySelector(".reveal-announcement");
    const reader = Peellib.mount(book, {
      material: "cardstock",
      backing: { color: backColor },
      navigation: revealSound,
      orime: { ...turn, label: peel, completeSound },
      kaeshi: { corner: "top-left", size: "24%", label: english ? "Back" : "戻す", sound: false },
      onTurnComplete({ to }) {
        announcement.textContent = to === 1 ? result : "";
      },
    });
    if (reader) revealSound.hidden = false;
  }

  // The street has its own navigation and the reveal demos also have a local effects switch.
  soundToggle.addEventListener("change", () => {
    for (const toggle of [sequence, revealSound].map(group => group.querySelector("[data-peellib-sound]"))) {
      toggle.checked = soundToggle.checked;
      toggle.dispatchEvent(new Event("change"));
    }
  });
})();
