// The mod's files: a pixel editor for textures, sounds, and a text editor for everything else.
import * as THREE from "three";
import { app, api, $, h, icon, on, emit, toast, ask, confirm, menu, debounce, animate, clamp, blip, tint, typing, projectUrl, pretty, calm } from "./util.js";
import * as mc from "./mc.js";
import * as E from "./editor.js";
import { choose, refreshLibrary } from "./panels.js";
import { codeEditor } from "./code.js";

const view = $("#view-resources");
let open = null, bench, closeOpen = () => {};
const PICTURE = /^(?:assets|resources\/assets\/minecraft)\/textures\/(.+)\.png$/, SOUND = /^assets\/sounds\/(.+)\.ogg$/, WORDS = /\.(fw|cw|json|toml|md|txt|mcmeta|lang|gitignore|cfg|css|js)$|^[^.]+$/;

export async function refresh() {
  Object.assign(app.project, await api("project/listing"));
  await mc.loadOwn();
  emit("listing"); refreshLibrary();
}
on("listing", () => app.tab === "resources" && $("#file-list") && drawList());

export function draw(path) {
  if (!$("#file-list")) {
    view.replaceChildren(h("div.split", h("div.list", { id: "file-list" }), bench = h("div", { id: "bench" })));
    view.addEventListener("dragover", (e) => e.preventDefault());
    view.addEventListener("drop", (e) => { e.preventDefault(); addFiles(e.dataTransfer.files); });
  }
  drawList();
  if (path) return openFile(path);
  if (!open || !app.project.files.includes(open)) {
    open = null; closeOpen(); closeOpen = () => {};
    const first = app.project.files.find((f) => PICTURE.test(f));
    if (first) openFile(first); else empty();
  }
}
function empty() {
  bench.replaceChildren(h("div.empty", { style: { position: "absolute", inset: 0, display: "grid", placeContent: "center", justifyItems: "center", gap: "12px" } }, h("h2", { style: { fontSize: "38px", color: "var(--ink)" } }, "Nothing painted yet"), h("p", "Make an item or a block, and paint it pixel by pixel. You can also drop pictures and sounds here."), h("button.solid", { onclick: newThing }, icon("plus"), "New item or block")));
}

function drawList() {
  const files = app.project.files, generated = (f) => f === "modmancer_scene.fw" || f.startsWith("modmancer/");
  const pictures = files.filter((f) => PICTURE.test(f)), sounds = files.filter((f) => SOUND.test(f)), code = files.filter((f) => f.endsWith(".fw") && !generated(f)), other = files.filter((f) => !pictures.includes(f) && !sounds.includes(f) && !f.endsWith(".fw") && !generated(f)), made = files.filter((f) => f.endsWith(".fw") && generated(f));
  const row = (f, look, name) => h("button.item", { "aria-current": f === open, title: f, onclick: () => openFile(f), oncontextmenu: (e) => { e.preventDefault(); menu(e.clientX, e.clientY, [["Rename", () => rename(f), "pencil"], ["Delete", () => remove(f), "trash"]], f.split("/").pop()); } }, look, h("span", name));
  const head = (title, label, action) => h("h3", title, action && h("button", { title: label, "aria-label": label, onclick: action }, icon("plus")));
  const thumb = (f) => { const i = h("img", { src: projectUrl(f) + "?" + (stamps[f] || 0), "data-file": f, alt: "", width: 22, height: 22 }); Object.assign(i.style, { imageRendering: "pixelated", objectFit: "cover", objectPosition: "top" }); return i; };
  $("#file-list").replaceChildren(...[
    head("Textures", "New texture, item, or block", (e) => { const r = e.currentTarget.getBoundingClientRect(); menu(r.x, r.bottom + 4, [["New item or block", newThing, "items"], ["Only a texture", newTexture, "resources"], ["From a file", () => pickFiles(".png"), "import"]]); }), ...pictures.map((f) => row(f, thumb(f), pretty(f.match(PICTURE)[1].split("/").slice(1).join("/") || f.match(PICTURE)[1]))),
    head("Sounds", "Add a sound", () => pickFiles("audio/*,.ogg")), ...sounds.map((f) => row(f, icon("sound"), pretty(f.match(SOUND)[1]))),
    head("Flywheel", "New file", newFile), ...code.map((f) => row(f, icon("code"), f)),
    other.length ? head("Other files") : null, ...other.map((f) => row(f, icon("file"), f)),
    made.length ? head("Made by Modmancer") : null, ...made.map((f) => row(f, icon("eye"), f)),
  ].filter(Boolean));
}
const stamps = {};

function openFile(path) {
  if (open === path && bench.children.length) return;
  closeOpen(); closeOpen = () => {};
  open = path;
  drawList();
  bench.replaceChildren();
  if (path.endsWith(".png")) openPicture(path);
  else if (SOUND.test(path)) openSound(path);
  else if (WORDS.test(path.split("/").pop())) openText(path);
  else bench.replaceChildren(h("div.empty", `${path} is not something Modmancer can edit`));
}
const base64 = async (blob) => { const url = await new Promise((done) => { const r = new FileReader(); r.onload = () => done(r.result); r.readAsDataURL(blob); }); return url.slice(url.indexOf(",") + 1); };

