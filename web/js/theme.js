// The theme is the time of day. Choosing one moves the sun over the scene, sends a ripple through
// the ground, and turns the interface over tile by tile, starting where you clicked.
import { app, $, h, calm, setSetting, emit, blip, Spring } from "./util.js";

export const THEMES = {
  noon: { name: "Noon", hour: 0.25, top: "#4a90c9", low: "#c4dde6", sun: "#fff3d6", power: 2.7, fill: "#bcd6ea", ambient: 1.35, fog: "#bfd9e2" },
  dusk: { name: "Dusk", hour: 0.46, top: "#3b3358", low: "#ee9362", sun: "#ffa05c", power: 2.5, fill: "#a28bb5", ambient: 1.05, fog: "#c98268" },
  night: { name: "Midnight", hour: 0.68, top: "#070d16", low: "#1c3a42", sun: "#a9cbe6", power: 1.25, fill: "#6f9bb0", ambient: 0.9, fog: "#16292f" },
  nether: { name: "Nether", hour: 0.36, top: "#1d0605", low: "#6b1d12", sun: "#ff9a4a", power: 1.9, fill: "#c4573a", ambient: 1.15, fog: "#4d140d", red: true },
};
export const current = () => THEMES[document.documentElement.dataset.theme];

const TILE = 56;
let turning = false;

// Tiles that spread over the whole window from a point (cover), or go away from it (uncover). Drawn
// on a canvas a quarter of the window's size: clipping the page itself is far too slow in WebKit.
export function tiles(color, x, y, cover, ms) {
  const scale = 4, c = h("canvas", { width: Math.ceil(innerWidth / scale), height: Math.ceil(innerHeight / scale), "aria-hidden": "true" });
  Object.assign(c.style, { position: "fixed", left: 0, top: 0, width: c.width * scale + "px", height: c.height * scale + "px", zIndex: 101, imageRendering: "pixelated", pointerEvents: "none" });
  const g = c.getContext("2d"), T = TILE / scale, reach = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)), all = [];
  for (let ty = 0; ty < c.height; ty += T) for (let tx = 0; tx < c.width; tx += T) all.push([tx, ty, Math.hypot((tx + T / 2) * scale - x, (ty + T / 2) * scale - y) / reach * 0.68 + Math.random() * 0.1]);
  const paint = (t) => {
    g.clearRect(0, 0, c.width, c.height); g.fillStyle = color;
    for (const [tx, ty, start] of all) {
      let k = Math.min(1, Math.max(0, (t - start) / 0.22));
      k = cover ? 1 - (1 - k) ** 3 : 1 - k * k;
      const s = Math.round(T * k); if (s) g.fillRect(tx + ((T - s) >> 1), ty + ((T - s) >> 1), s, s);
    }
  };
  paint(0); document.body.append(c);
  return { gone: () => c.remove(), done: new Promise((done) => {
    let begin = 0;
    requestAnimationFrame(function step(now) { begin ||= now; const t = Math.min(1, (now - begin) / ms); paint(t); if (t < 1) requestAnimationFrame(step); else done(); });
    setTimeout(done, ms + 600);              // no frames, no waiting: the page may be out of sight
  }) };
}

export async function setTheme(name, x = innerWidth / 2, y = 0, save = true) {
  const root = document.documentElement;
  if (turning || root.dataset.theme === name) return;
  const change = () => { root.dataset.theme = name; mark(); emit("theme", name); };
  if (save) { setSetting("theme", name); blip(name); emit("ripple"); }
  if (!save || calm()) return change();
  turning = true;
  // The color of the new theme, asked from an element that already has it.
  const probe = h("i", { "data-theme": name, hidden: true }); document.body.append(probe);
  const color = getComputedStyle(probe).getPropertyValue("--bg").trim(); probe.remove();
  const over = tiles(color, x, y, true, 430);
  await over.done;
  change();
  await new Promise((d) => setTimeout(d, 40));       // the page is drawn anew under the tiles
  const away = tiles(color, x, y, false, 520); over.gone();
  await away.done;
  away.gone(); turning = false;
}

let needle, roll = () => {}, rolling = false;
const angle = new Spring(0, 90, 11);
// The dial in the corner: four times of day on a small sky, with the sun where it stands.
export function buildDial() {
  const dial = $("#sky-dial");
  needle = h("i.sun", { "aria-hidden": "true" });
  dial.append(h("span.horizon", { "aria-hidden": "true" }), needle, ...Object.entries(THEMES).map(([key, t]) => h("button", {
    role: "radio", title: t.name, "aria-label": t.name, "data-key": key, onclick: (e) => { const r = e.currentTarget.getBoundingClientRect(); setTheme(key, r.x + r.width / 2, r.y + r.height / 2); },
  })));
  dial.addEventListener("keydown", (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const keys = Object.keys(THEMES), next = keys[(keys.indexOf(document.documentElement.dataset.theme) + step + keys.length) % keys.length];
    dial.querySelector(`[data-key=${next}]`).focus();
    setTheme(next, innerWidth - 120, 24);
  });
  mark();
  angle.value = angle.target;
  roll = () => {                           // runs only while the sun moves
   if (rolling) return;
   rolling = true;
   let last = performance.now(), first = true;
   (function tick(now) {
    if (first || !angle.still) { first = false; angle.step((now - last) / 1000); needle.style.transform = `translate(${angle.value * 26 + 6}px, ${Math.sin(angle.value * 2.1 + 0.4) * -5}px) rotate(${angle.value * 90}deg)`; }
    last = now;
    if (first || !angle.still) requestAnimationFrame(tick); else rolling = false;
   })(last);
  };
  roll();
}
function mark() {
  const name = document.documentElement.dataset.theme;
  angle.target = Object.keys(THEMES).indexOf(name) + (angle.still ? 0.0001 : 0);
  for (const b of document.querySelectorAll("#sky-dial button")) { b.setAttribute("aria-checked", b.dataset.key === name); b.tabIndex = b.dataset.key === name ? 0 : -1; }
  roll();
}
