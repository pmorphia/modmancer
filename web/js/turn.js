// Which way blocks face: turning them around, tipping them over, and mirroring them.
import * as mc from "./mc.js";

const RIGHT = { north: "east", east: "south", south: "west", west: "north" }, ORDER = ["north", "south", "east", "west"];
const FLIP = { x: { east: "west", west: "east" }, z: { north: "south", south: "north" } };

// Every direction in the properties of a block, sent through a table.
function sent(state, to, spin, more = {}) {
  if (!state) return state;
  const { id, props } = mc.fullState(state), out = {}, go = (v) => to[v] || v;
  for (const [k, v] of Object.entries(props)) {
    out[go(k)] = more[k] ? more[k](v) : k === "facing" ? go(v) : k === "orientation" ? v.split("_").map(go).join("_") : k === "rotation" ? String(((spin(+v) % 16) + 16) % 16)
      : k === "shape" && /north|south|east|west/.test(v) ? (v.startsWith("ascending_") ? "ascending_" + go(v.slice(10)) : v.split("_").map(go).sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)).join("_")) : v;
  }
  return mc.formatState(id, out);
}
// A quarter to the right, seen from above.
export const turned = (state) => sent(state, RIGHT, (n) => n + 4, { axis: (v) => ({ x: "z", z: "x" })[v] || v });
const swap = (v) => v.replace(/left|right/, (m) => ({ left: "right", right: "left" })[m]);
export const mirrored = (state, axis) => sent(state, FLIP[axis], (n) => axis === "x" ? -n : 8 - n, { hinge: swap, type: swap, ...(/stairs/.test(state) && { shape: swap }) });

// Upright, lying, upside down: the next of those that a block has.
export function tipped(state) {
  const { id, props } = mc.fullState(state), has = mc.propertiesOf(id), out = { ...props };
  const next = (k, list) => { const all = list.filter((v) => has[k].includes(v)), i = all.indexOf(props[k]); if (i >= 0) out[k] = all[(i + 1) % all.length]; };
  const flat = ORDER.includes(props.facing) ? props.facing : "north";
  if (has.axis?.includes("y")) out.axis = props.axis === "y" ? "x" : "y";
  if (has.facing) next("facing", [flat, "up", "down"]);
  if (has.orientation) { const [a, b] = props.orientation.split("_"); out.orientation = a === "up" ? "down_" + b : a === "down" ? b + "_up" : "up_" + a; }
  if (has.face) next("face", ["floor", "wall", "ceiling"]);
  if (has.half) next("half", ["bottom", "top"]);
  if (has.type?.includes("double")) next("type", ["bottom", "top"]);
  if (has.hanging) next("hanging", ["false", "true"]);
  if (has.vertical_direction) next("vertical_direction", ["up", "down"]);
  return mc.formatState(id, out);
}

// Fences and the like look at their neighbors instead.
const joins = (state) => /_fence\b|pane\b|bars\b|_wall\b/.test(state.split("[")[0]);
const WAYS = {
  right: turned,
  left: (s) => turned(turned(turned(s))),
  tip: tipped,
};
// What becomes of a block, or null if it is the same from there. Turning what stands upright lays it down.
export function another(state, way) {
  if (!state || joins(state)) return null;
  const now = mc.fullState(state).state, then = WAYS[way](now);
  return then === now ? null : then;
}
export const canTurn = (state) => !!another(state, "right") || !!another(state, "tip");

// In words, for the bar above the scene.
export function wayOf(state) {
  const { props: p } = mc.fullState(state), said = [];
  if (p.axis) said.push(p.axis === "y" ? "upright" : p.axis === "x" ? "lying east to west" : "lying north to south");
  if (p.facing) said.push("facing " + p.facing);
  if (p.orientation) said.push("facing " + p.orientation.split("_")[0]);
  if (p.rotation) said.push(`turned ${p.rotation * 22.5}°`);
  if (p.face) said.push("on the " + p.face);
  if (/^(top|bottom)$/.test(p.half)) said.push(p.half === "top" ? "upside down" : "right way up");
  if (/^(top|bottom)$/.test(p.type)) said.push("at the " + p.type);
  if (p.hanging === "true" || p.vertical_direction === "down") said.push("hanging");
  if (/north|east/.test(p.shape)) said.push(p.shape.replaceAll("_", " "));
  const all = said.join(", ");
  return all[0]?.toUpperCase() + all.slice(1);
}
