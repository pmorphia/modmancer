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

export function setTheme(name, x = innerWidth / 2, y = 0, save = true) {
  const root = document.documentElement;
  if (turning || root.dataset.theme === name) return;
  const change = () => { root.dataset.theme = name; mark(); emit("theme", name); };
  if (save) { setSetting("theme", name); blip(name); emit("ripple"); }
  if (!save || calm() || !document.startViewTransition) return change();
  turning = true;
  const columns = Math.ceil(innerWidth / TILE), rows = Math.ceil(innerHeight / TILE);
  const reach = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const tiles = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
    const cx = (c + 0.5) * TILE, cy = (r + 0.5) * TILE;
    tiles.push([cx, cy, Math.hypot(cx - x, cy - y) / reach * 0.72 + Math.random() * 0.1]);
  }
  const shape = (t) => {
    let path = "";
    for (const [cx, cy, start] of tiles) {
      const k = Math.min(1, Math.max(0, (t - start) / 0.18));
      if (!k) continue;
      const s = (TILE / 2 + 0.6) * (1 - (1 - k) ** 3);
      path += `M${(cx - s).toFixed(1)} ${(cy - s).toFixed(1)}h${(s * 2).toFixed(1)}v${(s * 2).toFixed(1)}h-${(s * 2).toFixed(1)}z`;
    }
    return `path("${path || "M0 0"}")`;
  };
  root.style.setProperty("--tiles", shape(0));
  const transition = document.startViewTransition(change);
  transition.ready.then(() => {
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / 950);
      root.style.setProperty("--tiles", shape(t));
      if (t < 1 && turning) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }).catch(() => {});
  transition.finished.finally(() => { turning = false; root.style.removeProperty("--tiles"); });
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