async function remove(path) {
  if (!await confirm("Delete this file?", `${path} is removed from the project for good.`, "Delete it")) return;
  if (open === path) { closeOpen(false); closeOpen = () => {}; open = null; }
  try { await api("file/delete", { path }); await refresh(); draw(); blip("remove"); } catch (e) { toast(e.message, "bad"); }
}
async function rename(path) {
  const v = await ask("Rename", [{ key: "to", label: "New name", value: path, check: (n) => n && n !== path ? "" : "Choose another name" }], "Rename");
  if (!v) return;
  if (open === path) { closeOpen(); closeOpen = () => {}; open = null; }
  try { await api("file/rename", { path, to: v.to }); await refresh(); draw(v.to); } catch (e) { toast(e.message, "bad"); }
}
async function newFile() {
  const v = await ask("New Flywheel file", [{ key: "name", label: "Name", value: "scripts/helpers.fw", check: (n) => !/^[a-z0-9_/]+\.fw$/.test(n) ? "Use a-z, 0-9, _, and / and end with .fw" : app.project.files.includes(n) ? "This file exists already" : "" }], "Make it");
  if (!v) return;
  await api("file/write", { path: v.name, text: "import flint\n\n# Public functions of files in scripts/ can be connected to components.\nfunction hello(flint.Player player) returns void\n    flint.tell(player, \"&aHello {flint.name(player)}\")\nend\n" });
  await refresh(); draw(v.name);
}
function pickFiles(accept) { const i = h("input", { type: "file", accept, multiple: true, onchange: () => addFiles(i.files) }); i.click(); }
async function addFiles(files) {
  let last;
  for (const f of files) {
    const name = f.name.replace(/\.\w+$/, "").toLowerCase().replace(/[^a-z0-9_]+/g, "_");
    try {
      if (/\.png$/i.test(f.name)) {
        const v = await ask(f.name, [{ key: "kind", label: "This is a texture for", options: [["block", "A block"], ["item", "An item"]] }], "Add it");
        if (!v) continue;
        last = `assets/textures/${v.kind}/${name}.png`;
        await api("file/upload", { path: last, data: await base64(f) });
      } else if (/^audio\//.test(f.type) || /\.(ogg|mp3|wav|flac|m4a)$/i.test(f.name)) {
        await api("sound/add", { name, data: await base64(f), kind: /\.ogg$/i.test(f.name) ? "ogg" : "other" });
        last = `assets/sounds/${name}.ogg`;
      } else toast(`${f.name} is neither a PNG nor a sound`, "bad");
    } catch (e) { toast(e.message, "bad"); }
  }
  if (last) { if (open === last) { closeOpen(false); closeOpen = () => {}; open = null; } await refresh(); draw(last); blip("good"); }
}

// New items and blocks ---------------------------------------------------------------------

const DRAWINGS = {                         // starting points to paint over; letters are shades
  item: ["................", "................", "................", ".....abbc.......", "....abbbbc......", "...abaabbbd.....", "..abaabbbbcd....", "..bbabbbbbcd....", "..cbbbbbbccd....", "...cbbbbccd.....", "....cbbccd......", ".....ccdd.......", "......dd........", "................", "................", "................"],
  tool: ["................", "............bba.", "...........bbab.", "..........bbab..", ".........bbab...", "........bbab....", ".......bbab.....", "..d...bbab......", "..dd.bbab.......", "...ddbab........", "...eddb.........", "..eee.dd........", ".eee...dd.......", "eee.............", "ee..............", "................"],
  food: ["................", ".........ee.....", "........ee......", ".......e........", "....bbbebbb.....", "...babbbbbbc....", "..baabbbbbbbc...", "..babbbbbbbbd...", "..bbbbbbbbbcd...", "..bbbbbbbbbcd...", "..cbbbbbbbccd...", "...cbbbbbccd....", "....ccccddd.....", ".....dd.dd......", "................", "................"],
};
function drawing(kind) {
  const hue = Math.floor(Math.random() * 360), c = h("canvas", { width: 16, height: 16 }), g = c.getContext("2d");
  const shades = { a: `hsl(${hue} 85% 82%)`, b: `hsl(${hue} 65% 58%)`, c: `hsl(${hue + 12} 60% 44%)`, d: `hsl(${hue + 25} 55% 30%)`, e: "#7a5431" };
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    if (kind === "block") g.fillStyle = `hsl(${hue} 35% ${(x === 0 || y === 0 ? 62 : x === 15 || y === 15 ? 34 : 48) + Math.random() * 9 - 4}%)`;
    else { const s = shades[DRAWINGS[kind][y][x]]; if (!s) continue; g.fillStyle = s; }
    g.fillRect(x, y, 1, 1);
  }
  return c;
}
const upload = async (path, canvas) => api("file/upload", { path, data: canvas.toDataURL("image/png").split(",")[1] });

