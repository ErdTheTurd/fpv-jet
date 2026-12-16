import { applyPalette } from "./palette.js";
import { Game } from "./game.js";
import { createUI } from "./ui.js";

applyPalette();

const canvas = document.querySelector("#view");
let game;
const ui = createUI((action, payload) => game.handle(action, payload));

try {
  game = new Game(canvas, ui);
  game.start();
  document.documentElement.classList.remove("boot");
} catch (err) {
  console.error(err);
  document.documentElement.classList.remove("boot");
  const el = document.querySelector("#boot-error");
  el.classList.remove("hidden");
  el.textContent = "WEBGL FAILED TO START IN THIS BROWSER.";
}
