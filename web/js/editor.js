// Editing the scene: changes that can be undone, the tools, the hotbar, and the keyboard.
import * as THREE from "three";
import { TransformControls } from "../vendor/TransformControls.js";
import { app, api, $, h, icon, on, emit, toast, menu, blip, placed, broken, tint, debounce, clamp, typing, pretty, animate, closePopover } from "./util.js";
import * as mc from "./mc.js";
import * as W from "./world.js";
import * as S from "./stage.js";
import { TYPES, defaults } from "./components.js";
import { Outline } from "./outline.js";

const { canvas } = W;
const TONES = { select: 0.8, build: 0.9, box: 1, brush: 1.1, line: 1.2, extrude: 1.3, wire: 1.45 };

// Changes ----------------------------------------------------------------------------------

const past = [], future = [];
let recording = null;
const parts = () => JSON.stringify({ components: app.scene.components, links: app.scene.links, content: app.scene.content });

export const save = debounce(async () => {
  if (!app.scene) return;
  const mark = $("#saved");
  try {
    const { palette, blocks } = W.saveBlocks();
    const answer = await api("scene/save", { scene: { ...app.scene, version: 1, palette, blocks } }, 30);
    app.problems = answer.problems;
    mark.textContent = answer.problems.length ? `Saved, ${answer.problems.length} to fix` : "Saved";
    mark.classList.toggle("bad", !!answer.problems.length);
    mark.title = answer.problems.map((p) => p.message).join("\n");
    emit("problems");
  } catch (e) { mark.textContent = "Not saved"; mark.classList.add("bad"); toast(e.message, "bad"); }
}, 700);
const touched = () => { $("#saved").textContent = "…"; save(); };

export function begin() { recording ||= { before: parts(), blocks: new Map() }; }
export function finish() {
  if (!recording) return false;
  const r = recording, after = parts();
  recording = null;
  const blocks = [...r.blocks].filter(([, [old, now]]) => old !== now);
  if (r.before === after && !blocks.length) return false;
  past.push({ before: r.before, after, blocks });
  if (past.length > 300) past.shift();
  future.length = 0;
  S.sync(); touched(); emit("scene");
  return true;
}
export function change(f) { begin(); const out = f(); finish(); return out; }
function replay(entry, back) {
  Object.assign(app.scene, JSON.parse(back ? entry.before : entry.after));
  for (const [key, [old, now]] of entry.blocks) W.setBlock(...key.split(",").map(Number), back ? old : now);
  S.sync(); touched(); emit("scene"); emit("selection");
}
export function undo() { if (recording) return; const e = past.pop(); if (!e) { blip("nothing"); return toast("Nothing to undo"); } future.push(e); replay(e, true); blip("undo"); }
export function redo() { if (recording) return; const e = future.pop(); if (!e) { blip("nothing"); return toast("Nothing to redo"); } past.push(e); replay(e, false); blip("redo"); }
export const forget = () => { past.length = future.length = 0; recording = null; };

