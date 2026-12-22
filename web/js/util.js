// Small things every part of the editor uses: requests to the host, elements, icons, springs,
// messages, menus, and sounds.

import { blip, placed, broken } from "./sounds.js";
export { blip, placed, broken };

const token = new URLSearchParams(location.search).get("t") || "";

// `patience`: seconds until the request counts as lost.
export async function api(method, body = {}, patience = 0) {
  let response;
  try {
    response = await fetch("/api/" + method, { method: "POST", headers: { "x-modmancer-token": token }, body: JSON.stringify(body), signal: patience ? AbortSignal.timeout(patience * 1000) : undefined });
  } catch {
    throw new Error("Modmancer's host stopped. Start `modmancer` again; everything you saved is in the project.");
  }
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "the host could not do that");
  if (/^(scene|script|file\/(write|upload|delete|rename)|sound|project\/(about|open|new))/.test(method)) emit("written", method);
  return data;
}
export const projectUrl = (path) => `/project/${token}/${path.split("/").map(encodeURIComponent).join("/")}`;
export const gameUrl = (path) => `/game/${token}/${path}`;

// Everything open at the moment. Parts tell each other about changes with on() and emit().
export const app = { info: null, project: null, scene: null, settings: {}, tab: "editor" };
const listeners = {};
export const on = (name, f) => { (listeners[name] ||= []).push(f); };
export const emit = (name, ...data) => { for (const f of listeners[name] || []) f(...data); };

export function setSetting(key, value) {
  app.settings[key] = value;
  api("settings", { key, value }).catch((e) => toast(e.message, "bad"));
  emit("setting", key, value);
}