export async function newThing() {
  const id = app.project.id, taken = new Set([...app.project.ownItems, ...app.project.ownBlocks, ...app.scene.content.map((c) => c.name)]);
  const v = await ask("New item or block", [{ key: "kind", label: "What is it?", options: [["item", "An item"], ["tool", "A tool or weapon"], ["food", "Food"], ["block", "A block"]] }, { key: "name", label: "Name", placeholder: "ruby", check: (n) => !/^[a-z][a-z0-9_]*$/.test(n.trim().toLowerCase().replace(/ /g, "_")) ? "Use letters, digits, and spaces, and start with a letter" : taken.has(n.trim().toLowerCase().replace(/ /g, "_")) ? "There is something with this name" : "" }], "Make it");
  if (!v) return;
  const name = v.name.trim().toLowerCase().replace(/ /g, "_"), path = `assets/textures/${v.kind === "block" ? "block" : "item"}/${name}.png`;
  const thing = { kind: v.kind, name, ...{ block: { hardness: 1.5, resistance: 6, light: 0 }, food: { food: 4, saturation: 0.6 }, tool: { tool: "sword", strength: "iron" }, item: { stack: 64 } }[v.kind] };
  try {
    if (!app.project.files.includes(path)) await upload(path, drawing(v.kind));
    E.change(() => app.scene.content.push(thing));
    await refresh();
    E.hold(`${v.kind === "block" ? "block" : "item"}:${id}:${name}`);
    emit("go", "resources", path); emit("thing-made", thing);
  } catch (e) { toast(e.message, "bad"); }
}
on("new-thing", newThing);
// A picture of a block, to draw on. One of the game's is copied into the mod first, where it takes
// the place of the original.
on("edit-texture", async (texture) => {
  const path = texture.includes(":") ? `assets/textures/${texture.split(":")[1]}.png` : mc.gamePath(texture);
  try {
    if (!app.project.files.includes(path)) {
      const image = await mc.textureImage(texture);
      if (!image) return toast("The game's pictures are not here yet: they come with the first Play", "bad");
      const n = image.width, c = h("canvas", { width: n, height: n });      // of a moving picture, the first
      c.getContext("2d").drawImage(image, 0, 0, n, n, 0, 0, n, n);
      await upload(path, c); await refresh();
    }
    emit("go", "resources", path);
  } catch (e) { toast(e.message, "bad"); }
});
on("usual-texture", async (texture) => {
  if (!await confirm("Use the game's picture again?", `What you drew over ${pretty(texture.split("/").pop())} is deleted.`, "Use the game's")) return;
  const path = mc.gamePath(texture);
  if (open === path) { closeOpen(false); closeOpen = () => {}; open = null; bench.replaceChildren(); }
  try { await api("file/delete", { path }); await refresh(); emit("selection"); blip("remove"); } catch (e) { toast(e.message, "bad"); }
});
async function newTexture() {
  const v = await ask("New texture", [{ key: "name", label: "Name", value: "block/pattern", hint: "block/… or item/…", check: (n) => !/^[a-z0-9_]+(\/[a-z0-9_]+)+$/.test(n) ? "Such as block/pattern" : app.project.files.includes(`assets/textures/${n}.png`) ? "This texture exists already" : "" }, { key: "size", label: "Size", value: "16", options: ["16", "32", "64"] }], "Make it");
  if (!v) return;
  await upload(`assets/textures/${v.name}.png`, h("canvas", { width: +v.size, height: +v.size }));
  await refresh(); draw(`assets/textures/${v.name}.png`);
}

// Text and sounds --------------------------------------------------------------------------

async function openText(path) {
  const script = path.match(/^scripts\/(\w+)\.fw$/)?.[1], blocks = script && app.project.scripts[script], locked = blocks || path === "modmancer_scene.fw" || path.startsWith("modmancer/");
  let text;
  try { ({ text } = await api("file/read", { path })); } catch (e) { return toast(e.message, "bad"); }
  if (open !== path) return;
  let latest = text;
  const store = debounce(async () => { try { await api("file/write", { path, text: latest }); if (path.endsWith(".fw")) { await refresh(); E.save(); } state.textContent = "Saved"; } catch (e) { toast(e.message, "bad"); } }, 800), state = h("small", locked ? "Modmancer writes this file" : "");
  const editor = codeEditor(text, { language: path.endsWith(".fw") ? "fw" : path.endsWith(".json") ? "json" : "", readOnly: !!locked, changed: (t) => { latest = t; state.textContent = "…"; store(); }, save: () => store.now() });
  bench.replaceChildren(h("div", { id: "code", style: { position: "absolute", inset: 0, border: 0 } }, h("header", path.split("/").pop(), blocks && h("button.ghost", { onclick: () => emit("go", "scripts", script) }, icon("scripts"), "Open its blocks"), state), editor.host));
  closeOpen = (keep = true) => { if (keep && store.waiting()) store.now(); editor.view.destroy(); };
}

