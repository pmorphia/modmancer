// Thick outlines. Graphics cards draw lines one pixel wide, so each edge is a thin box here that
// keeps its width in pixels however far away it is: a dark rim, a bright core, and a faint copy
// that shows through whatever stands in front.
import * as THREE from "three";

const cube = new THREE.BoxGeometry(2, 2, 2);
const shared = { pixel: { value: 0.001 } };
export const setPixel = (camera, height) => { shared.pixel.value = 2 * Math.tan(camera.fov * Math.PI / 360) / height; };

const material = (width, options, opacity = 1) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, ...options,
  uniforms: { pixel: shared.pixel, width: { value: width }, color: { value: new THREE.Color() }, opacity: { value: opacity } },
  vertexShader: `attribute vec3 a, b; uniform float pixel, width;
    void main() {
      vec3 p = mix(a, b, position * 0.5 + 0.5);
      float depth = max(-(viewMatrix * vec4(p, 1.0)).z, 0.1);
      gl_Position = projectionMatrix * viewMatrix * vec4(p + position * width * pixel * depth * 0.5, 1.0);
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
