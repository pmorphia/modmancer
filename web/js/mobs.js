// Creatures built from boxes, as the game builds them: [u, v, x, y, z, w, h, d, {more}] in
// sixteenths of a block with y pointing down and the ground at 24.
import * as THREE from "three";
import { textureImage } from "./mc.js";
import { h } from "./util.js";

const R = Math.PI / 2;
const legs4 = (u, v, w, ht, x, zb, zf, top) => [[-x, zb], [x, zb], [-x, zf], [x, zf]].map(([a, z], i) => ({ at: [a, top, z], step: i % 3 ? 1 : -1, boxes: [[u, v, -w / 2, 0, -w / 2, w, ht, w]] }));
const human = (arm = 4, reach = -1.45) => [
  { at: [0, 0, 0], head: true, boxes: [[0, 0, -4, -8, -4, 8, 8, 8], [32, 0, -4, -8, -4, 8, 8, 8, { grow: 0.5 }]] },
  { at: [0, 0, 0], boxes: [[16, 16, -4, 0, -2, 8, 12, 4]] },
  { at: [-5, 2, 0], turn: [reach, 0, 0], boxes: [arm === 4 ? [40, 16, -3, -2, -2, 4, 12, 4] : [40, 16, -1, -2, -1, 2, 12, 2]] },
  { at: [5, 2, 0], turn: [reach, 0, 0], boxes: [arm === 4 ? [40, 16, -1, -2, -2, 4, 12, 4, { mirror: true }] : [40, 16, -1, -2, -1, 2, 12, 2, { mirror: true }]] },
  { at: [-2, 12, 0], step: 1, boxes: [[0, 16, -arm / 2, 0, -arm / 2, arm, 12, arm]] },
  { at: [2, 12, 0], step: -1, boxes: [[0, 16, -arm / 2, 0, -arm / 2, arm, 12, arm, { mirror: true }]] },
];
const spider = [
  { at: [0, 15, -3], head: true, boxes: [[32, 4, -4, -4, -8, 8, 8, 8]] },
  { at: [0, 15, 0], boxes: [[0, 0, -3, -3, -3, 6, 6, 6]] }, { at: [0, 15, 9], boxes: [[0, 12, -5, -4, -6, 10, 8, 12]] },
  ...[[2, 0.785, 0.785], [1, 0.393, 0.58], [0, -0.393, 0.58], [-1, -0.785, 0.785]].flatMap(([z, y, tilt]) => [
    { at: [-4, 15, z], turn: [0, y, -tilt], boxes: [[18, 0, -15, -1, -1, 16, 2, 2]] }, { at: [4, 15, z], turn: [0, -y, tilt], boxes: [[18, 0, -1, -1, -1, 16, 2, 2, { mirror: true }]] }]),
];
const cube = [{ at: [0, 0, 0], head: false, boxes: [[0, 16, -3, 17, -3, 6, 6, 6], [32, 0, -3.25, 18, -3.5, 2, 2, 2], [32, 4, 1.25, 18, -3.5, 2, 2, 2], [32, 8, 0, 21, -3.5, 1, 1, 1], [0, 0, -4, 16, -4, 8, 8, 8, { soft: true }]] }];

