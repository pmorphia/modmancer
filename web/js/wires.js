// Connecting: on the left what happens, on the right what can be done about it. Drag a wire from
// one side to the other; click a wire to cut it. The window stays open, so that you can draw many.
import { app, $, h, icon, on, animate, SOFT, blip, emit, calm } from "./util.js";
import * as mc from "./mc.js";
import * as E from "./editor.js";
import { tells, words, askedWords } from "./tells.js";
import { TYPES, isBlock, isKind } from "./components.js";

let state = null;
const NS = "http://www.w3.org/2000/svg";
const svg = (tag, props) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(props)) e.setAttribute(k, v); return e; };
const upper = (s) => s[0].toUpperCase() + s.slice(1);
const blocksWithWires = () => [...new Set(app.scene.links.flatMap((l) => [l.from, l.to]).filter((i) => i && isBlock(i)))];
const kindsWithWires = () => [...new Set(app.scene.links.map((l) => l.from).filter(isKind))];
const entry = (id) => { const d = E.describe(id); return d && [id, d.where ? `${d.name} at ${d.where}` : d.name]; };

// to: a component, a block, "functions", or "" for everything there is.
export function openWires(from, to = "", event = null) {
  state?.close();
  const a = E.describe(from), b = to && to !== "functions" && E.describe(to);
  // Drawn from the end to the start: turn it around when only that way makes sense.
  if (b && !Object.keys(a.type.out).length && Object.keys(b.type.out).length) [from, to] = [to, from];
  else if (b && !Object.keys(b.type.in).length && Object.keys(a.type.in).length && Object.keys(b.type.out).length) [from, to] = [to, from];
  const before = document.activeElement;
  const left = h("div.side_"), right = h("div.side_"), lines = svg("svg", { class: "lines", "aria-hidden": "true" }), hint = h("p.hint", { role: "status" });
  const box = h("div.wires.px", { role: "dialog", "aria-label": "Connect" }, h("div.sides", left, right, lines),
    h("footer", hint, h("button.ghost", { title: "The other way around", onclick: () => { if (state.to && state.to !== "functions") { [state.from, state.to] = [state.to, state.from]; state.armed = null; draw(); blip("turn"); } } }, icon("mirror"), "Swap"), h("button.solid", { onclick: () => close() }, "Done")));
  const shade = h("div.shade.clear", { onpointerdown: (e) => { if (e.target === shade) close(); } }, box);
  const key = (e) => {
    if (e.key === "Escape") { e.stopPropagation(); if (state.armed) { state.armed = null; mark(); } else close(); }
    else if ((e.ctrlKey || e.metaKey) && e.code === "KeyZ") { e.preventDefault(); e.stopPropagation(); e.shiftKey ? E.redo() : E.undo(); }
    else if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key) && e.target.classList?.contains("port")) {
      e.preventDefault();
      const list = [...(e.target.closest(".side_")).querySelectorAll(".port")], other = e.key === "ArrowLeft" ? left : e.key === "ArrowRight" ? right : null;
      (other ? other.querySelector(".port") : list[(list.indexOf(e.target) + (e.key === "ArrowDown" ? 1 : list.length - 1)) % list.length])?.focus();
    }
  };
  const resize = () => wire();
  function close() { if (!state) return; state = null; removeEventListener("keydown", key, true); removeEventListener("resize", resize); shade.remove(); blip("close"); before?.focus?.(); }
  state = { from, to, event, left, right, lines, hint, armed: null, close, box };
  for (const e of [left, right]) e.addEventListener("scroll", wire, { passive: true });
  addEventListener("keydown", key, true); addEventListener("resize", resize);
  $("#layer").append(shade); draw(); blip("dialog");
  if (!calm()) { animate(left, [{ transform: "translateX(-90px)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 420, easing: SOFT }); animate(right, [{ transform: "translateX(90px)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 420, easing: SOFT }); }
  const start = performance.now();
  (function settle(now) { if (!state) return; wire(); if (now - start < 480) requestAnimationFrame(settle); })(start);      // the ends move while the panels arrive
  (left.querySelector(`[data-event="${event}"]`) || left.querySelector(".port"))?.focus({ preventScroll: true });
  emit("wires");
}

const groupsOf = () => {
  const { from, to } = state, functions = { id: "", title: "Your functions", icon: "written_book", rows: E.functionList().map((f) => [f.id, f.name + "()", `${f.script}: ${askedWords(f.id)}`]) };
  const part = (id) => { const d = E.describe(id); return d && { id, title: d.where ? `${d.name} at ${d.where}` : d.name, icon: d.icon, rows: Object.entries(d.type.in).map(([k, l]) => [k, l]) }; };
  if (to === "functions") return [functions];
  if (to) return [part(to)].filter(Boolean);
  const used = (g) => app.scene.links.some((l) => l.from === from && l.to === g.id) ? 0 : 1;       // where wires lead already comes first
  return [functions, ...app.scene.components.filter((c) => c.id !== from && Object.keys(TYPES[c.type].in).length).map((c) => part(c.id)), ...blocksWithWires().filter((i) => i !== from).map(part)].sort((a, b) => used(a) - used(b));
};

