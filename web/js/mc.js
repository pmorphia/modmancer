// Minecraft's looks: block states to models to triangles, textures in one array on the graphics
// card, and icons. The data comes from the player's own copy of the game (lib/mc.fw); without
// it, a few plain blocks painted here take its place.
import * as THREE from "three";
import { app, gameUrl, projectUrl, pretty, h } from "./util.js";

const SIZE = 32;                         // pixels of a layer; 16-pixel textures are doubled
export const pack = { states: {}, models: {}, items: {}, textures: {}, names: {}, particles: [], sounds: [] };
export let plain = false;                // whether the game's files are missing
const own = {}, before = {};                          // textures of the project: "mod:block/ruby" → canvas

export const short = (id) => id.replace(/^minecraft:/, "");
const bare = (id) => short(id.split("[")[0]);
export const nameOf = (id) => {
  const b = bare(id);
  return app.scene?.types?.[b]?.name || usualName(id);
};
export const usualName = (id) => {
  const b = bare(id);
  return pack.names["block." + b] || pack.names["item." + b] || pack.names["entity." + b] || pretty(b);
};

export async function loadPack() {
  if (app.info.assets) {
    const response = await fetch(gameUrl("pack.json"));
    if (response.ok) { Object.assign(pack, await response.json()); plain = false; return; }
  }
  plain = true;
  const paints = { stone: "#7f7f7f", grass_block: "#6a9a45", dirt: "#79553a", oak_planks: "#a88754", oak_log: "#6b5232", bricks: "#96604f", sand: "#dbcfa3", glass: "#c7e4e8", cobblestone: "#6f6f6f", white_wool: "#e9ecec", copper_block: "#c06b4f", gold_block: "#f6d03d", diamond_block: "#62ede4", iron_bars: "#8b8d8a", iron_block: "#dcdcdc", chest: "#a2702d" };
  for (const [name, color] of Object.entries(paints)) {
    pack.states[name] = { variants: { "": { model: "block/" + name } } };
    pack.models["block/" + name] = { parent: "block/cube_all", textures: { all: "block/" + name } };
    pack.items[name] = { model: { type: "minecraft:model", model: "block/" + name } };
    own["block/" + name] = speckle(color, name === "glass");
  }
  const faces = Object.fromEntries(["down", "up", "north", "south", "west", "east"].map((d) => [d, { uv: [0, 0, 16, 16], texture: "#all", cullface: d }]));
  pack.models["block/cube_all"] = { elements: [{ from: [0, 0, 0], to: [16, 16, 16], faces }] };
  for (const i of ["diamond", "emerald", "stick", "apple"]) { pack.items[i] = { model: { model: "item/" + i } }; pack.models["item/" + i] = { textures: { layer0: "item/" + i } }; own["item/" + i] = speckle({ diamond: "#4aedd9", emerald: "#17dd62", stick: "#896727", apple: "#dd1725" }[i]); }
  pack.names = Object.fromEntries(["zombie", "skeleton", "creeper", "cow", "pig", "sheep", "chicken", "spider"].map((m) => ["entity." + m, pretty(m)]));
  pack.particles = ["flame", "heart", "smoke", "cloud"];
  pack.sounds = ["block.note_block.pling", "entity.experience_orb.pickup"];
}

function speckle(color, clear) {
  const c = h("canvas", { width: 16, height: 16 }), g = c.getContext("2d");
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const n = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
    if (clear && x && y && x < 15 && y < 15) continue;
    g.fillStyle = color; g.fillRect(x, y, 1, 1);
    g.fillStyle = `rgba(${n > 0.5 ? "255,255,255" : "0,0,0"},${Math.abs(n - 0.5) * 0.3})`; g.fillRect(x, y, 1, 1);
  }
  return c;
}

