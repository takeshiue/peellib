const contract = document.querySelector("#contract");
const english = document.documentElement.lang === "en";
window.Peellib?.mount(contract, {
  material: "cardstock",
  orime: { corners: ["top-right", "bottom-right"], size: "48px", label: english ? "Next" : "次へ" },
  kaeshi: { corners: ["top-left", "bottom-left"], size: "48px", label: english ? "Back" : "戻る" },
  backing: { mode: "custom", content: contract.dataset.foldLabel },
  navigation: document.querySelector("#contract-nav"),
});

const sign = document.querySelector("#sign");
sign.disabled = false;
sign.addEventListener("click", () => {
  document.querySelector("#signature-mark").textContent = document.querySelector("#signature-text").content.textContent;
  sign.textContent = sign.dataset.signedLabel;
  sign.disabled = true;
});
