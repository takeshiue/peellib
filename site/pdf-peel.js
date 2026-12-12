"use strict";

(() => {
  const sampleUrl = "pdf-peel-sample.pdf";
  let localSample;
  function sampleSource() {
    if (location.protocol !== "file:") return sampleUrl;
    if (!localSample) {
      const bytes = Uint8Array.from(atob(document.querySelector("#sample-data").textContent.trim()), char => char.charCodeAt(0));
      localSample = new File([bytes], sampleUrl, { type: "application/pdf" });
    }
    return localSample;
  }

  const viewer = PeellibPdf.mount("#catalog", {
    source: sampleSource(),
    pdfjsBaseUrl: location.protocol === "file:" ? "https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/" : "./pdfjs/",
    sound: true,
    navigation: document.querySelector("#pdf-options"),
  });
  const file = document.querySelector("#file");
  const paperBacking = document.querySelector("#paper-backing");
  file.addEventListener("change", () => {
    if (file.files[0]) void viewer.load(file.files[0]);
    file.value = "";
  });
  document.querySelector("#sample").addEventListener("click", () => void viewer.load(sampleSource()));
  paperBacking.addEventListener("change", () => viewer.setBacking(paperBacking.value));
  viewer.setBacking(paperBacking.value);
})();