const GAMES = /^resources\/assets\/minecraft\/textures\/([\w/]+)\.png$/;
export const gamePath = (texture) => `resources/assets/minecraft/textures/${texture}.png`;
// The pictures a kind of block is drawn with. Chests, signs, and beds have none of their own.
export function texturesOf(id) {
  id = bare(id);
  if (/^(water|lava)$/.test(id)) return [`block/${id}_still`, `block/${id}_flow`];
  if (special(id)) return [];
  const s = pack.states[id], all = new Set();
  const look = (v) => { for (const one of [v].flat()) { const m = model(one.model); for (const name of Object.keys(m?.textures || {})) if (name !== "particle") { const t = follow(m.textures, "#" + name); if (t) all.add(short(t)); } } };
  for (const v of Object.values(s?.variants || {})) look(v);
  for (const p of s?.multipart || []) look(p.apply);
  return [...all];
}
// The project's textures become blocks and items of their own.
export async function loadOwn() {
  const { id, files, ownBlocks, ownItems } = app.project;
  const content = app.scene?.content || [];
  const blocks = new Set([...ownBlocks, ...content.filter((c) => c.kind === "block").map((c) => c.name)]);
  const items = new Set([...ownItems, ...content.filter((c) => c.kind !== "block").map((c) => c.name)]);
  for (const key of Object.keys(pack.states)) if (key.includes(":")) delete pack.states[key];
  for (const key of Object.keys(pack.items)) if (key.includes(":")) delete pack.items[key];
  for (const t of Object.keys(before)) if (!files.includes(gamePath(t))) { const old = before[t]; delete before[t]; if (old) own[t] = old; else delete own[t]; if (layers.has(t)) paint(layers.get(t), t); }
  await Promise.all(files.map(async (f) => {
    const theirs = f.match(GAMES)?.[1];
    if (theirs) {                          // a picture of the game's that the mod replaces
      const image = await picture(projectUrl(f) + "?" + Date.now()).catch(() => null);
      if (image) { if (!(theirs in before)) before[theirs] = own[theirs]; setOwn(theirs, image); }
      return;
    }
    const m = f.match(/^assets\/textures\/(block|item)\/([\w/]+)\.png$/);
    if (m) { const image = await picture(projectUrl(f) + "?" + Date.now()).catch(() => null); if (image) setOwn(`${id}:${m[1]}/${m[2]}`, image); }
  }));
  const missing = speckle("#ff00dc");
  for (const name of blocks) {
    const texture = `${id}:block/${name}`;
    own[texture] ||= missing;
    pack.states[`${id}:${name}`] = { variants: { "": { model: texture } } };
    pack.models[texture] = { parent: "block/cube_all", textures: { all: texture } };
    pack.items[`${id}:${name}`] = { model: { model: texture } };
  }
  for (const name of items) {
    const texture = `${id}:item/${name}`;
    own[texture] ||= missing;
    pack.items[`${id}:${name}`] = { model: { model: texture } };
    pack.models[texture] = { textures: { layer0: texture } };
  }
  baked.clear(); icons.clear(); property.clear(); usualProps.clear();
}
export function setOwn(texture, image) {
  if (!texture.includes(":") && !(texture in before)) before[texture] = own[texture];
  own[texture] = image;
  if (!texture.includes(":")) icons.clear();
  for (const key of [...icons.keys()]) if (key.includes(":")) icons.delete(key);
  if (layers.has(texture)) paint(layers.get(texture), texture);
}
const picture = (src) => new Promise((done, fail) => { const i = new Image(); i.onload = () => done(i); i.onerror = fail; i.src = src; });

const pictures = new Map();
export function textureImage(name) {
  name = short(name);
  if (own[name]) return Promise.resolve(own[name]);
  if (!pictures.has(name)) pictures.set(name, pack.textures[name] ? picture("data:image/png;base64," + pack.textures[name]) : Promise.resolve(null));
  return pictures.get(name);
}

// Textures ---------------------------------------------------------------------------------

const LAYERS = 1024;
const layers = new Map();
const data = new Uint8Array(SIZE * SIZE * 4 * LAYERS);
export const array = new THREE.DataArrayTexture(data, SIZE, SIZE, LAYERS);
Object.assign(array, { colorSpace: THREE.SRGBColorSpace, magFilter: THREE.NearestFilter, minFilter: THREE.NearestMipmapLinearFilter, generateMipmaps: true, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
const scratch = h("canvas", { width: SIZE, height: SIZE }).getContext("2d", { willReadFrequently: true });
scratch.imageSmoothingEnabled = false;
export const averages = [];              // the mean color of each layer, for particles
const seeThrough = [];                   // layers with half-transparent pixels

function layerOf(texture) {
  texture = short(texture || "missing");
  if (!layers.has(texture)) {
    if (layers.size >= LAYERS) return 0;
    layers.set(texture, layers.size);
    paint(layers.size - 1, texture);
  }
  return layers.get(texture);
}
const waiting = new Set();
async function paint(layer, texture) {
  waiting.add(texture);
  const image = await textureImage(texture);
  waiting.delete(texture);
  scratch.clearRect(0, 0, SIZE, SIZE);
  if (image) scratch.drawImage(image, 0, 0, image.width, Math.min(image.width, image.height), 0, 0, SIZE, SIZE);   // the first frame of an animation
  else { scratch.fillStyle = "#ff00dc"; scratch.fillRect(0, 0, SIZE, SIZE); }
  const pixels = scratch.getImageData(0, 0, SIZE, SIZE).data;
  let r = 0, g = 0, b = 0, n = 0, soft = 0;
  for (let i = 0; i < pixels.length; i += 4) if (pixels[i + 3] > 20) { r += pixels[i]; g += pixels[i + 1]; b += pixels[i + 2]; n++; if (pixels[i + 3] < 235) soft++; }
  averages[layer] = n ? [r / n / 255, g / n / 255, b / n / 255] : [1, 1, 1];
  // Clear pixels take the mean color, or smaller versions of the texture get dark edges.
  for (let i = 0; i < pixels.length; i += 4) if (!pixels[i + 3]) { pixels[i] = r / (n || 1); pixels[i + 1] = g / (n || 1); pixels[i + 2] = b / (n || 1); }
  data.set(pixels, layer * SIZE * SIZE * 4);
  array.needsUpdate = true;
  if ((soft > 40) !== !!seeThrough[layer]) { seeThrough[layer] = soft > 40; onTranslucent(); }
  else ready();
}
let onTranslucent = () => {}, onReady = () => {}, timer;
const ready = () => { clearTimeout(timer); timer = setTimeout(() => waiting.size || onReady(), 30); };
export const whenChanged = (translucent, texturesReady) => { onTranslucent = () => { translucent(); ready(); }; onReady = texturesReady; };

// Models -----------------------------------------------------------------------------------

const DIRS = { down: [0, -1, 0], up: [0, 1, 0], north: [0, 0, -1], south: [0, 0, 1], west: [-1, 0, 0], east: [1, 0, 0] };
export const DIR_LIST = Object.values(DIRS);
const CORNERS = {      // counterclockwise from outside, starting at the top left of the texture
  up: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]], down: [[0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1]],
  north: [[1, 1, 0], [1, 0, 0], [0, 0, 0], [0, 1, 0]], south: [[0, 1, 1], [0, 0, 1], [1, 0, 1], [1, 1, 1]],
  west: [[0, 1, 0], [0, 0, 0], [0, 0, 1], [0, 1, 1]], east: [[1, 1, 1], [1, 0, 1], [1, 0, 0], [1, 1, 0]],
};