const MODELS = {
  zombie: ["zombie/zombie", human()], husk: ["zombie/husk", human(), 1.06], drowned: ["zombie/drowned", human()],
  skeleton: ["skeleton/skeleton", human(2)], stray: ["skeleton/stray", human(2)], wither_skeleton: ["skeleton/wither_skeleton", human(2), 1.2], bogged: ["skeleton/bogged", human(2)],
  creeper: ["creeper/creeper", [{ at: [0, 6, 0], head: true, boxes: [[0, 0, -4, -8, -4, 8, 8, 8]] }, { at: [0, 6, 0], boxes: [[16, 16, -4, 0, -2, 8, 12, 4]] }, ...legs4(0, 16, 4, 6, 2, 4, -4, 18)]],
  pig: ["pig/pig_temperate", [{ at: [0, 12, -6], head: true, boxes: [[0, 0, -4, -4, -8, 8, 8, 8], [16, 16, -2, 0, -9, 4, 3, 1]] }, { at: [0, 11, 2], turn: [R, 0, 0], boxes: [[28, 8, -5, -10, -7, 10, 16, 8]] }, ...legs4(0, 16, 4, 6, 3, 7, -5, 18)]],
  cow: ["cow/cow_temperate", [{ at: [0, 4, -8], head: true, boxes: [[0, 0, -4, -4, -6, 8, 8, 6], [1, 33, -3, 1, -7, 6, 3, 1], [22, 0, -5, -5, -5, 1, 3, 1], [22, 0, 4, -5, -5, 1, 3, 1]] }, { at: [0, 5, 2], turn: [R, 0, 0], boxes: [[18, 4, -6, -10, -7, 12, 18, 10], [52, 0, -2, 2, -8, 4, 6, 1]] }, ...legs4(0, 16, 4, 12, 4, 7, -6, 12)]],
  sheep: ["sheep/sheep", [{ at: [0, 6, -8], head: true, boxes: [[0, 0, -3, -4, -6, 6, 6, 8], [0, 0, -3, -4, -4, 6, 6, 6, { grow: 0.6, sheet: "sheep/sheep_wool" }]] }, { at: [0, 5, 2], turn: [R, 0, 0], boxes: [[28, 8, -4, -10, -7, 8, 16, 6], [28, 8, -4, -10, -7, 8, 16, 6, { grow: 1.75, sheet: "sheep/sheep_wool" }]] }, ...legs4(0, 16, 4, 12, 3, 7, -5, 12)]],
  chicken: ["chicken/chicken_temperate", [{ at: [0, 15, -4], head: true, boxes: [[0, 0, -2, -6, -2, 4, 6, 3], [14, 0, -2, -4, -4, 4, 2, 2], [14, 4, -1, -2, -3, 2, 2, 2]] }, { at: [0, 16, 0], turn: [R, 0, 0], boxes: [[0, 9, -3, -4, -3, 6, 8, 6]] }, { at: [-2, 19, 1], step: 1, boxes: [[26, 0, -1, 0, -3, 3, 5, 3]] }, { at: [1, 19, 1], step: -1, boxes: [[26, 0, -1, 0, -3, 3, 5, 3]] }, { at: [-4, 13, 0], boxes: [[24, 13, 0, 0, -3, 1, 4, 6]] }, { at: [4, 13, 0], boxes: [[24, 13, -1, 0, -3, 1, 4, 6]] }]],
  spider: ["spider/spider", spider], cave_spider: ["spider/cave_spider", spider, 0.7],
  slime: ["slime/slime", cube, 2],
  enderman: ["enderman/enderman", [{ at: [0, -13, 0], head: true, boxes: [[0, 0, -4, -8, -4, 8, 8, 8], [0, 16, -4, -8, -4, 8, 8, 8, { grow: -0.5 }]] }, { at: [0, -14, 0], boxes: [[32, 16, -4, 0, -2, 8, 12, 4]] }, { at: [-5, -12, 0], boxes: [[56, 0, -1, -2, -1, 2, 30, 2]] }, { at: [5, -12, 0], boxes: [[56, 0, -1, -2, -1, 2, 30, 2, { mirror: true }]] }, { at: [-2, -5, 0], step: 1, boxes: [[56, 0, -1, 0, -1, 2, 30, 2]] }, { at: [2, -5, 0], step: -1, boxes: [[56, 0, -1, 0, -1, 2, 30, 2, { mirror: true }]] }]],
  iron_golem: ["iron_golem/iron_golem", [{ at: [0, -7, -2], head: true, boxes: [[0, 0, -4, -12, -5.5, 8, 10, 8], [24, 0, -1, -5, -7.5, 2, 4, 2]] }, { at: [0, -7, 0], boxes: [[0, 40, -9, -2, -6, 18, 12, 11], [0, 70, -4.5, 10, -3, 9, 5, 6, { grow: 0.5 }]] }, { at: [0, -7, 0], boxes: [[60, 21, -13, -2.5, -3, 4, 30, 6], [60, 58, 9, -2.5, -3, 4, 30, 6]] }, { at: [-4, 11, 0], step: 1, boxes: [[37, 0, -3.5, -3, -3, 6, 16, 5]] }, { at: [5, 11, 0], step: -1, boxes: [[60, 0, -3.5, -3, -3, 6, 16, 5, { mirror: true }]] }]],
  villager: ["villager/villager", [
    { at: [0, 0, 0], head: true, boxes: [[0, 0, -4, -10, -4, 8, 10, 8], [24, 0, -1, -3, -6, 2, 4, 2], [32, 0, -4, -10, -4, 8, 10, 8, { grow: 0.51 }]] },
    { at: [0, 0, 0], head: true, turn: [-R, 0, 0], boxes: [[30, 47, -8, -8, -6, 16, 16, 1]] },
    { at: [0, 0, 0], boxes: [[16, 20, -4, 0, -3, 8, 12, 6], [0, 38, -4, 0, -3, 8, 20, 6, { grow: 0.5 }]] },
    { at: [0, 3, -1], turn: [-0.75, 0, 0], boxes: [[44, 22, -8, -2, -2, 4, 8, 4], [44, 22, 4, -2, -2, 4, 8, 4, { mirror: true }], [40, 38, -4, 2, -2, 8, 4, 4]] },
    { at: [-2, 12, 0], step: 1, boxes: [[0, 22, -2, 0, -2, 4, 12, 4]] }, { at: [2, 12, 0], step: -1, boxes: [[0, 22, -2, 0, -2, 4, 12, 4, { mirror: true }]] }]],
};
export const hasModel = (kind) => !!MODELS[kind];

