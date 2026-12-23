// The land of the world the mod is tried in, around the scene. A world that does not exist yet is
// made by the game itself, once, without a window. While a game makes land, it appears here piece by piece.
import { app, api, projectUrl, $, h, on, toast } from "./util.js";
import * as mc from "./mc.js";
import * as W from "./world.js";
import { save } from "./editor.js";
import { makeWorld, gameState } from "./run.js";

const RADIUS = 112, wait = (ms) => new Promise((done) => setTimeout(done, ms));
// turn: a newer reading replaces an older one. shown: the place whose land is drawn. world: which world it is of.
let turn = 0, tried = "", shown = "", world = "", other = false, following = 0, again = false, worker, heads = new Map();
const type = () => app.project?.about["World.type"] || "flat";
const place = () => { const o = app.scene.origin; return JSON.stringify([app.project.root, o.mode, o.x, o.z, o.mode === "fixed" && o.y]); };
const tell = (words) => { const e = $("#landing"), text = words || ""; if (e.dataset.words === text) return; e.dataset.words = text; e.hidden = !words; e.replaceChildren(words ? h("i.cube", { "aria-hidden": "true" }) : "", text); };

function forget() { worker?.terminate(); worker = null; heads = new Map(); world = shown = ""; again = false; }
function clear() { forget(); W.setLand(null); }
// Sends files to the worker, which keeps what it has read, and answers with what is new.
const read = (work) => new Promise((done, fail) => {
  const own = worker ||= new Worker(new URL("./landwork.js", import.meta.url), { type: "module" });
  own.onerror = (e) => fail(new Error(e.message || "the land cannot be read"));
  own.onmessage = ({ data }) => {
    if (own !== worker) return done({ empty: true });
    if (data.failed) return fail(new Error(data.failed));
    if (!data.states) return done(data);
    own.postMessage({ full: Uint8Array.from(data.states, (n) => n && mc.bake(n).full ? 1 : 0), numbers: Uint16Array.from(data.states, (n) => n ? W.numberOf(n) : 0) });
  };
  own.postMessage(work, work.files.map((f) => f.data));
});

// Returns how many chunks of land are known and whether any is new, or null while there is nothing to show.
let reading = Promise.resolve();
const draw = (mine) => { const next = reading.catch(() => {}).then(() => drawNow(mine)); reading = next; return next; };
async function drawNow(mine) {
  if (mine !== turn) return null;
  const w = await api("land", {}, 20);
  if (mine !== turn || !w.regions.length) return null;
  const o = app.scene.origin, fixed = o.mode === "fixed", s = w.saved;
  if (!fixed && s.mm_start_x === undefined) return null;          // the game has yet to choose where the scene stands
  const x = o.x + (fixed ? 0 : s.mm_start_x), z = o.z + (fixed ? 0 : s.mm_start_z), ground = fixed ? o.y : s[`mm_ground_${x}_${z}`];
  if (ground === undefined && gameState()) return null;
  const boxes = [s.mm_placed, ...Object.keys(s).filter((k) => k.startsWith("mm_boxes_") && +k.slice(9) < (s.mm_box_parts || 0)).map((k) => s[k])]
    .flatMap((t) => (t || "").split(";").filter(Boolean).map((b) => b.split(" ").map(Number)));
  const files = [], found = new Map();
  for (const name of w.regions) {
    const [, rx, rz] = name.match(/r\.(-?\d+)\.(-?\d+)\.mca$/).map(Number);
    if ((rx + 1) * 512 <= x - RADIUS || rx * 512 >= x + RADIUS || (rz + 1) * 512 <= z - RADIUS || rz * 512 >= z + RADIUS) continue;
    const r = await fetch(projectUrl(name) + "?" + Date.now());
    if (r.ok) files.push({ name, rx, rz, data: await r.arrayBuffer() });
  }
  if (mine !== turn) return null;
  // Another world, such as one from another seed: what is drawn is not of it. The same one again,
  // after a reset, has the same land.
  const now = JSON.stringify([x, z, ground, s.mm_seed]);
  if (worker && (now !== world || shown !== place())) forget();
  world = now;
  // A file begins with when each of its chunks was written.
  const fresh = files.filter((f) => {
    if (f.data.byteLength < 8192) return false;
    const head = new Uint32Array(f.data.slice(0, 8192)), view = new DataView(f.data), old = heads.get(f.name);
    let last = 0; for (let i = 4096; i < 8192; i += 4) last = Math.max(last, view.getUint32(i));
    found.set(f.name, { head, sure: Date.now() / 1000 - last > 3 });
    return !old?.sure || head.some((n, i) => n !== old.head[i]);
  });
  if (!fresh.length && shown) return { chunks: 0, news: false };
  const made = await read({ files: fresh, x, z, ground, boxes, radius: RADIUS });
  if (mine !== turn || made.empty) return null;
  for (const [name, f] of found) heads.set(name, f);
  const first = !shown;
  shown = place();
  if (first || made.chunks.length) W.setLand(made, first);
  return { chunks: made.columns, news: first || made.chunks.length > 0 };
}

// Reads the world again and again while the game makes it, until nothing new has come for a while.
let still = 0;
async function follow() {
  if (type() === "flat" || !app.project) return;
  const mine = ++following, project = app.project;
  still = 0;
  let begun = false;
  while (mine === following && project === app.project && gameState() && gameState() !== "trouble") {
    try {
      const r = await draw(turn);
      if (r?.news) { begun = true; still = 0; } else if (r) still++;
      if (mine !== following) return;
      if (again) tell(""); else if (!shown || (begun && still < 2)) tell(gameState() === "loading" && !shown ? "Minecraft is making this world" : shown ? "The land appears as Minecraft makes it" : ""); else tell("");
    } catch { /* the next reading may be better */ }
    if (still >= 8 && gameState() !== "loading") break;
    await wait(app.info.assets ? 900 : 3000);
  }
  if (mine === following) tell("");
}

// Reads the world once. Without one, the game makes it.
async function refresh() {
  const mine = ++turn;
  if (!app.project) return;
  if (type() === "flat") { tell(""); return clear(); }
  try {
    if (shown && shown !== place()) clear();
    if (await draw(mine) || mine !== turn) return;
    if (shown || tried === place() || gameState()) return;
    if (!app.info.assets) return tell("The land appears here after the first Play");
    tried = place();
    tell("Minecraft is making this world");
    await save.now();
    if (mine === turn) await makeWorld(() => shown && still >= 4);
    if (mine === turn && !gameState()) { await draw(mine); tell(""); }
  } catch (e) { if (mine === turn) { tell(""); toast("The world cannot be shown: " + e.message, "bad"); } }
}
on("loaded", () => { following++; tried = ""; other = false; clear(); refresh(); });
on("played", () => refresh());
on("world-opens", () => follow());
// A reset makes the same world again, so its land stays as it is here. Only other settings bring other land.
on("other-world", () => { other = true; });
on("reset", () => { if (type() === "flat") return clear(); if (!other && shown) { again = true; return; } other = false; tried = ""; clear(); if (!gameState()) refresh(); });
on("moved-scene", () => refresh());