function model(id) {
  id = short(id);
  const m = pack.models[id];
  if (!m) return null;
  const parent = m.parent ? model(m.parent) : null;
  return { textures: { ...parent?.textures, ...m.textures }, elements: m.elements || parent?.elements, flat: /item\/generated|item\/handheld/.test(m.parent || "") || parent?.flat || !!m.textures?.layer0 };
}
function follow(textures, name) {
  for (let i = 0; i < 12 && name; i++) {
    if (typeof name === "object") name = name.sprite;
    if (!name?.startsWith("#")) return name;
    name = textures[name.slice(1)];
  }
  return name;
}

export function parseState(state) {
  const m = state.match(/^([^[]+)(?:\[(.*)\])?$/);
  return { id: short(m[1]), props: Object.fromEntries((m[2] || "").split(",").filter(Boolean).map((p) => p.split("="))) };
}
export const formatState = (id, props) => {
  const keys = Object.keys(props);
  return (id.includes(":") ? id : "minecraft:" + id) + (keys.length ? `[${keys.sort().map((k) => `${k}=${props[k]}`).join(",")}]` : "");
};

// Which properties a block has, as far as its looks show, and the values each can take.
// Those of blocks that the game draws in its own way are in none of its files.
const FOUR = ["north", "east", "south", "west"], ALL_ROUND = Array.from({ length: 16 }, (_, i) => String(i));
const unlisted = (id) => /shulker_box$/.test(id) ? { facing: [...FOUR, "up", "down"] } : /chest$|_wall_(banner|head|skull)$|golem_statue$|^decorated_pot$/.test(id) ? { facing: FOUR }
  : /_(banner|skull)$|_head$/.test(id) && id !== "piston_head" ? { rotation: ALL_ROUND } : {};
const property = new Map();
export function propertiesOf(id) {
  id = bare(id);
  if (property.has(id)) return property.get(id);
  const found = {}, add = (k, v) => { for (const value of String(v).split("|")) (found[k] ||= new Set()).add(value); };
  const s = pack.states[id];
  for (const key of Object.keys(s?.variants || {})) for (const p of key.split(",").filter(Boolean)) add(...p.split("="));
  const conditions = (w) => { for (const [k, v] of Object.entries(w || {})) k === "OR" || k === "AND" ? v.forEach(conditions) : add(k, v); };
  for (const part of s?.multipart || []) conditions(part.when);
  const out = Object.fromEntries(Object.entries(found).map(([k, v]) => {
    if (v.size === 1 && (v.has("true") || v.has("false"))) { v.add("true"); v.add("false"); }
    if (["north", "south", "east", "west"].includes(k) && (v.has("low") || v.has("side"))) v.add("none");
    return [k, [...v].sort((a, b) => a - b || 0)];
  }));
  if (s) for (const [k, v] of Object.entries(unlisted(id))) out[k] ||= v;
  property.set(id, out);
  return out;
}
const DEFAULTS = { facing: "north", half: "bottom", shape: "straight", axis: "y", type: "bottom", face: "floor", hinge: "left", part: "foot", attachment: "floor", tilt: "none", rotation: "0", leaves: "none", mode: "compare", orientation: "north_up", up: "true", hanging: "false", in_wall: "false", thickness: "tip", vertical_direction: "up", sculk_sensor_phase: "inactive", trial_spawner_state: "inactive", vault_state: "inactive" };
// What the game means when it leaves a property out, where that is not what the editor would choose.
const USUAL = {
  facing: [[/amethyst_(cluster|bud)$|_rod$|ice_crystal|shulker_box$/, "up"], [/^hopper$/, "down"], [/^observer$/, "south"]],
  face: [[/./, "wall"]], rotation: [[/_(sign|banner)$/, "8"]], lit: [[/campfire$|^redstone_(wall_)?torch$/, "true"]],
  up: [[/^(chorus_plant|fire|glow_lichen|resin_clump|sculk_vein|vine)$/, "false"]], leaves: [[/^bamboo$/, "none"]],
  level: [[/^composter$/, "0"], [/^light$/, "15"]], creaking_heart_state: [[/./, "uprooted"]], tip: [[/./, "true"]], bottom: [[/moss_carpet$/, "true"]],
  flower_amount: [[/./, "1"]], waterlogged: [[/^sea_pickle$/, "true"]], mode: [[/^structure_block$/, "load"], [/^test_block$/, "start"]],
};
for (const side of [...FOUR, "down"]) USUAL[side] = [[/^(brown_mushroom_block|red_mushroom_block|mushroom_stem)$/, "true"]];
const usualProps = new Map();
export function usualOf(id) {
  id = bare(id);
  if (!usualProps.has(id)) usualProps.set(id, Object.fromEntries(Object.entries(parseState(defaultState(id)).props).map(([k, v]) => { const u = USUAL[k]?.find(([which]) => which.test(id))?.[1]; return [k, u ?? v]; })));
  return usualProps.get(id);
}
// A state with everything it leaves out. Worlds leave out all of it when it is as usual.
export function fullState(state) {
  const { id, props } = parseState(state), all = { ...usualOf(id), ...props };
  return { id, props: all, state: formatState(id, all) };
}
export function defaultState(id) {
  const props = {};
  for (const [k, values] of Object.entries(propertiesOf(id))) {
    const wanted = [DEFAULTS[k], "false", "none", "0", "1", "north", "lower", "y"].find((d) => values.includes(d));
    props[k] = k === "facing" && /shulker_box$/.test(id) ? "up" : k === "half" && values.includes("lower") ? "lower" : k === "shape" && values.includes("north_south") ? "north_south" : k === "up" && bare(id) === "vine" ? "false" : wanted ?? values[0];
  }
  return formatState(bare(id), props);
}

function chosen(id, props) {
  const s = pack.states[id];
  if (!s) return [];
  const one = (v) => Array.isArray(v) ? v[0] : v;
  if (s.variants) {
    for (const [key, v] of Object.entries(s.variants))
      if (key.split(",").filter(Boolean).every((p) => { const [k, value] = p.split("="); return props[k] === undefined || props[k] === value; })) return [one(v)];
    return [one(Object.values(s.variants)[0])];
  }
  const holds = (w) => !w || Object.entries(w).every(([k, v]) => k === "OR" ? v.some(holds) : k === "AND" ? v.every(holds) : String(v).split("|").includes(props[k] ?? "false"));
  return s.multipart.filter((p) => holds(p.when)).map((p) => one(p.apply));
}

const GRASS = [0.49, 0.74, 0.35], WATER = [0.25, 0.46, 0.89];
function tintOf(id) {
  if (/grass|fern|sugar_cane|clover/.test(id)) return GRASS;
  if (/birch_leaves/.test(id)) return [0.5, 0.65, 0.33];
  if (/spruce_leaves/.test(id)) return [0.38, 0.6, 0.38];
  if (/leaves|vine/.test(id)) return [0.42, 0.68, 0.24];
  if (/water|cauldron/.test(id)) return WATER;
  if (/lily_pad/.test(id)) return [0.13, 0.5, 0.19];
  if (/redstone_wire/.test(id)) return [0.6, 0, 0];
  if (/stem/.test(id)) return [0.6, 0.75, 0.2];
  return [1, 1, 1];
}

function turn(p, axis, degrees, origin) {          // rotates a point around an axis, right-handed
  const a = degrees * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), [x, y, z] = p.map((n, i) => n - origin[i]);
  const r = axis === "x" ? [x, y * c - z * s, y * s + z * c] : axis === "y" ? [x * c + z * s, y, -x * s + z * c] : [x * c - y * s, x * s + y * c, z];
  return r.map((n, i) => n + origin[i]);
}
const nearestDir = (n) => DIR_LIST.reduce((best, d, i) => { const dot = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]; return dot > best[0] ? [dot, i] : best; }, [-9, 0])[1];

