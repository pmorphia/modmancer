// The shape of water and lava, as the game makes it: every corner of the surface is as high as the
// liquid around it, the picture runs the way it flows, and what falls fills its whole block.
const AROUND = [[0, -1], [0, 1], [-1, 0], [1, 0]];                          // north, south, west, east
const SIDES = [[[1, 0], [0, 0]], [[0, 1], [1, 1]], [[0, 0], [0, 1]], [[1, 1], [1, 0]]];      // the corners of each, left one first, seen from outside
const INSET = 0.001;                     // so that a side does not flicker against glass

// at(x, y, z): what stands there, as mc.bake has it, or null. solid(x, y, z): whether it hides all behind it.
export function liquidQuads(x, y, z, f, at, solid) {
  const same = (a, b, c) => { const o = at(a, b, c)?.fluid; return o && o.kind === f.kind ? o : null; };
  const above = !!same(x, y + 1, z), top = !above, open = AROUND.map(([a, c]) => !same(x + a, y, z + c) && !solid(x + a, y, z + c));
  const under = !same(x, y - 1, z) && !solid(x, y - 1, z);
  if (!top && !under && !open.some(Boolean)) return [];

  // 1 is a whole block, 0 is none, and -1 something that liquid cannot be in.
  const height = (a, c) => { const o = same(x + a, y, z + c); return o ? (same(x + a, y + 1, z + c) ? 1 : o.high) : solid(x + a, y, z + c) ? -1 : 0; };
  let high = [[1, 1], [1, 1]];           // [x][z]
  if (top) {
    const [n, s, w, e] = AROUND.map(([a, c]) => height(a, c));
    const corner = (one, two, a, c) => {
      if (one >= 1 || two >= 1) return 1;
      let sum = 0, weight = 0;
      const add = (v) => { if (v < 0) return; const k = v >= 0.8 ? 10 : 1; sum += v * k; weight += k; };
      if (one > 0 || two > 0) { const far = height(a, c); if (far >= 1) return 1; add(far); }
      add(f.high); add(one); add(two);
      return sum / weight;
    };
    high = [[corner(n, w, -1, -1), corner(s, w, -1, 1)], [corner(n, e, 1, -1), corner(s, e, 1, 1)]];
  }
  const quads = [], quad = (points, uvs, normal, layer, level) => { const q = { points, uvs, normal, layer, tint: f.tint }; if (!level) q.rim = [0, 0]; quads.push(q); };
  if (top) {
    const [[nw, sw], [ne, se]] = high, [dx, dz] = flow(x, y, z, f, same, solid), level = Math.max(nw, sw, ne, se) - Math.min(nw, sw, ne, se) < 0.001;
    let uvs = [0, 0, 0, 1, 1, 1, 1, 0];
    if (dx || dz) {
      // The flowing picture is two blocks wide, and is turned around its middle.
      const a = Math.atan2(dz, dx) - Math.PI / 2, s = Math.sin(a) / 4, c = Math.cos(a) / 4;
      uvs = [-c - s, -c + s, -c + s, c + s, c + s, c - s, c - s, -c - s].map((n) => n + 0.5);
    }
    const nx = (nw + sw - ne - se) / 2, nz = (nw + ne - sw - se) / 2, long = Math.hypot(nx, 1, nz);
    quad([0, nw, 0, 0, sw, 1, 1, se, 1, 1, ne, 0], uvs, [nx / long, 1 / long, nz / long], dx || dz ? f.flow : f.still, level);
  }
  if (under) quad([0, INSET, 1, 0, INSET, 0, 1, INSET, 0, 1, INSET, 1], [0, 0, 0, 1, 1, 1, 1, 0], [0, -1, 0], f.still, true);
  AROUND.forEach(([a, c], i) => {
    if (!open[i]) return;
    const [[lx, lz], [rx, rz]] = SIDES[i], l = high[lx][lz], r = high[rx][rz], px = -a * INSET, pz = -c * INSET;
    quad([lx + px, l, lz + pz, lx + px, 0, lz + pz, rx + px, 0, rz + pz, rx + px, r, rz + pz], [0, (1 - l) / 2, 0, 0.5, 0.5, 0.5, 0.5, (1 - r) / 2], [a, 0, c], f.flow, Math.abs(l - r) < 0.001);
  });
  return quads;
}

// Which way it runs: down to lower liquid beside it, or over an edge to liquid below.
function flow(x, y, z, f, same, solid) {
  let dx = 0, dz = 0;
  for (const [a, c] of AROUND) {
    const o = same(x + a, y, z + c);
    let d = 0;
    if (o) d = f.high - o.high;
    else if (!solid(x + a, y, z + c)) { const low = same(x + a, y - 1, z + c); if (low) d = f.high - (low.high - 8 / 9); }
    dx += a * d; dz += c * d;
  }
  return Math.hypot(dx, dz) < 1e-4 ? [0, 0] : [dx, dz];
}
