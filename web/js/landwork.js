// Reads the land around the scene out of a Minecraft world's region files, away from the page's
// own thread, and marks everything that lies buried and cannot be seen.
const BURIED = 65535, HIDDEN = 32768;     // below what is read; there, but not to be seen
const REACH = 12;                        // how far from the open sky caves and overhangs are still drawn
const words = new TextDecoder();

// Named binary tags. Long lists come as where they are, since only some of them are needed.
function nbt(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 0;
  const text = () => { const n = view.getUint16(at); at += 2 + n; return words.decode(bytes.subarray(at - n, at)); };
  const read = (type) => {
    switch (type) {
      case 1: return view.getInt8(at++);
      case 2: at += 2; return view.getInt16(at - 2);
      case 3: at += 4; return view.getInt32(at - 4);
      case 4: at += 8; return 0;
      case 5: at += 4; return 0;
      case 6: at += 8; return 0;
      case 7: { const n = view.getInt32(at); at += 4 + n; return null; }
      case 8: return text();
      case 9: { const kind = view.getUint8(at), n = view.getInt32(at + 1), out = []; at += 5; for (let i = 0; i < n; i++) out.push(read(kind)); return out; }
      case 10: { const out = {}; for (;;) { const kind = view.getUint8(at++); if (!kind) return out; const name = text(); out[name] = read(kind); } }
      case 11: { const n = view.getInt32(at); at += 4 + n * 4; return null; }
      case 12: { const n = view.getInt32(at), from = at + 4; at = from + n * 8; return { view, from, n }; }
    }
    throw new Error("unknown tag " + type);
  };
  at = 1; text();
  return read(10);
}
async function unpack(bytes, kind) {
  if (kind === 3) return bytes;
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream(kind === 1 ? "gzip" : "deflate"))).arrayBuffer());
}

const states = [""], known = new Map();
function numberOf(p) {
  // Since 26: a bare name, alone or as {"": name}, or an id with properties. Before: Name and Properties.
  let id = typeof p === "string" ? p : p[""] ?? p.id ?? p.Name;
  if (/^minecraft:(cave_|void_)?air$/.test(id)) return 0;
  // What grows in water is water with a plant in it.
  if (/^minecraft:(tall_)?seagrass$|:kelp|:bubble_column$/.test(id)) id = "minecraft:water";
  const props = Object.entries(p.properties || p.Properties || {}).filter(([k, v]) => k === "waterlogged" ? v === "true" : id !== "minecraft:water" || (k === "level" && v !== "0")).sort(([a], [b]) => a < b ? -1 : 1).map(([k, v]) => k + "=" + v);
  const state = id + (props.length ? `[${props.join()}]` : "");
  if (!known.has(state)) { known.set(state, states.length); states.push(state); }
  return known.get(state);
}
function section(s, out) {               // the 4096 blocks of a section, or false when it is all air
  const palette = s.block_states?.palette?.map(numberOf);
  if (!palette || palette.every((n) => !n)) return false;
  const d = s.block_states.data;
  if (!d) { out.fill(palette[0]); return true; }
  const bits = Math.max(4, 32 - Math.clz32(palette.length - 1)), each = Math.floor(64 / bits), mask = (1 << bits) - 1;
  for (let i = 0, n = 0; n < d.n; n++) {
    const high = d.view.getUint32(d.from + n * 8), low = d.view.getUint32(d.from + n * 8 + 4);
    for (let k = 0, b = 0; k < each && i < 4096; k++, b += bits)
      out[i++] = palette[(b >= 32 ? high >>> (b - 32) : b + bits <= 32 ? low >>> b : low >>> b | high << (32 - b)) & mask];
  }
  return true;
}

// Columns stay between two readings, and so does what was sent: while the game makes the world, only
// what is new is read and sent. After a reset the same land comes again, and nothing changes.
const kept = new Map(), sent = new Map();
let deepest = null;
const same = (a, b) => { if (!a || a.length !== b.length) return false; for (let i = 0; i < b.length; i++) if (a[i] !== b[i]) return false; return true; };