function bakeElements(m, { x = 0, y = 0, uvlock = false }, tint, quads) {
  for (const e of m.elements || []) {
    const from = e.from.map((n) => n / 16), to = e.to.map((n) => n / 16);
    for (const [dir, face] of Object.entries(e.faces || {})) {
      const f = e.from, t = e.to;
      const uv = face.uv || { up: [f[0], f[2], t[0], t[2]], down: [f[0], 16 - t[2], t[0], 16 - f[2]], north: [16 - t[0], 16 - t[1], 16 - f[0], 16 - f[1]], south: [f[0], 16 - t[1], t[0], 16 - f[1]], west: [f[2], 16 - t[1], t[2], 16 - f[1]], east: [16 - t[2], 16 - t[1], 16 - f[2], 16 - f[1]] }[dir];
      let points = CORNERS[dir].map((c) => c.map((n, i) => (n ? to[i] : from[i])));
      let normal = DIRS[dir];
      if (e.rotation) {
        const o = e.rotation.origin.map((n) => n / 16), turns = e.rotation.axis ? [[e.rotation.axis, e.rotation.angle]] : ["x", "y", "z"].filter((a) => e.rotation[a]).map((a) => [a, e.rotation[a]]);
        for (const [axis, angle] of turns) {
          points = points.map((p) => turn(p, axis, angle, o));
          normal = turn(normal, axis, angle, [0, 0, 0]);
          if (e.rotation.rescale) { const k = 1 / Math.cos(Math.abs(angle) * Math.PI / 180); points = points.map((p) => p.map((n, i) => "xyz"[i] === axis ? n : o[i] + (n - o[i]) * k)); }
        }
      }
      const middle = [0.5, 0.5, 0.5];
      if (x) { points = points.map((p) => turn(p, "x", -x, middle)); normal = turn(normal, "x", -x, [0, 0, 0]); }
      if (y) { points = points.map((p) => turn(p, "y", -y, middle)); normal = turn(normal, "y", -y, [0, 0, 0]); }
      let uvs = [[uv[0], uv[1]], [uv[0], uv[3]], [uv[2], uv[3]], [uv[2], uv[1]]];
      for (let i = 0; i < (face.rotation || 0) / 90; i++) uvs.unshift(uvs.pop());
      if (uvlock && (x || y)) uvs = points.map((p) => { const d = nearestDir(normal); return (d === 1 ? [p[0], p[2]] : d === 0 ? [p[0], 1 - p[2]] : d === 2 ? [1 - p[0], 1 - p[1]] : d === 3 ? [p[0], 1 - p[1]] : d === 4 ? [p[2], 1 - p[1]] : [1 - p[2], 1 - p[1]]).map((n) => n * 16); });
      let cull = -1;
      if (face.cullface) { let c = DIRS[face.cullface === "bottom" ? "down" : face.cullface]; if (c) { if (x) c = turn(c, "x", -x, [0, 0, 0]); if (y) c = turn(c, "y", -y, [0, 0, 0]); cull = nearestDir(c); } }
      quads.push({ points: points.flat(), uvs: uvs.flat().map((n) => n / 16), normal, layer: layerOf(follow(m.textures, face.texture)), tint: face.tintindex !== undefined ? tint : [1, 1, 1], cull, shade: e.shade !== false });
    }
  }
}