function putOne(x, y, z, state) {
  if (y < 0) return;
  const key = `${x},${y},${z}`, old = W.getBlock(x, y, z), kept = recording.blocks.get(key);
  if (old === state) return;
  recording.blocks.set(key, [kept ? kept[0] : old, state]);
  W.setBlock(x, y, z, state);
}
const FLIP = { x: { east: "west", west: "east" }, z: { north: "south", south: "north" } };
function flip(state, axis) {
  if (!state) return state;
  const { id, props } = mc.parseState(state), out = {};
  for (const [k, v] of Object.entries(props)) out[FLIP[axis][k] || k] = k === "facing" ? FLIP[axis][v] || v : k === "hinge" ? { left: "right", right: "left" }[v] : k === "shape" ? v.replace(/left|right/, (m) => ({ left: "right", right: "left" })[m]) : v;
  return mc.formatState(id, out);
}
// Changes blocks, with their mirror images and the fences beside them.
function put(cells, stateOf) {
  const touchedCells = [];
  const one = (x, y, z, s) => { putOne(x, y, z, s); touchedCells.push([x, y, z]); };
  for (const [x, y, z] of cells) {
    const s = typeof stateOf === "function" ? stateOf(x, y, z) : stateOf;
    if (s === undefined) continue;
    one(x, y, z, s);
    if (settings.mirrorX) one(-x, y, z, flip(s, "x"));
    if (settings.mirrorZ) one(x, y, -z, flip(s, "z"));
    if (settings.mirrorX && settings.mirrorZ) one(-x, y, -z, flip(flip(s, "x"), "z"));
  }
  if (touchedCells.length < 3000) for (const [x, y, z] of touchedCells) for (const [dx, dy, dz] of [[0, 0, 0], ...mc.DIR_LIST]) connect(x + dx, y + dy, z + dz);
}
const SIDES = { north: [0, 0, -1], south: [0, 0, 1], west: [-1, 0, 0], east: [1, 0, 0] };
function connect(x, y, z) {               // fences, panes, and walls reach for their neighbors
  const s = W.getBlock(x, y, z);
  if (!s || !/fence|pane|bars|_wall\b|_wall\[/.test(s) || /gate/.test(s)) return;
  const { id, props } = mc.parseState(s), wall = id.endsWith("_wall");
  for (const [side, d] of Object.entries(SIDES)) {
    const other = W.getBlock(x + d[0], y + d[1], z + d[2]), kind = id.replace(/^.*_/, "");
    const joins = !!other && (mc.bake(other).full || mc.parseState(other).id.endsWith(kind) || /fence_gate/.test(other) || (/pane|bars|_wall/.test(id) && /pane|bars|_wall/.test(other)));
    props[side] = wall ? (joins ? "low" : "none") : String(joins);
  }
  if (wall) props.up = String(!(props.north !== "none" && props.south !== "none" && props.east === "none" && props.west === "none") && !(props.east !== "none" && props.west !== "none" && props.north === "none" && props.south === "none"));
  putOne(x, y, z, mc.formatState(id, props));
}

// Components -------------------------------------------------------------------------------

export const find = (id) => app.scene.components.find((c) => c.id === id);
export function place(type, pos, more = {}) {
  const used = new Set(app.scene.components.map((c) => Number(c.id.slice(1))));
  let n = 1; while (used.has(n)) n++;
  const base = more.name || TYPES[type].label;
  let name = base, i = 2;
  while (app.scene.components.some((c) => c.name === name)) name = `${base} ${i++}`;
  const c = { id: "c" + n, type, name, pos: pos.map((v) => Math.round(v * 100) / 100), yaw: more.yaw ?? facingCamera(), props: { ...defaults(type), ...more.props } };
  change(() => app.scene.components.push(c));
  select([c.id]);
  blip("component");
  W.burst(pos[0] - 0.5, pos[1], pos[2] - 0.5, null, 10);
  emit("placed", c);
  return c;
}
const facingCamera = () => (Math.round((180 - W.eye.yaw * 180 / Math.PI) / 45) * 45 % 360 + 540) % 360;
export function select(ids, add = false) {
  const had = S.selected.size || chosenBlock;
  if (!add) S.selected.clear();
  for (const id of ids) add && S.selected.has(id) ? S.selected.delete(id) : S.selected.add(id);
  if (ids.length || !add) chosenBlock = null;
  if (ids.length) blip(ids.length > 1 ? "many" : "select"); else if (had && !add) blip("deselect");
  holdGizmo();
  emit("selection");
}
export let chosenBlock = null;
export function chooseBlock(cell) { S.selected.clear(); chosenBlock = cell; blip("select", 0.8); holdGizmo(); emit("selection"); }
export function setChosen(state) { change(() => put([chosenBlock], state)); emit("selection"); }

export function remove() {
  if (chosenBlock) { const c = chosenBlock; const s = W.getBlock(...c); change(() => put([c], null)); W.burst(...c, s); broken(s); chosenBlock = null; return emit("selection"); }
  if (!S.selected.size) return;
  const gone = new Set(S.selected);
  for (const id of gone) { const c = find(id); W.burst(c.pos[0] - 0.5, c.pos[1], c.pos[2] - 0.5, null, 12); }
  change(() => {
    app.scene.components = app.scene.components.filter((c) => !gone.has(c.id));
    app.scene.links = app.scene.links.filter((l) => !gone.has(l.from) && !gone.has(l.to));
  });
  blip("remove");
  select([]);
}
let clipboard = null;
export function copy() {
  if (!S.selected.size) return;
  const list = [...S.selected].map(find), ids = new Set(S.selected);
  clipboard = { components: structuredClone(list), links: structuredClone(app.scene.links.filter((l) => ids.has(l.from) && (!l.to || ids.has(l.to)))) };
  blip("copy"); toast(`Copied ${list.length === 1 ? list[0].name : list.length + " components"}`);
}
export function duplicate(shift = [1, 0, 1], from = null) {
  const source = from || (S.selected.size ? (copyQuiet(), clipboard) : null);
  if (!source) return;
  const ids = {}, made = [];
  change(() => {
    const used = new Set(app.scene.components.map((c) => c.id));
    let n = 1;
    for (const c of source.components) {
      while (used.has("c" + n)) n++;
      used.add("c" + n); ids[c.id] = "c" + n;
      const twin = { ...structuredClone(c), id: "c" + n, pos: c.pos.map((v, i) => v + shift[i]) };
      app.scene.components.push(twin); made.push(twin.id);
    }
    for (const l of source.links) app.scene.links.push({ ...l, from: ids[l.from], to: l.to ? ids[l.to] : "" });
  });
  select(made); blip("duplicate");
}
const copyQuiet = () => { const ids = new Set(S.selected); clipboard = { components: structuredClone([...ids].map(find)), links: structuredClone(app.scene.links.filter((l) => ids.has(l.from) && (!l.to || ids.has(l.to)))) }; };

export function link(from, event, to, action) {
  if (app.scene.links.some((l) => l.from === from && l.event === event && l.to === to && l.action === action)) return toast("These are connected already");
  change(() => app.scene.links.push({ from, event, to, action }));
  blip("wire"); emit("linked"); emit("selection");
}
export const functionList = () => app.project.functions.filter((f) => f.name !== "main").map((f) => ({ ...f, id: `${f.module}.${f.name}`, script: f.module.replace(/^scripts\//, "") }));

// Asks which event of one leads to which action of the other.
export function offerLink(from, to, x, y) {
  const a = find(from), b = find(to), outs = Object.entries(TYPES[a.type].out);
  if (from === to) return;
  if (!outs.length) return toast(`${a.name} sends no signals; start from a trigger, a villager, or a button`, "bad");
  const ins = b ? Object.entries(TYPES[b.type].in) : [];
  if (b && !ins.length) return toast(`${b.name} cannot be told to do anything`, "bad");
  const entries = b ? outs.flatMap(([e, el]) => ins.map(([i, il]) => [`${el[0].toUpperCase() + el.slice(1)} → ${il}`, () => link(from, e, to, i), "wire"]))
    : outs.flatMap(([e, el]) => functionList().map((f) => [`${el[0].toUpperCase() + el.slice(1)} → ${f.name}()`, () => link(from, e, "", f.id), "scripts"]));
  if (entries.length === 1) return entries[0][1]();
  if (!entries.length) entries.push(["Write a script first", () => emit("go", "scripts"), "scripts"]);
  menu(x, y, entries, b ? `${a.name} → ${b.name}` : "Call a function");
}

// The handles that move what is selected.
const pivot = new THREE.Object3D(), gizmo = new TransformControls(W.camera, canvas);
W.scene.add(pivot, gizmo.getHelper());
gizmo.setSize(0.72); gizmo.setColors("#d9553b", "#5da345", "#3f8bd8", "#ffd45e"); gizmo.setTranslationSnap(0.5);
let grabbed = null;
function holdGizmo() {
  if (!S.selected.size || tool !== "select") return gizmo.detach();
  const middle = new THREE.Vector3();
  for (const id of S.selected) middle.add(new THREE.Vector3(...find(id).pos));
  pivot.position.copy(middle.divideScalar(S.selected.size));
  gizmo.attach(pivot);
}
gizmo.addEventListener("dragging-changed", (e) => {
  blip(e.value ? "lift" : "drop");
  if (e.value) { begin(); grabbed = { at: pivot.position.clone(), old: [...S.selected].map((id) => [id, [...find(id).pos]]) }; }
  else { grabbed = null; finish(); emit("selection"); }
});
gizmo.addEventListener("objectChange", () => {
  if (!grabbed) return;
  const d = pivot.position.clone().sub(grabbed.at);
  for (const [id, old] of grabbed.old) find(id).pos = [old[0] + d.x, Math.max(0, old[1] + d.y), old[2] + d.z];
  if (grabbed.told !== d.toArray().join()) { grabbed.told = d.toArray().join(); blip("notch"); }
  S.sync();
});
on("scene", () => { for (const id of [...S.selected]) if (!find(id)) S.selected.delete(id); holdGizmo(); });

// The hotbar -------------------------------------------------------------------------------

export const settings = { boxMode: "fill", brushMode: "add", brushShape: "ball", radius: 2, thick: 1, mirrorX: false, mirrorZ: false };
const START = ["block:grass_block", "block:oak_planks", "block:stone_bricks", "block:oak_stairs", "block:lantern", "component:villager", "component:zone", "component:text", "item:diamond"];
export const bar = { slots: [...START], active: 0 };
export const heldThing = () => { const s = bar.slots[bar.active]; if (!s) return null; const i = s.indexOf(":"); return { kind: s.slice(0, i), id: s.slice(i + 1) }; };
export const thingIcon = (s, size = 36) => { const i = s.indexOf(":"), kind = s.slice(0, i), id = s.slice(i + 1); return kind === "component" ? mc.iconOf(TYPES[id].icon, size) : kind === "script" ? mc.iconOf("written_book", size) : mc.iconOf(id, size); };
export const thingName = (s) => { const i = s.indexOf(":"), kind = s.slice(0, i), id = s.slice(i + 1); return kind === "component" ? TYPES[id].label : kind === "script" ? id.split(".").pop() + "()" : mc.nameOf(id); };
export function drawBar(jump = -1) {
  $("#hotbar").replaceChildren(...bar.slots.map((s, i) => h("button.slot", { "aria-pressed": i === bar.active, title: s ? thingName(s) : "Empty", "data-slot": i, onclick: () => choose(i), oncontextmenu: (e) => { e.preventDefault(); bar.slots[i] = null; keepBar(); } }, s && thingIcon(s), h("kbd", i + 1))));
  if (jump >= 0) animate($("#hotbar").children[jump], [{ transform: "translateY(-14px) scale(1.1)" }, { transform: "none" }], { duration: 420 });
}
const keepBar = () => { drawBar(); app.scene.hotbar = bar.slots; };
export function choose(i) { bar.active = i; drawBar(i); blip("slot", 0.85 + i * 0.05); if (bar.slots[i] && ["select", "wire", "extrude"].includes(tool)) setTool("build"); clearGhost(); }
export function hold(thing, slot = bar.active) {
  const had = bar.slots.indexOf(thing);
  if (had >= 0 && slot === bar.active) return choose(had);
  bar.slots[slot] = thing; app.scene.hotbar = bar.slots;
  choose(slot); emit("held", thing);
}

// Which way a block is put down, from the face it is put on and where you stand.
function oriented(id, hit) {
  const props = mc.parseState(mc.defaultState(id)).props, has = mc.propertiesOf(id), n = hit.normal;
  const view = W.camera.getWorldDirection(new THREE.Vector3());
  const ahead = Math.abs(view.x) > Math.abs(view.z) ? (view.x > 0 ? "east" : "west") : view.z > 0 ? "south" : "north", back = { east: "west", west: "east", north: "south", south: "north" }[ahead];
  const side = Object.entries(SIDES).find(([, d]) => d[0] === n[0] && d[2] === n[2] && n[1] === 0)?.[0], top = n[1] === -1 || (n[1] === 0 && hit.point.y - Math.floor(hit.point.y) > 0.5);
  if (has.axis) props.axis = n[0] ? "x" : n[2] ? "z" : "y";
  if (has.facing) props.facing = /stairs|door|bed|fence_gate|campfire/.test(id) ? ahead : has.facing.includes("up") && /rod|shulker|amethyst|bud|cluster/.test(id) ? side || (n[1] < 0 ? "down" : "up") : side && !/furnace|chest|observer|dispenser|dropper|pumpkin|lectern|loom|barrel/.test(id) ? side : back;
  if (has.face) props.face = n[1] > 0 ? "floor" : n[1] < 0 ? "ceiling" : "wall";
  if (has.half?.includes("top")) props.half = top ? "top" : "bottom";
  if (has.type?.includes("double")) props.type = top ? "top" : "bottom";
  if (has.hanging) props.hanging = String(n[1] < 0);
  if (side && /torch$/.test(id) && mc.pack.states[id.replace(/torch$/, "wall_torch")]) return mc.formatState(id.replace(/torch$/, "wall_torch"), { facing: side });
  return mc.formatState(id, props);
}

// Pointing ---------------------------------------------------------------------------------

let pointer = { x: 0, y: 0 }, act = null, over = false;
const ghostRoot = new THREE.Group();
W.scene.add(ghostRoot);
const frameLines = new Outline(W.scene, 3.4);
let frameColor = "";
on("theme", () => { frameColor = ""; });
let ghostKey = "";
function clearGhost() { for (const g of [...ghostRoot.children]) { ghostRoot.remove(g); g.geometry?.dispose(); } ghostKey = ""; frameLines.hide(); }
function showGhost(cells, state) {
  const key = state + JSON.stringify(cells.length < 60 ? cells : [cells.length, cells[0], cells.at(-1)]);
  if (key === ghostKey) return;
  clearGhost(); ghostKey = key;
  if (!state || !cells.length || cells.length > 6000) return;
  const m = new THREE.InstancedMesh(mc.geometryOf(state, false), mc.ghost, cells.length), at = new THREE.Matrix4();
  cells.forEach((c, i) => m.setMatrixAt(i, at.makeTranslation(...c)));
  m.frustumCulled = false; m.renderOrder = 4;
  ghostRoot.add(m);
}
function showFrame(a, b, color = "--accent") {
  const low = a.map((n, i) => Math.min(n, b[i])), high = a.map((n, i) => Math.max(n, b[i]) + 1);
  if (frameColor !== color) { frameColor = color; frameLines.color(new THREE.Color(tint(color))); }
  frameLines.box(low.map((n) => n - 0.01), high.map((n) => n + 0.01));
}
const cast = (skip) => W.castBlocks(W.rayAt(pointer.x, pointer.y).ray, 220, skip);
const beside = (hit) => hit.cell.map((n, i) => n + hit.normal[i]);
const replaces = (hit) => hit.state && /^minecraft:(short_grass|tall_grass|fern|water|lava|snow\b)/.test(hit.state);
const target = (hit) => replaces(hit) ? hit.cell : beside(hit);

function standing(hit) {                   // where a component would stand
  if (!hit) return null;
  const p = hit.point;
  if (hit.normal[1] > 0) return [Math.floor(p.x * 2 + 0.5) / 2, hit.cell[1] + 1, Math.floor(p.z * 2 + 0.5) / 2].map((n, i) => i === 1 ? n : settings.fine ? n : Math.floor(p.getComponent(i)) + 0.5);
  const c = beside(hit);
  return [c[0] + 0.5, Math.max(0, c[1]), c[2] + 0.5];
}

export function useThing(thing, hit) {
  if (!hit) return;
  const kind = thing.kind, id = thing.id;
  if (kind === "component") { const at = standing(hit); if (id === "text") at[1] += 2; return place(id, at); }
  if (kind === "item") return place("item", standing(hit), { name: mc.nameOf(id), props: { item: id } });
  if (kind === "script") return place("runner", standing(hit), { name: id.split(".").pop(), props: { script: id } });
  return change(() => putBlock(id, hit));
}
function putBlock(id, hit) {
  const c = target(hit), s = oriented(id, hit), { props } = mc.parseState(s);
  put([c], s);
  if (props.half === "lower") put([[c[0], c[1] + 1, c[2]]], s.replace("half=lower", "half=upper"));
  if (props.part === "foot") { const d = SIDES[props.facing]; put([[c[0] + d[0], c[1], c[2] + d[2]]], s.replace("part=foot", "part=head")); }
  W.burst(...c, s, 6, 0.5); placed(id);
  emit("built", id);
}
function breakBlock(hit) {
  if (!hit?.state) return;
  put([hit.cell], null); W.burst(...hit.cell, hit.state); broken(hit.state);
}

// Tools ------------------------------------------------------------------------------------

export let tool = "select";
const TOOLS = { select: ["Select", "Q"], build: ["Place and break", "E"], box: ["Box", "B"], brush: ["Brush", "N"], line: ["Line", "L"], extrude: ["Push and pull", "G"], wire: ["Connect", "C"] };
export function setTool(name) {
  if (act) cancel();
  tool = name;
  canvas.classList.toggle("build", name !== "select");
  clearGhost(); holdGizmo(); drawTools(); drawOptions(); emit("tool", name);
}
export function drawTools() {
  $("#tools").replaceChildren(...Object.entries(TOOLS).map(([key, [label, k]]) => h("button", { title: `${label} (${k})`, "aria-label": label, "aria-pressed": key === tool, "data-tool": key, onclick: () => { setTool(key); blip("tool", TONES[key]); } }, icon(key), h("kbd", k))),
    h("hr"), h("button", { title: "Undo (Ctrl+Z)", "aria-label": "Undo", onclick: undo }, icon("undo")), h("button", { title: "Redo (Ctrl+Y)", "aria-label": "Redo", onclick: redo }, icon("redo")));
}
const chips = (key, options) => options.map(([v, l]) => h("button.chip", { "aria-pressed": settings[key] === v, onclick: () => { settings[key] = v; drawOptions(); clearGhost(); } }, l));
const slider = (key, label, low, high) => { const b = h("b", settings[key]); return h("label", label, h("input", { type: "range", min: low, max: high, value: settings[key], style: { width: "90px" }, oninput: (e) => { settings[key] = +e.target.value; b.textContent = e.target.value; clearGhost(); } }), b); };
function drawOptions() {
  const mirror = ["X", "Z"].map((a) => h("button.chip", { title: `Mirror along ${a} through the scene's middle`, "aria-pressed": settings["mirror" + a], onclick: () => { settings["mirror" + a] = !settings["mirror" + a]; drawOptions(); } }, "Mirror " + a));
  const inner = {
    select: [], wire: [h("label", "Drag from one component to another, or let go in the air to call a function")],
    build: [h("label", "Click places, Alt+click breaks, middle click picks"), ...mirror],
    box: [...chips("boxMode", [["fill", "Fill"], ["hollow", "Hollow"], ["walls", "Walls"], ["replace", "Replace"], ["clear", "Clear"], ["copy", "Copy"]]), ...mirror],
    brush: [...chips("brushMode", [["add", "Add"], ["paint", "Paint"], ["erase", "Erase"], ["smooth", "Smooth"]]), ...chips("brushShape", [["ball", "Round"], ["cube", "Square"]]), slider("radius", "Size", 1, 9), ...mirror],
    line: [slider("thick", "Thickness", 1, 5), ...mirror], extrude: [h("label", "Pull a face out, or push it in")],
  }[tool];
  $("#options").replaceChildren(...inner);
  $("#options").hidden = !inner.length;
}

const region = (a, b) => { const out = [], lo = a.map((n, i) => Math.min(n, b[i])), hi = a.map((n, i) => Math.max(n, b[i])); if ((hi[0] - lo[0] + 1) * (hi[1] - lo[1] + 1) * (hi[2] - lo[2] + 1) > 200000) return null; for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) out.push([x, y, z]); return { cells: out, lo, hi }; };
function ball(c, r = settings.radius - 0.5) {
  const out = [], n = Math.ceil(r);
  for (let x = -n; x <= n; x++) for (let y = -n; y <= n; y++) for (let z = -n; z <= n; z++) if (settings.brushShape === "cube" || x * x + y * y + z * z <= r * r + 0.3) out.push([c[0] + x, c[1] + y, c[2] + z]);
  return out.filter((p) => p[1] >= 0);
}
function lineCells(a, b, thick = settings.thick) {
  const n = Math.max(...a.map((v, i) => Math.abs(v - b[i])), 1), out = new Map(), r = (thick - 1) / 2;
  for (let i = 0; i <= n; i++) {
    const c = a.map((v, k) => Math.round(v + (b[k] - v) * i / n));
    for (let x = -Math.floor(r); x <= Math.ceil(r); x++) for (let y = -Math.floor(r); y <= Math.ceil(r); y++) for (let z = -Math.floor(r); z <= Math.ceil(r); z++) if (c[1] + y >= 0) out.set(`${c[0] + x},${c[1] + y},${c[2] + z}`, [c[0] + x, c[1] + y, c[2] + z]);
  }
  return [...out.values()];
}
// The connected blocks of one kind whose faces lie side by side.
function face(hit) {
  const axis = hit.normal.findIndex(Boolean), id = mc.parseState(hit.state).id, seen = new Set(), out = [], todo = [hit.cell];
  while (todo.length && out.length < 1500) {
    const c = todo.pop(), k = c.join();
    if (seen.has(k)) continue;
    seen.add(k);
    const s = W.getBlock(...c);
    if (!s || mc.parseState(s).id !== id || W.getBlock(...c.map((n, i) => n + hit.normal[i]))) continue;
    out.push(c);
    for (let i = 0; i < 3; i++) if (i !== axis) for (const d of [-1, 1]) todo.push(c.map((n, k2) => k2 === i ? n + d : n));
  }
  return out;
}
function smooth(c) {
  const r = settings.radius, changes = [];
  for (const p of ball(c, r)) {
    let n = 0; const kinds = {};
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) { const s = W.getBlock(p[0] + x, p[1] + y, p[2] + z); if (s || p[1] + y < 0) n++; if (s) kinds[s] = (kinds[s] || 0) + 1; }
    const now = W.getBlock(...p);
    if (now && n < 13) changes.push([p, null]);
    else if (!now && n > 14 && Object.keys(kinds).length) changes.push([p, Object.entries(kinds).sort((a, b) => b[1] - a[1])[0][0]]);
  }
  for (const [p, s] of changes) put([p], s);
}
const material = () => { const t = heldThing(); return t?.kind === "block" ? t.id : null; };
const needsBlock = () => { if (material()) return false; toast("Pick a block for this tool in the hotbar"); return true; };

// Along which height, or how far along a normal, the pointer is now.
function along(origin, normal) {
  const { ray } = W.rayAt(pointer.x, pointer.y), o = new THREE.Vector3(...origin).addScalar(0.5), n = new THREE.Vector3(...normal), w = o.clone().sub(ray.origin);
  const b = n.dot(ray.direction), d = 1 - b * b;
  return d < 1e-4 ? 0 : (b * ray.direction.dot(w) - n.dot(w)) / d;
}
function onPlane(origin, axis) {
  const { ray } = W.rayAt(pointer.x, pointer.y), n = new THREE.Vector3().setComponent(axis, 1);
  const p = ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(n, new THREE.Vector3(...origin).addScalar(0.5)), new THREE.Vector3());
  if (!p || p.distanceTo(ray.origin) > 260) return null;
  return [0, 1, 2].map((i) => i === axis ? origin[i] : Math.floor(p.getComponent(i)));
}

const makers = {
  select: {
    down(e) {
      const c = S.castComponents(W.rayAt(pointer.x, pointer.y)), b = cast(), more = e.ctrlKey || e.metaKey || e.shiftKey;
      if (c && (!b || c.distance < b.distance + 0.9)) {
        if (more) { select([c.id], true); return; }
        if (!S.selected.has(c.id)) select([c.id]);
        const at = find(c.id).pos;
        act = { kind: "move", id: c.id, old: [...S.selected].map((id) => [id, [...find(id).pos]]), at: [...at], x: pointer.x, y: pointer.y, moved: false };
      } else act = { kind: "marquee", x: pointer.x, y: pointer.y, more, block: b?.state ? b.cell : null, moved: false };
    },
    move() {
      if (!act) { const c = S.castComponents(W.rayAt(pointer.x, pointer.y)); S.hover(gizmo.axis ? null : c?.id); canvas.style.cursor = gizmo.axis || c ? "pointer" : ""; return; }
      if (!act.moved && Math.hypot(pointer.x - act.x, pointer.y - act.y) < 5) return;
      if (!act.moved) { act.moved = true; if (act.kind === "move") { begin(); blip("lift"); } }
      if (act.kind === "move") {
        const to = standing(cast());
        if (!to) return;
        const d = to.map((n, i) => n - act.at[i]);
        if (act.told && act.told !== d.join()) blip("notch", 0.9 + Math.random() * 0.2);
        if (act.told === d.join()) return;
        act.told = d.join();
        for (const [id, old] of act.old) find(id).pos = old.map((n, i) => i === 1 ? Math.max(0, n + d[1]) : n + d[i]);
        S.sync(); holdGizmo();
      } else {
        const r = canvas.getBoundingClientRect(), m = $("#marquee");
        m.hidden = false;
        Object.assign(m.style, { left: Math.min(act.x, pointer.x) - r.x + "px", top: Math.min(act.y, pointer.y) - r.y + "px", width: Math.abs(act.x - pointer.x) + "px", height: Math.abs(act.y - pointer.y) + "px" });
      }
    },
    up() {
      const a = act; act = null; $("#marquee").hidden = true;
      if (!a) return;
      if (a.kind === "move") { if (a.moved) { finish(); blip("drop"); emit("selection"); } else if (S.selected.size > 1) select([a.id]); return; }
      if (!a.moved) { if (a.block) chooseBlock(a.block); else if (!a.more) select([]); return; }
      const r = canvas.getBoundingClientRect(), inside = [];
      for (const [id, v] of S.views) { const p = W.toScreen(new THREE.Vector3(...v.component.pos).add(new THREE.Vector3(0, v.height / 2, 0))), x = p.x + r.x, y = p.y + r.y; if (!p.behind && x > Math.min(a.x, pointer.x) && x < Math.max(a.x, pointer.x) && y > Math.min(a.y, pointer.y) && y < Math.max(a.y, pointer.y)) inside.push(id); }
      if (!a.more) select(inside); else { for (const id of inside) S.selected.add(id); select([], true); }
    },
  },
  build: {
    down(e) {
      const hit = cast(), t = heldThing();
      if (!hit) return;
      if (e.altKey) { begin(); breakBlock(hit); act = { kind: "break", stop: finish }; return; }
      if (!t) return toast("This slot is empty; drag something into it");
      if (t.kind !== "block") { useThing(t, hit); return; }
      begin(); putBlock(t.id, hit);
      const c = target(hit), axis = hit.normal.findIndex(Boolean);
      act = { kind: "row", axis, at: c, last: c.join(), hit };
    },
    move() {
      if (act?.kind === "row") { const c = onPlane(act.at, act.axis); if (c && c.join() !== act.last) { const row = lineCells(act.last.split(",").map(Number), c, 1).filter((p) => p[1] >= 0 && !W.getBlock(...p)); act.last = c.join(); if (row.length) { put(row, oriented(heldThing().id, act.hit)); placed(heldThing().id); } } return; }
      if (act?.kind === "break") { const hit = cast(); if (hit?.state && hit.cell.join() !== act.last) { act.last = hit.cell.join(); breakBlock(hit); } return; }
      const hit = cast(), t = heldThing();
      if (!hit || !t) return clearGhost();
      if (t.kind === "block") { const c = target(hit); showGhost([c], oriented(t.id, hit)); showFrame(c, c); }
      else { clearGhost(); const p = standing(hit), c = [Math.floor(p[0]), p[1], Math.floor(p[2])]; showFrame(c, c, "--second"); }
    },
    up() { act = null; finish(); },
  },
  box: {
    down() {
      if (act?.kind === "height") { const a = act; act = null; return finishBox(a); }
      if (settings.boxMode === "paste") { stamp(); return; }
      if (["fill", "hollow", "walls", "replace"].includes(settings.boxMode) && needsBlock()) return;
      const hit = cast();
      if (!hit) return;
      const inside = !["fill", "hollow", "walls"].includes(settings.boxMode) && hit.state, a = inside ? hit.cell : target(hit), axis = hit.normal.findIndex(Boolean);
      act = { kind: "base", a, b: a, axis, normal: inside ? hit.normal.map((n) => -n || 0) : hit.normal, hit };
    },
    move() {
      if (settings.boxMode === "paste") { const c = pasteAt(); if (c) showFrame(c, c.map((n, i) => n + pasted.size[i] - 1), "--second"); return; }
      if (!act) { const hit = cast(); if (!hit) return clearGhost(); const c = ["fill", "hollow", "walls"].includes(settings.boxMode) || !hit.state ? target(hit) : hit.cell; showFrame(c, c); return; }
      if (act.kind === "base") act.b = onPlane(act.a, act.axis) || act.b;
      else { const n = Math.round(along(act.base, act.normal)); act.b = act.base.map((v, i) => v + act.normal[i] * n); }
      act.b = act.b.map((n, i) => i === 1 ? Math.max(0, n) : n);
      const s = act.a.map((n, i) => Math.abs(n - act.b[i]) + 1);
      const told = s.join();
      if (act.told && act.told !== told) blip("stretch", Math.min(2.2, 0.8 + Math.max(...s) * 0.035));
      act.told = told;
      showFrame(act.a, act.b);
      readout(`${s[0]} × ${s[1]} × ${s[2]}`);
    },
    up() { if (act?.kind === "base") { blip("corner"); act.kind = "height"; act.base = act.b; readout("Move to set the depth, then click"); } },
  },
  brush: {
    down() {
      if (["add", "paint"].includes(settings.brushMode) && needsBlock()) return;
      begin(); act = { kind: "brush", mine: new Set(), last: "" }; this.move();
    },
    move() {
      const mode = settings.brushMode, hit = cast(act && mode === "add" ? (...c) => act.mine.has(c.join()) : null);
      if (!hit) return clearGhost();
      const c = hit.cell, cells = ball(c);
      if (!act) { clearGhost(); showFrame(c.map((n) => n - settings.radius + 1), c.map((n) => n + settings.radius - 1)); return; }
      if (act.last === c.join()) return;
      act.last = c.join();
      if (mode === "smooth") smooth(c);
      else if (mode === "erase") put(cells.filter((p) => W.getBlock(...p)), null);
      else if (mode === "paint") put(cells.filter((p) => W.getBlock(...p)), mc.defaultState(material()));
      else { const s = mc.defaultState(material()); put(cells.filter((p) => { if (W.getBlock(...p)) return false; act.mine.add(p.join()); return true; }), s); }
      mode === "erase" ? broken(hit.state, 0.8) : mode === "add" ? placed(material(), 0.8) : blip(mode, 0.9 + Math.random() * 0.2);
    },
    up() { act = null; finish(); },
  },
  line: {
    down() {
      if (needsBlock()) return;
      const hit = cast();
      if (!hit) return;
      if (!act) { blip("corner"); act = { kind: "line", a: target(hit) }; return; }
      const a = act.a; act = null; clearGhost();
      change(() => put(lineCells(a, target(hit)), mc.defaultState(material())));
      placed(material(), 0.8); blip("corner", 1.3);
    },
    move() { const hit = cast(); if (!hit) return; const c = target(hit); if (act) showGhost(lineCells(act.a, c), material() && mc.defaultState(material())); else showFrame(c, c); },
    up() {},
  },
  extrude: {
    down() { const hit = cast(); if (!hit?.state) return; act = { kind: "extrude", cells: face(hit), normal: hit.normal, from: hit.cell, n: 0, start: along(hit.cell, hit.normal) }; },
    move() {
      if (!act) { const hit = cast(); if (!hit?.state) return clearGhost(); showGhost(face(hit).map((c) => c.map((n, i) => n + hit.normal[i] * 0.03)), W.getBlock(...hit.cell)); return; }
      const n = clamp(Math.round(along(act.from, act.normal) - act.start), -48, 48);
      if (n === act.n) return;
      act.n = n; blip("stretch", clamp(1 + n * 0.05, 0.5, 2.2));
      const out = [];
      for (let k = 1; k <= Math.min(act.n, Math.floor(6000 / act.cells.length)); k++) for (const c of act.cells) out.push(c.map((v, i) => v + act.normal[i] * k));
      showGhost(out, out.length && W.getBlock(...act.from));
      readout(act.n > 0 ? `Out ${act.n}` : act.n < 0 ? `In ${-act.n}` : "Drag along the face");
    },
    up() {
      const a = act; act = null; clearGhost();
      if (!a?.n) return;
      change(() => {
        if (a.n > 0) { const states = a.cells.map((c) => W.getBlock(...c)); for (let k = 1; k <= a.n; k++) a.cells.forEach((c, j) => { const p = c.map((v, i) => v + a.normal[i] * k); if (!W.getBlock(...p)) put([p], states[j]); }); }
        else for (let k = 0; k < -a.n; k++) put(a.cells.map((c) => c.map((v, i) => v - a.normal[i] * k)), null);
      });
      blip(a.n > 0 ? "extrude" : "sink");
    },
  },
  wire: {
    down() {
      const c = S.castComponents(W.rayAt(pointer.x, pointer.y));
      if (act) { if (c) this.end(c); else cancel(); return; }
      if (c) { act = { kind: "wire", from: c.id, x: pointer.x, y: pointer.y }; select([c.id]); blip("spool"); }
    },
    move() {
      const c = S.castComponents(W.rayAt(pointer.x, pointer.y));
      S.hover(c?.id);
      canvas.style.cursor = c ? "pointer" : "";
      if (!act) return;
      const { ray } = W.rayAt(pointer.x, pointer.y), v = c && S.views.get(c.id);
      S.looseWire(act.from, v ? new THREE.Vector3(...v.component.pos).add(new THREE.Vector3(0, v.height * 0.62, 0)) : ray.at(Math.min(cast()?.distance || 9, 14), new THREE.Vector3()));
    },
    up() {
      if (!act || Math.hypot(pointer.x - act.x, pointer.y - act.y) < 8) return;    // a click: the wire follows until the next one
      this.end(S.castComponents(W.rayAt(pointer.x, pointer.y)));
    },
    end(c) { const from = act.from; act = null; S.looseWire(null); offerLink(from, c?.id, pointer.x, pointer.y); },
  },
};
function cancel() { if (recording) { finish(); undo(); } act = null; clearGhost(); S.looseWire(null); $("#marquee").hidden = true; readout(""); if (settings.boxMode === "paste") { settings.boxMode = "copy"; drawOptions(); } }

let pasted = null;
function finishBox(a) {
  const r = region(a.a, a.b);
  readout("");
  if (!r) return toast("This box is larger than 200,000 blocks", "bad");
  const mode = settings.boxMode, edge = (c, axes) => axes.some((i) => c[i] === r.lo[i] || c[i] === r.hi[i]);
  if (mode === "copy") {
    pasted = { size: r.hi.map((n, i) => n - r.lo[i] + 1), blocks: r.cells.map((c) => [c.map((n, i) => n - r.lo[i]), W.getBlock(...c)]).filter(([, s]) => s) };
    if (!pasted.blocks.length) return toast("There is nothing in this box");
    settings.boxMode = "paste"; blip("copy"); toast(`Copied ${pasted.blocks.length} blocks. Click to place them, R turns, Esc ends`); return;
  }
  change(() => {
    if (mode === "clear") return put(r.cells.filter((c) => W.getBlock(...c)), null);
    const s = oriented(material(), a.hit);
    put(r.cells.filter((c) => mode === "fill" || (mode === "hollow" ? edge(c, [0, 1, 2]) : mode === "walls" ? edge(c, [0, 2]) : W.getBlock(...c))), s);
  });
  blip(mode === "clear" ? "clear" : "fill"); if (mode !== "clear") placed(material(), 0.8); clearGhost(); emit("boxed");
}
const pasteAt = () => { const hit = cast(); return hit && target(hit).map((n, i) => i === 1 ? n : n - Math.floor(pasted.size[i] / 2)); };
function stamp() { const at = pasteAt(); if (at) { change(() => { for (const [c, s] of pasted.blocks) put([c.map((n, i) => n + at[i])], s); }); blip("paste"); } }
function turnPaste() {
  blip("turn");
  const d = pasted.size[2], way = { north: "east", east: "south", south: "west", west: "north" };
  pasted.blocks = pasted.blocks.map(([c, s]) => { const { id, props } = mc.parseState(s), out = {}; for (const [k, v] of Object.entries(props)) out[way[k] || k] = k === "facing" ? way[v] || v : k === "axis" ? { x: "z", z: "x", y: "y" }[v] : v; return [[d - 1 - c[2], c[1], c[0]], mc.formatState(id, out)]; });
  pasted.size = [d, pasted.size[1], pasted.size[0]];
}

let read = "";
const readout = (text) => { if (text !== read) $("#readout").textContent = read = text; };
on("pace", () => { readout(`Speed ${W.eye.pace.toFixed(1)}`); });

addEventListener("pointerdown", (e) => { gizmo.enabled = e.button === 0; }, true);      // the right button turns the camera
canvas.addEventListener("pointerdown", (e) => {
  pointer = { x: e.clientX, y: e.clientY };
  if (e.button === 1) { e.preventDefault(); const hit = cast(); if (hit) blip("pick"); if (hit) hold("block:" + mc.parseState(hit.state || "grass_block").id.replace("wall_torch", "torch")); return; }
  if (e.button !== 0 || W.eye.turning || !app.scene || (tool === "select" && gizmo.axis)) return;
  try { canvas.setPointerCapture(e.pointerId); } catch { /* a pointer that is gone */ }
  makers[tool].down(e);
});
canvas.addEventListener("pointermove", (e) => {
  over = true; moved = e;
});
// A mouse reports up to a thousand times a second; the tools look once for each picture.
let moved = null;
function follow() {
  const e = moved;
  moved = null;
  if (!e || W.eye.turning || !app.scene || gizmo.dragging) return;
  pointer = { x: e.clientX, y: e.clientY };
  makers[tool].move(e);
  if (!act && tool !== "select") { const hit = cast(); readout(hit ? `${hit.cell.join(" ")}${hit.state ? "  " + mc.nameOf(hit.state) : ""}` : ""); }
}
W.eachFrame(follow);
canvas.addEventListener("pointerup", (e) => { if (e.button !== 0 || gizmo.dragging || !app.scene) return; follow(); pointer = { x: e.clientX, y: e.clientY }; makers[tool].up(e); });
canvas.addEventListener("pointerleave", () => { over = false; if (!act) moved = null; if (!act) { clearGhost(); S.hover(null); } });
canvas.addEventListener("dblclick", () => { if (tool === "select" && S.selected.size) focusSelection(); });
on("context", (e) => {
  pointer = { x: e.clientX, y: e.clientY };
  const c = S.castComponents(W.rayAt(e.clientX, e.clientY)), hit = cast();
  if (c && (!hit || c.distance < hit.distance + 0.9)) {
    if (!S.selected.has(c.id)) select([c.id]);
    return menu(e.clientX, e.clientY, [["Connect to…", () => { setTool("wire"); act = { kind: "wire", from: c.id, x: -99, y: -99 }; }, "wire"], ["Look closely", focusSelection, "eye"], ["Duplicate", () => duplicate(), "copy"], null, ["Delete", remove, "trash"]], find(c.id).name);
  }
  if (hit) menu(e.clientX, e.clientY, [...(hit.state ? [["Pick this block", () => hold("block:" + mc.parseState(hit.state).id), "pick"], ["Edit this block", () => { setTool("select"); chooseBlock(hit.cell); }, "select"], ["Break it", () => change(() => breakBlock(hit)), "trash"], null] : []), ...["zone", "text", "villager", "mob"].map((t) => [`${TYPES[t].label} here`, () => place(t, standing(hit)), "plus"])]);
});

export function focusSelection() {
  const list = S.selected.size ? [...S.selected].map(find) : app.scene.components;
  const middle = new THREE.Vector3();
  for (const c of list) middle.add(new THREE.Vector3(...c.pos));
  if (list.length) middle.divideScalar(list.length);
  W.flyTo(middle.add(new THREE.Vector3(0, 0.8, 0)), S.selected.size === 1 ? 5 : 12);
}

const nudge = (x, y, z) => {
  if (!S.selected.size) return;
  // The arrows follow where you look.
  const q = Math.round(W.eye.yaw / (Math.PI / 2)), [c, s] = [[1, 0], [0, 1], [-1, 0], [0, -1]][((q % 4) + 4) % 4];
  change(() => { for (const id of S.selected) { const p = find(id).pos; find(id).pos = [p[0] + x * c + z * s, Math.max(0, p[1] + y), p[2] - x * s + z * c]; } });
  emit("selection");
};
addEventListener("keydown", (e) => {
  if (app.tab !== "editor" || !app.scene || typing() || $("#layer").children.length) return;
  const mod = e.ctrlKey || e.metaKey, step = e.shiftKey ? 0.5 : 1;
  const found = mod ? { KeyZ: e.shiftKey ? redo : undo, KeyY: redo, KeyC: copy, KeyV: () => clipboard && duplicate([1, 0, 1], clipboard), KeyD: () => duplicate(), KeyA: () => { setTool("select"); select(app.scene.components.map((c) => c.id)); } }[e.code]
    : W.eye.turning ? null : {
      ...Object.fromEntries(Object.entries(TOOLS).map(([t, [, k]]) => ["Key" + k, () => { setTool(t); blip("tool", TONES[t]); }])),
      ...Object.fromEntries(Array.from({ length: 9 }, (_, i) => ["Digit" + (i + 1), () => choose(i)])),
      Delete: remove, Backspace: remove, KeyF: focusSelection, Escape: () => act || settings.boxMode === "paste" ? cancel() : select([]),
      KeyR: () => { if (settings.boxMode === "paste") return turnPaste(); if (S.selected.size) { change(() => { for (const id of S.selected) find(id).yaw = (find(id).yaw + (e.shiftKey ? 315 : 45)) % 360; }); blip("turn"); emit("selection"); } },
      ArrowLeft: () => nudge(-step, 0, 0), ArrowRight: () => nudge(step, 0, 0), ArrowUp: () => nudge(0, 0, -step), ArrowDown: () => nudge(0, 0, step), PageUp: () => nudge(0, step, 0), PageDown: () => nudge(0, -step, 0),
    }[e.code];
  if (found) { e.preventDefault(); found(); }
});
W.takeWheel((e) => {                       // over the scene the wheel turns through the hotbar, as in the game
  if (!e.altKey && ["build", "line", "box", "brush"].includes(tool) && !act) { choose((bar.active + (e.deltaY > 0 ? 1 : 8)) % 9); return true; }
  return false;
});

// Dragging from the library ----------------------------------------------------------------

export function draggable(e, thing) {
  e.addEventListener("pointerdown", (down) => {
    if (down.button !== 0) return;
    let picture = null;
    const move = (m) => {
      if (!picture && Math.hypot(m.clientX - down.clientX, m.clientY - down.clientY) > 6) { picture = thingIcon(thing, 54); picture.classList.add("dragged"); document.body.append(picture); }
      if (!picture) return;
      picture.style.transform = `translate(${m.clientX - 27}px, ${m.clientY - 27}px) rotate(${clamp(m.movementX, -12, 12)}deg)`;
      document.querySelectorAll(".slot.over").forEach((s) => s.classList.remove("over"));
      const under = document.elementFromPoint(m.clientX, m.clientY);
      under?.closest?.(".slot")?.classList.add("over");
      if (under === canvas) { pointer = { x: m.clientX, y: m.clientY }; const hit = cast(); if (hit) { const p = thing.startsWith("block:") ? target(hit) : standing(hit).map(Math.floor); showFrame(p, p, "--second"); } } else frameLines.hide();
    };
    const up = (u) => {
      removeEventListener("pointermove", move); removeEventListener("pointerup", up);
      if (!picture) return hold(thing);
      picture.remove(); frameLines.hide();
      const under = document.elementFromPoint(u.clientX, u.clientY), slot = under?.closest?.(".slot");
      if (slot) return hold(thing, +slot.dataset.slot);
      if (under === canvas) { pointer = { x: u.clientX, y: u.clientY }; const i = thing.indexOf(":"); useThing({ kind: thing.slice(0, i), id: thing.slice(i + 1) }, cast()); if (!thing.startsWith("block:")) setTool("select"); }
    };
    addEventListener("pointermove", move); addEventListener("pointerup", up);
  });
  e.addEventListener("keydown", (k) => { if (k.key === "Enter") hold(thing); });
  return e;
}
drawTools(); drawOptions();
