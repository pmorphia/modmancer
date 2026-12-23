// The world the editor shows: blocks in chunks, the ground, the sky, and the camera that flies
// through them.
import * as THREE from "three";
import { app, $, on, Spring, clamp, lerp, calm, typing, emit } from "./util.js";
import * as mc from "./mc.js";
import { THEMES, current } from "./theme.js";
import { wind } from "./sounds.js";
import { setPixel, setThick } from "./outline.js";
import { liquidQuads } from "./liquid.js";

export const canvas = $("#world");
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.info.autoReset = true;
export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 900);
camera.rotation.order = "YXZ";
const NEAR_GROUND = 44;

// Blocks -----------------------------------------------------------------------------------

const chunks = new Map(), dirty = new Set();
let palette = [null], numbers = new Map();
const blockGroup = new THREE.Group();
scene.add(blockGroup);
const chunkKey = (x, y, z) => (((x >> 4) + 8192) * 16384 + (z >> 4) + 8192) * 1024 + (y >> 4) + 512;    // one number: far quicker to look up than text
let nearKey = -1, nearChunk;             // the chunk asked for last; the next question is mostly about it too
let holes = 0;                           // blocks sunk into the ground
// The land of the real world, where the mod has one: each chunk has it beside the scene's own blocks,
// which it is never saved with. Without it there is flat grass, and y = 0 is as low as it goes.
// A block of it that lies buried has HID in its number, until something beside it is taken away. A
// block that was dug out of it is AIR in the scene, which is not the same as nothing.
export const AIR = "minecraft:air";
const HID = 32768, BURIED = 65535, DEEP = -4, HIDDEN = { full: true, id: "", quads: [] }, NONE = new Uint16Array(4096);
let land = false;
export let bottom = DEEP + 1;
const cellOf = (x, y, z) => (x & 15) | (z & 15) << 4 | (y & 15) << 8;