const box = (from, to, texture, uvs = {}) => ({ from, to, faces: Object.fromEntries(Object.keys(DIRS).map((d) => [d, { uv: uvs[d] || [0, 0, 16, 16], texture }])) });
// Blocks the game draws in its own way, near enough.
function special(id) {
  if (/_(bed|sign)$/.test(id) && Object.values(pack.states[id]?.variants || {}).some((v) => model([v].flat()[0].model)?.elements)) return null;      // has a model since 26
  if (/chest$/.test(id)) return { textures: { p: /copper/.test(id) ? "block/copper_block" : /ender/.test(id) ? "block/obsidian" : "block/oak_planks", k: "block/iron_block" }, elements: [box([1, 0, 1], [15, 10, 15], "#p"), box([1, 10.3, 1], [15, 14, 15], "#p"), box([7, 8, 0], [9, 12, 1], "#k", Object.fromEntries(Object.keys(DIRS).map((d) => [d, [4, 4, 6, 8]])))] };
  const wool = id.match(/^(\w+)_(bed|banner|wall_banner)$/);
  if (wool?.[2] === "bed") return { textures: { w: `block/${wool[1]}_wool`, p: "block/oak_planks" }, elements: [box([0, 3, 0], [16, 9, 16], "#w"), ...[[0, 0], [13, 0], [0, 13], [13, 13]].map(([a, b]) => box([a, 0, b], [a + 3, 3, b + 3], "#p"))] };
  if (wool) return { textures: { w: `block/${wool[1]}_wool`, p: "block/oak_log" }, elements: [box([1, 2, 7.5], [15, 27, 8.2], "#w"), box([7, 0, 8.2], [9, 28, 9.6], "#p")] };
  if (/_(sign|wall_sign|hanging_sign|wall_hanging_sign)$/.test(id)) return { textures: { p: `block/${id.replace(/_(wall_)?(hanging_)?sign$/, "")}_planks` }, elements: [box([0, 7, 7], [16, 15, 9], "#p"), box([7, 0, 7], [9, 7, 9], "#p")] };
  if (id === "water" || id === "lava") return { textures: { w: `block/${id}_still` }, elements: [{ ...box([0, 0, 0], [16, 14, 16], "#w"), faces: Object.fromEntries(Object.keys(DIRS).map((d) => [d, { uv: [0, 0, 16, 16], texture: "#w", tintindex: 0, cullface: d }])) }] };
  if (/(skull|head)$/.test(id) && id !== "piston_head") return { textures: { p: "block/bone_block_side", e: "block/coal_block" }, elements: [box([4, 0, 4], [12, 8, 12], "#p"), box([5, 3, 3.8], [7, 5, 4], "#e"), box([9, 3, 3.8], [11, 5, 4], "#e")] };
  if (/shulker_box$/.test(id)) return { textures: { p: pack.textures["block/" + id] ? "block/" + id : "block/purpur_block" }, elements: [box([0, 0, 0], [16, 16, 16], "#p")] };
  return null;
}