let answer;
const ask = (message) => new Promise((done) => { answer = done; postMessage(message); });
self.onmessage = (e) => { if (e.data.files) work(e.data).catch((x) => postMessage({ failed: x.message })); else answer(e.data); };

// x, z: where the scene stands. ground: its height, if the game has chosen it. boxes: what the
// scene itself has put into the world, which is not part of the land.
async function work({ files, x, z, ground, boxes, radius }) {
  const W = radius * 2, X = x - radius, Z = z - radius;
  let news = 0;
  for (const { rx, rz, data } of files) {
    const all = new Uint8Array(data), view = new DataView(data);
    if (all.length < 8192) continue;
    for (let i = 0; i < 1024; i++) {
      const place = view.getUint32(i * 4), cx = rx * 32 + (i & 31), cz = rz * 32 + (i >> 5), at = (place >>> 8) * 4096;
      if (!place || cx * 16 + 15 < X || cx * 16 >= X + W || cz * 16 + 15 < Z || cz * 16 >= Z + W || at + 5 > all.length) continue;
      const name = cx + "," + cz, written = place + "/" + view.getUint32(4096 + i * 4), old = kept.get(name);
      if (old?.written === written && Date.now() / 1000 - view.getUint32(4096 + i * 4) > 3) continue;      // times are whole seconds
      try {
        const n = view.getUint32(at), chunk = nbt(await unpack(all.subarray(at + 5, at + 4 + n), all[at + 4]));
        if (!/full$/.test(chunk.status ?? chunk.Status)) continue;
        if ((chunk.xPos ?? cx) !== cx || (chunk.zPos ?? cz) !== cz) continue;      // read while the game moved it
        const parts = [];
        for (const s of chunk.sections || []) { const out = new Uint16Array(4096); if (section(s, out)) parts.push([s.Y, out]); }
        if (parts.length) { kept.set(name, { cx, cz, written, parts: parts.sort((a, b) => b[0] - a[0]) }); news++; }
      } catch { /* the game was writing this one */ }
    }
  }
  if (!kept.size) return postMessage({ empty: true });
  if (!news && sent.size) return postMessage({ chunks: [], bottom: deepest - ground, radius, columns: kept.size });
  const columns = [...kept.values()];

  // The scene's own blocks give way, then: how high and how low does the land go?
  for (const [x0, y0, z0, x1, y1, z1] of boxes) for (const c of columns) {
    if (x1 < c.cx * 16 || x0 > c.cx * 16 + 15 || z1 < c.cz * 16 || z0 > c.cz * 16 + 15) continue;
    for (const [Y, d] of c.parts) for (let y = Math.max(y0, Y * 16); y <= Math.min(y1, Y * 16 + 15); y++)
      for (let b = Math.max(z0, c.cz * 16); b <= Math.min(z1, c.cz * 16 + 15); b++) for (let a = Math.max(x0, c.cx * 16); a <= Math.min(x1, c.cx * 16 + 15); a++) d[(y & 15) << 8 | (b & 15) << 4 | a & 15] = 0;
  }
  let low = 1e9, high = -1e9, here = false;
  for (const c of columns) for (let i = 0; i < 256; i++) {
    const a = c.cx * 16 + (i & 15), b = c.cz * 16 + (i >> 4);
    if (a < X || a >= X + W || b < Z || b >= Z + W) continue;
    const mine = a === x && b === z;
    let top = null;
    for (const [Y, d] of c.parts) {
      for (let y = 15; y >= 0 && top === null; y--) { const n = d[y << 8 | i]; if (n && !(mine && /leaves|_log|mushroom_block/.test(states[n]))) top = Y * 16 + y; }
      if (top !== null) break;
    }
    if (top === null) continue;
    if (mine) { here = true; ground ??= top + 1; }
    low = Math.min(low, top); high = Math.max(high, top);
  }
  if (!here) return postMessage({ empty: true });
  low -= 14; high += 2;
  // As low as before at least: else every chunk would change with each deeper valley.
  low = deepest = Math.min(deepest ?? low, low);
  const H = high - low + 1, L = W * W, cells = new Uint16Array(L * H), open = new Uint8Array(L * H), there = new Uint8Array(L);
  for (const c of columns) for (let i = 0; i < 256; i++) { const a = c.cx * 16 + (i & 15) - X, b = c.cz * 16 + (i >> 4) - Z; if (a >= 0 && a < W && b >= 0 && b < W) there[b * W + a] = 1; }
  for (const c of columns) for (const [Y, d] of c.parts) for (let y = 0; y < 16; y++) {
    const h = Y * 16 + y - low;
    if (h < 0 || h >= H) continue;
    for (let i = 0; i < 256; i++) { const a = c.cx * 16 + (i & 15) - X, b = c.cz * 16 + (i >> 4) - Z; if (a >= 0 && a < W && b >= 0 && b < W) cells[h * L + b * W + a] = d[y << 8 | i]; }
  }
  // The page knows which blocks hide what is behind them, and by which numbers it calls them.
  const { full, numbers } = await ask({ states });

  // From the sky, light goes down, and some way into every hollow.
  const queue = new Int32Array(L * H);
  let end = 0;
  // Where nothing is made yet there is no light either, or the edges would be drawn as cliffs.
  for (let i = 0; i < L; i++) if (there[i]) for (let k = (H - 1) * L + i; k >= 0 && !full[cells[k]]; k -= L) { open[k] = REACH; queue[end++] = k; }
  for (let from = 0; from < end; from++) {
    const k = queue[from], light = open[k] - 1, a = k % W, b = Math.floor(k % L / W);
    if (light <= 0) continue;
    for (const [inside, to] of [[a > 0, k - 1], [a < W - 1, k + 1], [b > 0, k - W], [b < W - 1, k + W], [k >= L, k - L], [k + L < L * H, k + L]])
      if (inside && there[to % L] && !open[to] && !full[cells[to]]) { open[to] = light; queue[end++] = to; }
  }
  const buried = new Uint16Array(4096).fill(BURIED), chunks = [];
  const fx = -radius, fy = low - ground, fz = -radius;          // the volume's corner, in the scene's blocks
  for (let cy = fy >> 4; cy <= (fy + H - 1) >> 4; cy++) for (let cz = fz >> 4; cz <= (fz + W - 1) >> 4; cz++) for (let cx = fx >> 4; cx <= (fx + W - 1) >> 4; cx++) {
    const out = new Uint16Array(4096);
    let hidden = false;
    let seen = 0, below = 0;
    for (let i = 0; i < 4096; i++) {
      const a = cx * 16 + (i & 15) - fx, h = cy * 16 + (i >> 8) - fy, b = cz * 16 + (i >> 4 & 15) - fz;
      if (h < 0) { out[i] = BURIED; below++; continue; }
      if (a < 0 || a >= W || b < 0 || b >= W || h >= H) continue;
      const k = h * L + b * W + a, n = cells[k];
      if (open[k]) { if (n) { out[i] = numbers[n]; seen++; } continue; }
      if ((a > 0 && open[k - 1]) || (a < W - 1 && open[k + 1]) || (b > 0 && open[k - W]) || (b < W - 1 && open[k + W]) || (h > 0 && open[k - L]) || (h < H - 1 && open[k + L])) { if (n) { out[i] = numbers[n]; seen++; } }
      else { out[i] = numbers[n] | HIDDEN; hidden = true; }
    }
    const name = `${cx},${cy},${cz}`, land = below === 4096 ? buried : out;
    if (!(seen || hidden || below)) { if (sent.delete(name)) chunks.push({ x: cx, y: cy, z: cz, seen: false, land: null }); continue; }
    if (same(sent.get(name), land)) continue;
    sent.set(name, land);
    chunks.push({ x: cx, y: cy, z: cz, seen: seen > 0, land });
  }
  postMessage({ chunks, bottom: fy, radius, columns: kept.size });
}
