// Sidebars take the width you give them: drag their edge, or double-click it for the usual size.
// The edges are found by where the pointer is, so panels can redraw themselves freely.
import { app, $, h, on, setSetting, clamp, calm, animate, blip } from "./util.js";

// what, which edge, its CSS variable, smallest, and the most it may take of the window
const EDGES = [
  ["#library", "left", "--library", 200, 0.5], ["#inspector", "right", "--inspector", 220, 0.45],
  ["#script-list", "right", "--scripts", 130, 0.35], ["#code", "left", "--code-pane", 200, 0.6],
  ["#file-list", "right", "--files", 130, 0.35], [".studio .side", "left", "--studio", 220, 0.45],
  ["#console", "top", "--console", 110, 0.8],
];
const root = document.documentElement, REACH = 7;
const grip = h("div", { id: "grip", hidden: true });
document.body.append(grip);
let held = null, near = null;

const limit = ([, edge, , least, most], n) => Math.round(clamp(n, least, Math.max(least, (edge === "top" ? innerHeight : innerWidth) * most)));
const sizes = () => app.settings.sizes || {};
function apply() {
  for (const e of EDGES) { const n = sizes()[e[2]]; n ? root.style.setProperty(e[2], limit(e, n) + "px") : root.style.removeProperty(e[2]); }
}
on("ready", apply); addEventListener("resize", (e) => { if (e.isTrusted) apply(); });

function find(x, y) {
  if ($("#layer").children.length) return null;                 // a dialog or menu is open
  for (const e of EDGES) {
    const panel = document.querySelector(e[0]), box = panel?.getBoundingClientRect();
    if (!box?.width || getComputedStyle(panel).visibility === "hidden") continue;
    if (e[0] !== "#console") { const c = $("#console"); if (!c.hidden && y > c.getBoundingClientRect().top - REACH) continue; }
    const off = e[1] === "top" ? y - box.top : e[1] === "left" ? x - box.left : box.right - x;     // negative: outside the panel
    const inside = e[1] === "top" ? x >= box.left && x <= box.right : y >= box.top && y <= box.bottom;
    if (inside && off >= -REACH && off <= 4) return { edge: e, box };
  }
  return null;
}
function show(at) {
  if (!at) { grip.hidden = true; root.classList.remove("sizing-x", "sizing-y"); return; }
  const box = document.querySelector(at.edge[0]).getBoundingClientRect(), top = at.edge[1] === "top";
  grip.hidden = false; grip.classList.toggle("flat", top);
  Object.assign(grip.style, top ? { left: box.left + "px", top: box.top - 2 + "px", width: box.width + "px", height: "4px" }
    : { left: (at.edge[1] === "left" ? box.left : box.right) - 2 + "px", top: box.top + "px", width: "4px", height: box.height + "px" });
  root.classList.toggle("sizing-x", !top); root.classList.toggle("sizing-y", top);
}
const keep = (name, n) => { const all = { ...sizes() }; n ? all[name] = n : delete all[name]; setSetting("sizes", all); };
const told = () => dispatchEvent(new Event("resize"));          // Blockly, the canvas, and the tabs measure again

addEventListener("pointermove", (e) => {
  if (held) {
    e.stopPropagation(); e.preventDefault();
    const way = held.edge[1] === "right" ? 1 : -1, moved = held.edge[1] === "top" ? e.clientY - held.y : e.clientX - held.x;
    const n = limit(held.edge, held.size + moved * way);
    if (n === held.now) return;
    if (Math.abs(n - held.ticked) >= 24) { held.ticked = n; blip("notch", 0.7 + n / 900); }
    held.now = n;
    root.style.setProperty(held.edge[2], n + "px");
    if (!held.waiting) { held.waiting = true; requestAnimationFrame(() => { if (held) held.waiting = false; told(); show(held || near); }); }
    return;
  }
  if (e.buttons || e.pointerType === "touch") return;
  const at = find(e.clientX, e.clientY);
  if (at?.edge !== near?.edge) { near = at; show(at); }
}, true);
addEventListener("pointerdown", (e) => {
  if (e.button !== 0) return;
  const at = find(e.clientX, e.clientY);
  if (!at) return;
  e.stopPropagation(); e.preventDefault();
  const size = at.edge[1] === "top" ? at.box.height : at.box.width;
  held = { edge: at.edge, x: e.clientX, y: e.clientY, size, now: size, ticked: size };
  near = at; show(at); grip.classList.add("held"); blip("lift");
  grip.setPointerCapture?.(e.pointerId);
}, true);
function drop() {
  if (!held) return;
  const { edge, now, size } = held;
  held = null; grip.classList.remove("held");
  if (now !== size) { keep(edge[2], now); blip("drop"); }
  told();
}
addEventListener("pointerup", (e) => { if (held) { e.stopPropagation(); drop(); } }, true);
addEventListener("pointercancel", drop, true); addEventListener("blur", drop);
addEventListener("mousedown", (e) => { if (held) { e.stopPropagation(); e.preventDefault(); } }, true);      // Blockly listens to these
addEventListener("dblclick", (e) => {
  const at = find(e.clientX, e.clientY);
  if (!at) return;
  e.stopPropagation();
  root.style.removeProperty(at.edge[2]); keep(at.edge[2], 0); blip("off"); told();
  if (!calm()) animate(grip, [{ transform: "scaleX(3)" }, { transform: "none" }]);
  show(at);
}, true);