const baked = new Map();
// The faces of a block state, and whether it hides what is behind it.
export function bake(state) {
  if (baked.has(state)) return baked.get(state);
  const { id, props } = fullState(state), quads = [], tint = tintOf(id), odd = special(id), wet = /^(water|lava)$/.test(id) ? id : props.waterlogged === "true" ? "water" : null;
  if (/^(cave_|void_)?air$/.test(id)) { /* nothing to see */ }
  else if (odd) bakeElements(odd, { y: props.rotation ? 180 + props.rotation * 22.5 : { east: 90, south: 180, west: 270 }[props.facing] || 0 }, tint, quads);
  else for (const v of chosen(id, props)) {
    const m = model(v.model);
    if (m?.elements) bakeElements(m, v, tint, quads);
    else if (m?.textures?.particle) bakeElements({ textures: { p: follow(m.textures, "#particle") }, elements: [box([2, 0, 2], [14, 14, 14], "#p")] }, v, tint, quads);
  }
  const sides = new Set(quads.filter((q) => q.cull >= 0 && Math.abs(area(q.points) - 1) < 0.01).map((q) => q.cull));
  const out = { quads, full: sides.size === 6 && !/glass|leaves|ice$|slime|honey|water|lava|spawner|copper_grate/.test(id), same: /glass|ice$|water|lava|slime/.test(id), id, leaves: /leaves$/.test(id), liquid: /^(water|lava)$/.test(id), glow: /lava|glowstone|sea_lantern|shroomlight|lantern|torch|fire|beacon|froglight|magma/.test(id) };
  out.translucent = () => out.quads.some((q) => seeThrough[q.layer]) || id === "water";
  // Liquid, also around what stands in it: 1 to 7 are lower and lower, and from 8 on it falls.
  if (wet) out.fluid = { kind: wet, high: (wet === id && props.level > 0 && props.level < 8 ? 8 - props.level : 8) / 9, still: layerOf(`block/${wet}_still`), flow: layerOf(`block/${wet}_flow`), tint: tintOf(wet) };
  baked.set(state, out);
  return out;
}
const area = (p) => { const a = [p[3] - p[0], p[4] - p[1], p[5] - p[2]], b = [p[9] - p[0], p[10] - p[1], p[11] - p[2]]; return Math.hypot(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]); };

// Where a corner is on its face, and how large the face is, both in blocks: enough to draw a line
// along the edges. Leaning faces, as of flowers, and very thin ones have none.
export function rimOf(q, v) {
  if (!q.rim) {
    const p = q.points, side = (i) => Math.hypot(p[i] - p[0], p[i + 1] - p[1], p[i + 2] - p[2]), a = side(3), b = side(9);
    q.rim = Math.max(...q.normal.map(Math.abs)) > 0.99 && Math.min(a, b) > 0.12 ? [a, b] : [0, 0];
  }
  const [a, b] = q.rim;
  return [v === 1 || v === 2 ? a : 0, v > 1 ? b : 0, a, b];
}