async function openSound(path) {
  const name = path.match(SOUND)[1].replace(/\//g, "."), full = `${app.project.id}:${name}`, c = h("canvas", { width: 1280, height: 340 }), sound = new Audio(projectUrl(path));
  const play = h("button.solid", { onclick: () => { sound.paused ? sound.play() : sound.pause(); } }, icon("play"), "Listen");
  bench.replaceChildren(h("div.sound", h("h2", pretty(name)), c, h("code", full), h("div", { style: { display: "flex", gap: "8px" } }, play, h("button.ghost", { onclick: () => { emit("go", "editor"); E.place("sound", [0.5, 0, 0.5], { name: pretty(name), props: { sound: full } }); E.focusSelection(); } }, icon("plus"), "Place it in the scene"), h("button.ghost.danger", { onclick: () => remove(path) }, icon("trash"), "Delete"))));
  let bars = [], live = true;
  closeOpen = () => { live = false; sound.pause(); };
  try {
    const audio = new OfflineAudioContext(1, 1, 44100), data = (await audio.decodeAudioData(await (await fetch(projectUrl(path))).arrayBuffer())).getChannelData(0), n = 80;
    bars = Array.from({ length: n }, (_, i) => { let m = 0; for (let k = Math.floor(i * data.length / n); k < Math.floor((i + 1) * data.length / n); k += 8) m = Math.max(m, Math.abs(data[k])); return m; });
    const loudest = Math.max(...bars, 0.001); bars = bars.map((b) => b / loudest);
  } catch { bars = Array(80).fill(0.05); }
  const g = c.getContext("2d"), begin = performance.now();
  (function tick(now) {
    if (!live || !c.isConnected) return;
    const style = getComputedStyle(document.documentElement), at = sound.duration ? sound.currentTime / sound.duration : 0;
    g.clearRect(0, 0, 1280, 340);
    bars.forEach((b, i) => {
      const grow = calm() ? 1 : clamp((now - begin) / 500 - i * 0.012, 0, 1), near = sound.paused ? 0 : Math.max(0, 1 - Math.abs(i / 80 - at) * 22), size = Math.max(8, Math.round(b * grow * 300 * (1 + near * 0.15) / 16) * 16);
      g.fillStyle = style.getPropertyValue(i / 80 < at ? "--accent" : "--line"); g.fillRect(i * 16, 170 - size / 2, 12, size);
    });
    requestAnimationFrame(tick);
  })(begin);
  sound.onplay = sound.onpause = () => play.replaceChildren(icon(sound.paused ? "play" : "stop"), sound.paused ? "Listen" : "Stop");
}

// The pixel editor -------------------------------------------------------------------------

const RAIL = [["pencil", "Pencil", "B"], ["eraser", "Eraser", "E"], ["fill", "Fill", "G"], ["pick", "Pick a color", "I"], ["line", "Line", "L"], ["rect", "Rectangle", "R"], ["circle", "Circle", "C"], ["shade", "Lighten; Shift darkens", "S"], ["move", "Move", "V"]];
const RAMPS = ["#1b1d23", "#3c434c", "#6b7680", "#a7b2b5", "#f0f4ec", "#4a1c1c", "#92302b", "#d6503a", "#f08a4b", "#f9c784", "#4b2e1e", "#7a4a2a", "#a87243", "#d2a56c", "#efd9a7", "#5c4310", "#a87d14", "#e3b71e", "#f7e04b", "#fff7ae", "#17361f", "#2b6433", "#55a03c", "#9bd14f", "#d9f29b", "#0f3a3f", "#1a6f6b", "#35ad92", "#7be0b8", "#cbfbe0", "#16264f", "#28509a", "#3f8bd8", "#7fc6f2", "#d4f1ff", "#331a4d", "#643394", "#a25bd1", "#db92e8", "#fbd3f3"];
const brush = { tool: "pencil", color: [214, 80, 58, 255], mirror: false, hsv: null };
const hex = ([r, g, b]) => "#" + [r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("");
const fromHex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)).concat(255);
function toHsv([r, g, b]) { const m = Math.max(r, g, b), d = m - Math.min(r, g, b); const hue = !d ? 0 : m === r ? ((g - b) / d + 6) % 6 : m === g ? (b - r) / d + 2 : (r - g) / d + 4; return [hue * 60, m ? d / m : 0, m / 255]; }
function fromHsv([hh, s, v]) { const f = (n) => { const k = (n + hh / 60) % 6; return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255); }; return [f(5), f(3), f(1), 255]; }

// One picture of the thing in space for all of them: starting WebGL anew for each takes long.
let shown = null;
const preview = () => shown ||= new THREE.WebGLRenderer({ canvas: h("canvas", { id: "preview3d", title: "Drag to turn" }), alpha: true, antialias: true });