// h("button.solid", { onclick }, "Text", child)
export function h(kind, props, ...children) {
  const [tag, ...classes] = kind.split(".");
  const e = document.createElement(tag || "div");
  if (classes.length) e.className = classes.join(" ");
  if (props instanceof Node || typeof props !== "object" || props === null || Array.isArray(props)) { children.unshift(props); props = {}; }
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith("aria-") && value !== undefined && value !== null) { e.setAttribute(key, value); continue; }
    if (value === undefined || value === false || value === null) continue;
    if (key === "class") { for (const c of value.split(" ")) if (c) e.classList.add(c); }
    else if (key.startsWith("on")) e.addEventListener(key.slice(2), value);
    else if (key === "style" && typeof value === "object") for (const [k, v] of Object.entries(value)) k.startsWith("--") ? e.style.setProperty(k, v) : (e.style[k] = v);
    else if (key in e && key !== "list" && key !== "role") e[key] = value;
    else e.setAttribute(key, value === true ? "" : value);
  }
  for (const c of children.flat(3)) if (c !== null && c !== undefined && c !== false) e.append(c);
  return e;
}
export const $ = (s, root = document) => root.querySelector(s);
export const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
export const lerp = (a, b, t) => a + (b - a) * t;
export const pretty = (id) => id.replace(/^.*:/, "").split(/[_/]/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
export const calm = () => app.settings.motion === "calm" || matchMedia("(prefers-reduced-motion: reduce)").matches;

export function debounce(f, wait) {
  let timer;
  const g = (...a) => { clearTimeout(timer); timer = setTimeout(() => { timer = 0; f(...a); }, wait); };
  g.now = (...a) => { clearTimeout(timer); timer = 0; return f(...a); };
  g.waiting = () => !!timer;
  return g;
}

// A color of the theme. Asking the page for it is slow, so it is asked once for each theme.
let tints = {};
on("theme", () => { tints = {}; }); on("look", () => { tints = {}; });
export const tint = (name) => tints[name] ||= getComputedStyle(document.documentElement).getPropertyValue(name).trim();

// Icons, drawn on an 11 by 11 grid like the textures they work on.
const GRIDS = {
  editor: "...........|.....#.....|...##.##...|.##.....##.|.#.#...#.#.|.#..#.#..#.|.#...#...#.|.#...#...#.|.##..#..##.|...##.##...|.....#.....",
  scripts: "...........|.####......|.#..######.|.#.......#.|.####....#.|.#..######.|.#..#......|.#..######.|.#.......#.|.#########.|...........",
  resources: "...........|..#######..|.#.......#.|.#.##.#..#.|.#.##....#.|.#....##.#.|.#.#..##.#.|.#.....##..|.#...##....|..###......|...........",
  mod: ".....#.....|..#.###.#..|.#########.|..##...##..|.##.....##.|###.....###|.##.....##.|..##...##..|.#########.|..#.###.#..|.....#.....",
  play: "...........|...#.......|...###.....|...#####...|...#######.|...########|...#######.|...#####...|...###.....|...#.......|...........",
  stop: "...........|...........|..#######..|..#######..|..#######..|..#######..|..#######..|..#######..|..#######..|...........|...........",
  select: ".#.........|.##........|.###.......|.####......|.#####.....|.######....|.#######...|.####......|.#..##.....|....##.....|.....##....",
  build: "...........|.######....|.#....##...|.#....#.#..|.#....#..#.|.######..#.|..#...#..#.|...#...#.#.|....######.|...........|...........",
  box: "##.##.##.##|#.........#|...........|#.........#|#.........#|...........|#.........#|#.........#|...........|#.........#|##.##.##.##",
  brush: ".........##|........###|.......###.|......###..|.....###...|...#.##....|..###......|.####......|.####......|###........|...........",
  line: ".........##|.........##|........#..|.......#...|......#....|.....#.....|....#......|...#.......|..#........|##.........|##.........",
  extrude: ".....#.....|....###....|...#####...|.....#.....|.....#.....|...........|.#########.|.#.......#.|.#.......#.|.#.......#.|.#########.",
  wire: ".##........|####.......|####.......|.##........|...#.......|....###....|.......#...|........##.|.......####|.......####|........##.",
  turn: "...####...#|..#....#.##|.#......###|.#.....####|.#.........|.#.........|.#........#|.#.......#.|..#.....#..|...#####...|...........",
  turnback: "#...####...|##.#....#..|###......#.|####.....#.|.........#.|.........#.|#........#.|.#.......#.|..#.....#..|...#####...|...........",
  tip: "...####....|..#....#...|.#......#..|.#....#.#.#|.......###.|........#..|.####......|.####......|.####......|.####......|...........",
  undo: "...........|...#.......|..##.......|.########..|..##.....#.|...#.....#.|.........#.|.........#.|...#####...|...........|...........",
  redo: "...........|.......#...|.......##..|..########.|.#.....##..|.#.....#...|.#.........|.#.........|...#####...|...........|...........",
  components: "...........|.####.####.|.#..#.#..#.|.#..#.#..#.|.####.####.|...........|.####...#..|.#..#..###.|.#..#.#####|.####..###.|........#..",
  blocks: "...........|.....#.....|...#####...|.#########.|.#.#####.#.|.#...#...#.|.#...#...#.|.#...#...#.|..##.#.##..|....###....|...........",
  items: "........##.|.......####|......####.|.....####..|....####...|.#.####....|.#####.....|..###......|.#####.....|##..##.....|#..........",
  variables: "...........|...##.##...|..#.....#..|..#.....#..|..#..#..#..|.#..###..#.|..#..#..#..|..#.....#..|..#.....#..|...##.##...|...........",
  shield: "...........|.#########.|.#...#...#.|.#...#...#.|.#...#...#.|.#########.|.#...#...#.|..#..#..#..|..#..#..#..|...#.#.#...|....###....",
  reset: "...........|....####.#.|..##....##.|.##....###.|.#.........|.#.........|.#.......#.|.##.....##.|..##...##..|...#####...|...........",
  bolt: "......###..|.....###...|....###....|...###.....|..#######..|.....###...|....###....|...###.....|...##......|..##.......|..#........",
  fit: "####...####|#.........#|#.........#|#..#####..#|...#####...|...#####...|...#####...|#..#####..#|#.........#|#.........#|####...####",
  tidy: "...........|######.....|######.....|...........|#########..|#########..|...........|####.......|####.......|...........|...........",
  search: "...........|..####.....|.#....#....|.#....#....|.#....#....|.#....#....|..####.....|......#....|.......##..|........##.|...........",
  plus: "...........|.....#.....|.....#.....|.....#.....|.....#.....|.#########.|.....#.....|.....#.....|.....#.....|.....#.....|...........",
  close: "...........|.#.......#.|..#.....#..|...#...#...|....#.#....|.....#.....|....#.#....|...#...#...|..#.....#..|.#.......#.|...........",
  trash: "...........|....###....|.#########.|...........|..#######..|..#.#.#.#..|..#.#.#.#..|..#.#.#.#..|..#.#.#.#..|..#######..|...........",
  copy: "...........|.######....|.#....#....|.#..######.|.#..#....#.|.#..#....#.|.####....#.|....#....#.|....#....#.|....######.|...........",
  help: "...........|...#####...|..##...##..|..##...##..|.......##..|......##...|.....##....|.....##....|...........|.....##....|.....##....",
  pencil: "........#..|.......###.|......#.###|.....#..##.|....#..##..|...#..##...|..#..##....|.#..##.....|.####......|.##........|...........",
  eraser: "...........|......###..|.....#...#.|....#.....#|...###...#.|..#####.#..|.#..#####..|.#...###...|..#..##....|...##......|.##########",
  fill: "...#.......|...##......|..#..#.....|.#....#....|#......#...|##########.|.#######..#|..#####...#|...###....#|....#......|...........",
  pick: "........##.|.......####|.....#.####|......###..|.....####..|....#..#.#.|...#..#....|..#..#.....|.#..#......|.###.......|...........",
  rect: "...........|.#########.|.#.......#.|.#.......#.|.#.......#.|.#.......#.|.#.......#.|.#.......#.|.#.......#.|.#########.|...........",
  circle: "...........|...#####...|..#.....#..|.#.......#.|.#.......#.|.#.......#.|.#.......#.|.#.......#.|..#.....#..|...#####...|...........",
  shade: "...........|.....##....|....####...|....####...|...##.###..|...#.#.##..|..#.#.#.##.|..##.#.###.|..#.#.#.##.|...##.###..|....####...",
  move: ".....#.....|....###....|.....#.....|.....#.....|.#...#...#.|###########|.#...#...#.|.....#.....|.....#.....|....###....|.....#.....",
  sound: ".......#...|......##...|.....###..#|.#######.#.|.#######..#|.#######.#.|.#######..#|.#######.#.|.....###..#|......##...|.......#...",
  code: "...........|...#...#...|..#.....#..|.#.......#.|#.........#|#.........#|.#.......#.|..#.....#..|...#...#...|...........|...........",
  file: ".#######...|.#.....##..|.#.....###.|.#.......#.|.#.......#.|.#.......#.|.#.......#.|.#.......#.|.#.......#.|.#########.|...........",
  import: ".....#.....|.....#.....|.....#.....|..#..#..#..|...#.#.#...|....###....|.....#.....|#.........#|#.........#|#.........#|###########",
  eye: "...........|...........|...#####...|..#.....#..|.#..###..#.|#...###...#|.#..###..#.|..#.....#..|...#####...|...........|...........",
  mirror: ".....#.....|...........|.##..#..##.|.###...###.|.####.####.|.####.####.|.####.####.|.###...###.|.##..#..##.|...........|.....#.....",
  arrow: "...........|.......#...|.......##..|.......###.|.##########|.##########|.......###.|.......##..|.......#...|...........|...........",
};
export function icon(name, title) {
  const rows = GRIDS[name].split("|");
  let path = "";
  rows.forEach((row, y) => { for (const m of row.matchAll(/#+/g)) path += `M${m.index} ${y}h${m[0].length}v1h-${m[0].length}z`; });
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("viewBox", "0 0 11 11");
  s.setAttribute("class", "icon");
  s.setAttribute("shape-rendering", "crispEdges");
  title ? s.setAttribute("aria-label", title) : s.setAttribute("aria-hidden", "true");
  s.innerHTML = `<path d="${path}"/>`;
  return s;
}

// A number that moves like something with weight.
export class Spring {
  constructor(value, stiffness = 180, damping = 20) { this.value = this.target = value; this.speed = 0; this.k = stiffness; this.d = damping; }
  step(dt) {
    if (calm()) { this.value = this.target; this.speed = 0; return this.value; }
    for (let left = Math.min(dt, 0.1); left > 0; left -= 0.008) {
      const t = Math.min(left, 0.008);
      this.speed += ((this.target - this.value) * this.k - this.speed * this.d) * t;
      this.value += this.speed * t;
    }
    return this.value;
  }
  get still() { return Math.abs(this.target - this.value) < 0.001 && Math.abs(this.speed) < 0.001; }
}

// Steps of a spring as a CSS easing, for the animations the browser runs.
function easing(stiffness, damping) {
  const s = new Spring(0, stiffness, damping), out = [];
  s.target = 1;
  for (let i = 0; i <= 30; i++) {
    out.push(s.value.toFixed(3));
    for (let left = 1 / 30 * 0.9; left > 0; left -= 0.008) { s.speed += ((1 - s.value) * s.k - s.speed * s.d) * 0.008; s.value += s.speed * 0.008; }
  }
  out[30] = "1";
  return `linear(${out.join(",")})`;
}
export const SPRING = easing(170, 17), SOFT = easing(120, 22);

export function animate(e, frames, options = {}) {
  return e.animate(frames, { duration: calm() ? 1 : options.duration || 500, easing: options.easing || SPRING, fill: options.fill || "none", delay: calm() ? 0 : options.delay || 0 });
}

// Children arrive one after another.
export function cascade(children, from = "translateY(10px)") {
  [...children].slice(0, 24).forEach((c, i) => animate(c, [{ opacity: 0, transform: from }, { opacity: 1, transform: "none" }], { delay: i * 18, duration: 420, fill: "backwards" }));
}

export function toast(text, kind = "") {
  const e = h("div.toast.px", { class: kind }, text);
  if (kind) e.classList.add(kind);
  $("#toasts").append(e);
  animate(e, [{ transform: "translateY(40px) scale(.9)", opacity: 0 }, { transform: "none", opacity: 1 }]);
  setTimeout(() => {
    const a = animate(e, [{ transform: "none", opacity: 1 }, { transform: "translateX(60px)", opacity: 0 }], { duration: 260, easing: "ease-in", fill: "forwards" });
    a.onfinish = () => e.remove();
  }, kind === "bad" ? 7000 : 3200);
  blip(kind === "bad" ? "bad" : kind === "good" ? "good" : "note");
}

// A small panel at a point, closed by a click elsewhere or Escape. Returns the closing function.
export function popover(x, y, content, onclose) {
  closePopover();
  const e = h("div.popover.px", { role: "dialog" }, content);
  $("#layer").append(e); blip("menu");
  const r = e.getBoundingClientRect();
  const left = clamp(x, 8, innerWidth - r.width - 8), top = y + r.height > innerHeight - 8 ? Math.max(8, y - r.height) : y;
  Object.assign(e.style, { left: left + "px", top: top + "px", transformOrigin: `${x - left}px ${y - top}px` });
  animate(e, [{ transform: "scale(.7)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 380 });
  const before = document.activeElement;
  const away = (event) => { if (!e.contains(event.target)) close(); };
  const key = (event) => { if (event.key === "Escape") { event.stopPropagation(); close(); } };
  const close = () => {
    if (open !== close) return;
    open = null; blip("close");
    removeEventListener("pointerdown", away, true); removeEventListener("keydown", key, true);
    e.remove();
    before?.focus?.();
    onclose?.();
  };
  open = close;
  addEventListener("keydown", key, true);
  setTimeout(() => addEventListener("pointerdown", away, true));
  $("input, select, button", e)?.focus();
  return close;
}
let open = null;
export const closePopover = () => open?.();

// menu(x, y, [["Label", action, "icon"], null, ...])
export function menu(x, y, entries, title) {
  const close = popover(x, y, h("div.menu", { role: "menu" }, title && h("h4", title), entries.map((entry) => entry === null ? h("hr") :
    h("button", { role: "menuitem", onclick: () => { close(); entry[1](); } }, entry[2] && icon(entry[2]), entry[0]))));
  return close;
}

// Asks for a few values. fields: [{ key, label, value, options, hint }]
export function ask(title, fields, action, extra) {
  return new Promise((done) => {
    const inputs = {}, rows = {};
    const problem = h("p.problem", { hidden: true });
    const form = h("form.dialog.px", { role: "dialog", "aria-label": title },
      h("h2", title), extra,
      fields.map((f) => rows[f.key] = h("label", h("span", f.label),
        inputs[f.key] = f.options ? h("select", f.options.map((o) => h("option", { value: o[0] ?? o, selected: (o[0] ?? o) === f.value }, o[1] ?? o)))
          : h("input", { value: f.value ?? "", type: f.type || "text", step: f.step, spellcheck: false, autocomplete: "off", placeholder: f.placeholder || "" }),
        f.hint && h("small", f.hint))), problem,
      h("footer", h("button.ghost", { type: "button", onclick: () => finish(null) }, "Cancel"), h("button.solid", { type: "submit" }, action)));
    const shade = h("div.shade", { onpointerdown: (e) => e.target === shade && finish(null) }, form);
    const key = (e) => { if (e.key === "Escape") { e.stopPropagation(); finish(null); } };
    const finish = (value) => { removeEventListener("keydown", key, true); shade.remove(); if (value === null) blip("close"); done(value); };
    // A field can depend on the others: `when` gets their values.
    const fit = () => { for (const f of fields) if (f.when) rows[f.key].hidden = !f.when(Object.fromEntries(fields.map((g) => [g.key, inputs[g.key].value]))); };
    form.addEventListener("change", fit); fit();
    form.onsubmit = async (e) => {
      e.preventDefault();
      const values = Object.fromEntries(fields.map((f) => [f.key, inputs[f.key].type === "number" ? Number(inputs[f.key].value) : inputs[f.key].value]));
      for (const f of fields) {
        const wrong = f.check?.(values[f.key], values);
        if (wrong) { problem.textContent = wrong; problem.hidden = false; inputs[f.key].focus(); animate(form, [{ transform: "translateX(-8px)" }, { transform: "none" }]); return; }
      }
      finish(values);
    };
    addEventListener("keydown", key, true);
    $("#layer").append(shade); blip("dialog");
    animate(form, [{ transform: "translateY(34px)", opacity: 0 }, { transform: "none", opacity: 1 }]);
    (form.querySelector("input, select") || form.querySelector(".solid")).focus();
  });
}
export const confirm = (title, text, action) => ask(title, [], action, h("p", text)).then((v) => v !== null);

export const typing = (e = document.activeElement) => !!e && (e.matches?.("input, textarea, select, [contenteditable=true]") || !!e.closest?.(".cm-editor, .blocklyWidgetDiv"));

export const COLORS = { 0: "#000000", 1: "#0000aa", 2: "#00aa00", 3: "#00aaaa", 4: "#aa0000", 5: "#aa00aa", 6: "#ffaa00", 7: "#aaaaaa", 8: "#555555", 9: "#5555ff", a: "#55ff55", b: "#55ffff", c: "#ff5555", d: "#ff55ff", e: "#ffff55", f: "#ffffff" };
// "&cRed &lbold" as pieces with their looks.
export function styled(text) {
  const out = [];
  let look = { color: COLORS.f }, piece = "";
  const push = () => { if (piece) out.push({ ...look, text: piece }); piece = ""; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i + 1];
    if (text[i] !== "&" || c === undefined) { piece += text[i]; continue; }
    i++;
    if (c === "&") piece += "&";
    else if (COLORS[c]) { push(); look = { color: COLORS[c] }; }
    else if (c === "r") { push(); look = { color: COLORS.f }; }
    else if ("lonmk".includes(c)) { push(); look = { ...look, [{ l: "bold", o: "italic", n: "under", m: "strike", k: "odd" }[c]]: true }; }
    else piece += "&" + c;
  }
  push();
  return out;
}
