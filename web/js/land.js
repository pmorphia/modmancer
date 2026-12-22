// The land of the world the mod is tried in, around the scene. A world that does not exist yet is
// made by the game itself, once, without a window.
import { app, api, projectUrl, $, h, on, toast } from "./util.js";
import * as mc from "./mc.js";
import * as W from "./world.js";
import { save } from "./editor.js";
import { makeWorld } from "./run.js";

const RADIUS = 112;
let turn = 0, tried = "", shown = "", worker;
const type = () => app.project?.about["World.type"] || "flat";
const place = () => { const o = app.scene.origin; return JSON.stringify([app.project.root, type(), app.project.about["World.seed"], o.mode, o.x, o.z, o.mode === "fixed" && o.y]); };
const tell = (words) => { const e = $("#landing"); e.hidden = !words; e.replaceChildren(words ? h("i.cube", { "aria-hidden": "true" }) : "", words); };

async function draw(mine) {
  const w = await api("land", {}, 20);
  if (mine !== turn || !w.regions.length) return false;
  const o = app.scene.origin, fixed = o.mode === "fixed", s = w.saved;
  if (!fixed && s.mm_start_x === undefined) return false;          // the game has yet to choose where the scene stands
  const x = o.x + (fixed ? 0 : s.mm_start_x), z = o.z + (fixed ? 0 : s.mm_start_z);
  const boxes = [s.mm_placed, ...Object.keys(s).filter((k) => k.startsWith("mm_boxes_") && +k.slice(9) < (s.mm_box_parts || 0)).map((k) => s[k])]
    .flatMap((t) => (t || "").split(";").filter(Boolean).map((b) => b.split(" ").map(Number)));
  const files = [];
  for (const name of w.regions) {
    const [, rx, rz] = name.match(/r\.(-?\d+)\.(-?\d+)\.mca$/).map(Number);
    if ((rx + 1) * 512 <= x - RADIUS || rx * 512 >= x + RADIUS || (rz + 1) * 512 <= z - RADIUS || rz * 512 >= z + RADIUS) continue;
    const r = await fetch(projectUrl(name) + "?" + Date.now());
    if (r.ok) files.push({ rx, rz, data: await r.arrayBuffer() });
  }
  if (mine !== turn) return false;
  worker?.terminate();
  const own = worker = new Worker(new URL("./landwork.js", import.meta.url), { type: "module" });
  const made = await new Promise((done, fail) => {
    own.onerror = (e) => fail(new Error(e.message || "the land cannot be read"));
    own.onmessage = ({ data }) => {
      if (data.failed) return fail(new Error(data.failed));
      if (!data.states) return done(data);
      if (mine !== turn) return done({ empty: true });
      own.postMessage({ full: Uint8Array.from(data.states, (n) => n && mc.bake(n).full ? 1 : 0), numbers: Uint16Array.from(data.states, (n) => n ? W.numberOf(n) : 0) });
    };
    own.postMessage({ files, x, z, ground: fixed ? o.y : s[`mm_ground_${x}_${z}`], boxes, radius: RADIUS }, files.map((f) => f.data));
  });
  own.terminate();
  if (mine !== turn || made.empty) return false;
  const first = shown !== place();
  shown = place();
  W.setLand(made, first);
  return true;
}
async function refresh(fresh = false) {
  const mine = ++turn;
  if (!app.project) return;
  if (type() === "flat") { tell(""); shown = ""; return W.setLand(null); }
  try {
    if (await draw(mine) || mine !== turn) return mine === turn && tell("");
    if (shown !== place() || fresh) { shown = ""; W.setLand(null); }
    if (tried === place() && !fresh) return tell("");
    if (!app.info.assets) return tell("The land appears here after the first Play");
    tried = place();
    tell("Minecraft is making this world");
    await save.now();
    const made = await makeWorld();
    if (mine !== turn) return;
    if (made) await draw(mine);
    if (mine === turn) tell("");
  } catch (e) { if (mine === turn) { tell(""); toast("The world cannot be shown: " + e.message, "bad"); } }
}
on("loaded", () => { shown = tried = ""; W.setLand(null); refresh(); });
on("played", () => refresh());
on("reset", () => refresh(true));
on("moved-scene", () => refresh());