function draw() {
  const { from, to, left, right } = state, a = E.describe(from);
  if (!a || (to && to !== "functions" && !E.describe(to))) return state.close();
  const choose = (value, options, set, label) => h("select", { "aria-label": label, onchange: (e) => { set(e.target.value); state.armed = null; draw(); blip("choose"); } }, options.map(([v, l]) => h("option", { value: v, selected: v === value }, l)));
  const sources = app.scene.components.filter((c) => Object.keys(TYPES[c.type].out).length || c.id === from).map((c) => [c.id, c.name]);
  for (const id of new Set([...blocksWithWires(), ...kindsWithWires(), ...(isBlock(from) || isKind(from) ? [from] : [])])) sources.push(entry(id));
  const targets = [["", "Everything"], ["functions", "Your functions"], ...app.scene.components.filter((c) => Object.keys(TYPES[c.type].in).length || c.id === to).map((c) => [c.id, c.name])];
  for (const id of new Set([...blocksWithWires(), ...(isBlock(to) ? [to] : [])])) targets.push(entry(id));
  const outs = Object.entries(a.type.out);
  const top = [left.scrollTop, right.scrollTop], held = document.activeElement?.dataset?.port;
  const sift = () => { const words = (state.sought || "").toLowerCase().split(/\s+/); for (const p of left.querySelectorAll(".port")) p.hidden = !words.every((w) => p.textContent.toLowerCase().includes(w)); wire(); };
  left.replaceChildren(h("h2", "When"), h("header", mc.iconOf(a.icon, 34), choose(from, sources, (v) => { state.from = v; state.sought = ""; }, "What happens")),
    outs.length > 8 && h("input.sift", { type: "search", value: state.sought || "", placeholder: `Find one of ${outs.length}`, "aria-label": "Find something that happens", spellcheck: false, oninput: (e) => { state.sought = e.target.value; sift(); } }),
    ...outs.map(([event, label]) => port("out", { event }, upper(label), "tells " + words(tells(from, event)))), !outs.length && h("p.note", `${a.name} sends no signals. Choose a trigger, a villager, a timer, or a block above.`));
  const groups = groupsOf();
  right.replaceChildren(h("h2", "Do"), h("header", to && to !== "functions" ? mc.iconOf(E.describe(to).icon, 34) : icon(to ? "scripts" : "components"), choose(to, targets, (v) => { state.to = v; }, "What is done")),
    ...groups.flatMap((g) => [groups.length > 1 && h("h3", mc.iconOf(g.icon, 22), g.title), ...g.rows.map(([action, label, small]) => port("in", { to: g.id, action }, label, small)),
      !g.rows.length && h("p.note", g.id ? `${g.title} cannot be told to do anything.` : "Functions of your scripts appear here."), !g.id && h("button.ghost", { onclick: () => { state.close(); emit("go", "scripts"); } }, icon("plus"), "Write a script")]).filter(Boolean));
  for (const e of [left, right]) for (const n of [...e.childNodes]) if (n.nodeType === 3) n.remove();
  [left.scrollTop, right.scrollTop] = top;
  if (held) state.box.querySelector(`[data-port="${CSS.escape(held)}"]`)?.focus({ preventScroll: true });
  mark(); sift();
}

function port(side, end, label, small) {
  const id = side === "out" ? "out:" + end.event : `in:${end.to}:${end.action}`;
  const e = h("button.port." + side, { "data-port": id, "data-event": end.event || "" }, h("span", label, small && h("small", small)), h("i"));
  Object.assign(e, { side, end });
  e.addEventListener("pointerdown", (d) => { if (d.button === 0) pull(e, d); });
  // Without a mouse: Enter on one side, then on the other.
  e.addEventListener("click", (c) => { if (c.detail === 0) press(e); });
  if (side === "out") { e.takes = (t) => t.startsWith("script:"); }
  return e;
}
const portOf = (id) => state.box.querySelector(`[data-port="${CSS.escape(id)}"]`);
const linkOf = (a, b) => { const [o, i] = a.side === "out" ? [a, b] : [b, a]; return { from: state.from, event: o.end.event, to: i.end.to, action: i.end.action }; };
function press(e) {
  const armed = state.armed && portOf(state.armed);
  if (!armed || armed.side === e.side) { state.armed = armed === e ? null : e.dataset.port; blip(state.armed ? "spool" : "close"); mark(); return; }
  state.armed = null; join(armed, e, true);
}
function join(a, b, toggle) {
  const l = linkOf(a, b);
  if (E.linked(l)) { if (toggle) E.unlink(l); else blip("nothing"); } else { state.fresh = JSON.stringify(l); E.link(l.from, l.event, l.to, l.action); }
  mark();
}

