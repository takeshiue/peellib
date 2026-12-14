// SPDX-License-Identifier: MIT
(() => {
  if (new URLSearchParams(location.search).get("lang") === "en") {
    document.documentElement.lang = "en";
    for (const element of document.querySelectorAll("[data-en]")) element.textContent = element.dataset.en;
    for (const image of document.querySelectorAll("[data-alt]")) image.alt = image.dataset.alt;
  }
  for (const sheet of document.querySelectorAll(".sheet")) {
    const card = window.Peellib?.mount(sheet, {
      mode: "flip", material: sheet.dataset.material, sound: false,
    });
    if (!card) continue;
    // These samples contain only artwork. Let a tap anywhere on a printed face turn it over.
    sheet.addEventListener("click", event => {
      if (event.target.closest("[data-peellib-page]") && !sheet.classList.contains("peellib-turning")) card.flip();
    });
  }
})();