async function openPicture(path) {
  const image = await new Promise((done) => { const i = new Image(); i.onload = () => done(i); i.onerror = () => done(null); i.src = projectUrl(path) + "?" + Date.now(); });
  if (open !== path) return;
  if (!image) return bench.replaceChildren(h("div.empty", "This picture cannot be read"));
  let w = image.width, hh = image.height;
  const canvas = h("canvas", { width: w, height: hh }), g = canvas.getContext("2d", { willReadFrequently: true }), over = h("canvas"), o = over.getContext("2d");
  g.drawImage(image, 0, 0);
  const id = path.match(PICTURE)?.[1], games = path.startsWith("resources/"), texture = id && (games ? id : `${app.project.id}:${id}`), block = id?.startsWith("block/"), name = id?.split("/").slice(1).join("/");
  const easel = h("div.easel", { style: { cursor: "crosshair" } }, canvas, over);
  let zoom = 20, panX = 0, panY = 0, live = true, dirty = true, past = [], future = [], act = null, hoverAt = null;
  const at = (x, y) => { const d = g.getImageData(x, y, 1, 1).data; return [...d]; };
  const dot = (x, y, c) => {
    const one = (px) => { if (px < 0 || y < 0 || px >= w || y >= hh) return; g.clearRect(px, y, 1, 1); if (c[3]) { g.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${c[3] / 255})`; g.fillRect(px, y, 1, 1); } };
    one(x); if (brush.mirror) one(w - 1 - x);
    dirty = true;
  };
  const snapshot = () => g.getImageData(0, 0, w, hh);
  const keep = () => { past.push(snapshot()); if (past.length > 100) past.shift(); future = []; };
  const put = (d) => { if (d.width !== w || d.height !== hh) { canvas.width = w = d.width; canvas.height = hh = d.height; fit(); } g.putImageData(d, 0, 0); changed(); };
  const undo = () => { if (past.length) { future.push(snapshot()); put(past.pop()); blip("undo"); } }, redo = () => { if (future.length) { past.push(snapshot()); put(future.pop()); blip("redo"); } };
  const store = debounce(async () => { try { await upload(path, canvas); stamps[path] = Date.now(); const small = $(`#file-list img[data-file="${CSS.escape(path)}"]`); if (small) small.src = projectUrl(path) + "?" + stamps[path]; } catch (e) { toast(e.message, "bad"); } }, 500);
  const changed = () => { dirty = true; if (texture) { const copy = h("canvas", { width: w, height: hh }); copy.getContext("2d").drawImage(canvas, 0, 0); mc.setOwn(texture, copy); } store(); drawUsed(); };

  // View
  const place = () => {
    for (const c of [canvas, over]) Object.assign(c.style, { width: w * zoom + "px", height: hh * zoom + "px", transform: `translate(${panX}px, ${panY}px)` });
    canvas.style.background = `repeating-conic-gradient(color-mix(in srgb, var(--panel) 80%, #888) 0 25%, var(--panel) 0 50%) 0 0 / ${zoom}px ${zoom}px`;
    const s = devicePixelRatio || 1;
    over.width = w * zoom * s; over.height = hh * zoom * s; o.scale(s, s);
    drawOver();
  };
  const fit = () => { zoom = Math.max(1, Math.floor(Math.min((easel.clientWidth - 60) / w, (easel.clientHeight - 60) / hh))); panX = panY = 0; place(); };
  function drawOver(cells = []) {
    o.clearRect(0, 0, w * zoom, hh * zoom);
    if (zoom >= 8) { o.fillStyle = "rgba(128,128,128,.28)"; for (let x = 1; x < w; x++) o.fillRect(x * zoom, 0, x % 8 ? 0.5 : 1.5, hh * zoom); for (let y = 1; y < hh; y++) o.fillRect(0, y * zoom, w * zoom, y % 8 ? 0.5 : 1.5); }
    if (brush.mirror) { o.fillStyle = tint("--accent"); o.fillRect(w * zoom / 2 - 1, 0, 2, hh * zoom); }
    o.fillStyle = hex(brush.color); for (const [x, y] of cells) for (const px of brush.mirror ? [x, w - 1 - x] : [x]) o.fillRect(px * zoom, y * zoom, zoom, zoom);
    if (hoverAt && !act) for (const px of brush.mirror ? [hoverAt[0], w - 1 - hoverAt[0]] : [hoverAt[0]]) { o.lineWidth = 2; o.strokeStyle = "#000"; o.strokeRect(px * zoom - 1, hoverAt[1] * zoom - 1, zoom + 2, zoom + 2); o.strokeStyle = "#fff"; o.strokeRect(px * zoom + 1, hoverAt[1] * zoom + 1, zoom - 2, zoom - 2); }
  }
  const pixel = (e) => { const r = canvas.getBoundingClientRect(); return [Math.floor((e.clientX - r.x) / zoom), Math.floor((e.clientY - r.y) / zoom)]; };
  const lineOf = (a, b) => { const n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), 1); return Array.from({ length: n + 1 }, (_, i) => [Math.round(a[0] + (b[0] - a[0]) * i / n), Math.round(a[1] + (b[1] - a[1]) * i / n)]); };
  const shapeOf = (kind, a, b, full) => {
    if (kind === "line") return lineOf(a, b);
    const [x0, x1] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])], [y0, y1] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])], out = [];
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = (x1 - x0 + 1) / 2, ry = (y1 - y0 + 1) / 2, inside = (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (kind === "rect" ? full || x === x0 || x === x1 || y === y0 || y === y1 : inside(x, y) && (full || !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1))) out.push([x, y]);
    return out;
  };
  function shade(x, y, dark) { if (x < 0 || y < 0 || x >= w || y >= hh) return; const c = at(x, y); if (!c[3]) return; const [a, s, v] = toHsv(c); dot(x, y, fromHsv([(a + (dark ? 6 : -4) + 360) % 360, clamp(s + (dark ? 0.06 : -0.06), 0, 1), clamp(v + (dark ? -0.09 : 0.09), 0, 1)]).slice(0, 3).concat(c[3])); }
  // Paint spreads outward from where it was poured.
  function pour(x, y) {
    const d = g.getImageData(0, 0, w, hh).data, key = (px, py) => { const i = (py * w + px) * 4; return d[i + 3] ? d[i] << 16 | d[i + 1] << 8 | d[i + 2] : -1; }, want = key(x, y), seen = new Set([y * w + x]), rings = [[[x, y]]];
    while (rings.at(-1).length) { const next = []; for (const [cx, cy] of rings.at(-1)) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = cx + dx, ny = cy + dy, k = ny * w + nx; if (nx >= 0 && ny >= 0 && nx < w && ny < hh && !seen.has(k) && key(nx, ny) === want) { seen.add(k); next.push([nx, ny]); } } rings.push(next); }
    const color = [...brush.color], mine = act = { kind: "pour" };
    let i = 0;
    const step = () => { const n = calm() ? rings.length : Math.max(1, Math.ceil(rings.length / 18)); for (let k = 0; k < n && i < rings.length; k++) for (const p of rings[i++]) dot(...p, color); if (i < rings.length && live) requestAnimationFrame(step); else { if (act === mine) act = null; changed(); } };
    step(); blip("pour");
  }
  easel.addEventListener("pointerdown", (e) => {
    if (act) return;
    easel.setPointerCapture(e.pointerId);
    if (e.button) { act = { kind: "pan", x: e.clientX - panX, y: e.clientY - panY }; return; }
    const p = pixel(e), inside = p[0] >= 0 && p[1] >= 0 && p[0] < w && p[1] < hh, tool = e.altKey ? "pick" : brush.tool;
    if (tool === "pick") { if (inside) { const c = at(...p); if (c[3]) { setColor(c); blip("pick"); } act = { kind: "pick" }; } return; }
    if (tool === "fill") { if (inside) { keep(); pour(...p); } return; }
    keep();
    act = { kind: tool, from: p, last: p, old: snapshot(), done: new Set() };
    stroke(e, p);
  });
  function stroke(e, p) {
    blip({ pencil: "dot", eraser: "erase", shade: "shade", move: "notch" }[act.kind] || "stretch", 0.85 + (1 - clamp(p[1] / hh, 0, 1)) * 0.5);
    if (act.kind === "pencil" || act.kind === "eraser") { for (const c of lineOf(act.last, p)) dot(...c, act.kind === "eraser" ? [0, 0, 0, 0] : brush.color); act.last = p; }
    else if (act.kind === "shade") { for (const c of lineOf(act.last, p)) if (!act.done.has(c.join())) { act.done.add(c.join()); shade(...c, e.shiftKey); } act.last = p; }
    else if (act.kind === "move") { const dx = ((p[0] - act.from[0]) % w + w) % w, dy = ((p[1] - act.from[1]) % hh + hh) % hh, t = h("canvas", { width: w, height: hh }); t.getContext("2d").putImageData(act.old, 0, 0); g.clearRect(0, 0, w, hh); for (const x of [dx, dx - w]) for (const y of [dy, dy - hh]) g.drawImage(t, x, y); dirty = true; }
    else { act.cells = shapeOf(act.kind, act.from, p, e.shiftKey); drawOver(act.cells); }
  }
  easel.addEventListener("pointermove", (e) => {
    const p = pixel(e);
    if (act?.kind === "pan") { panX = e.clientX - act.x; panY = e.clientY - act.y; return place(); }
    if (act?.from) { if (p.join() === act.last_) return; act.last_ = p.join(); return stroke(e, p); }
    if (p.join() === hoverAt?.join()) return;
    hoverAt = p[0] >= 0 && p[1] >= 0 && p[0] < w && p[1] < hh ? p : null;
    drawOver();
  });
  easel.addEventListener("pointerup", () => { if (!act || act.kind === "pour") return; if (act.cells) for (const c of act.cells) dot(...c, brush.color); const painted = !!act.from; act = null; drawOver(); if (painted) changed(); });
  easel.addEventListener("pointerleave", () => { hoverAt = null; drawOver(); });
  easel.addEventListener("contextmenu", (e) => e.preventDefault());
  easel.addEventListener("wheel", (e) => { e.preventDefault(); const r = easel.getBoundingClientRect(), old = zoom; zoom = clamp(Math.round(zoom * (e.deltaY < 0 ? 1.2 : 0.83)) + (e.deltaY < 0 ? 1 : 0), 2, 90); const x = e.clientX - r.x - r.width / 2, y = e.clientY - r.y - r.height / 2; panX = x - (x - panX) * zoom / old; panY = y - (y - panY) * zoom / old; place(); }, { passive: false });

  // Sides
  const rail = h("div.rail"), side = h("div.side"), used = h("div.swatches"), now = h("i.now"), code = h("input", { "aria-label": "Color code", spellcheck: false, onchange: () => /^#[0-9a-f]{6}$/i.test(code.value) ? setColor(fromHex(code.value)) : (code.value = hex(brush.color)) });
  const knob = h("i"), sv = h("div.sv", knob), hue = h("input.hue", { type: "range", min: 0, max: 359, "aria-label": "Hue", oninput: () => { const s = brush.hsv; brush.hsv = [+hue.value, s[1], s[2]]; brush.color = fromHsv(brush.hsv); paintColor(); } });
  function setColor(c) { brush.color = [...c.slice(0, 3), 255]; const n = toHsv(c); if (!n[1] && brush.hsv) n[0] = brush.hsv[0]; brush.hsv = n; paintColor(); if (brush.tool === "eraser" || brush.tool === "pick") setTool("pencil"); }
  function paintColor() { const [a, s, v] = brush.hsv; now.style.background = hex(brush.color); if (document.activeElement !== code) code.value = hex(brush.color); hue.value = a; sv.style.background = `linear-gradient(#0000, #000), linear-gradient(90deg, #fff, hsl(${a} 100% 50%))`; Object.assign(knob.style, { left: s * 100 + "%", top: (1 - v) * 100 + "%" }); }
  const slide = (e) => { const r = sv.getBoundingClientRect(); brush.hsv = [brush.hsv[0], clamp((e.clientX - r.x) / r.width, 0, 1), 1 - clamp((e.clientY - r.y) / r.height, 0, 1)]; brush.color = fromHsv(brush.hsv); paintColor(); };
  sv.addEventListener("pointerdown", (e) => { sv.setPointerCapture(e.pointerId); slide(e); });
  sv.addEventListener("pointermove", (e) => sv.hasPointerCapture(e.pointerId) && slide(e));
  const swatch = (c) => h("button", { title: c, "aria-label": c, style: { background: c }, onclick: () => { setColor(fromHex(c)); blip("color", 0.8 + (c.charCodeAt(1) + c.charCodeAt(3)) % 20 / 40); } });
  function drawUsed() { const d = snapshot().data, n = new Map(); for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { const k = hex([d[i], d[i + 1], d[i + 2]]); n.set(k, (n.get(k) || 0) + 1); } used.replaceChildren(...[...n].sort((a, b) => b[1] - a[1]).slice(0, 20).map(([c]) => swatch(c))); }
  function setTool(t) { brush.tool = t; drawRail(); }
  function drawRail() {
    rail.replaceChildren(...RAIL.map(([t, label, k]) => h("button", { title: `${label} (${k})`, "aria-label": label, "aria-pressed": brush.tool === t, onclick: () => { setTool(t); blip("tool", 1.1); } }, icon(t))), h("hr"),
      h("button", { title: "Mirror (M)", "aria-label": "Mirror", "aria-pressed": brush.mirror, onclick: mirror }, icon("mirror")), h("button", { title: "Undo (Ctrl+Z)", "aria-label": "Undo", onclick: undo }, icon("undo")), h("button", { title: "Redo (Ctrl+Y)", "aria-label": "Redo", onclick: redo }, icon("redo")));
  }
  const mirror = () => { brush.mirror = !brush.mirror; blip(brush.mirror ? "on" : "off"); drawRail(); drawOver(); };
  const thing = !games && app.scene.content.find((c) => c.name === name && (c.kind === "block") === !!block);
  const number = (key, label, more) => h("label.row", h("span", label), h("input", { type: "number", value: thing[key], step: "any", min: 0, ...more, onchange: (e) => E.change(() => { thingNow()[key] = clamp(+e.target.value || 0, 0, more?.max ?? 1e6); }) }));
  const select = (key, label, list) => h("label.row", h("span", label), h("select", { onchange: (e) => E.change(() => { thingNow()[key] = e.target.value; }) }, list.map((v) => h("option", { value: v, selected: thing[key] === v }, pretty(v)))));
  const thingNow = () => app.scene.content.find((c) => c.name === name && c.kind === thing.kind);
  side.append(...[preview().domElement, h("div.pair", now, code), sv, hue, h("h3", "In this picture"), used, h("h3", "Palette"), h("div.swatches", RAMPS.map(swatch)),
    thing && h("div", h("h3", pretty(name)), ...{ block: () => [number("hardness", "Hardness"), number("resistance", "Withstands"), number("light", "Light", { max: 15, step: 1 })], food: () => [number("food", "Fills", { max: 20, step: 1 }), number("saturation", "Lasts", { step: 0.1 })], tool: () => [select("tool", "Kind", ["sword", "pickaxe", "axe", "shovel", "hoe"]), select("strength", "Strength", ["wood", "stone", "iron", "gold", "diamond", "netherite"])], item: () => [number("stack", "Stacks to", { max: 64, min: 1, step: 1 })] }[thing.kind]()),
    h("div.pair", h("button.ghost", { title: "Replace the picture with one of the game's", onclick: (e) => { const r = e.currentTarget.getBoundingClientRect(); choose(block ? "block" : "item", r.x - 320, r.y, copyFrom); } }, icon("import"), "From the game"), h("select", { title: "Size", "aria-label": "Size", onchange: (e) => resize(+e.target.value) }, [...new Set([16, 32, 64, w])].sort((a, b) => a - b).map((n) => h("option", { value: n, selected: n === w }, `${n} px`)))),
    h("button.ghost.danger", { onclick: async () => { if (!thing) return remove(path); if (!await confirm(`Delete ${pretty(name)}?`, "The texture goes with it. Places in the scene that use it stay empty in the game.", "Delete it")) return; closeOpen(false); closeOpen = () => {}; open = null; E.change(() => { app.scene.content = app.scene.content.filter((c) => c !== thingNow()); }); await api("file/delete", { path }); await refresh(); draw(); } }, icon("trash"), "Delete")].filter(Boolean));
  async function copyFrom(id) { const look = mc.itemLook(id); let from = look.texture; if (!from) { const s = mc.pack.textures["block/" + id] ? "block/" + id : Object.keys(mc.pack.textures).find((t) => t.startsWith("block/" + id)); from = s; } const i = from && await mc.textureImage(from); if (!i) return toast("This one has no picture of its own", "bad"); keep(); const n = Math.min(i.width, i.height); canvas.width = w = n; canvas.height = hh = n; g.drawImage(i, 0, 0, n, n, 0, 0, n, n); fit(); changed(); }
  function resize(n) { keep(); const t = h("canvas", { width: w, height: hh }); t.getContext("2d").drawImage(canvas, 0, 0); const tall = Math.round(n * hh / w); canvas.width = n; canvas.height = tall; g.imageSmoothingEnabled = false; g.drawImage(t, 0, 0, n, tall); w = n; hh = tall; fit(); changed(); }

  bench.replaceChildren(h("div.studio", rail, easel, side));
  brush.hsv ||= toHsv(brush.color);
  drawRail(); paintColor(); drawUsed(); fit();
  animate(easel, [{ transform: "scale(.94)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 520 });
  const watch = new ResizeObserver(() => fit()); watch.observe(easel);

  // The picture on the thing it is for
  const renderer = preview(), stage = renderer.domElement, scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1.25, 0.1, 20), map = new THREE.CanvasTexture(canvas);
  Object.assign(map, { magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter, colorSpace: THREE.SRGBColorSpace, generateMipmaps: false });
  camera.position.set(0, 1.1, 3.1); camera.lookAt(0, 0, 0);
  const light = new THREE.DirectionalLight(0xffffff, 2.4); light.position.set(2, 3, 2.5); scene.add(light, new THREE.AmbientLight(0xffffff, 1.4));
  const holder = new THREE.Group(); scene.add(holder);
  let turn = 0.6, tilt = 0, spin = 0.5, held = null;
  if (block) holder.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ map, alphaTest: 0.3 })));
  stage.onpointerdown = (e) => { held = [e.clientX, e.clientY]; stage.setPointerCapture(e.pointerId); };
  stage.onpointermove = (e) => { if (!held) return; spin = (e.clientX - held[0]) * 0.8; turn += (e.clientX - held[0]) * 0.012; tilt = clamp(tilt + (e.clientY - held[1]) * 0.01, -1.2, 1.2); held = [e.clientX, e.clientY]; };
  stage.onpointerup = () => { held = null; };
  let before = performance.now();
  (function tick(t) {
    if (!live) return;
    requestAnimationFrame(tick);
    if (app.tab !== "resources") { before = t; return; }
    const dt = Math.min(0.05, (t - before) / 1000); before = t;
    if (dirty && w && hh) {
      dirty = false; map.dispose(); map.needsUpdate = true;
      if (!block) { for (const m of [...holder.children]) { m.geometry.dispose(); holder.remove(m); } const m = mc.slab(canvas); m.scale.setScalar(1.35); holder.add(m); }
    }
    if (!held) { spin += ((calm() ? 0 : 0.5) - spin) * dt * 2; turn += spin * dt; }
    holder.rotation.set(tilt, turn, 0);
    const s = stage.clientWidth, t2 = stage.clientHeight, size = renderer.getSize(new THREE.Vector2());
    if (s && (size.x !== s || size.y !== t2)) { renderer.setPixelRatio(devicePixelRatio || 1); renderer.setSize(s, t2, false); camera.aspect = s / t2; camera.updateProjectionMatrix(); }
    renderer.render(scene, camera);
  })(before);

  const key = (e) => {
    if (app.tab !== "resources" || typing() || $("#layer").children.length) return;
    const mod = e.ctrlKey || e.metaKey, tool = RAIL.find(([, , k]) => "Key" + k === e.code);
    if (mod && e.code === "KeyZ") e.shiftKey ? redo() : undo(); else if (mod && e.code === "KeyY") redo(); else if (mod) return; else if (tool) setTool(tool[0]); else if (e.code === "KeyM") mirror(); else if (e.code === "Digit0") fit(); else return;
    e.preventDefault();
  };
  addEventListener("keydown", key);
  closeOpen = (save = true) => { live = false; removeEventListener("keydown", key); watch.disconnect(); map.dispose(); if (save && store.waiting()) store.now(); };
}
