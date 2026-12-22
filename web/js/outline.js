// Thick outlines. Graphics cards draw lines one pixel wide, so each edge is a thin box here that
// keeps its width in pixels however far away it is: a dark rim, a bright core, and a faint copy
// that shows through whatever stands in front.
import * as THREE from "three";

const cube = new THREE.BoxGeometry(2, 2, 2);
const shared = { pixel: { value: 0.001 }, thick: { value: 1 } };
export const setThick = (n) => { shared.thick.value = n; };
export const setPixel = (camera, height) => { shared.pixel.value = 2 * Math.tan(camera.fov * Math.PI / 360) / height; };

const material = (width, options, opacity = 1) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, ...options,
  uniforms: { pixel: shared.pixel, thick: shared.thick, width: { value: width }, color: { value: new THREE.Color() }, opacity: { value: opacity } },
  vertexShader: `attribute vec3 a, b; uniform float pixel, width, thick;
    void main() {
      vec3 p = mix(a, b, position * 0.5 + 0.5);
      float depth = max(-(viewMatrix * vec4(p, 1.0)).z, 0.1);
      gl_Position = projectionMatrix * viewMatrix * vec4(p + position * width * thick * pixel * depth * 0.5, 1.0);
    }`,
  fragmentShader: "uniform vec3 color; uniform float opacity; void main() { gl_FragColor = vec4(color, opacity);\n#include <colorspace_fragment>\n}",
});

export class Outline {
  constructor(scene, width = 3, order = 8) {
    this.group = new THREE.Group(); this.group.visible = false; this.key = "";
    this.through = material(width, { depthTest: false }, 0.38);
    this.rim = material(width + 3.5, { side: THREE.BackSide }, 0.8); this.rim.uniforms.color.value.set("#04090a");
    this.core = material(width, {});
    this.meshes = [this.through, this.rim, this.core].map((m, i) => { const mesh = new THREE.Mesh(new THREE.InstancedBufferGeometry(), m); mesh.frustumCulled = false; mesh.renderOrder = order + i * 0.1; this.group.add(mesh); return mesh; });
    this.room = 0;
    scene.add(this.group);
  }
  hide() { this.group.visible = false; }
  color(c) { for (const m of [this.through, this.core]) m.uniforms.color.value.copy(c).lerp(WHITE, 0.18); }
  // list: six numbers for each edge, all along the world's axes.
  edges(list) {
    const n = list.length / 6;
    this.group.visible = n > 0;
    if (!n) return;
    if (n > this.room) {
      this.room = Math.max(24, n * 2);
      this.data = new THREE.InstancedInterleavedBuffer(new Float32Array(this.room * 6), 6, 1);
      this.data.setUsage(THREE.DynamicDrawUsage);
      const g = new THREE.InstancedBufferGeometry();
      g.index = cube.index; g.setAttribute("position", cube.attributes.position);
      g.setAttribute("a", new THREE.InterleavedBufferAttribute(this.data, 3, 0)); g.setAttribute("b", new THREE.InterleavedBufferAttribute(this.data, 3, 3));
      this.meshes[0].geometry.dispose();
      for (const m of this.meshes) m.geometry = g;
    }
    this.data.array.set(list); this.data.needsUpdate = true;
    this.meshes[0].geometry.instanceCount = n;
  }
  box(low, high) {
    const key = low.join() + ";" + high.join();
    if (key !== this.key || !this.group.visible) { this.key = key; this.edges(boxEdges(low, high)); }
  }
}
const WHITE = new THREE.Color(1, 1, 1);
export function boxEdges([x0, y0, z0], [x1, y1, z1]) {
  const out = [];
  for (const y of [y0, y1]) { for (const z of [z0, z1]) out.push(x0, y, z, x1, y, z); for (const x of [x0, x1]) out.push(x, y, z0, x, y, z1); }
  for (const x of [x0, x1]) for (const z of [z0, z1]) out.push(x, y0, z, x, y1, z);
  return out;
}

// The edges of a group of cells: only those where its surface bends. Too many become one box.
export function cellEdges(cells) {
  if (!cells.length) return [];
  if (cells.length > 4000) { const low = [0, 1, 2].map((i) => cells.reduce((m, c) => Math.min(m, c[i]), 1e9)), high = [0, 1, 2].map((i) => cells.reduce((m, c) => Math.max(m, c[i] + 1), -1e9)); return boxEdges(low, high); }
  const around = new Map(), out = [], e = 0.012;
  for (const c of cells) for (let axis = 0; axis < 3; axis++) {
    const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
    for (const du of [0, 1]) for (const dv of [0, 1]) {
      const p = [...c]; p[u] += du; p[v] += dv;
      const key = axis + "," + p.join(), bit = 1 << ((1 - du) * 2 + (1 - dv));
      around.set(key, (around.get(key) || 0) | bit);
    }
  }
  for (const [key, bits] of around) {
    if ([3, 5, 10, 12, 15].includes(bits)) continue;             // flat, or inside
    const [axis, x, y, z] = key.split(",").map(Number), a = [x, y, z], u = (axis + 1) % 3, v = (axis + 2) % 3;
    // A little outside, so that the faces do not cover half of the line.
    const pu = bits & 3 && !(bits & 12) ? -e : bits & 12 && !(bits & 3) ? e : 0, pv = bits & 5 && !(bits & 10) ? -e : bits & 10 && !(bits & 5) ? e : 0;
    a[u] -= pu; a[v] -= pv;
    const b = [...a]; b[axis] += 1;
    out.push(...a, ...b);
  }
  return out;
}