export function getBlock(x, y, z) {
  const key = chunkKey(x, y, z);
  if (key !== nearKey) { nearKey = key; nearChunk = chunks.get(key); }
  const c = nearChunk;
  const s = c ? palette[c.data[cellOf(x, y, z)]] : null;
  return s === AIR ? null : s;
}
// As getBlock, but tells what was dug away from what was never there.
export function rawBlock(x, y, z) {
  const c = chunks.get(chunkKey(x, y, z));
  return c ? palette[c.data[cellOf(x, y, z)]] : null;
}
// What the world has at a place without the scene. Flat worlds are grass on dirt on bedrock.
const flat = (y) => y >= 0 || y < DEEP ? null : y === -1 ? mc.defaultState("grass_block") : y === DEEP ? "minecraft:bedrock" : "minecraft:dirt";
export function landAt(x, y, z) {
  if (!land) return flat(y);
  const n = chunks.get(chunkKey(x, y, z))?.land?.[cellOf(x, y, z)] || 0;
  return n === BURIED ? null : palette[n & (HID - 1)];
}
// What there is to see and to select: the scene's block, or the land's.
export function blockAt(x, y, z) {
  const own = rawBlock(x, y, z);
  return own ? (own === AIR ? null : own) : landAt(x, y, z);
}
export function numberOf(state) {
  if (!numbers.has(state)) { numbers.set(state, palette.length); palette.push(state); }
  return numbers.get(state);
}
export function setBlock(x, y, z, state) {
  const key = chunkKey(x, y, z);
  let c = chunks.get(key);
  if (!c) { if (!state) return; chunks.set(key, c = { x: x >> 4, y: y >> 4, z: z >> 4, data: NONE, land: null, meshes: [] }); nearKey = -1; }
  const cell = cellOf(x, y, z), now = state ? numberOf(state) : 0;
  if (c.data[cell] === now) return;
  if (c.data === NONE) c.data = new Uint16Array(4096);
  if (y === -1) { holes += (now ? 1 : 0) - (c.data[cell] ? 1 : 0); groundAt.set(1e9, 0); }
  c.data[cell] = now;
  dirty.add(key);
  if (now && (land ? c.land?.[cell] : y < 0) && !mc.bake(state).full) uncover(x, y, z);
  const a = x & 15, b = y & 15, d = z & 15;
  if (a % 15 && b % 15 && d % 15) return;      // no other chunk touches this block
  // Shade and the surface of water reach around corners.
  const beside = (n) => n === 0 ? [0, -1] : n === 15 ? [0, 1] : [0];
  for (const dx of beside(a)) for (const dy of beside(b)) for (const dz of beside(d)) { const k = chunkKey(x + dx, y + dy, z + dz); if (chunks.has(k)) dirty.add(k); }
}
// Shows the land around a place that can be looked through now, and on through caves behind it.
function uncover(x, y, z) {
  const todo = [[x, y, z]];
  for (let i = 0; i < todo.length && i < 4000; i++) for (const d of mc.DIR_LIST) {
    const [a, b, e] = todo[i].map((n, k) => n + d[k]), key = chunkKey(a, b, e), cell = cellOf(a, b, e);
    let c = chunks.get(key);
    if (land) {
      const n = c?.land ? c.land[cell] : 0;
      if (!(n & HID) || n === BURIED) continue;
      c.land[cell] = n - HID;
      if (!c.data[cell] && !(baked[n - HID] ||= mc.bake(palette[n - HID] || AIR)).full) todo.push([a, b, e]);
    } else {
      const s = flat(b);
      if (!s || c?.data[cell] || c?.land?.[cell]) continue;
      if (!c) chunks.set(key, c = { x: a >> 4, y: b >> 4, z: e >> 4, data: NONE, land: null, meshes: [] });
      c.land ||= new Uint16Array(4096);
      c.land[cell] = numberOf(s);
      if (b === -1) groundAt.set(1e9, 0);
    }
    nearKey = -1; dirty.add(key);
    for (const f of mc.DIR_LIST) { const k = chunkKey(a + f[0], b + f[1], e + f[2]); if (k !== key && chunks.has(k)) dirty.add(k); }
  }
}
export function saveBlocks() {
  const used = new Map(), data = [], out = [];
  for (const c of chunks.values()) if (c.data !== NONE) c.data.forEach((n, i) => {
    if (!n) return;
    if (!used.has(n)) { used.set(n, out.length); out.push(palette[n]); }
    data.push(c.x * 16 + (i & 15), c.y * 16 + (i >> 8), c.z * 16 + (i >> 4 & 15), used.get(n));
  });
  return { palette: out, blocks: data };
}
export function loadBlocks(saved) {
  for (const c of chunks.values()) for (const m of c.meshes) { blockGroup.remove(m); m.geometry.dispose(); }
  chunks.clear(); dirty.clear(); nearKey = -1; holes = 0; land = false; mc.edges.far.value = 1e6; bottom = DEEP + 1; palette = [null]; numbers = new Map();
  const b = saved?.blocks || [];
  for (let i = 0; i < b.length; i += 4) setBlock(b[i], b[i + 1], b[i + 2], saved.palette[b[i + 3]]);
}
// Puts the land under and around the scene, or takes it away. `first`: it was not there before.
export function setLand(made, first) {
  if (!made && !land) return;
  if (made && land && !first) return addLand(made);
  for (const [key, c] of chunks) { c.land = null; if (c.data === NONE) { for (const m of c.meshes) { blockGroup.remove(m); m.geometry.dispose(); } chunks.delete(key); dirty.delete(key); } }
  nearKey = -1; land = !!made; mc.edges.far.value = land ? LINES : 1e6; bottom = made ? made.bottom + 1 : DEEP + 1;
  const o = camera.position, from = (c) => Math.hypot(c.x * 16 + 8 - o.x, c.y * 16 + 8 - o.y, c.z * 16 + 8 - o.z);
  for (const n of (made?.chunks || []).sort((a, b) => from(a) - from(b))) {
    const key = chunkKey(n.x * 16, n.y * 16, n.z * 16);
    let c = chunks.get(key);
    if (!c) chunks.set(key, c = { x: n.x, y: n.y, z: n.z, data: NONE, land: null, meshes: [] });
    c.land = n.land; c.fresh = made.columns < 150;      // a whole world is not lifted at once
    if (n.seen) dirty.add(key);
  }
  for (const [key, c] of [...chunks]) if (c.data !== NONE) {
    dirty.add(key);
    c.data.forEach((n, i) => { const y = c.y * 16 + (i >> 8); if (n && (land ? c.land?.[i] : y < 0) && !mc.bake(palette[n]).full) uncover(c.x * 16 + (i & 15), y, c.z * 16 + (i >> 4 & 15)); });
  }
  nearKey = -1; groundAt.set(1e9, 0); haze(); shade();
  if (first) rise();
  stir();
}
// More of the land, or another look at it: only the chunks that are different.
function addLand(made) {
  bottom = Math.min(bottom, made.bottom + 1);
  const o = camera.position, near = (c) => Math.hypot(c.x * 16 + 8 - o.x, c.y * 16 + 8 - o.y, c.z * 16 + 8 - o.z), touched = new Set();
  for (const n of made.chunks.sort((a, b) => near(a) - near(b))) {
    const key = chunkKey(n.x * 16, n.y * 16, n.z * 16);
    let c = chunks.get(key);
    if (!c) { if (!n.land) continue; chunks.set(key, c = { x: n.x, y: n.y, z: n.z, data: NONE, land: null, meshes: [], fresh: true }); }
    c.land = n.land; touched.add(key);
    if (n.seen || c.meshes.length || c.data !== NONE) dirty.add(key);
  }
  nearKey = -1;
  // What lay open at the edge has a neighbour now.
  for (const n of made.chunks) for (const d of mc.DIR_LIST) { const k = chunkKey((n.x + d[0]) * 16, (n.y + d[1]) * 16, (n.z + d[2]) * 16), c = chunks.get(k); if (c && (c.meshes.length || c.data !== NONE)) dirty.add(k); }
  for (const [key, c] of [...chunks]) if (c.data !== NONE && touched.has(key))
    c.data.forEach((n, i) => { if (n && c.land?.[i] && !mc.bake(palette[n]).full) uncover(c.x * 16 + (i & 15), c.y * 16 + (i >> 8), c.z * 16 + (i >> 4 & 15)); });
  if (made.chunks.length) { shade(); stir(); }
}
export function isGround(x, y, z) {
  const c = chunks.get(chunkKey(x, y, z));
  if (c && palette[c.data[cellOf(x, y, z)]] === AIR) return false;
  if (!land) return y < 0;
  const n = c?.land ? c.land[cellOf(x, y, z)] : 0;
  // Grass and flowers have no faces against other blocks: things are placed through them.
  return n >= HID || (n > 0 && (baked[n] ||= mc.bake(palette[n])).quads.some((q) => q.cull >= 0));
}
// Out of a hill, and up until the scene can be seen.
function rise() {
  const goal = new THREE.Vector3(0.5, 1.5, 0.5), at = camera.position, blocked = () => {
    const way = goal.clone().sub(at), far = way.length(), hit = castBlocks(new THREE.Ray(at.clone(), way.normalize()), far);
    return isGround(Math.floor(at.x), Math.floor(at.y), Math.floor(at.z)) || (hit && hit.ground && hit.distance < far - 3);
  };
  if (at.distanceTo(goal) > 40 || !blocked()) return;
  for (let i = 0; i < 40 && blocked(); i++) at.y += 1.5;
  lookAt(goal);
}
export const remeshAll = () => { for (const [k, c] of chunks) if (c.data !== NONE || c.meshes.length) dirty.add(k); groundAt.set(1e9, 0); };
export function* allBlocks() {
  for (const c of chunks.values()) if (c.data !== NONE) for (let i = 0; i < 4096; i++) if (c.data[i] && palette[c.data[i]] !== AIR) yield [c.x * 16 + (i & 15), c.y * 16 + (i >> 8), c.z * 16 + (i >> 4 & 15), palette[c.data[i]]];
}