function boxGeometry([u, v, x, y, z, w, ht, d, more = {}], width, height) {
  const g = more.grow || 0, position = [], uv = [], normal = [], index = [];
  let x0 = x - g, x1 = x + w + g;
  const y0 = y - g, y1 = y + ht + g, z0 = z - g, z1 = z + d + g;
  if (more.mirror) [x0, x1] = [x1, x0];
  const face = (points, [a, b, fw, fh], n) => {
    const i = position.length / 3;
    points.forEach((p) => { position.push(...p); normal.push(...n); });
    uv.push(a, b, a + fw, b, a + fw, b + fh, a, b + fh);
    index.push(...(more.mirror ? [i, i + 2, i + 1, i, i + 3, i + 2] : [i, i + 1, i + 2, i, i + 2, i + 3]));
  };
  const s = more.mirror ? -1 : 1;
  face([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [u + d, v + d, w, ht], [0, 0, -1]);
  face([[x1, y0, z1], [x0, y0, z1], [x0, y1, z1], [x1, y1, z1]], [u + d + w + d, v + d, w, ht], [0, 0, 1]);
  face([[x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1]], [u, v + d, d, ht], [-s, 0, 0]);
  face([[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], [u + d + w, v + d, d, ht], [s, 0, 0]);
  face([[x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0]], [u + d, v, w, d], [0, -1, 0]);
  face([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [u + d + w, v, w, d], [0, 1, 0]);
  const b = new THREE.BufferGeometry();
  b.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  b.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  b.setAttribute("uv", new THREE.Float32BufferAttribute(uv.map((n, i) => (i % 2 ? 1 - n / height : n / width)), 2));
  b.setIndex(index);
  return b;
}

const sheets = new Map();
async function sheet(names) {
  const key = names.join("+");
  if (!sheets.has(key)) sheets.set(key, (async () => {
    const images = (await Promise.all(names.map((n) => textureImage("entity/" + n)))).filter(Boolean);
    if (!images.length) return null;
    const c = h("canvas", { width: images[0].width, height: images[0].height }), g = c.getContext("2d");
    for (const i of images) g.drawImage(i, 0, 0, c.width, c.height);
    const t = new THREE.CanvasTexture(c);
    Object.assign(t, { magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter, generateMipmaps: false, colorSpace: THREE.SRGBColorSpace });
    return { map: t, width: c.width, height: c.height };
  })());
  return sheets.get(key);
}

// A creature as a group with `animate(time, camera)`; null when there is no model of it.
export async function creature(kind, looks = {}) {
  const found = MODELS[kind];
  if (!found) return null;
  const [texture, parts, scale = 1] = found;
  const base = kind === "villager" ? [texture, "villager/type/" + (looks.biome || "plains"), ...(looks.profession && looks.profession !== "none" ? ["villager/profession/" + looks.profession] : [])] : [texture];
  const main = await sheet(base);
  if (!main) return null;
  const group = new THREE.Group(), body = new THREE.Group(), heads = [], steps = [];
  const materials = new Map();
  for (const part of parts) {
    const pivot = new THREE.Group(), inner = new THREE.Group();
    pivot.position.set(...part.at);
    inner.rotation.set(...(part.turn || [0, 0, 0]), "ZYX");
    for (const b of part.boxes) {
      const s = b[8]?.sheet ? await sheet([b[8].sheet]) : main;
      const key = (b[8]?.sheet || "") + (b[8]?.soft || "");
      if (!materials.has(key)) materials.set(key, new THREE.MeshLambertMaterial({ map: s.map, alphaTest: 0.1, transparent: !!b[8]?.soft, side: THREE.DoubleSide }));
      const mesh = new THREE.Mesh(boxGeometry(b, s.width, s.height), materials.get(key));
      mesh.castShadow = !b[8]?.soft;
      inner.add(mesh);
    }
    pivot.add(inner);
    body.add(pivot);
    if (part.head) heads.push(pivot);
    if (part.step) steps.push([pivot, part.step]);
  }
  body.scale.set(-1 / 16, -1 / 16, 1 / 16);
  body.position.y = 1.5;
  const turned = new THREE.Group();
  turned.rotation.y = Math.PI;            // models look to -z; an entity with yaw 0 looks to +z
  turned.scale.setScalar(scale);
  turned.add(body);
  group.add(turned);
  const at = new THREE.Vector3();
  let yaw = 0, pitch = 0;
  // It watches you when you come close.
  group.userData.animate = (time, camera, dt) => {
    at.copy(camera.position); group.worldToLocal(at);
    const near = at.length() < 14 && at.z > 0;
    const wantYaw = near ? THREE.MathUtils.clamp(Math.atan2(at.x, at.z), -1.1, 1.1) : Math.sin(time * 0.6 + group.id) * 0.35;
    const wantPitch = near ? THREE.MathUtils.clamp(Math.atan2(at.y - 1.6 * scale, Math.hypot(at.x, at.z)), -0.6, 0.6) : 0;
    const k = 1 - Math.exp(-dt * 7);
    yaw += (wantYaw - yaw) * k; pitch += (wantPitch - pitch) * k;
    for (const p of heads) p.rotation.set(-pitch, -yaw, 0, "YXZ");
    for (const [p, s] of steps) p.rotation.x = Math.sin(time * 1.6 + group.id) * 0.04 * s;
    if (kind === "slime") { const q = Math.sin(time * 3 + group.id) * 0.06; body.scale.set(-(1 - q) / 16, -(1 + q) / 16, (1 - q) / 16); body.position.y = 1.5 * (1 + q); }
  };
  group.userData.height = { creeper: 1.7, pig: 0.9, cow: 1.4, sheep: 1.3, chicken: 0.8, spider: 0.9, slime: 1.05, enderman: 2.9, iron_golem: 2.7, cave_spider: 0.6 }[kind] || 1.95;
  return group;
}