function pull(e, down) {
  down.preventDefault(); e.focus({ preventScroll: true });
  const armed = state.armed && portOf(state.armed);
  if (armed && armed.side !== e.side) return press(e);
  let moved = false, under = null;
  const move = (m) => {
    if (!state) return up(m);
    if (!moved) { if (Math.hypot(m.clientX - down.clientX, m.clientY - down.clientY) < 5) return; moved = true; blip("spool"); state.armed = null; mark(e.side); }
    const t = document.elementFromPoint(m.clientX, m.clientY)?.closest?.(".port"), now = t && t.side !== e.side ? t : null;
    if (now !== under) { under?.classList.remove("over"); now?.classList.add("over"); under = now; if (now) blip("notch"); }
    const r = state.lines.getBoundingClientRect(), p = under ? dot(under) : [m.clientX - r.x, m.clientY - r.y];
    state.loose = e.side === "out" ? [dot(e), p] : [p, dot(e)];
    wire();
  };
  const up = () => {
    removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", up);
    if (!state) return;
    state.loose = null; under?.classList.remove("over");
    if (!moved) return press(e);
    mark();
    if (under) join(e, under); else { blip("unplug"); wire(); }
  };
  addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("pointercancel", up);
}

const dot = (e) => { const r = e.querySelector("i").getBoundingClientRect(), o = state.lines.getBoundingClientRect(); return [r.x + r.width / 2 - o.x, r.y + r.height / 2 - o.y]; };
const curve = ([x0, y0], [x1, y1]) => { const k = Math.max(40, Math.abs(x1 - x0) * 0.5); return `M${x0} ${y0}C${x0 + k} ${y0} ${x1 - k} ${y1} ${x1} ${y1}`; };
function wire() {
  if (!state) return;
  const { lines, from, left, right } = state, out = [], view = left.parentElement.getBoundingClientRect(), o = lines.getBoundingClientRect();
  // Ends that are scrolled away stay at the edge of their panel.
  const within = (p) => [p[0], Math.min(view.bottom - o.y - 6, Math.max(view.top - o.y + 6, p[1]))];
  for (const l of app.scene.links) {
    if (l.from !== from) continue;
    const a = portOf("out:" + l.event), b = portOf(`in:${l.to}:${l.action}`);
    if (!a || !b || a.hidden) continue;
    const d = curve(within(dot(a)), within(dot(b))), g = svg("g", { class: (l.to ? "wire" : "wire call") + (dot(b)[1] > view.bottom - o.y || dot(b)[1] < view.top - o.y ? " away" : "") });
    g.append(svg("path", { d, class: "hit" }), svg("path", { d, class: "rim" }), svg("path", { d, class: "core" }));
    g.addEventListener("click", () => E.unlink(l));
    const t = svg("title", {}); t.textContent = "Click to cut this wire"; g.prepend(t);
    if (state.fresh === JSON.stringify(l) && !calm()) { state.fresh = null; for (const p of g.querySelectorAll(".rim, .core")) requestAnimationFrame(() => { if (!p.isConnected) return; const n = p.getTotalLength(); p.animate([{ strokeDasharray: `${n} ${n}`, strokeDashoffset: n * 0.35, strokeWidth: 9 }, { strokeDasharray: `${n} ${n}`, strokeDashoffset: 0 }], { duration: 380, easing: "ease-out" }); }); }
    out.push(g);
  }
  if (state.loose) out.push(svg("path", { d: curve(...state.loose), class: "loose" }));
  lines.replaceChildren(...out);
}
// Shows which ends are used, and which ones wait for a wire.
function mark(pulling) {
  if (!state) return;
  const wants = pulling || (state.armed && portOf(state.armed)?.side), mine = app.scene.links.filter((l) => l.from === state.from);
  let away = 0;
  for (const l of mine) if (!portOf(`in:${l.to}:${l.action}`)) away++;
  for (const e of state.box.querySelectorAll(".port")) {
    e.classList.toggle("armed", e.dataset.port === state.armed);
    e.classList.toggle("waits", !!wants && e.side !== wants);
    e.classList.toggle("used", mine.some((l) => e.side === "out" ? l.event === e.end.event : l.to === e.end.to && l.action === e.end.action));
  }
  state.hint.textContent = state.armed ? `Now choose something ${wants === "out" ? "on the right" : "on the left"}` : away ? `${away} more ${away === 1 ? "wire leads" : "wires lead"} elsewhere: choose Everything on the right` : mine.length ? "Click a wire to cut it" : "Drag from the left to the right";
}
on("scene", () => { if (state) draw(); });
