const contract = document.querySelector("#contract");
const english = document.documentElement.lang === "en";
const paperSound = "contract-paper-turn.wav";
window.Peellib?.mount(contract, {
  material: "cardstock",
  edge: 5,
  edgeColor: "#9a8f7d",
  orime: { corners: ["top-right", "bottom-right"], size: "18%", durationMs: 560, settleMs: 320, sound: paperSound, label: english ? "Peel" : "めくる" },
  kaeshi: { corner: "auto", size: "18%", durationMs: 460, settleMs: 280, sound: paperSound, label: english ? "Back" : "貼り戻す" },
  backing: { mode: "next", opacity: .5, color: "#eeebe3" },
  navigation: document.querySelector("#contract-nav"),
});
