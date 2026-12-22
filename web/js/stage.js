// The scene's components as they stand in the world, and the wires between them.
import * as THREE from "three";
import { app, $, h, on, styled, calm } from "./util.js";
import * as mc from "./mc.js";
import * as W from "./world.js";
import { TYPES } from "./components.js";
import { creature, hasModel } from "./mobs.js";

export const views = new Map();          // component id → { group, component, box, ... }
export const selected = new Set();
const root = new THREE.Group(), wireRoot = new THREE.Group();
W.scene.add(root, wireRoot);
const accent = () => new THREE.Color(getComputedStyle(document.documentElement).getPropertyValue("--accent").trim());
const second = () => new THREE.Color(getComputedStyle(document.documentElement).getPropertyValue("--second").trim());

// How a component's region reaches: [width, height, depth], standing on its position.
export function extent(c) {
  const p = c.props;
  if (c.type === "zone" || c.type === "door") return [p.width, p.height, p.depth];
  if (["effect", "vitals", "checkpoint"].includes(c.type) && p.radius > 0) return [p.radius * 2, Math.min(p.radius * 2, 3), p.radius * 2];
  if (c.type === "button") return [p.width, p.height, p.width];
  if (c.type === "mob" && p.radius) return [p.radius * 2 + 1, 1, p.radius * 2 + 1];
  return null;
}

