// The desktop window can stop showing new pictures while everything behind it goes on. Then a click
// is heard, but no frame follows: the work is saved, and the window opens again and draws in a safer way.
import { app, api } from "./util.js";
import { save } from "./editor.js";

let waiting = false;
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
async function check() {
  if (waiting || document.hidden) return;
  waiting = true;
  let drawn = false;
  requestAnimationFrame(() => { drawn = true; });
  // Several short waits: after a long pause of the page itself, frames get their chance first.
  for (let i = 0; i < 12 && !drawn; i++) await wait(250);
  waiting = false;
  if (drawn || document.hidden || app.settings.drawing === "safe") return;
  app.settings.drawing = "safe";
  try { await save.now(); await api("settings", { key: "drawing", value: "safe" }, 5); } catch { /* opened again all the same */ }
  window.modmancer_stuck("");
}
if (window.modmancer_stuck) for (const name of ["pointerdown", "keydown"]) addEventListener(name, (e) => e.isTrusted && check(), { capture: true, passive: true });