export function geometryOf(state, center = true) {
  const { quads } = bake(state), g = new THREE.BufferGeometry(), o = center ? 0.5 : 0;
  const position = [], normal = [], uv = [], layer = [], color = [], cell = [], rim = [], index = [];
  quads.forEach((q, i) => {
    for (let v = 0; v < 4; v++) {
      position.push(q.points[v * 3] - o, q.points[v * 3 + 1] - o, q.points[v * 3 + 2] - o); normal.push(...q.normal);
      uv.push(q.uvs[v * 2], q.uvs[v * 2 + 1]); layer.push(q.layer); color.push(...q.tint); cell.push(0, 0, 0); rim.push(...rimOf(q, v));
    }
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  const set = (name, list, n) => g.setAttribute(name, new THREE.Float32BufferAttribute(list, n));
  set("position", position, 3); set("normal", normal, 3); set("uv", uv, 2); set("layer", layer, 1); set("color", color, 3); set("cell", cell, 3); set("rim", rim, 4);
  g.setIndex(index);
  return g;
}

// Block faces take their picture from the array; `wave` moves whole blocks: they rise into place
// when a scene opens, and a ripple runs through them when the time of day changes.
// `edges`: how strong the faint lines around blocks are, and from which brightness they are dark.
export const edges = { power: { value: 0.35 }, split: { value: 0.06 }, width: { value: 1 }, far: { value: 1e6 } };
export const wave = { center: { value: new THREE.Vector3() }, reveal: { value: 0 }, ripple: { value: -100 } };
function hook(material, depth, power = edges.power) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { blocks: { value: array }, waveCenter: wave.center, waveReveal: wave.reveal, waveRipple: wave.ripple, edgePower: power, edgeSplit: edges.split, edgeWidth: edges.width, edgeFar: edges.far });
    const lines = !depth && power;
    shader.vertexShader = "attribute float layer; attribute vec3 cell; attribute vec4 rim; varying vec4 vRim; varying float vLayer; varying vec2 vPicture; uniform vec3 waveCenter; uniform float waveReveal; uniform float waveRipple;\n" +
      shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
        vLayer = layer; vPicture = uv; vRim = rim;
        #ifdef USE_INSTANCING
          vec3 waveAt = instanceMatrix[3].xyz;
        #else
          vec3 waveAt = cell;
        #endif
        float waveD = distance(waveAt.xz, waveCenter.xz) + fract(sin(dot(floor(waveAt.xz), vec2(12.9898, 78.233))) * 43758.5) * 5.0 + max(waveAt.y, 0.0) * 1.4;
        float waveK = 1.0 - clamp((waveReveal - waveD) / 12.0, 0.0, 1.0);
        transformed.y -= waveK * waveK * waveK * 26.0;
        float waveR = waveD - waveRipple;
        transformed.y += exp(-waveR * waveR / 9.0) * 0.7;`);
    shader.fragmentShader = "precision mediump sampler2DArray; uniform sampler2DArray blocks; uniform float edgePower, edgeSplit, edgeWidth, edgeFar; varying vec4 vRim; varying float vLayer; varying vec2 vPicture;\n" +
      shader.fragmentShader.replace("#include <map_fragment>", "vec4 blockTexel = texture(blocks, vec3(vPicture, floor(vLayer + 0.5))); diffuseColor *= blockTexel;")
        .replace("#include <opaque_fragment>", !lines ? "#include <opaque_fragment>" : `#include <opaque_fragment>
          if (edgePower > 0.0 && vRim.z != 0.0) {
            // Lines keep their width on the screen, and fade where blocks get too small for them.
            vec2 span = max(fwidth(vRim.xy), 1e-5), off = vRim.z < 0.0 ? 0.5 - abs(fract(vRim.xy) - 0.5) : min(vRim.xy, vRim.zw - vRim.xy);
            vec2 lines = (1.0 - smoothstep(edgeWidth * 0.5, edgeWidth * 0.5 + 1.0, off / span)) * (1.0 - smoothstep(0.07, 0.3, span));
            float line = max(lines.x, lines.y) * edgePower;
            #ifdef USE_FOG
              line *= 1.0 - smoothstep(edgeFar * 0.6, edgeFar, vFogDepth);
            #endif
            if (line > 0.004) {          // most of a face has none, and need not ask for the rest
            // Dark lines on light blocks, light lines on dark ones, judged by the whole picture.
            float bright = dot(textureLod(blocks, vec3(vPicture, floor(vLayer + 0.5)), 8.0).rgb * vColor.rgb, vec3(0.2126, 0.7152, 0.0722));
            gl_FragColor.rgb = bright > edgeSplit ? gl_FragColor.rgb * (1.0 - line * 0.85) : mix(gl_FragColor.rgb, vec3(0.75, 0.85, 0.85), line * edgePower * 0.35);
            gl_FragColor.a = max(gl_FragColor.a, line * 0.8);
            }
          }`);
  };
  material.customProgramCacheKey = () => depth ? "block-depth" : power ? "block" : "block-far";
  return material;
}
export const solid = hook(new THREE.MeshLambertMaterial({ vertexColors: true, alphaTest: 0.3 }));
// For blocks without holes: the graphics card can skip what is hidden behind them.
export const whole = hook(new THREE.MeshLambertMaterial({ vertexColors: true }));
// The same for land far away, without the lines around blocks.
export const farSolid = hook(new THREE.MeshLambertMaterial({ vertexColors: true, alphaTest: 0.3 }), false, null);
export const farWhole = hook(new THREE.MeshLambertMaterial({ vertexColors: true }), false, null);
export const clear = hook(new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
export const ghost = hook(new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false }));
export const depth = hook(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaTest: 0.3 }), true);
export const depthWhole = hook(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), true);
const still = hook(new THREE.MeshLambertMaterial({ vertexColors: true, alphaTest: 0.1, side: THREE.DoubleSide }), false, { value: 0 });     // pictures of blocks have no lines

// Icons ------------------------------------------------------------------------------------

let studio;
const icons = new Map();
function drawBlock(state) {
  if (!studio) {
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setSize(64, 64, false);
    const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-0.82, 0.82, 0.82, -0.82, 0.1, 10);
    camera.position.set(2, 1.65, 2); camera.lookAt(0, 0, 0);
    const sun = new THREE.DirectionalLight(0xffffff, 2.1); sun.position.set(1, 3, 2.2);
    scene.add(sun, new THREE.AmbientLight(0xffffff, 1.5));
    studio = { renderer, scene, camera, mesh: new THREE.Mesh(new THREE.BufferGeometry(), still) };
    studio.mesh.frustumCulled = false;
    scene.add(studio.mesh);
  }
  const { renderer, scene, camera, mesh } = studio;
  mesh.geometry.dispose();
  mesh.geometry = geometryOf(state);
  const r = wave.reveal.value, p = wave.ripple.value;
  wave.reveal.value = 1e6; wave.ripple.value = -1e4;
  renderer.render(scene, camera);
  wave.reveal.value = r; wave.ripple.value = p;
  return renderer.domElement;
}

// Which picture an item has: { texture } for flat ones, or { block } for a state to draw.
export function itemLook(id) {
  id = bare(id);
  let m = pack.items[id]?.model;
  for (let i = 0; m && !m.model?.includes?.("/") && i < 8; i++) m = m.type?.endsWith("special") ? null : m.entries?.[0]?.model || m.fallback || m.on_false || m.models?.[0] || m.cases?.[0]?.model || (typeof m.model === "object" ? m.model : null);
  const found = m?.model && model(m.model);
  if (found?.flat && found.textures.layer0) return { texture: follow(found.textures, "#layer0"), over: found.textures.layer1 && follow(found.textures, "#layer1") };
  if (pack.states[id]) return { block: defaultState(id) };
  if (pack.textures["item/" + id]) return { texture: "item/" + id };
  const base = short(m?.base || "").replace("item/", "");
  return pack.states[base] ? { block: defaultState(base) } : { texture: "item/barrier" };
}

// A canvas with the picture of an item, block, or anything named "texture:item/clock".
export function iconOf(id, size = 40) {
  const c = h("canvas.pic", { width: 64, height: 64, style: { width: size + "px", height: size + "px" } }), g = c.getContext("2d");
  g.imageSmoothingEnabled = false;
  const look = id.startsWith("texture:") ? { texture: id.slice(8) } : itemLook(id);
  const draw = async () => {
    if (look.texture) {
      for (const t of [look.texture, look.over]) if (t) { const image = await textureImage(t); if (image) g.drawImage(image, 0, 0, image.width, Math.min(image.width, image.height), 0, 0, 64, 64); }
      return;
    }
    if (!icons.has(look.block)) {
      const names = bake(look.block).quads.map((q) => [...layers].find(([, l]) => l === q.layer)?.[0]).filter((n) => waiting.has(n));
      for (let i = 0; i < 40 && names.some((n) => waiting.has(n)); i++) await new Promise((r) => setTimeout(r, 15));
      const kept = h("canvas", { width: 64, height: 64 });
      kept.getContext("2d").drawImage(drawBlock(look.block), 0, 0, 64, 64);
      icons.set(look.block, kept);
    }
    g.clearRect(0, 0, 64, 64);
    g.drawImage(icons.get(look.block), 0, 0);
  };
  draw();
  return c;
}

export const blockList = () => Object.keys(pack.states).filter((id) => !/^(air|cave_air|void_air|moving_piston|piston_head|end_portal|end_gateway|nether_portal|bubble_column|light|structure_void)$/.test(id) && !(/wall_(torch|sign|banner|head|skull|fan|hanging_sign)|_wall_(torch|sign|banner|head|skull|fan|hanging_sign)/.test(id)) && (pack.items[id] || /^(water|lava|fire|soul_fire)$/.test(id)) && !/^potted_/.test(id));
export const itemList = () => Object.keys(pack.items).filter((id) => id !== "air");
export const mobList = () => Object.keys(pack.names).filter((n) => n.startsWith("entity.") && (plain || pack.items[n.slice(7) + "_spawn_egg"])).map((n) => n.slice(7));
export const effectList = () => Object.keys(pack.names).filter((n) => n.startsWith("effect.")).map((n) => n.slice(7));

// An item as the game drops it: its picture, one pixel thick.
export async function extruded(id) {
  const look = itemLook(id);
  if (look.block) return new THREE.Mesh(geometryOf(look.block), solid);
  return slab(await textureImage(look.texture), look.over && await textureImage(look.over));
}
export function slab(image, over) {
  const n = Math.min(image?.width || 16, 64), c = h("canvas", { width: n, height: n }), g = c.getContext("2d", { willReadFrequently: true });
  if (image) g.drawImage(image, 0, 0, image.width, Math.min(image.width, image.height), 0, 0, n, n);
  if (over) g.drawImage(over, 0, 0, n, n);
  const p = g.getImageData(0, 0, n, n).data, at = (x, y) => x >= 0 && y >= 0 && x < n && y < n && p[(y * n + x) * 4 + 3] > 20;
  const position = [], normal = [], color = [], index = [], s = 1 / n, d = 1 / 32, c3 = new THREE.Color();
  const quad = (a, b, cc, dd, nn) => { const i = position.length / 3; position.push(...a, ...b, ...cc, ...dd); for (let k = 0; k < 4; k++) { normal.push(...nn); color.push(c3.r, c3.g, c3.b); } index.push(i, i + 1, i + 2, i, i + 2, i + 3); };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (!at(x, y)) continue;
    const i = (y * n + x) * 4;
    c3.setRGB(p[i] / 255, p[i + 1] / 255, p[i + 2] / 255, THREE.SRGBColorSpace);
    const l = x * s - 0.5, r = l + s, t = 0.5 - y * s, b = t - s;
    quad([l, t, d], [l, b, d], [r, b, d], [r, t, d], [0, 0, 1]); quad([r, t, -d], [r, b, -d], [l, b, -d], [l, t, -d], [0, 0, -1]);
    if (!at(x - 1, y)) quad([l, t, -d], [l, b, -d], [l, b, d], [l, t, d], [-1, 0, 0]);
    if (!at(x + 1, y)) quad([r, t, d], [r, b, d], [r, b, -d], [r, t, -d], [1, 0, 0]);
    if (!at(x, y - 1)) quad([l, t, -d], [l, t, d], [r, t, d], [r, t, -d], [0, 1, 0]);
    if (!at(x, y + 1)) quad([l, b, d], [l, b, -d], [r, b, -d], [r, b, d], [0, -1, 0]);
  }
  const geometry = new THREE.BufferGeometry();
  for (const [name, list] of [["position", position], ["normal", normal], ["color", color]]) geometry.setAttribute(name, new THREE.Float32BufferAttribute(list, 3));
  geometry.setIndex(index);
  return new THREE.Mesh(geometry, flat);
}
const flat = new THREE.MeshLambertMaterial({ vertexColors: true });
