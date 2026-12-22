// Editing the scene: changes that can be undone, the tools, the hotbar, and the keyboard.
import * as THREE from "three";
import { TransformControls } from "../vendor/TransformControls.js";
import { app, api, $, h, icon, on, emit, toast, menu, blip, placed, broken, tint, debounce, clamp, typing, pretty, animate, closePopover } from "./util.js";
import * as mc from "./mc.js";
import { flipEdges } from "./look.js";
import * as W from "./world.js";
import * as S from "./stage.js";
import { TYPES, BLOCK, KIND, TRAITS, defaults, isBlock, isKind, namesIn } from "./components.js";
import { Outline, cellEdges } from "./outline.js";
import { openWires } from "./wires.js";
import { drop as dropThing } from "./drops.js";
import { turned, mirrored, another, canTurn, wayOf } from "./turn.js";

const { canvas } = W;
const TONES = { select: 0.8, build: 0.9, box: 1, brush: 1.1, line: 1.2, extrude: 1.3, wire: 1.45 };

// Changes ----------------------------------------------------------------------------------

const past = [], future = [];
let recording = null;
const parts = () => JSON.stringify({ components: app.scene.components, links: app.scene.links, content: app.scene.content, variables: app.scene.variables, marks: app.scene.marks, types: app.scene.types });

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
// Blocks that are gone take their marks and their wires along. A block of the land that got any
// becomes one of the scene's own, or the game would not know what to put back.
function prune() {
  const { marks, links } = app.scene, ends = new Set(links.flatMap((l) => [l.from, l.to]).filter((i) => i && isBlock(i)));
  if (!ends.size && !Object.keys(marks).length) return;
  for (const key of new Set([...Object.keys(marks), ...[...ends].map((i) => i.slice(1))])) if (!recording.blocks.has(key)) { const c = cellOf(key), s = !W.rawBlock(...c) && W.landAt(...c); if (s) putOne(...c, s); }
  const gone = new Set();
  for (const [key, [, now]] of recording.blocks) if (!now || now === W.AIR) { if (ends.has("@" + key)) gone.add("@" + key); delete marks[key]; }
  if (gone.size) app.scene.links = links.filter((l) => !gone.has(l.from) && !gone.has(l.to));
}
export function finish() {
  if (!recording) return false;
  prune();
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
  const had = app.scene.variables;
  Object.assign(app.scene, JSON.parse(back ? entry.before : entry.after));
  // Scripts were written for the variables as they were.
  app.scene.variables.forEach((v, i) => { const o = had[i]; if (o && had.length === app.scene.variables.length && (o.name !== v.name || o.type !== v.type || o.each !== v.each)) setTimeout(() => emit("variable-changed", o.name, v.name)); });
  for (const [key, [old, now]] of entry.blocks) W.setBlock(...key.split(",").map(Number), back ? old : now);
  for (const k of [...chosen]) if (!W.blockAt(...k.split(",").map(Number))) chosen.delete(k);
  S.sync(); touched(); emit("scene"); emit("selection");
}
export function undo() { if (recording) return; const e = past.pop(); if (!e) { blip("nothing"); return toast("Nothing to undo"); } future.push(e); replay(e, true); blip("undo"); }
export function redo() { if (recording) return; const e = future.pop(); if (!e) { blip("nothing"); return toast("Nothing to redo"); } past.push(e); replay(e, false); blip("redo"); }
export const forget = () => { past.length = future.length = 0; recording = null; };