// What each number of the palette looks like, kept while chunks are built.
let baked = [];
function bakedAt(x, y, z) {
  const key = chunkKey(x, y, z);
  if (key !== nearKey) { nearKey = key; nearChunk = chunks.get(key); }
  if (!nearChunk) return null;
  const i = cellOf(x, y, z), n = nearChunk.data[i] || (nearChunk.land ? nearChunk.land[i] : 0);
  return n >= HID ? HIDDEN : n ? baked[n] ||= mc.bake(palette[n]) : null;
}
const fullAt = (x, y, z) => { const b = bakedAt(x, y, z); return b ? b.full : y < 0 && !land; };

function mesh(key) {
  const c = chunks.get(key);
  for (const m of c.meshes) { blockGroup.remove(m); m.geometry.dispose(); }
  c.meshes = [];
  const parts = [newPart(), newPart(), newPart()];
  for (let i = 0; i < 4096; i++) {
    const n = c.data[i] || (c.land ? c.land[i] : 0);
    if (!n || n >= HID) continue;
    const x = c.x * 16 + (i & 15), y = c.y * 16 + (i >> 8), z = c.z * 16 + (i >> 4 & 15);
    const b = baked[n] ||= mc.bake(palette[n]), part = parts[b.translucent() ? 1 : b.full ? 2 : 0];
    if (b.fluid) for (const q of liquidQuads(x, y, z, b.fluid, bakedAt, fullAt)) {
      const wet = parts[b.fluid.kind === "water" ? 1 : 0], at = wet.position.length / 3, light = b.fluid.kind === "lava" ? 1.7 : 1;
      for (let v = 0; v < 4; v++) {
        wet.position.push(x + q.points[v * 3], y + q.points[v * 3 + 1], z + q.points[v * 3 + 2]); wet.normal.push(...q.normal);
        wet.uv.push(q.uvs[v * 2], q.uvs[v * 2 + 1]); wet.layer.push(q.layer); wet.cell.push(x, y, z); wet.rim.push(...mc.rimOf(q, v));
        wet.color.push(q.tint[0] * light, q.tint[1] * light, q.tint[2] * light);
      }
      wet.index.push(at, at + 1, at + 2, at, at + 2, at + 3);
    }
    if (!b.liquid) for (const q of b.quads) {
      if (q.cull >= 0) {
        const d = mc.DIR_LIST[q.cull], other = bakedAt(x + d[0], y + d[1], z + d[2]);
        if (other ? other.full || ((b.same || (land && b.leaves)) && other.id === b.id) : !land && y + d[1] < 0) continue;
      }
      const at = part.position.length / 3, shades = [];
      for (let v = 0; v < 4; v++) {
        const px = q.points[v * 3], py = q.points[v * 3 + 1], pz = q.points[v * 3 + 2];
        part.position.push(x + px, y + py, z + pz);
        part.normal.push(...q.normal);
        part.uv.push(q.uvs[v * 2], q.uvs[v * 2 + 1]);
        part.layer.push(q.layer);
        part.cell.push(x, y, z);
        part.rim.push(...mc.rimOf(q, v));
        // Corners between other blocks are darker.
        let light = 1;
        if (q.cull >= 0 && !b.glow) {
          const d = mc.DIR_LIST[q.cull], sx = px > 0.5 ? 1 : -1, sy = py > 0.5 ? 1 : -1, sz = pz > 0.5 ? 1 : -1;
          const [a, e] = d[0] ? [[0, sy, 0], [0, 0, sz]] : d[1] ? [[sx, 0, 0], [0, 0, sz]] : [[sx, 0, 0], [0, sy, 0]];
          const X = x + d[0], Y = y + d[1], Z = z + d[2];
          const one = fullAt(X + a[0], Y + a[1], Z + a[2]), two = fullAt(X + e[0], Y + e[1], Z + e[2]);
          const far = fullAt(X + a[0] + e[0], Y + a[1] + e[1], Z + a[2] + e[2]);
          light = 1 - 0.17 * (one && two ? 3 : one + two + far);
        }
        if (b.glow) light = 1.7;
        shades.push(light);
        part.color.push(q.tint[0] * light, q.tint[1] * light, q.tint[2] * light);
      }
      if (shades[0] + shades[2] >= shades[1] + shades[3]) part.index.push(at, at + 1, at + 2, at, at + 2, at + 3);
      else part.index.push(at + 1, at + 2, at + 3, at + 1, at + 3, at);
    }
  }
  parts.forEach((p, i) => {
    if (!p.index.length) return;
    const g = new THREE.BufferGeometry();
    for (const [name, size] of [["position", 3], ["normal", 3], ["uv", 2], ["layer", 1], ["cell", 3], ["color", 3], ["rim", 4]]) g.setAttribute(name, new THREE.Float32BufferAttribute(p[name], size));
    g.setIndex(p.index);
    const m = new THREE.Mesh(g, [mc.solid, mc.clear, mc.whole][i]);
    m.customDepthMaterial = i === 2 ? mc.depthWhole : mc.depth;
    m.castShadow = i !== 1; m.receiveShadow = true;
    m.renderOrder = i === 1 ? 1 : 0;
    m.matrixAutoUpdate = false;
    m.userData.kind = i;
    blockGroup.add(m);
    c.meshes.push(m);
  });
  if (land) nearOrFar(c);
  if (c.fresh && c.meshes.length) { c.fresh = false; if (land && !calm()) { rising.push({ c, t: 0 }); lift(c, 0); } }
  shade();
}
// New land comes up from a little below.
const rising = [];
function lift(c, t) { const y = t >= 1 ? 0 : -9 * (1 - t) ** 3; for (const m of c.meshes) { m.matrix.setPosition(0, y, 0); m.matrixWorldNeedsUpdate = true; } }
function riseLand(dt) {
  if (!rising.length) return;
  stir(200);
  for (let i = rising.length - 1; i >= 0; i--) { const r = rising[i]; r.t = Math.min(1, r.t + dt / 0.7); lift(r.c, r.t); if (Math.hypot(r.c.x * 16 + 8 - camera.position.x, r.c.z * 16 + 8 - camera.position.z) < 60) stale = true; if (r.t === 1) rising.splice(i, 1); }
}
// Lines around the blocks of the land are drawn up to here; farther away they would only flicker.
const LINES = 64;
const seenFrom = new THREE.Vector3(1e9, 0, 0);
function nearOrFar(c) {
  const o = camera.position, far = land && Math.hypot(c.x * 16 + 8 - o.x, c.y * 16 + 8 - o.y, c.z * 16 + 8 - o.z) > LINES + 14, unlit = far || Math.hypot(c.x * 16 + 8 - o.x, c.z * 16 + 8 - o.z) > 66;
  for (const m of c.meshes) {
    m.receiveShadow = !unlit;              // shadows do not reach that far either
    if (m.userData.kind !== 1) m.material = m.userData.kind ? (far ? mc.farWhole : mc.whole) : far ? mc.farSolid : mc.solid;
  }
}
const newPart = () => ({ position: [], normal: [], uv: [], layer: [], cell: [], color: [], rim: [], index: [] });

