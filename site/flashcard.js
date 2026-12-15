// SPDX-License-Identifier: MIT
(() => {
  "use strict";
  const sheet = document.getElementById("word-demo");
  const button = document.querySelector("button[aria-controls=word-demo]");
  const label = button.querySelector("span");
  const initial = label.textContent;
  const turn = {
    size: "30%", arrow: false, durationMs: 650, settleMs: 320,
    sound: false, completeSound: "card-pop.wav",
  };
  const card = window.Peellib?.mount(sheet, {
    mode: "flip", material: "cardstock", edge: 5, edgeColor: "#b6a897",
    navigation: document.getElementById("paper-sound"),
    orime: { ...turn, label: initial },
    kaeshi: { ...turn, label: label.dataset.return },
    onPageChange({ to }) {
      label.textContent = to ? label.dataset.return : initial;
      button.classList.toggle("returning", to === 1);
    },
  });
  if (!card) return;
  button.hidden = false;
  button.addEventListener("click", () => card.flip());

  // A corner tap can finish before the browser sends its click to the other face.
  let cornerTap = false;
  sheet.addEventListener("pointerdown", event => {
    if (event.isPrimary) cornerTap = Boolean(event.target.closest(".peellib-handle"));
  });
  sheet.addEventListener("click", event => {
    if (cornerTap && event.detail > 0) return;
    if (!sheet.classList.contains("peellib-turning") && event.target.closest("[data-peellib-page]")) card.flip();
  });
})();