function putOne(x, y, z, state) {
  if (y < W.bottom) return;
  if (!state && W.landAt(x, y, z)) state = W.AIR;          // the land does not close over it again
  const key = `${x},${y},${z}`, old = W.rawBlock(x, y, z), kept = recording.blocks.get(key);
  if (old === state) return;
  recording.blocks.set(key, [kept ? kept[0] : old, state]);
  W.setBlock(x, y, z, state);
}
// Changes blocks, with their mirror images and the fences beside them.
function put(cells, stateOf) {
  const touchedCells = [];
  const one = (x, y, z, s) => { putOne(x, y, z, s); touchedCells.push([x, y, z]); };
  for (const [x, y, z] of cells) {
    const s = typeof stateOf === "function" ? stateOf(x, y, z) : stateOf;
    if (s === undefined) continue;
    one(x, y, z, s);
    if (settings.mirrorX) one(-x, y, z, mirrored(s, "x"));
    if (settings.mirrorZ) one(x, y, -z, mirrored(s, "z"));
    if (settings.mirrorX && settings.mirrorZ) one(-x, y, -z, mirrored(mirrored(s, "x"), "z"));
  }
  if (touchedCells.length < 3000) for (const [x, y, z] of touchedCells) for (const [dx, dy, dz] of [[0, 0, 0], ...mc.DIR_LIST]) connect(x + dx, y + dy, z + dz);
}
const SIDES = { north: [0, 0, -1], south: [0, 0, 1], west: [-1, 0, 0], east: [1, 0, 0] };
function connect(x, y, z) {               // fences, panes, and walls reach for their neighbors
  const s = W.getBlock(x, y, z);
  if (!s || !/fence|pane|bars|_wall\b|_wall\[/.test(s) || /gate/.test(s)) return;
  const { id, props } = mc.parseState(s), wall = id.endsWith("_wall");
  for (const [side, d] of Object.entries(SIDES)) {
    const other = W.blockAt(x + d[0], y + d[1], z + d[2]), kind = id.replace(/^.*_/, "");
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
  const had = S.selected.size || chosen.size;
  if (!add) { S.selected.clear(); chosen.clear(); }
  for (const id of ids) add && S.selected.has(id) ? S.selected.delete(id) : S.selected.add(id);
  if (ids.length) blip(ids.length > 1 ? "many" : "select"); else if (had && !add) blip("deselect");
  holdGizmo();
  emit("selection");
}

// Blocks that are selected, as "x,y,z".
export const chosen = new Set();
const cellOf = (key) => key.split(",").map(Number);
export const chosenCells = () => [...chosen].map(cellOf);
let anchor = null;
// how: "only" these, "add" them, or "toggle" them.
export function chooseBlocks(cells, how = "only") {
  if (how === "only") { S.selected.clear(); chosen.clear(); }
  for (const c of cells) { const k = c.join(); how === "toggle" && chosen.has(k) ? chosen.delete(k) : W.blockAt(...c) && chosen.add(k); }
  if (cells.length) anchor = cells.at(-1);
  blip(cells.length > 1 ? "many" : "select", 0.8); holdGizmo(); emit("selection");
}
// Everything of one kind that hangs together with a block.
export function alike(cell) {
  const id = mc.parseState(W.blockAt(...cell)).id, seen = new Set([cell.join()]), todo = [cell], out = [];
  while (todo.length && out.length < 5000) {
    const c = todo.pop();
    out.push(c);
    for (const d of mc.DIR_LIST) { const n = c.map((v, i) => v + d[i]), k = n.join(), s = W.blockAt(...n); if (s && !seen.has(k) && mc.parseState(s).id === id) { seen.add(k); todo.push(n); } }
  }
  return out;
}
export function setProperty(key, value) {
  change(() => put(chosenCells(), (...c) => { const { id, props } = mc.parseState(W.blockAt(...c)); return key in mc.propertiesOf(id) ? mc.formatState(id, { ...props, [key]: value }) : undefined; }));
  emit("selection");
}
export function replaceChosen(id) { const s = mc.defaultState(id); change(() => put(chosenCells(), s)); placed(id); emit("selection"); }

// What is different about a kind of block, everywhere. Without a value it is as usual again.
export const kindOf = (id) => app.scene.types[id] || {};
export function setKind(id, key, value) {
  change(() => { const now = { ...app.scene.types[id] }; if (value === "" || value === null || value === false) delete now[key]; else now[key] = value; if (Object.keys(now).length) app.scene.types[id] = now; else delete app.scene.types[id]; });
}
export function resetKind(id) { change(() => { delete app.scene.types[id]; app.scene.links = app.scene.links.filter((l) => l.from !== "#" + id); }); blip("undo"); }

// Traits: what blocks can be besides what they are, such as protected.
export const marksOf = (cell) => app.scene.marks[cell.join()] || {};
export function mark(cells, trait, on_ = true) {
  change(() => { for (const c of cells) { const k = c.join(), m = { ...app.scene.marks[k] }; if (on_) m[trait] = true; else delete m[trait]; if (Object.keys(m).length) app.scene.marks[k] = m; else delete app.scene.marks[k]; } });
  blip(on_ ? "on" : "off"); drawMarks(); emit("selection");
}

// Moves the selected blocks, or puts copies there, with their traits and wires. Within a change.
function shift(d, twin = false) {
  const cells = chosenCells(), was = cells.map((c) => W.blockAt(...c)), to = cells.map((c) => c.map((n, i) => n + d[i])), marks = app.scene.marks, moved = {};
  if (!cells.length) return true;
  if (to.some((c) => c[1] < W.bottom)) return false;
  const ids = new Map(cells.map((c, i) => ["@" + c.join(), "@" + to[i].join()]));
  cells.forEach((c, i) => { const k = c.join(); if (marks[k]) { moved[to[i].join()] = { ...marks[k] }; if (!twin) delete marks[k]; } });
  Object.assign(marks, moved);
  if (twin) app.scene.links.push(...app.scene.links.filter((l) => ids.has(l.from)).map((l) => ({ ...l, from: ids.get(l.from), to: ids.get(l.to) || l.to })));
  else { app.scene.links = app.scene.links.map((l) => ({ ...l, from: ids.get(l.from) || l.from, to: ids.get(l.to) || l.to })); for (const c of cells) putOne(...c, null); }
  to.forEach((c, i) => putOne(...c, was[i]));
  if (cells.length < 3000) for (const [x, y, z] of [...cells, ...to]) for (const [dx, dy, dz] of [[0, 0, 0], ...mc.DIR_LIST]) connect(x + dx, y + dy, z + dz);
  chosen.clear(); for (const c of to) chosen.add(c.join());
  return true;
}

export function remove() {
  if (!S.selected.size && !chosen.size) return;
  const gone = new Set(S.selected), cells = chosenCells();
  for (const id of gone) { const c = find(id); W.burst(c.pos[0] - 0.5, c.pos[1], c.pos[2] - 0.5, null, 12); }
  cells.slice(0, 12).forEach((c) => W.burst(...c, W.blockAt(...c), cells.length > 3 ? 5 : 14));
  if (cells.length) broken(W.blockAt(...cells[0]));
  change(() => {
    put(cells, null);
    app.scene.components = app.scene.components.filter((c) => !gone.has(c.id));
    app.scene.links = app.scene.links.filter((l) => !gone.has(l.from) && !gone.has(l.to));
  });
  if (gone.size) blip("remove");
  select([]);
}
let clipboard = null;
export function copy() {
  if (chosen.size) {
    const cells = chosenCells(), low = [0, 1, 2].map((i) => Math.min(...cells.map((c) => c[i]))), high = [0, 1, 2].map((i) => Math.max(...cells.map((c) => c[i])));
    clipboard = null; pasted = { size: high.map((n, i) => n - low[i] + 1), blocks: cells.map((c) => [c.map((n, i) => n - low[i]), W.blockAt(...c), app.scene.marks[c.join()]]) };
    blip("copy"); return toast(`Copied ${cells.length} ${cells.length === 1 ? "block" : "blocks"}`);
  }
  if (!S.selected.size) return;
  copyQuiet();
  const list = clipboard.components;
  blip("copy"); toast(`Copied ${list.length === 1 ? list[0].name : list.length + " components"}`);
}
function paste() {
  if (clipboard) return duplicate([1, 0, 1], clipboard);
  if (!pasted) return;
  setTool("box"); settings.boxMode = "paste"; drawOptions(); toast("Click to place them, R turns, Esc ends");
}
export function duplicate(by = [1, 0, 1], from = null) {
  if (chosen.size && !from) {             // blocks: beside themselves
    const xs = chosenCells().map((c) => c[0]), wide = Math.max(...xs) - Math.min(...xs) + 1;
    change(() => shift([wide, 0, 0], true)); blip("duplicate"); holdGizmo(); return emit("selection");
  }
  const source = from || (S.selected.size ? (copyQuiet(), clipboard) : null);
  if (!source) return;
  const ids = {}, made = [];
  change(() => {
    const used = new Set(app.scene.components.map((c) => c.id));
    let n = 1;
    for (const c of source.components) {
      while (used.has("c" + n)) n++;
      used.add("c" + n); ids[c.id] = "c" + n;
      const twin = { ...structuredClone(c), id: "c" + n, pos: c.pos.map((v, i) => v + by[i]) };
      app.scene.components.push(twin); made.push(twin.id);
    }
    for (const l of source.links) app.scene.links.push({ ...l, from: ids[l.from], to: l.to ? ids[l.to] || l.to : "" });
  });
  select(made); blip("duplicate");
}
const copyQuiet = () => { const ids = new Set(S.selected); clipboard = { components: structuredClone([...ids].map(find)), links: structuredClone(app.scene.links.filter((l) => ids.has(l.from) && (!l.to || ids.has(l.to)))) }; };

const same = (a, b) => a.from === b.from && a.event === b.event && a.to === b.to && a.action === b.action;
export const linked = (l) => app.scene.links.some((o) => same(o, l));
export function link(from, event, to, action) {
  const l = { from, event, to, action };
  if (linked(l)) return toast("These are connected already");
  change(() => app.scene.links.push(l));
  blip("wire"); emit("linked"); emit("selection");
}
export function unlink(l) { change(() => { app.scene.links = app.scene.links.filter((o) => !same(o, l)); }); blip("unplug"); emit("selection"); }
export const functionList = () => app.project.functions.filter((f) => f.name !== "main").map((f) => ({ ...f, id: `${f.module}.${f.name}`, script: f.module.replace(/^scripts\//, ""), gives: !!f.result && f.result !== "void" }));

// What stands at the end of a wire: a component, or a block, whose name is its place.
export function describe(id) {
  if (isKind(id)) return { id, name: `Every ${mc.nameOf(id.slice(1))}`, type: KIND, icon: id.slice(1) };
  if (isBlock(id)) { const s = W.blockAt(...cellOf(id.slice(1))); return { id, name: s ? mc.nameOf(s) : "A block that is gone", where: id.slice(1).replaceAll(",", " "), type: BLOCK, icon: s ? mc.parseState(s).id : "barrier" }; }
  const c = find(id);
  return c && { id, name: c.name, type: TYPES[c.type], icon: TYPES[c.type].icon };
}

// The handles that move what is selected.
const pivot = new THREE.Object3D(), gizmo = new TransformControls(W.camera, canvas);
W.scene.add(pivot, gizmo.getHelper());
gizmo.setSize(0.72); gizmo.setColors("#d9553b", "#5da345", "#3f8bd8", "#ffd45e");
let grabbed = null;
function holdGizmo() {
  if ((!S.selected.size && !chosen.size) || tool !== "select") return gizmo.detach();
  const middle = new THREE.Vector3(), n = S.selected.size + chosen.size;
  for (const id of S.selected) middle.add(new THREE.Vector3(...find(id).pos));
  for (const c of chosenCells()) middle.add(new THREE.Vector3(...c).addScalar(0.5));
  pivot.position.copy(middle.divideScalar(n));
  gizmo.setTranslationSnap(null);
  gizmo.attach(pivot);
}
let steps = [0, 0, 0];
gizmo.addEventListener("dragging-changed", (e) => {
  blip(e.value ? "lift" : "drop");
  if (e.value) { begin(); steps = [0, 0, 0]; const cells = chosenCells(); grabbed = { at: pivot.position.clone(), old: [...S.selected].map((id) => [id, [...find(id).pos]]), low: cells.length && [0, 1, 2].map((i) => Math.min(...cells.map((c) => c[i]))), high: cells.length && [0, 1, 2].map((i) => Math.max(...cells.map((c) => c[i]))) }; }
  else { const g = grabbed; grabbed = null; frameLines.hide(); if (g.low && steps.some(Boolean) && !shift(steps)) toast("There is no room under the ground"); finish(); holdGizmo(); emit("selection"); }
});
gizmo.addEventListener("objectChange", () => {
  if (!grabbed) return;
  // Blocks go whole steps, and take components that are selected with them.
  const grid = grabbed.low ? 1 : 0.5, d = pivot.position.clone().sub(grabbed.at).toArray().map((n) => Math.round(n / grid) * grid);
  if (grabbed.low) d[1] = Math.max(d[1], W.bottom - grabbed.low[1]);
  pivot.position.copy(grabbed.at).add(new THREE.Vector3(...d));
  steps = d;
  for (const [id, old] of grabbed.old) find(id).pos = [old[0] + d[0], Math.max(W.bottom, old[1] + d[1]), old[2] + d[2]];
  if (grabbed.told !== d.join()) { grabbed.told = d.join(); blip("notch"); }
  if (grabbed.low) { showFrame(grabbed.low.map((n, i) => n + d[i]), grabbed.high.map((n, i) => n + d[i]), "--second"); readout(d.join(" ")); }
  S.sync();
});
on("scene", () => { for (const id of [...S.selected]) if (!find(id)) S.selected.delete(id); holdGizmo(); });

// The hotbar -------------------------------------------------------------------------------

export const settings = { boxMode: "fill", brushMode: "add", brushShape: "ball", radius: 2, thick: 1, mirrorX: false, mirrorZ: false, picks: "all" };
const START = ["block:grass_block", "block:oak_planks", "block:stone_bricks", "block:oak_stairs", "block:lantern", "component:villager", "component:zone", "component:text", "item:diamond"];
export const bar = { slots: [...START], active: 0 };
export const heldThing = () => { const s = bar.slots[bar.active]; if (!s) return null; const i = s.indexOf(":"); return { kind: s.slice(0, i), id: s.slice(i + 1) }; };
const LOOKS = { component: (id) => [TYPES[id].icon, TYPES[id].label], script: (id) => ["written_book", id.split(".").pop() + "()"], variable: (id) => ["name_tag", `{${id}}`], trait: (id) => [TRAITS[id].icon, TRAITS[id].label] };
const lookOf = (s) => { const i = s.indexOf(":"), id = s.slice(i + 1); return LOOKS[s.slice(0, i)]?.(id) || [id, mc.nameOf(id)]; };
export const thingIcon = (s, size = 36) => mc.iconOf(lookOf(s)[0], size);
export const thingName = (s) => lookOf(s)[1];
export function drawBar(jump = -1) {
  $("#hotbar").replaceChildren(...bar.slots.map((s, i) => h("button.slot", { "aria-pressed": i === bar.active, title: s ? thingName(s) : "Empty", "data-slot": i, onclick: () => choose(i), oncontextmenu: (e) => { e.preventDefault(); bar.slots[i] = null; keepBar(); } }, s && thingIcon(s), h("kbd", i + 1))));
  if (jump >= 0) animate($("#hotbar").children[jump], [{ transform: "translateY(-14px) scale(1.1)" }, { transform: "none" }], { duration: 420 });
}
const keepBar = () => { drawBar(); app.scene.hotbar = bar.slots; };
export function choose(i) { bar.active = i; drawBar(i); blip("slot", 0.85 + i * 0.05); if (fixed && bar.slots[i] !== "block:" + fixed.id) fixed = null; if (bar.slots[i] && ["select", "wire", "extrude"].includes(tool)) setTool("build"); else drawOptions(); clearGhost(); }
export function hold(thing, slot = bar.active) {
  const had = bar.slots.indexOf(thing);
  if (had >= 0 && slot === bar.active) return choose(had);
  bar.slots[slot] = thing; app.scene.hotbar = bar.slots;
  choose(slot); emit("held", thing);
}

// The way the held block was turned to with R or T. It then stays that way, wherever you look from.
let fixed = null;
const laid = (id) => fixed?.id === id ? fixed.state : mc.defaultState(id);
const PLACING = ["build", "box", "brush", "line"];
const nothingToTurn = (id) => { blip("nothing"); toast(canTurn(laid(id)) ? `${mc.nameOf(id)} cannot be tipped over` : `${mc.nameOf(id)} has no direction`); };
function turnHeld(way) {
  const t = heldThing(), hit = over && !act && cast();
  if (t?.kind !== "block") return;
  const now = fixed?.id === t.id ? fixed.state : hit && (tool === "build" || tool === "box") ? oriented(t.id, hit) : laid(t.id);
  const state = another(now, way) || (way !== "tip" && another(now, "tip"));
  if (!state) return nothingToTurn(t.id);
  fixed = { id: t.id, state }; blip("turn"); drawOptions(); clearGhost();
  if (over && !act) makers[tool].move();
}
// Turns each of the selected blocks where it is. Doors and beds turn as a whole.
export function turnChosen(way) {
  const cells = new Map(chosenCells().map((c) => [c.join(), c])), beds = new Map();
  for (const c of [...cells.values()]) {
    const state = W.blockAt(...c);
    if (!state) continue;
    const { id, props: p } = mc.fullState(state), other = (d, key, value) => { const n = c.map((v, i) => v + d[i]), s = W.blockAt(...n); return s && mc.parseState(s).id === id && mc.fullState(s).props[key] === value && n; };
    if (p.half === "lower" || p.half === "upper") { const n = other([0, p.half === "lower" ? 1 : -1, 0], "half", p.half === "lower" ? "upper" : "lower"); if (n) cells.set(n.join(), n); }
    if (p.part && SIDES[p.facing]) {
      const n = other(SIDES[p.facing].map((v) => p.part === "foot" ? v : -v), "part", p.part === "foot" ? "head" : "foot");
      if (n) { const [foot, head] = p.part === "foot" ? [c, n] : [n, c]; beds.set(foot.join(), [foot, head]); }
    }
  }
  for (const pair of beds.values()) for (const c of pair) cells.delete(c.join());
  const tried = (w) => [...cells.values()].map((c) => [c, another(W.blockAt(...c), w)]).filter(([, s]) => s);
  let list = tried(way), room = true;
  if (!list.length && !beds.size && way !== "tip") list = tried("tip");
  if (!list.length && !(beds.size && way !== "tip")) return nothingToTurn(mc.parseState(W.blockAt(...chosenCells()[0]) || "air").id);
  change(() => {
    for (const [c, s] of list) putOne(...c, s);
    if (way !== "tip") for (const [foot, head] of beds.values()) {
      const s = another(W.blockAt(...foot), way), d = SIDES[mc.parseState(s).props.facing], to = foot.map((v, i) => v + d[i]);
      if (W.blockAt(...to)) { room = false; continue; }
      const marks = app.scene.marks[head.join()], h2 = another(W.blockAt(...head), way);
      if (marks) app.scene.marks[to.join()] = marks;
      app.scene.links = app.scene.links.map((l) => ({ ...l, from: l.from === "@" + head.join() ? "@" + to.join() : l.from, to: l.to === "@" + head.join() ? "@" + to.join() : l.to }));
      putOne(...head, null); putOne(...foot, s); putOne(...to, h2);
      if (chosen.delete(head.join())) chosen.add(to.join());
    }
  });
  if (!room) toast("There is no room to turn the bed");
  blip("turn"); holdGizmo(); emit("selection");
}

// Which way a block is put down, from the face it is put on and where you stand.
function oriented(id, hit) {
  if (fixed?.id === id) return fixed.state;
  const props = mc.parseState(mc.defaultState(id)).props, has = mc.propertiesOf(id), n = hit.normal;
  const view = W.camera.getWorldDirection(new THREE.Vector3());
  const ahead = Math.abs(view.x) > Math.abs(view.z) ? (view.x > 0 ? "east" : "west") : view.z > 0 ? "south" : "north", back = { east: "west", west: "east", north: "south", south: "north" }[ahead];
  const side = Object.entries(SIDES).find(([, d]) => d[0] === n[0] && d[2] === n[2] && n[1] === 0)?.[0], top = n[1] === -1 || (n[1] === 0 && hit.point.y - Math.floor(hit.point.y) > 0.5);
  if (has.axis) props.axis = n[0] ? "x" : n[2] ? "z" : "y";
  if (has.facing) props.facing = /stairs|door|bed|fence_gate|campfire/.test(id) ? ahead : has.facing.includes("up") && /rod|shulker|amethyst|bud|cluster/.test(id) ? side || (n[1] < 0 ? "down" : "up") : side && !/furnace|chest|observer|dispenser|dropper|pumpkin|lectern|loom|barrel/.test(id) ? side : back;
  if (has.rotation) props.rotation = String(Math.round((180 + Math.atan2(-view.x, view.z) * 180 / Math.PI) / 22.5) & 15);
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
const hoverLines = new Outline(W.scene, 3.4), chosenLines = new Outline(W.scene, 5.5, 9), markLines = new Outline(W.scene, 2, 7);
const glow = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.24, depthWrite: false }), cubeOf = new THREE.BoxGeometry(1.015, 1.015, 1.015);
let filling = null;
function drawChosen() {
  S.lit.clear();
  if (filling) { W.scene.remove(filling); filling.dispose(); filling = null; }
  const cells = chosenCells();
  if (!cells.length) return chosenLines.hide();
  if (cells.length < 60) for (const c of cells) S.lit.add("@" + c.join());
  chosenLines.edges(cellEdges(cells));
  filling = new THREE.InstancedMesh(cubeOf, glow, cells.length);
  const at = new THREE.Matrix4();
  cells.forEach((c, i) => filling.setMatrixAt(i, at.makeTranslation(c[0] + 0.5, c[1] + 0.5, c[2] + 0.5)));
  filling.frustumCulled = false; filling.renderOrder = 5;
  W.scene.add(filling);
}
function drawMarks() {
  const keys = new Set([...Object.keys(app.scene.marks), ...app.scene.links.flatMap((l) => [l.from, l.to]).filter((i) => i && isBlock(i)).map((i) => i.slice(1))]);
  markLines.edges(cellEdges([...keys].map(cellOf)));
}
function paintLines() { const m = new THREE.Color(tint("--mark")); hoverLines.color(m); chosenLines.color(m); glow.color.copy(m); markLines.color(new THREE.Color(tint("--second"))); }
on("selection", drawChosen); on("scene", () => { drawChosen(); drawMarks(); });
on("marks", () => { paintLines(); drawMarks(); }); on("theme", paintLines); on("look", paintLines);
const hoverBlock = (cell, color) => { if (!cell) return hoverLines.hide(); hoverLines.box(cell.map((n) => n - 0.012), cell.map((n) => n + 1.012)); };
// The component or the block under the pointer, by the name wires use.
function aimed(plants) {
  const c = S.castComponents(W.rayAt(pointer.x, pointer.y)), b = cast(null, plants);
  if (c && (!b || c.distance < b.distance + 0.9)) return { id: c.id, component: true, hit: b };
  return b?.state ? { id: "@" + b.cell.join(), cell: b.cell, hit: b } : { hit: b };
}
export const aimAt = (x, y) => { pointer = { x, y }; return aimed(); };
// With one of several selected blocks, all of them are meant.
export const withOthers = (cell) => chosen.has(cell.join()) ? chosenCells() : [cell];
let frameColor = "";
on("theme", () => { frameColor = ""; }); on("look", () => { frameColor = ""; });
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
function showFrame(a, b, color = "--mark") {
  const low = a.map((n, i) => Math.min(n, b[i])), high = a.map((n, i) => Math.max(n, b[i]) + 1);
  if (frameColor !== color) { frameColor = color; frameLines.color(new THREE.Color(tint(color))); }
  frameLines.box(low.map((n) => n - 0.01), high.map((n) => n + 0.01));
}
export const cast = (skip, plants) => W.castBlocks(W.rayAt(pointer.x, pointer.y).ray, 220, skip, plants);
const beside = (hit) => hit.cell.map((n, i) => n + hit.normal[i]);
const replaces = (hit) => hit.state && /^minecraft:(short_grass|tall_grass|fern|water|lava|snow\b)/.test(hit.state);
const target = (hit) => replaces(hit) ? hit.cell : beside(hit);

export function standing(hit) {                   // where a component would stand
  if (!hit) return null;
  const p = hit.point;
  if (hit.normal[1] > 0) return [Math.floor(p.x * 2 + 0.5) / 2, hit.cell[1] + 1, Math.floor(p.z * 2 + 0.5) / 2].map((n, i) => i === 1 ? n : settings.fine ? n : Math.floor(p.getComponent(i)) + 0.5);
  const c = beside(hit);
  return [c[0] + 0.5, Math.max(W.bottom, c[1]), c[2] + 0.5];
}

export function useThing(thing, hit) {
  if (!hit) return;
  const kind = thing.kind, id = thing.id;
  if (kind === "component") { const at = standing(hit); if (id === "text") at[1] += 2; return place(id, at); }
  if (kind === "item") return place("item", standing(hit), { name: mc.nameOf(id), props: { item: id } });
  if (kind !== "block") return dropThing(thing, aimed(), pointer.x, pointer.y);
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
  hoverLines.hide();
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
  const t = heldThing(), turns = t?.kind === "block" && PLACING.includes(tool) && canTurn(laid(t.id)) ? [
    h("button.chip", { title: "Turn the block in your hand (R, or Shift+R for the other way)", "aria-label": "Turn", "data-turn": "right", onclick: () => turnHeld("right") }, icon("turn")), h("button.chip", { title: "Tip it over, or upside down (T)", "aria-label": "Tip over", "data-turn": "tip", onclick: () => turnHeld("tip") }, icon("tip")),
    fixed && h("button.chip", { title: "Click to let it follow where you look and what you put it on again", "aria-pressed": "true", "data-turn": "off", onclick: () => { fixed = null; blip("off"); drawOptions(); clearGhost(); } }, wayOf(fixed.state) || "Turned")].filter(Boolean) : [];
  const inner = {
    select: [...chips("picks", [["all", "Everything"], ["blocks", "Blocks"], ["components", "Components"]])],
    wire: [h("label", "Drag from a component or a block to another, or let go in the air to call a function")],
    build: [h("label", "Click places, Alt+click breaks, middle click picks"), ...mirror],
    box: [...chips("boxMode", [["fill", "Fill"], ["hollow", "Hollow"], ["walls", "Walls"], ["replace", "Replace"], ["clear", "Clear"], ["copy", "Copy"]]), ...mirror],
    brush: [...chips("brushMode", [["add", "Add"], ["paint", "Paint"], ["erase", "Erase"], ["smooth", "Smooth"]]), ...chips("brushShape", [["ball", "Round"], ["cube", "Square"]]), slider("radius", "Size", 1, 9), ...mirror],
    line: [slider("thick", "Thickness", 1, 5), ...mirror], extrude: [h("label", "Pull a face out, or push it in")],
  }[tool];
  if (!(tool === "box" && ["clear", "copy", "paste"].includes(settings.boxMode)) && !(tool === "brush" && ["erase", "smooth"].includes(settings.brushMode))) inner.push(...turns);
  $("#options").replaceChildren(...inner);
  $("#options").hidden = !inner.length;
}

const region = (a, b) => { const out = [], lo = a.map((n, i) => Math.min(n, b[i])), hi = a.map((n, i) => Math.max(n, b[i])); if ((hi[0] - lo[0] + 1) * (hi[1] - lo[1] + 1) * (hi[2] - lo[2] + 1) > 200000) return null; for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) out.push([x, y, z]); return { cells: out, lo, hi }; };
function ball(c, r = settings.radius - 0.5) {
  const out = [], n = Math.ceil(r);
  for (let x = -n; x <= n; x++) for (let y = -n; y <= n; y++) for (let z = -n; z <= n; z++) if (settings.brushShape === "cube" || x * x + y * y + z * z <= r * r + 0.3) out.push([c[0] + x, c[1] + y, c[2] + z]);
  return out.filter((p) => p[1] >= W.bottom);
}
function lineCells(a, b, thick = settings.thick) {
  const n = Math.max(...a.map((v, i) => Math.abs(v - b[i])), 1), out = new Map(), r = (thick - 1) / 2;
  for (let i = 0; i <= n; i++) {
    const c = a.map((v, k) => Math.round(v + (b[k] - v) * i / n));
    for (let x = -Math.floor(r); x <= Math.ceil(r); x++) for (let y = -Math.floor(r); y <= Math.ceil(r); y++) for (let z = -Math.floor(r); z <= Math.ceil(r); z++) if (c[1] + y >= W.bottom && !W.isGround(c[0] + x, c[1] + y, c[2] + z)) out.set(`${c[0] + x},${c[1] + y},${c[2] + z}`, [c[0] + x, c[1] + y, c[2] + z]);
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
    if (hit.ground && c.some((n, i) => Math.abs(n - hit.cell[i]) > 4)) continue;      // the land goes on and on
    const s = W.blockAt(...c), over = c.map((n, i) => n + hit.normal[i]);
    if (!s || mc.parseState(s).id !== id || W.getBlock(...over) || W.isGround(...over)) continue;
    out.push(c);
    for (let i = 0; i < 3; i++) if (i !== axis) for (const d of [-1, 1]) todo.push(c.map((n, k2) => k2 === i ? n + d : n));
  }
  return out;
}
function smooth(c) {
  const r = settings.radius, changes = [];
  for (const p of ball(c, r)) {
    let n = 0; const kinds = {};
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) { const s = W.getBlock(p[0] + x, p[1] + y, p[2] + z); if (s || W.isGround(p[0] + x, p[1] + y, p[2] + z)) n++; if (s) kinds[s] = (kinds[s] || 0) + 1; }
    const now = W.getBlock(...p);
    if (now && n < 13) changes.push([p, null]);
    else if (!now && !W.isGround(...p) && n > 14 && Object.keys(kinds).length) changes.push([p, Object.entries(kinds).sort((a, b) => b[1] - a[1])[0][0]]);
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

// The blocks in a rectangle of the screen that can be seen from here: the scene's, or the land's.
function seenIn(x0, y0, x1, y1, land = false) {
  const eye = W.camera.position, found = [], p = new THREE.Vector3();
  if (land) {                              // the land is large: ask what can be seen, spot by spot
    const r = canvas.getBoundingClientRect(), step = Math.max(4, Math.sqrt((x1 - x0) * (y1 - y0) / 9000)), all = new Map();
    for (let x = x0 + step / 2; x < x1; x += step) for (let y = y0 + step / 2; y < y1; y += step) { const hit = W.castBlocks(W.rayAt(x + r.x, y + r.y).ray, 120, null, true); if (hit?.state) all.set(hit.cell.join(), hit.cell); }
    return [...all.values()];
  }
  for (const [x, y, z] of W.allBlocks()) {
    if (!mc.DIR_LIST.some(([a, b, c]) => { const s = W.getBlock(x + a, y + b, z + c); return !s || !mc.bake(s).full; })) continue;
    const s = W.toScreen(p.set(x + 0.5, y + 0.5, z + 0.5));
    if (!s.behind && s.x > x0 && s.x < x1 && s.y > y0 && s.y < y1) found.push([x, y, z]);
  }
  if (found.length > 12000) return found;
  return found.filter((c) => {
    for (const [a, b, d] of [[0, 0, 0], ...mc.DIR_LIST]) {
      p.set(c[0] + 0.5 + a * 0.49, c[1] + 0.5 + b * 0.49, c[2] + 0.5 + d * 0.49).sub(eye);
      const far = p.length(), hit = W.castBlocks(new THREE.Ray(eye.clone(), p.normalize().clone()), far + 1);
      if (hit && hit.cell[0] === c[0] && hit.cell[1] === c[1] && hit.cell[2] === c[2]) return true;
    }
    return false;
  });
}

const makers = {
  select: {
    down(e) {
      const c = settings.picks !== "blocks" && S.castComponents(W.rayAt(pointer.x, pointer.y)), b = cast(null, true), more = e.ctrlKey || e.metaKey || e.shiftKey;
      hoverBlock(null);
      if (c && (!b || c.distance < b.distance + 0.9)) {
        if (more) { select([c.id], true); return; }
        if (!S.selected.has(c.id)) select([c.id]);
        const at = find(c.id).pos;
        act = { kind: "move", id: c.id, old: [...S.selected].map((id) => [id, [...find(id).pos]]), at: [...at], x: pointer.x, y: pointer.y, moved: false };
      } else act = { kind: "marquee", x: pointer.x, y: pointer.y, more, range: e.shiftKey, block: b?.state && settings.picks !== "components" ? b.cell : null, moved: false };
    },
    move() {
      if (!act) {
        const a = aimed(true), c = !gizmo.axis && a.component && settings.picks !== "blocks", b = !gizmo.axis && !c && settings.picks !== "components" ? a.hit?.state && a.hit.cell : null;
        S.hover(c ? a.id : null); hoverBlock(b); canvas.style.cursor = gizmo.axis || c || b ? "pointer" : "";
        readout(b ? [b.join(" "), mc.nameOf(a.hit.state), ...Object.keys(marksOf(b)).map((t) => TRAITS[t].label.toLowerCase())].join("  ") : c ? find(a.id).name : "");
        return;
      }
      if (!act.moved && Math.hypot(pointer.x - act.x, pointer.y - act.y) < 5) return;
      if (!act.moved) { act.moved = true; if (act.kind === "move") { begin(); blip("lift"); } }
      if (act.kind === "move") {
        const to = standing(cast());
        if (!to) return;
        const d = to.map((n, i) => n - act.at[i]);
        if (act.told && act.told !== d.join()) blip("notch", 0.9 + Math.random() * 0.2);
        if (act.told === d.join()) return;
        act.told = d.join();
        for (const [id, old] of act.old) find(id).pos = old.map((n, i) => i === 1 ? Math.max(W.bottom, n + d[1]) : n + d[i]);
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
      if (a.kind === "move") { if (a.moved) { finish(); blip("drop"); emit("selection"); } else if (S.selected.size + chosen.size > 1) select([a.id]); return; }
      if (!a.moved) {
        if (!a.block) { if (!a.more) select([]); return; }
        if (a.range && anchor) { const r = region(anchor, a.block); if (r) { const from = anchor; chooseBlocks(r.cells.filter((c) => W.blockAt(...c)), "add"); anchor = from; } return; }
        return chooseBlocks([a.block], a.more ? "toggle" : "only");
      }
      const r = canvas.getBoundingClientRect(), inside = [];
      if (settings.picks !== "blocks") for (const [id, v] of S.views) { const p = W.toScreen(new THREE.Vector3(...v.component.pos).add(new THREE.Vector3(0, v.height / 2, 0))), x = p.x + r.x, y = p.y + r.y; if (!p.behind && x > Math.min(a.x, pointer.x) && x < Math.max(a.x, pointer.x) && y > Math.min(a.y, pointer.y) && y < Math.max(a.y, pointer.y)) inside.push(id); }
      const frame = [Math.min(a.x, pointer.x) - r.x, Math.min(a.y, pointer.y) - r.y, Math.max(a.x, pointer.x) - r.x, Math.max(a.y, pointer.y) - r.y];
      let cells = settings.picks !== "components" ? seenIn(...frame) : [];
      // What was built comes first: the land is only meant where there is nothing else.
      if (settings.picks !== "components" && !cells.length && !inside.length) cells = seenIn(...frame, true);
      if (!a.more) { S.selected.clear(); chosen.clear(); }
      for (const id of inside) S.selected.add(id);
      if (cells.length) chooseBlocks(cells, "add"); else { blip(inside.length ? "many" : "deselect"); holdGizmo(); emit("selection"); }
    },
  },
  build: {
    down(e) {
      const hit = cast(), t = heldThing();
      if (!hit) return;
      if (e.altKey) { begin(); breakBlock(hit); act = { kind: "break", land: hit.ground, stop: finish }; return; }
      if (!t) return toast("This slot is empty; drag something into it");
      if (t.kind !== "block") { useThing(t, hit); return; }
      begin(); putBlock(t.id, hit);
      const c = target(hit), axis = hit.normal.findIndex(Boolean);
      act = { kind: "row", axis, at: c, last: c.join(), hit };
    },
    move() {
      if (act?.kind === "row") { const c = onPlane(act.at, act.axis); if (c && c.join() !== act.last) { const row = lineCells(act.last.split(",").map(Number), c, 1).filter((p) => p[1] >= W.bottom && !W.getBlock(...p)); act.last = c.join(); if (row.length) { put(row, oriented(heldThing().id, act.hit)); placed(heldThing().id); } } return; }
      if (act?.kind === "break") { const hit = cast(); if (hit?.state && (act.land || !hit.ground) && hit.cell.join() !== act.last) { act.last = hit.cell.join(); breakBlock(hit); } return; }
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
      const inside = !["fill", "hollow", "walls"].includes(settings.boxMode) && !hit.ground, a = inside ? hit.cell : target(hit), axis = hit.normal.findIndex(Boolean);
      act = { kind: "base", a, b: a, axis, normal: inside ? hit.normal.map((n) => -n || 0) : hit.normal, hit };
    },
    move() {
      if (settings.boxMode === "paste") { const c = pasteAt(); if (c) showFrame(c, c.map((n, i) => n + pasted.size[i] - 1), "--second"); return; }
      if (!act) { const hit = cast(); if (!hit) return clearGhost(); const c = ["fill", "hollow", "walls"].includes(settings.boxMode) || hit.ground ? target(hit) : hit.cell; showFrame(c, c); return; }
      if (act.kind === "base") act.b = onPlane(act.a, act.axis) || act.b;
      else { const n = Math.round(along(act.base, act.normal)); act.b = act.base.map((v, i) => v + act.normal[i] * n); }
      act.b = act.b.map((n, i) => i === 1 ? Math.max(W.bottom, n) : n);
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
      begin(); act = { kind: "brush", mine: new Set(), last: "", land: cast()?.ground }; this.move();
    },
    move() {
      const mode = settings.brushMode, hit = cast(act && mode === "add" ? (...c) => act.mine.has(c.join()) : null);
      if (!hit) return clearGhost();
      // A stroke that begins on what was built leaves the land beside it alone.
      const c = hit.cell, cells = ball(c), has = (p) => act.land ? W.blockAt(...p) : W.getBlock(...p);
      if (!act) { clearGhost(); showFrame(c.map((n) => n - settings.radius + 1), c.map((n) => n + settings.radius - 1)); return; }
      if (act.last === c.join()) return;
      act.last = c.join();
      if (mode === "smooth") smooth(c);
      else if (mode === "erase") put(cells.filter(has), null);
      else if (mode === "paint") put(cells.filter(has), laid(material()));
      else { const s = laid(material()); put(cells.filter((p) => { if (W.getBlock(...p) || W.isGround(...p)) return false; act.mine.add(p.join()); return true; }), s); }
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
      change(() => put(lineCells(a, target(hit)), laid(material())));
      placed(material(), 0.8); blip("corner", 1.3);
    },
    move() { const hit = cast(); if (!hit) return; const c = target(hit); if (act) showGhost(lineCells(act.a, c), material() && laid(material())); else showFrame(c, c); },
    up() {},
  },
  extrude: {
    down() { const hit = cast(); if (!hit?.state) return; act = { kind: "extrude", land: hit.ground, cells: face(hit), normal: hit.normal, from: hit.cell, n: 0, start: along(hit.cell, hit.normal) }; },
    move() {
      if (!act) { const hit = cast(); if (!hit?.state) return clearGhost(); showGhost(face(hit).map((c) => c.map((n, i) => n + hit.normal[i] * 0.03)), hit.state); return; }
      const n = clamp(Math.round(along(act.from, act.normal) - act.start), -48, 48);
      if (n === act.n) return;
      act.n = n; blip("stretch", clamp(1 + n * 0.05, 0.5, 2.2));
      const out = [];
      for (let k = 1; k <= Math.min(act.n, Math.floor(6000 / act.cells.length)); k++) for (const c of act.cells) out.push(c.map((v, i) => v + act.normal[i] * k));
      showGhost(out, out.length && W.blockAt(...act.from));
      readout(act.n > 0 ? `Out ${act.n}` : act.n < 0 ? `In ${-act.n}` : "Drag along the face");
    },
    up() {
      const a = act; act = null; clearGhost();
      if (!a?.n) return;
      change(() => {
        if (a.n > 0) { const states = a.cells.map((c) => W.blockAt(...c)); for (let k = 1; k <= a.n; k++) a.cells.forEach((c, j) => { const p = c.map((v, i) => v + a.normal[i] * k); if (!W.getBlock(...p)) put([p], states[j]); }); }
        else for (let k = 0; k < -a.n; k++) put(a.cells.map((c) => c.map((v, i) => v - a.normal[i] * k)).filter((c) => a.land || W.getBlock(...c)), null);
      });
      blip(a.n > 0 ? "extrude" : "sink");
    },
  },
  wire: {
    down() {
      const a = aimed(true);
      if (act) { if (a.id) this.end(a.id); else cancel(); return; }
      if (a.id) { act = { kind: "wire", from: a.id, x: pointer.x, y: pointer.y }; if (a.component) select([a.id]); else chooseBlocks([a.cell]); blip("spool"); }
    },
    move() {
      const a = aimed(true);
      S.hover(a.component ? a.id : null); hoverBlock(a.cell);
      canvas.style.cursor = a.id ? "pointer" : "";
      if (!act) return;
      S.looseWire(act.from, a.id ? S.port(a.id) : W.rayAt(pointer.x, pointer.y).ray.at(Math.min(a.hit?.distance || 9, 14), new THREE.Vector3()));
    },
    up() {
      if (!act || Math.hypot(pointer.x - act.x, pointer.y - act.y) < 8) return;    // a click: the wire follows until the next one
      this.end(aimed(true).id);
    },
    end(id) { const from = act.from; act = null; S.looseWire(null); if (id !== from) openWires(from, id || "functions"); },
  },
};
function cancel() { if (recording) { finish(); undo(); } act = null; clearGhost(); hoverBlock(null); S.looseWire(null); $("#marquee").hidden = true; readout(""); if (settings.boxMode === "paste") { settings.boxMode = "copy"; drawOptions(); } }

let pasted = null;
function finishBox(a) {
  const r = region(a.a, a.b);
  readout("");
  if (!r) return toast("This box is larger than 200,000 blocks", "bad");
  const mode = settings.boxMode, edge = (c, axes) => axes.some((i) => c[i] === r.lo[i] || c[i] === r.hi[i]);
  if (mode === "copy") {
    clipboard = null; pasted = { size: r.hi.map((n, i) => n - r.lo[i] + 1), blocks: r.cells.map((c) => [c.map((n, i) => n - r.lo[i]), W.blockAt(...c), app.scene.marks[c.join()]]).filter(([, s]) => s) };
    if (!pasted.blocks.length) return toast("There is nothing in this box");
    settings.boxMode = "paste"; blip("copy"); toast(`Copied ${pasted.blocks.length} blocks. Click to place them, R turns, Esc ends`); return;
  }
  change(() => {
    if (mode === "clear") return put(r.cells.filter((c) => W.blockAt(...c)), null);
    const s = oriented(material(), a.hit);
    put(r.cells.filter((c) => mode === "fill" || (mode === "hollow" ? edge(c, [0, 1, 2]) : mode === "walls" ? edge(c, [0, 2]) : W.blockAt(...c))), s);
  });
  blip(mode === "clear" ? "clear" : "fill"); if (mode !== "clear") placed(material(), 0.8); clearGhost(); emit("boxed");
}
const pasteAt = () => { const hit = cast(); return hit && target(hit).map((n, i) => i === 1 ? n : n - Math.floor(pasted.size[i] / 2)); };
function stamp() { const at = pasteAt(); if (at) { change(() => { for (const [c, s, m] of pasted.blocks) { const to = c.map((n, i) => n + at[i]); put([to], s); if (m) app.scene.marks[to.join()] = { ...m }; } }); blip("paste"); } }
function turnPaste() {
  blip("turn");
  const d = pasted.size[2];
  pasted.blocks = pasted.blocks.map(([c, s, m]) => [[d - 1 - c[2], c[1], c[0]], turned(s), m]);
  pasted.size = [d, pasted.size[1], pasted.size[0]];
}

let read = "";
const readout = (text) => { if (text !== read) $("#readout").textContent = read = text; };
on("loaded", () => { fixed = null; drawOptions(); });
on("pace", () => { readout(`Speed ${W.eye.pace.toFixed(1)}`); });

addEventListener("pointerdown", (e) => { gizmo.enabled = e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey; }, true);      // the right button turns the camera
canvas.addEventListener("pointerdown", (e) => {
  pointer = { x: e.clientX, y: e.clientY };
  if (e.button === 1) { e.preventDefault(); const hit = cast(); if (hit) blip("pick"); if (hit) hold("block:" + mc.parseState(hit.state || "grass_block").id.replace("wall_torch", "torch")); return; }
  if (e.button !== 0 || W.eye.turning || !app.scene || (tool === "select" && gizmo.axis && gizmo.enabled)) return;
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
canvas.addEventListener("pointerleave", () => { over = false; if (!act) moved = null; if (!act) { clearGhost(); S.hover(null); hoverBlock(null); } });
canvas.addEventListener("dblclick", () => { if (tool !== "select") return; if (S.selected.size) return focusSelection(); if (chosen.size) chooseBlocks(alike(chosenCells().at(-1)), "add"); });
on("context", (e) => {
  pointer = { x: e.clientX, y: e.clientY };
  const c = S.castComponents(W.rayAt(e.clientX, e.clientY)), hit = cast(null, true);
  if (c && (!hit || c.distance < hit.distance + 0.9)) {
    if (!S.selected.has(c.id)) select([c.id]);
    return menu(e.clientX, e.clientY, [["Connect to…", () => { setTool("wire"); act = { kind: "wire", from: c.id, x: -99, y: -99 }; }, "wire"], ["Look closely", focusSelection, "eye"], ["Duplicate", () => duplicate(), "copy"], null, ["Delete", remove, "trash"]], find(c.id).name);
  }
  const turns = hit?.state && canTurn(hit.state) ? [["right", "Turn it", "turn"], ["tip", "Tip it over", "tip"]].map(([way, label, sign]) => [label, () => { setTool("select"); if (!chosen.has(hit.cell.join())) chooseBlocks([hit.cell]); turnChosen(way); }, sign]) : [];
  if (hit) menu(e.clientX, e.clientY, [...(hit.state ? [...turns, ["Pick this block", () => hold("block:" + mc.parseState(hit.state).id), "pick"], ["Select it", () => { setTool("select"); chooseBlocks([hit.cell]); }, "select"], ["Select all of it", () => { setTool("select"); chooseBlocks(alike(hit.cell)); }, "blocks"],
    ["Connect to…", () => { setTool("wire"); act = { kind: "wire", from: "@" + hit.cell.join(), x: -99, y: -99 }; }, "wire"], [marksOf(hit.cell).protect ? "Players may break it" : "Protect it", () => mark(withOthers(hit.cell), "protect", !marksOf(hit.cell).protect), "shield"], [`Edit every ${mc.nameOf(hit.state)}`, () => { setTool("select"); chooseBlocks([hit.cell]); emit("edit-kind", mc.parseState(hit.state).id); }, "blocks"], ["Break it", () => change(() => breakBlock(hit)), "trash"], null] : []), ...["zone", "text", "villager", "mob"].map((t) => [`${TYPES[t].label} here`, () => place(t, standing(hit)), "plus"])]);
});

export function focusSelection() {
  const list = S.selected.size || chosen.size ? [...[...S.selected].map(find), ...chosenCells().map((c) => ({ pos: [c[0] + 0.5, c[1], c[2] + 0.5] }))] : app.scene.components;
  const middle = new THREE.Vector3();
  for (const c of list) middle.add(new THREE.Vector3(...c.pos));
  if (list.length) middle.divideScalar(list.length);
  W.flyTo(middle.add(new THREE.Vector3(0, 0.8, 0)), S.selected.size + chosen.size === 1 ? 5 : 12);
}

const nudge = (x, y, z) => {
  if (!S.selected.size && !chosen.size) return;
  if (chosen.size) [x, y, z] = [x, y, z].map(Math.sign);
  // The arrows follow where you look.
  const q = Math.round(W.eye.yaw / (Math.PI / 2)), [c, s] = [[1, 0], [0, 1], [-1, 0], [0, -1]][((q % 4) + 4) % 4];
  change(() => { if (!shift([x * c + z * s, y, z * c - x * s])) return; for (const id of S.selected) { const p = find(id).pos; find(id).pos = [p[0] + x * c + z * s, Math.max(W.bottom, p[1] + y), p[2] - x * s + z * c]; } });
  blip("notch"); holdGizmo(); emit("selection");
};
addEventListener("keydown", (e) => {
  if (app.tab !== "editor" || !app.scene || typing() || $("#layer").children.length) return;
  const mod = e.ctrlKey || e.metaKey, step = e.shiftKey ? 0.5 : 1;
  const found = mod ? { KeyZ: e.shiftKey ? redo : undo, KeyY: redo, KeyC: copy, KeyV: paste, KeyD: () => duplicate(), KeyA: () => { setTool("select"); select(app.scene.components.map((c) => c.id)); } }[e.code]
    : W.eye.turning ? null : {
      ...Object.fromEntries(Object.entries(TOOLS).map(([t, [, k]]) => ["Key" + k, () => { setTool(t); blip("tool", TONES[t]); }])),
      ...Object.fromEntries(Array.from({ length: 9 }, (_, i) => ["Digit" + (i + 1), () => choose(i)])),
      Delete: remove, Backspace: remove, KeyF: focusSelection, KeyO: flipEdges, Escape: () => act || settings.boxMode === "paste" ? cancel() : select([]),
      KeyR: () => { const way = e.shiftKey ? "left" : "right"; if (settings.boxMode === "paste") return turnPaste(); if (PLACING.includes(tool)) return turnHeld(way); if (S.selected.size) { change(() => { for (const id of S.selected) find(id).yaw = (find(id).yaw + (e.shiftKey ? 315 : 45)) % 360; }); blip("turn"); emit("selection"); } if (chosen.size) turnChosen(way); },
      KeyT: () => { if (settings.boxMode === "paste") return; if (PLACING.includes(tool)) turnHeld("tip"); else if (chosen.size) turnChosen("tip"); },
      ArrowLeft: () => nudge(-step, 0, 0), ArrowRight: () => nudge(step, 0, 0), ArrowUp: () => nudge(0, 0, -step), ArrowDown: () => nudge(0, 0, step), PageUp: () => nudge(0, step, 0), PageDown: () => nudge(0, -step, 0),
    }[e.code];
  if (found) { e.preventDefault(); found(); }
});
W.takeWheel((e) => {                       // over the scene the wheel turns through the hotbar, as in the game
  if (!e.altKey && ["build", "line", "box", "brush"].includes(tool) && !act) { choose((bar.active + (e.deltaY > 0 ? 1 : 8)) % 9); return true; }
  return false;
});

// Dragging from the library ----------------------------------------------------------------

// Places of the page take things too: an element with takes(thing) and gives(thing, x, y).
const taker = (under, thing) => { for (let e = under; e; e = e.parentElement) if (e.takes?.(thing)) return e; return null; };
export function draggable(e, thing, onclick = () => hold(thing)) {
  e.addEventListener("pointerdown", (down) => {
    if (down.button !== 0) return;
    let picture = null, over_ = null;
    const kind = thing.slice(0, thing.indexOf(":")), solid = kind === "block", sticks = ["script", "variable", "trait"].includes(kind);
    const lift = () => {
      picture = h("div.dragged", thingIcon(thing, 54), sticks && h("span", thingName(thing))); document.body.append(picture); blip("grab");
      for (const t of document.querySelectorAll("#inspector *, #library *")) if (t.takes?.(thing)) t.classList.add("open");
    };
    const move = (m) => {
      if (!picture && Math.hypot(m.clientX - down.clientX, m.clientY - down.clientY) > 6) lift();
      if (!picture) return;
      picture.style.transform = `translate(${m.clientX - 27}px, ${m.clientY - 27}px) rotate(${clamp(m.movementX, -12, 12)}deg)`;
      const under = document.elementFromPoint(m.clientX, m.clientY), t = under?.closest?.(".slot") || taker(under, thing);
      if (t !== over_) { over_?.classList.remove("over"); t?.classList.add("over"); over_ = t; if (t) blip("notch"); }
      hoverBlock(null); S.hover(null);
      if (under !== canvas) return frameLines.hide();
      pointer = { x: m.clientX, y: m.clientY };
      const a = aimed();
      if (sticks && a.component) { frameLines.hide(); S.hover(a.id); } else if (sticks && a.cell) { frameLines.hide(); hoverBlock(a.cell); }
      else if (a.hit) { const p = solid ? target(a.hit) : standing(a.hit).map(Math.floor); showFrame(p, p, "--second"); } else frameLines.hide();
    };
    const up = (u) => {
      removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", up);
      if (!picture) return u.type === "pointerup" && onclick(u);
      picture.remove(); frameLines.hide(); hoverBlock(null); S.hover(null); over_?.classList.remove("over");
      document.querySelectorAll(".open").forEach((t) => t.classList.remove("open"));
      if (u.type !== "pointerup") return;
      const under = document.elementFromPoint(u.clientX, u.clientY), slot = under?.closest?.(".slot"), t = taker(under, thing);
      if (slot) return hold(thing, +slot.dataset.slot);
      if (t) return t.gives(thing, u.clientX, u.clientY);
      if (under === canvas) { pointer = { x: u.clientX, y: u.clientY }; useThing({ kind, id: thing.slice(kind.length + 1) }, cast()); if (!solid && tool !== "select") setTool("select"); }
    };
    addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("pointercancel", up);
  });
  e.addEventListener("keydown", (k) => { if (k.key === "Enter") { k.preventDefault(); onclick(k); } });
  return e;
}
drawTools(); drawOptions();