const areaMaterial = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
  uniforms: { color: { value: new THREE.Color() }, time: { value: 0 } },
  vertexShader: "varying vec3 p; varying vec3 s; void main() { p = position * vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz)); s = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz)) * 0.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: `varying vec3 p, s; uniform vec3 color; uniform float time;
    void main() {
      vec3 e = s - abs(p); float near = min(max(e.x, e.y), min(max(e.y, e.z), max(e.x, e.z)));
      float edge = step(near, 0.045);
      float climb = step(0.88, fract((floor((p.y + s.y) * 8.0) / 8.0 - time * 0.45) * 0.6));
      gl_FragColor = vec4(color, 0.09 + edge * 0.75 + climb * 0.12);
      #include <colorspace_fragment>
    }`,
});
const box = new THREE.BoxGeometry(1, 1, 1);
const plate = new THREE.CylinderGeometry(0.34, 0.4, 0.09, 4, 1).rotateY(Math.PI / 4);
const plateMaterial = new THREE.MeshLambertMaterial({ color: 0x3c4a4e });

// Text as the game shows it, on a picture.
export function textPicture(text, background = false) {
  const lines = text.split("\\n").join("\n").split("\n").map(styled), c = h("canvas"), g = c.getContext("2d"), size = 36;
  const font = (s) => `${s.italic ? "italic " : ""}${size + (s.bold ? 1 : 0)}px Jersey`;
  const widths = lines.map((l) => l.reduce((w, s) => { g.font = font(s); return w + g.measureText(s.text).width + (s.bold ? s.text.length : 0); }, 0));
  c.width = Math.max(8, Math.ceil(Math.max(...widths)) + 14); c.height = lines.length * size + 10;
  if (background) { g.fillStyle = "#0007"; g.fillRect(0, 0, c.width, c.height); }
  g.textBaseline = "top";
  lines.forEach((l, i) => {
    let x = (c.width - widths[i]) / 2;
    for (const s of l) {
      g.font = font(s);
      const w = g.measureText(s.text).width, y = i * size + 4, words = s.odd ? s.text.replace(/\S/g, "▒") : s.text;
      for (const [color, o] of [["#0009", 3], [s.color, 0]]) { g.fillStyle = color; g.fillText(words, x + o, y + o); if (s.bold) g.fillText(words, x + o + 2, y + o); if (s.under) g.fillRect(x + o, y + o + size - 5, w, 2); if (s.strike) g.fillRect(x + o, y + o + size / 2, w, 2); }
      x += w + (s.bold ? s.text.length : 0);
    }
  });
  return c;
}

async function dress(view) {
  const c = view.component, g = new THREE.Group(), p = c.props, made = ++view.version;
  const add = (o, y = 0) => { o.position.y += y; g.add(o); return o; };
  const token = async (icon, y = 0.95, size = 0.62) => {
    const m = icon.startsWith?.("block:") ? new THREE.Mesh(mc.geometryOf(icon.slice(6)), mc.solid) : await mc.extruded(icon);
    m.castShadow = true;
    m.scale.setScalar(mc.itemLook(icon).block ? size * 0.72 : size);
    const spin = new THREE.Group(); spin.add(m); spin.userData.spin = true;
    return add(spin, y);
  };
  view.height = 1.4;
  if (c.type === "villager" || c.type === "mob") {
    const kind = c.type === "villager" ? "villager" : p.mob.replace("minecraft:", "");
    const who = await creature(kind, p);
    if (who) { add(who); view.height = who.userData.height + 0.15; view.creature = who; }
    else { view.creature = null; add(new THREE.Mesh(plate, plateMaterial), 0.05); await token(mc.pack.items[kind + "_spawn_egg"] ? kind + "_spawn_egg" : "zombie_spawn_egg"); }
  } else if (c.type === "item") { await token(p.item || "barrier", 0.45, 0.5); view.height = 0.95; }
  else if (c.type === "chest") { const m = new THREE.Mesh(mc.geometryOf(mc.defaultState(p.block).replace(/facing=\w+/, "facing=" + (p.block === "barrel" ? "up" : "south"))), mc.solid); m.castShadow = true; add(m, 0.5); view.height = 1.05; }
  else if (c.type === "text") {
    const picture = textPicture(p.text || " ", p.background), t = new THREE.CanvasTexture(picture);
    Object.assign(t, { colorSpace: THREE.SRGBColorSpace, magFilter: THREE.NearestFilter });
    const k = p.size * 0.25 / 36, m = new THREE.Mesh(new THREE.PlaneGeometry(picture.width * k, picture.height * k), new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.05, side: THREE.DoubleSide }));
    m.userData.face = p.turns;
    add(m, picture.height * k / 2); view.height = picture.height * k + 0.1;
  } else if (c.type === "door") { view.height = p.height; }
  else { add(new THREE.Mesh(plate, plateMaterial), 0.05); await token(TYPES[c.type].icon); }
  if (view.version !== made) return;
  view.group.clear();
  view.group.add(g);
  const e = extent(c);
  if (e) {
    const m = new THREE.Mesh(box, areaMaterial);
    m.scale.set(...e); m.position.y = e[1] / 2; m.renderOrder = 3; m.userData.area = true;
    // A region stays along the world's axes; only what stands in it turns.
    const straight = new THREE.Group(); straight.rotation.y = c.yaw * Math.PI / 180; straight.add(m);
    view.group.add(straight);
  }
  if (c.type === "door" && p.closed !== "air" && p.width * p.height * p.depth <= 400) {
    const state = mc.defaultState(p.closed), many = new THREE.InstancedMesh(mc.geometryOf(state, false), mc.ghost, p.width * p.height * p.depth), at = new THREE.Matrix4();
    let i = 0;
    for (let x = 0; x < p.width; x++) for (let y = 0; y < p.height; y++) for (let z = 0; z < p.depth; z++) many.setMatrixAt(i++, at.makeTranslation(x - p.width / 2, y, z - p.depth / 2));
    many.frustumCulled = false;
    const straight = new THREE.Group(); straight.rotation.y = c.yaw * Math.PI / 180; straight.add(many);
    view.group.add(straight);
  }
  const height = Math.max(view.height, 0.6), wide = c.type === "text" ? 0.9 : c.type === "mob" || c.type === "villager" ? 0.8 : 0.9;
  view.hit = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ visible: false }));
  view.hit.scale.set(wide, height, wide); view.hit.position.y = height / 2; view.hit.userData.id = c.id;
  view.group.add(view.hit);
  view.look = JSON.stringify([c.type, c.props]);
}

export function sync() {
  if (!app.scene) return;
  const there = new Set();
  for (const c of app.scene.components) {
    there.add(c.id);
    let v = views.get(c.id);
    if (!v) {
      v = { group: new THREE.Group(), component: c, version: 0, height: 1.4, born: calm() ? -10 : clock, label: h("span") };
      views.set(c.id, v); root.add(v.group); $("#labels").append(v.label);
    }
    v.component = c;
    v.group.position.set(...c.pos); v.group.rotation.y = -c.yaw * Math.PI / 180;
    v.label.textContent = c.name;
    const looks = JSON.stringify([c.type, c.props]);
    if (looks !== v.look) { v.look = looks; dress(v); }
  }
  for (const [id, v] of views) if (!there.has(id)) { root.remove(v.group); v.label.remove(); views.delete(id); selected.delete(id); }
  drawWires();
}
export const redress = () => { for (const v of views.values()) { v.look = ""; } sync(); };

// Wires ------------------------------------------------------------------------------------

const wireMaterial = (script) => new THREE.ShaderMaterial({
  transparent: true, uniforms: { color: { value: script ? second() : accent() }, time: { value: 0 }, length_: { value: 1 } },
  vertexShader: "varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: "varying vec2 u; uniform vec3 color; uniform float time, length_; void main() { float k = fract((floor(u.x * length_ * 8.0) / 8.0 - time * 2.2) / 2.4); float spark = smoothstep(0.72, 1.0, k); gl_FragColor = vec4(mix(color * 0.75, color + 0.45, spark), 0.55 + spark * 0.45);\n#include <colorspace_fragment>\n}",
});
const wires = [];
const portOf = (v) => new THREE.Vector3(v.component.pos[0], v.component.pos[1] + (extent(v.component)?.[1] || v.height) * 0.62, v.component.pos[2]);
export function curve(a, b) {
  const lift = Math.min(2.2, a.distanceTo(b) * 0.28) + 0.25;
  return new THREE.CubicBezierCurve3(a, a.clone().add(new THREE.Vector3(0, lift, 0)), b.clone().add(new THREE.Vector3(0, lift, 0)), b);
}
function drawWires() {
  for (const w of wires) { wireRoot.remove(w.mesh); w.mesh.geometry.dispose(); w.mesh.material.dispose(); w.label?.remove(); w.scroll && wireRoot.remove(w.scroll); }
  wires.length = 0;
  const scripts = new Map();
  for (const l of app.scene.links) {
    const a = views.get(l.from), b = views.get(l.to);
    if (!a || (l.to && !b)) continue;
    const from = portOf(a);
    let to, scroll;
    if (b) to = portOf(b);
    else {                               // a function has no place, so its scroll floats above
      const i = scripts.get(l.from) || 0;
      scripts.set(l.from, i + 1);
      to = new THREE.Vector3(a.component.pos[0] + 0.9 + i * 0.7, a.component.pos[1] + (extent(a.component)?.[1] || a.height) + 0.8, a.component.pos[2]);
      scroll = new THREE.Group(); scroll.position.copy(to); wireRoot.add(scroll);
      mc.extruded("written_book").then((m) => { m.scale.setScalar(0.45); scroll.add(m); });
    }
    const path = curve(from, to), length = path.getLength(), material = wireMaterial(!b);
    material.uniforms.length_.value = length;
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(path, 28, 0.028, 5), material);
    wireRoot.add(mesh);
    const words = `${TYPES[a.component.type].out[l.event] || l.event} → ${b ? TYPES[b.component.type].in[l.action] || l.action : l.action.split(".").pop() + "()"}`;
    const label = h("span.wire", words); $("#labels").append(label);
    wires.push({ link: l, mesh, label, scroll, middle: path.getPoint(0.5) });
  }
}
on("theme", () => setTimeout(() => app.scene && drawWires()));

// A wire that is being drawn.
let loose;
export function looseWire(from, to) {
  if (loose) { wireRoot.remove(loose); loose.geometry.dispose(); loose = null; }
  if (!from) return;
  const path = curve(portOf(views.get(from)), to);
  loose = new THREE.Mesh(new THREE.TubeGeometry(path, 24, 0.035, 5), wireMaterial(false));
  loose.material.uniforms.length_.value = path.getLength();
  wireRoot.add(loose);
}

// Picking and marking ----------------------------------------------------------------------

const outline = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ depthTest: false, transparent: true }));
outline.renderOrder = 9; outline.frustumCulled = false;
W.scene.add(outline);
export let hovered = null;
export const hover = (id) => { hovered = id; };
function corners(list, x0, y0, z0, x1, y1, z1) {
  const k = 0.28;
  for (const [x, sx] of [[x0, 1], [x1, -1]]) for (const [y, sy] of [[y0, 1], [y1, -1]]) for (const [z, sz] of [[z0, 1], [z1, -1]])
    list.push(x, y, z, x + sx * k * Math.min(1, x1 - x0), y, z, x, y, z, x, y + sy * k * Math.min(1, y1 - y0), z, x, y, z, x, y, z + sz * k * Math.min(1, z1 - z0));
}

export function castComponents(caster) {
  const hits = caster.intersectObjects([...views.values()].map((v) => v.hit).filter(Boolean), false);
  return hits[0] ? { id: hits[0].object.userData.id, distance: hits[0].distance } : null;
}

let clock = 0;
const at = new THREE.Vector3();
W.eachFrame((dt, time) => {
  clock = time;
  areaMaterial.uniforms.time.value = time;
  areaMaterial.uniforms.color.value.lerp(accent_, 0.15);
  const list = [];
  for (const [id, v] of views) {
    const age = time - v.born, k = age > 1.2 ? 1 : 1 - Math.exp(-age * 7) * Math.cos(age * 15);
    v.group.scale.setScalar(Math.max(0.001, k));
    v.creature?.userData.animate(time, W.camera, dt);
    v.group.children[0]?.children.forEach((o) => {
      if (o.userData.spin) { o.rotation.y = time * 1.1 + v.group.id; o.position.y += Math.sin(time * 2 + v.group.id) * 0.0018; }
      if (o.userData.face) { o.getWorldPosition(at); o.rotation.set(0, Math.atan2(W.camera.position.x - at.x, W.camera.position.z - at.z) - v.group.rotation.y, 0); }
    });
    const on_ = selected.has(id), [x, y, z] = v.component.pos;
    if (on_ || hovered === id) { const w = on_ ? 0.55 + Math.sin(time * 5) * 0.02 : 0.5; corners(list, x - w, y, z - w, x + w, y + v.height, z + w); }
    at.set(x, y + v.height + 0.3, z);
    const far = at.distanceTo(W.camera.position), s = W.toScreen(at);
    const show = !s.behind && (on_ || hovered === id || (app.settings.names !== false && far < 16));
    v.label.style.display = show ? "" : "none";
    if (show) { v.label.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, -100%)`; v.label.classList.toggle("on", on_); }
  }
  for (const w of wires) {
    w.mesh.material.uniforms.time.value = time;
    if (w.scroll) w.scroll.rotation.y = time;
    const near = selected.has(w.link.from) || selected.has(w.link.to), s = W.toScreen(w.middle);
    w.label.style.display = near && !s.behind ? "" : "none";
    if (near) w.label.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, -50%)`;
  }
  if (loose) loose.material.uniforms.time.value = time;
  outline.geometry.dispose();
  outline.geometry = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(list, 3));
  outline.material.color.copy(accent_);
});
const accent_ = new THREE.Color();
const refresh = () => accent_.copy(accent());
refresh();
on("theme", refresh);
export { hasModel };