// Which block a ray meets first, as the game steps through cells. The ground counts too. With
// `plants` so does the grass that grows on it, which is otherwise built through.
export function castBlocks(ray, reach = 160, skip = null, plants = false) {
  const o = ray.origin, d = ray.direction, cell = [Math.floor(o.x), Math.floor(o.y), Math.floor(o.z)];
  const from = [o.x, o.y, o.z], dir = [d.x, d.y, d.z], step = dir.map(Math.sign);
  const delta = dir.map((n) => n ? Math.abs(1 / n) : Infinity);
  const next = dir.map((n, i) => n ? (n > 0 ? cell[i] + 1 - from[i] : from[i] - cell[i]) * delta[i] : Infinity);
  let t = 0, axis = -1;
  while (t < reach) {
    const state = skip?.(...cell) ? null : getBlock(...cell);
    if (axis >= 0 && (state || ((land || cell[1] < 0) && (isGround(...cell) || (plants && blockAt(...cell)))))) {
      const normal = [0, 0, 0];
      normal[axis] = -step[axis];
      return { cell: [...cell], normal, state: state || landAt(...cell), ground: !state, distance: t, point: o.clone().addScaledVector(d, t) };
    }
    axis = next[0] < next[1] ? (next[0] < next[2] ? 0 : 2) : next[1] < next[2] ? 1 : 2;
    t = next[axis]; next[axis] += delta[axis]; cell[axis] += step[axis];
  }
  return null;
}

// Ground -----------------------------------------------------------------------------------

let ground, plain, whole_, around;
const groundAt = new THREE.Vector2(1e9, 0);
function buildGround() {
  if (ground) { scene.remove(ground, plain); ground.dispose(); }
  const grass = mc.defaultState("grass_block"), size = NEAR_GROUND * 2;
  ground = new THREE.InstancedMesh(mc.geometryOf(grass, false), mc.solid, size * size);
  ground.receiveShadow = true; ground.frustumCulled = false;
  const top = mc.bake(grass).quads.find((q) => q.normal[1] > 0.9), F = 450, N = NEAR_GROUND;
  const sheet = (parts) => {
    const g = new THREE.BufferGeometry(), at = parts.flatMap(([a, b, c, d]) => [[a, b], [a, d], [c, d], [c, b]]);
    const set = (name, size, f) => g.setAttribute(name, new THREE.Float32BufferAttribute(at.flatMap(f), size));
    set("position", 3, ([x, z]) => [x, 0, z]); set("normal", 3, () => [0, 1, 0]); set("uv", 2, ([x, z]) => [x + F, F - z]); set("layer", 1, () => [top.layer]);
    set("cell", 3, () => [5e4, 0, 5e4]); set("color", 3, () => top.tint); set("rim", 4, ([x, z]) => [x + F, z + F, -1, 0]);      // a line at every whole block
    g.setIndex(parts.flatMap((_, i) => [0, 1, 2, 0, 2, 3].map((n) => i * 4 + n)));
    return g;
  };
  whole_ = sheet([[-F, -F, F, F]]); around = sheet([[-F, -F, F, -N], [-F, N, F, F], [-F, -N, -N, N], [N, -N, F, N]]);      // all of it, or what lies beyond the separate blocks
  plain = new THREE.Mesh(whole_, mc.solid);
  plain.frustumCulled = false; plain.visible = false; plain.receiveShadow = true;
  scene.add(ground, plain);
  groundAt.set(1e9, 0);
}
// Separate blocks of grass are only needed while they move, or where a block is sunk among them.
// Otherwise the ground is one flat piece.
function moveGround() {
  if (land) { ground.visible = plain.visible = false; return; }
  const whole = mc.wave.reveal.value < 5000 || mc.wave.ripple.value > -100;
  ground.visible = whole || holes > 0;
  plain.geometry = ground.visible ? around : whole_;
  plain.visible = !ground.visible || mc.wave.reveal.value > NEAR_GROUND + 25;
  plain.position.set(Math.round(camera.position.x / 8) * 8, ground.visible ? -0.02 : 0, Math.round(camera.position.z / 8) * 8);
  if (!ground.visible) return;
  const x = Math.round(camera.position.x / 8) * 8, z = Math.round(camera.position.z / 8) * 8;
  if (groundAt.x === x && groundAt.y === z) return;
  groundAt.set(x, z);
  const m = new THREE.Matrix4();
  let i = 0;
  for (let a = -NEAR_GROUND; a < NEAR_GROUND; a++) for (let b = -NEAR_GROUND; b < NEAR_GROUND; b++) {
    m.makeTranslation(x + a, bakedAt(x + a, -1, z + b) ? -500 : -1, z + b);
    ground.setMatrixAt(i++, m);
  }
  ground.instanceMatrix.needsUpdate = true;
}

// Sky --------------------------------------------------------------------------------------

const sun = new THREE.DirectionalLight(), fill = new THREE.HemisphereLight();
sun.castShadow = true;
sun.shadow.autoUpdate = false;           // shadows are drawn again when something moved, not each frame
let shaded = 0, stale = true;
export const shade = () => { stale = true; };
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 1, far: 190 });
scene.add(sun, sun.target, fill);
scene.fog = new THREE.Fog(0, 60, 190);
const sky = new THREE.Mesh(new THREE.SphereGeometry(700, 24, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { top: { value: new THREE.Color() }, low: { value: new THREE.Color() }, disc: { value: new THREE.Color() }, toSun: { value: new THREE.Vector3() }, night: { value: 0 } },
  vertexShader: "varying vec3 at; void main() { at = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: `varying vec3 at; uniform vec3 top, low, disc, toSun; uniform float night;
    float square(vec3 d, vec3 c, float size) { vec3 r = normalize(cross(c, vec3(0.0, 0.0, 1.0))), u = cross(r, c); float f = dot(d, c); return f > 0.0 ? step(max(abs(dot(d, r)), abs(dot(d, u))), size) : 0.0; }
    void main() {
      vec3 d = normalize(at);
      float k = pow(clamp(d.y * 1.5 + 0.06, 0.0, 1.0), 0.62);
      vec3 c = mix(low, top, floor(k * 26.0 + fract(sin(dot(floor(gl_FragCoord.xy / 3.0), vec2(12.98, 78.2))) * 43758.5) * 0.9) / 26.0);
      c += disc * 0.28 * pow(max(dot(d, toSun), 0.0), 14.0);
      vec3 cell = floor(d * 230.0); float s = fract(sin(dot(cell, vec3(12.9, 78.2, 37.7))) * 43758.5);
      c += step(0.9985, s) * night * step(0.0, d.y) * 0.8;
      c = mix(c, disc, square(d, toSun, 0.07));
      c = mix(c, vec3(0.86, 0.93, 0.98), square(d, -toSun, 0.05) * night);
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
    }`,
}));
sky.renderOrder = -10; sky.frustumCulled = false;
scene.add(sky);
const clouds = new THREE.InstancedMesh(new THREE.BoxGeometry(9, 3, 9), new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.72, fog: false }), 420);
clouds.frustumCulled = false;
{
  const m = new THREE.Matrix4(), noise = (x, z) => Math.sin(x * 0.9 + Math.sin(z * 0.7)) + Math.sin(z * 1.1 + x * 0.35) + Math.sin(x * 0.31 - z * 0.53);
  let i = 0;
  for (let x = -26; x < 26; x++) for (let z = -26; z < 26; z++) if (i < 420 && noise(x, z) > 1.15) clouds.setMatrixAt(i++, m.makeTranslation(x * 9, 74, z * 9));
  clouds.count = i;
}
scene.add(clouds);

const look = { hour: 0, power: 0, ambient: 0, night: 0, cloud: 1, top: new THREE.Color(), low: new THREE.Color(), sun: new THREE.Color(), fill: new THREE.Color(), fog: new THREE.Color() };
let from = null, turned = 1;
const goal = () => { const t = current() || THEMES.night; return { hour: t.hour, power: t.power, ambient: t.ambient, night: t === THEMES.night ? 1 : 0, cloud: t.red ? 0 : 1, ...Object.fromEntries(["top", "low", "sun", "fill", "fog"].map((k) => [k, new THREE.Color(t[k])])) }; };
function paintSky(k) {
  const to = goal();
  for (const key of ["hour", "power", "ambient", "night", "cloud"]) look[key] = from ? lerp(from[key], to[key], k) : to[key];
  for (const key of ["top", "low", "sun", "fill", "fog"]) from ? look[key].lerpColors(from[key], to[key], k) : look[key].copy(to[key]);
  const a = look.hour * Math.PI * 2, d = new THREE.Vector3(Math.cos(a), Math.sin(a), 0.42).normalize();
  sky.material.uniforms.toSun.value.copy(d);
  sky.material.uniforms.top.value.copy(look.top); sky.material.uniforms.low.value.copy(look.low); sky.material.uniforms.disc.value.copy(look.sun); sky.material.uniforms.night.value = look.night;
  const up = d.y > 0 ? 1 : -1;
  sunWay.copy(d).multiplyScalar(up);
  if (sunWay.y < 0.3) { sunWay.y = 0.3; sunWay.normalize(); }
  const light = app.settings.light || 1;
  mc.edges.split.value = lerp(0.045, 0.3, look.night);
  sun.color.copy(look.sun); sun.intensity = light * look.power * clamp(Math.abs(d.y) * 5, 0, 1);
  fill.color.copy(look.fill); fill.groundColor.copy(look.fill).multiplyScalar(0.45); fill.intensity = light * look.ambient;
  scene.fog.color.copy(look.fog);
  clouds.material.opacity = 0.72 * look.cloud; clouds.visible = look.cloud > 0.02;
}
const sunWay = new THREE.Vector3(0, 1, 0);
function haze() {                        // the land ends sooner than flat grass, so the haze is nearer too
  const clear = app.settings.haze === false;
  scene.fog.near = clear ? 280 : land ? 50 : 60; scene.fog.far = clear ? 440 : land ? 125 : 190;
  clouds.position.y = land ? 60 : 0;
}
on("look", () => {
  const s = app.settings;
  mc.edges.power.value = s.edges ?? 0.35; mc.edges.width.value = s.contrast ? 1.6 : 1;
  setThick(s.thick || 1);
  haze();
  if (turned === 1 && ground) paintSky(1);
  stir();
});
on("theme", () => { from = { ...look, top: look.top.clone(), low: look.low.clone(), sun: look.sun.clone(), fill: look.fill.clone(), fog: look.fog.clone() }; turned = 0; });
on("ripple", () => { if (!calm()) { mc.wave.center.value.copy(camera.position); mc.wave.ripple.value = -8; } });

// Bits of block that fly when something is placed or broken.
const BITS = 260, bits = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), BITS), flying = [];
bits.frustumCulled = false;
scene.add(bits);
for (let i = 0; i < BITS; i++) { bits.setColorAt(i, new THREE.Color(1, 1, 1)); bits.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0)); }
export function burst(x, y, z, state, count = 14, power = 1) {
  if (calm() || flying.length > BITS - count) return;
  stir();
  const quads = state ? mc.bake(state).quads : [];
  for (let i = 0; i < count; i++) {
    const q = quads[i * 7 % (quads.length || 1)], a = q ? mc.averages[q.layer] || [1, 1, 1] : [1, 0.7, 0.3], t = q?.tint || [1, 1, 1], shade = 0.75 + Math.random() * 0.4;
    flying.push({ at: new THREE.Vector3(x + Math.random(), y + Math.random(), z + Math.random()), v: new THREE.Vector3((Math.random() - 0.5) * 4, Math.random() * 4 + 1, (Math.random() - 0.5) * 4).multiplyScalar(power), life: 0.45 + Math.random() * 0.4, size: 0.05 + Math.random() * 0.08, color: new THREE.Color().setRGB(a[0] * t[0] * shade, a[1] * t[1] * shade, a[2] * t[2] * shade, THREE.SRGBColorSpace) });
  }
}
const hidden = new THREE.Matrix4().makeScale(0, 0, 0), put = new THREE.Matrix4();
let resting = false;
function moveBits(dt) {
  if (!flying.length && resting) return;
  resting = !flying.length;
  for (let i = flying.length - 1; i >= 0; i--) {
    const f = flying[i];
    f.life -= dt; f.v.y -= 14 * dt; f.at.addScaledVector(f.v, dt);
    if (!land && f.at.y < 0.03) { f.at.y = 0.03; f.v.set(0, 0, 0); }
    if (f.life <= 0) flying.splice(i, 1);
  }
  for (let i = 0; i < BITS; i++) {
    const f = flying[i];
    if (!f) { if (i >= flying.length + 60) break; bits.setMatrixAt(i, hidden); continue; }
    const s = f.size * Math.min(1, f.life * 5);
    bits.setMatrixAt(i, put.makeScale(s, s, s).setPosition(f.at)); bits.setColorAt(i, f.color);
  }
  bits.instanceMatrix.needsUpdate = true; bits.instanceColor.needsUpdate = true;
}

// Camera -----------------------------------------------------------------------------------

const keys = new Set(), speed = new THREE.Vector3();
export const eye = { yaw: Math.PI * 0.25, pitch: -0.42, pace: 9, turning: false };
const yaw = new Spring(eye.yaw, 4200, 128), pitch = new Spring(eye.pitch, 4200, 128), wide = new Spring(70, 120, 18);
let flight = null;
camera.position.set(11, 9, 11);

export function flyTo(target, distance = 7) {
  const back = new THREE.Vector3(Math.sin(eye.yaw), 0.55, Math.cos(eye.yaw)).normalize().multiplyScalar(distance);
  const to = target.clone().add(back);
  flight = { from: camera.position.clone(), to, t: 0 };
  lookAt(target, to);
}
export function lookAt(target, from = camera.position) {
  const d = target.clone().sub(from);
  let y = Math.atan2(-d.x, -d.z);
  while (y - eye.yaw > Math.PI) y -= Math.PI * 2;
  while (y - eye.yaw < -Math.PI) y += Math.PI * 2;
  eye.yaw = y; eye.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
}

let turnedBy = 0, last = null;
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener("pointerdown", (e) => {
  canvas.focus({ preventScroll: true });
  if (e.button !== 2) return;
  eye.turning = true; turnedBy = 0; last = [e.screenX, e.screenY];
  canvas.classList.add("turning");
  // No setPointerCapture here: together with the lock it makes WebKit send the next click, wherever
  // it is, to the canvas. The window hears the movement instead.
  try { canvas.requestPointerLock()?.catch?.(() => {}); } catch { /* the pointer stays visible */ }
});
addEventListener("pointermove", (e) => {
  if (!eye.turning) return;
  const locked = document.pointerLockElement === canvas;
  // The browser joins the movements of one frame into one event. WebKit gives that event only the
  // last of them, so turning would get weaker the busier the computer is: add them up instead.
  let dx = 0, dy = 0;
  if (locked) { const all = e.getCoalescedEvents?.(); for (const p of all?.length ? all : [e]) { dx += p.movementX; dy += p.movementY; } }
  else { dx = e.screenX - last[0]; dy = e.screenY - last[1]; }
  last = [e.screenX, e.screenY];
  turnedBy += Math.abs(dx) + Math.abs(dy);
  const k = 0.0062 * (app.settings.sensitivity || 1);
  eye.yaw -= dx * k;
  eye.pitch = clamp(eye.pitch - dy * k, -1.55, 1.55);
  flight = null;
  emit("looked", turnedBy);
});
const release = () => { eye.turning = false; canvas.classList.remove("turning"); if (document.pointerLockElement === canvas) document.exitPointerLock(); };
addEventListener("pointerup", (e) => { if (e.button === 2 && eye.turning) { release(); if (turnedBy < 5) emit("context", e); } });
addEventListener("pointercancel", release);
canvas.addEventListener("wheel", (e) => {
  e.preventDefault();
  if (eye.turning) { eye.pace = clamp(eye.pace * (e.deltaY < 0 ? 1.18 : 0.85), 1.5, 90); emit("pace"); return; }
  if (emitWheel(e)) return;
  speed.addScaledVector(camera.getWorldDirection(new THREE.Vector3()), -Math.sign(e.deltaY) * 11);
}, { passive: false });
let emitWheel = () => false;
export const takeWheel = (f) => { emitWheel = f; };
// Ctrl flies faster. It also begins shortcuts, such as Ctrl + D, so W A S D only fly with it while
// the camera is on its way or turning, and from then on until Ctrl is let go.
const MOVES = ["KeyW", "KeyA", "KeyS", "KeyD", "Space", "ShiftLeft"], FAST = 3;
let ctrl = false, riding = false;
addEventListener("keydown", (e) => {
  if (app.tab !== "editor" || typing() || e.metaKey || e.altKey || $("#layer").children.length) return;
  if (e.key === "Control") ctrl = true;
  if (!e.ctrlKey) return keys.add(e.code);
  riding ||= eye.turning || e.code === "KeyW" || MOVES.some((k) => keys.has(k));
  if (!riding || !MOVES.includes(e.code)) return;
  keys.add(e.code);
  e.preventDefault(); e.stopImmediatePropagation();
}, true);
addEventListener("keyup", (e) => { keys.delete(e.code); if (e.key === "Control") ctrl = riding = false; }, true);
addEventListener("blur", () => { keys.clear(); ctrl = riding = false; release(); });

function moveCamera(dt) {
  yaw.target = eye.yaw; pitch.target = eye.pitch;
  camera.rotation.set(pitch.step(dt), yaw.step(dt), 0);
  const push = new THREE.Vector3((keys.has("KeyD") ? 1 : 0) - (keys.has("KeyA") ? 1 : 0), 0, (keys.has("KeyS") ? 1 : 0) - (keys.has("KeyW") ? 1 : 0));
  push.applyAxisAngle(new THREE.Vector3(0, 1, 0), camera.rotation.y);
  push.y = (keys.has("Space") ? 1 : 0) - (keys.has("ShiftLeft") ? 1 : 0);
  const moving = push.lengthSq() > 0;
  if (moving) { flight = null; push.normalize(); emit("flew"); }
  speed.addScaledVector(push, eye.pace * (ctrl ? FAST : 1) * 9 * dt);
  speed.multiplyScalar(Math.exp(-dt * 9));
  camera.position.addScaledVector(speed, dt);
  if (flight) {
    flight.t = calm() ? 1 : Math.min(1, flight.t + dt / 0.7);
    camera.position.lerpVectors(flight.from, flight.to, 1 - (1 - flight.t) ** 4);
    if (flight.t === 1) flight = null;
  }
  camera.position.y = clamp(camera.position.y, land ? bottom : 0.2, 260);
  wind(clamp((speed.length() - 2) / 26, 0, 1));
  wide.target = (app.settings.view || 70) + (calm() ? 0 : clamp(speed.length() * 0.35, 0, 12));
  const f = wide.step(dt);
  if (Math.abs(camera.fov - f) > 0.01) { camera.fov = f; camera.updateProjectionMatrix(); }
}

// Frames -----------------------------------------------------------------------------------

const frames = [];
export const eachFrame = (f) => frames.push(f);
let before = performance.now(), time = 0, revealing = false;
// Full speed while the window is in front, less while you do something else, and next
// to nothing while the game runs in front, which needs the graphics card more.
let lively = 0;
export const stir = (ms = 1500) => { lively = Math.max(lively, performance.now() + ms); };
for (const name of ["pointermove", "pointerdown", "wheel", "keydown", "resize", "focus"]) addEventListener(name, () => stir(), { capture: true, passive: true });
for (const name of ["scene", "selection", "theme", "tab", "problems"]) on(name, () => stir(2500));
on("theme", () => { stale = true; });
let playing = false;
on("playing", () => { playing = true; }); on("played", () => { playing = false; stir(); });
const pause = (now) => now < lively || revealing || flight || keys.size || dirty.size ? 0 : playing && !document.hasFocus() ? 1000 : document.hasFocus() ? 0 : 60;

// Fewer pixels when the graphics card cannot keep up, and all of them again once it can.
const sharp = Math.min(devicePixelRatio, 2);
let slow = 0, quick = 0, tries = 0, trial = null, paced = 0;
function adapt(dt) {
  const ratio = renderer.getPixelRatio();
  if (trial) {                             // did fewer pixels help? If not, something else sets the pace
    trial.sum += dt;
    if (++trial.n < 40) return;
    if (trial.sum / trial.n > trial.before * 0.88) { renderer.setPixelRatio(trial.ratio); tries = 99; }
    trial = null; slow = quick = 0;
    return;
  }
  paced += (dt - paced) * 0.08;
  if (tries > 6) return;
  slow = dt > (land ? 0.0205 : 0.026) ? slow + 1 : Math.max(0, slow - 0.5); quick = dt < 0.0185 ? quick + 1 : 0;
  if (slow > 45 && ratio > sharp * 0.55) { trial = { ratio, before: paced, sum: 0, n: 0 }; renderer.setPixelRatio(Math.max(sharp * 0.55, ratio * 0.82)); slow = quick = 0; tries++; }
  else if (quick > 900 && ratio < sharp && ratio >= sharp * 0.5 && tries < 6) { renderer.setPixelRatio(Math.min(sharp, ratio / 0.82)); quick = 0; }
}
// Shadows are drawn around this height, which changes in large steps so that they stay calm.
function landBelow(x, y, z) {
  for (let h = Math.floor(y); h > Math.max(bottom, y - 60); h--) if (isGround(Math.floor(x), h, Math.floor(z))) return Math.round(h / 8) * 8;
  return Math.round((y - 60) / 8) * 8;
}
const size = new THREE.Vector2(), ahead = new THREE.Vector3(), middle = new THREE.Vector3();
export function reveal() {
  mc.wave.center.value.set(0, 0, 0);
  mc.wave.reveal.value = calm() ? 1e5 : 0;
  revealing = true;
}
export let awake = true;
export const setAwake = (on_) => { awake = on_; before = performance.now(); };

function frame(now) {
  requestAnimationFrame(frame);
  if (!awake || !ground) { before = now; return; }
  const rest = pause(now);
  if (rest && now - before < rest - 4) return;
  const passed = (now - before) / 1000, dt = Math.min(0.1, passed);
  before = now;
  if (!rest && passed < 0.4) adapt(passed);
  time += dt;
  const { clientWidth: w, clientHeight: ht } = canvas;
  if (!w || !ht) return;
  renderer.getSize(size);
  if (size.x !== w || size.y !== ht) { renderer.setSize(w, ht, false); camera.aspect = w / ht; camera.updateProjectionMatrix(); }
  if (turned < 1 || revealing) { stir(200); stale = true; }
  if (turned < 1) { turned = calm() ? 1 : Math.min(1, turned + dt / 1.5); paintSky(turned * turned * (3 - 2 * turned)); }
  if (revealing) { mc.wave.reveal.value += dt * (24 + mc.wave.reveal.value * 0.9); if (mc.wave.reveal.value > 400) { mc.wave.reveal.value = 1e5; revealing = false; } }
  if (mc.wave.ripple.value > -100) { stir(200); mc.wave.ripple.value += dt * 58; if (mc.wave.ripple.value > 170) mc.wave.ripple.value = -100; }
  moveCamera(dt);
  moveGround();
  if (dirty.size) { baked = []; const begun = performance.now(); for (const key of dirty) { mesh(key); dirty.delete(key); if (performance.now() - begun > 7) break; } }
  riseLand(dt);
  sky.position.copy(camera.position);
  // With land there is much to cast shadows: they follow in larger steps, and not when only looking around.
  clouds.position.x = (time * 0.7) % 234;
  const px = 76 / 2048 * (land ? 256 : 128), wasX = middle.x, wasZ = middle.z;
  middle.copy(camera.position).add(camera.getWorldDirection(ahead).multiplyScalar(land ? 0 : 16)); middle.y = land ? landBelow(middle.x, camera.position.y, middle.z) : 0;
  middle.x = Math.round(middle.x / px) * px; middle.z = Math.round(middle.z / px) * px;
  sun.target.position.copy(middle); sun.position.copy(middle).addScaledVector(sunWay, 95);
  if (land && seenFrom.distanceToSquared(camera.position) > 16) { seenFrom.copy(camera.position); for (const c of chunks.values()) if (c.meshes.length) nearOrFar(c); }
  moveBits(dt);
  setPixel(camera, ht);
  for (const f of frames) f(dt, time);
  if (stale || middle.x !== wasX || middle.z !== wasZ || now - shaded > (rest ? 400 : land ? 500 : 110)) { sun.shadow.needsUpdate = true; shaded = now; stale = false; }
  renderer.render(scene, camera);
}

export function startWorld() {
  mc.whenChanged(remeshAll, () => {});
  buildGround();
  paintSky(1);
  requestAnimationFrame(frame);
}
export const rebuildGround = buildGround;

const caster = new THREE.Raycaster();
export function rayAt(x, y) {
  const r = canvas.getBoundingClientRect();
  camera.updateMatrixWorld();
  caster.setFromCamera(new THREE.Vector2((x - r.x) / r.width * 2 - 1, 1 - (y - r.y) / r.height * 2), camera);
  return caster;
}
export function toScreen(point) {
  const p = point.clone().project(camera);
  return { x: (p.x + 1) / 2 * canvas.clientWidth, y: (1 - p.y) / 2 * canvas.clientHeight, behind: p.z > 1 };
}
