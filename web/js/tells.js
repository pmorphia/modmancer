// What triggers pass on, what functions ask for, and which of the two meet. The game does the same
// in stage.fw (`fire`, `with_own`) and lib/scene.fw (`argument`).
import { app, h, icon, menu, ask, blip } from "./util.js";
import * as E from "./editor.js";
import * as mc from "./mc.js";
import { TYPES, isBlock, isKind } from "./components.js";
import { KINDS, labelOf } from "./generate.js";
import { suggest } from "./vars.js";

const DID = "the player who did it", ALL = "every player, one after the other", SET = "whoever set it off; without anyone, every player one after the other";
const IT = "the player who gets it, or everyone, one after the other", THERE = "the player it happens to", BY = "the player who did it; without one, every player one after the other";
const BLOCK_ = ["block", "text", "the block's id, such as minecraft:stone"], MOB = ["mob", "text", "the kind of creature, such as zombie"];
const COUNTED = [["count", "whole", "how far it has counted"], ["goal", "whole", "the goal"]];
const THING = [["item", "text", "the item's id, such as minecraft:diamond"], ["count", "whole", "how many of it"]];
const LEFT = ["left", "whole", "how many are still alive"], HURT = [["amount", "number", "how many half hearts"], ["cause", "text", "what did it, such as fall, lava, or player"]];
const OFFER = [["item", "text", "what is bought"], ["count", "whole", "how many of it"], ["price", "whole", "how many it costs"]];
// What happens to blocks, and to components that stand for blocks.
const ON_BLOCK = { shot: [["projectile", "text", "what it was shot with, such as arrow"]], powered: [["power", "whole", "how strong, from 1 to 15"]], unpowered: [["power", "whole", "0"]], changed: [["before", "text", "the id of the block that was there"]], looted: THING, emptied: THING, filled: THING };
const NOBODY = ["powered", "unpowered", "changed"];
// What players do, wherever they are or inside a zone.
const DEEDS = { death: [["cause", "text", "what did it, such as fall, lava, or player"], ["killer", "text", "the name of the player who did it, or nothing"]], hurt: HURT, attack: [MOB], kill: [MOB], chat: [["message", "text", "what the player wrote"]], picked: THING, drop: THING, craft: THING, eat: THING, use: THING, trade: THING, break: [BLOCK_], place: [BLOCK_], level: [["level", "whole", "the new level"]], world: [["world", "text", "the world's id, such as the_nether"]] };
// Who a trigger is about, and what it tells besides. "on" passes on what it was told itself.
const TELLS = {
  "mob.spawned": [SET, [MOB], "on"], "mob.click": [DID, [MOB]], "mob.hit": [DID, [MOB]], "mob.hurt": [BY, [MOB, ...HURT]], "mob.killed": [DID, [MOB, LEFT]], "mob.death": [ALL, [MOB, LEFT]],
  "villager.traded": [DID, THING], "villager.hit": [DID, [MOB]], "villager.hurt": [BY, [MOB, ...HURT]], "villager.death": [BY, [["cause", "text", "what did it, such as fall, lava, or player"]]], "button.hit": [DID, [MOB]],
  "item.dropped": [SET, THING, "on"], "item.picked": [DID, THING], "chest.refilled": [SET, [], "on"], "mob.cleared": [ALL, [MOB]],
  "gift.given": [DID, [], "on"], "gift.refused": [IT, [], "on"], "shop.opened": [IT, [], "on"], "shop.bought": [DID, OFFER], "shop.poor": [DID, OFFER],
  "zone.creature": [ALL, [MOB]], "zone.creature_out": [ALL, [MOB]], "zone.item": [ALL, THING],
  "timer.ring": [SET, [], "on"], "delay.done": [SET, [], "on"], "chance.yes": [SET, [], "on"], "chance.no": [SET, [], "on"],
  "counter.changed": [SET, COUNTED, "on"], "counter.reached": [SET, COUNTED, "on"], "teleporter.sent": [DID, [], "on"], "checkpoint.reached": [DID, [], "on"], "launcher.launched": [DID, [], "on"],
  "door.opened": [SET, [], "on"], "door.closed": [SET, [], "on"], "counter.restarted": [SET, COUNTED, "on"], "launcher.landed": [THERE, []], "spawnpoint.sent": [IT, [], "on"],
  "sky.dawn": [ALL, []], "sky.dusk": [ALL, []], "sky.rain": [ALL, []], "sky.dry": [ALL, []],
};
for (const id of ["text.shown", "text.hidden", "timer.started", "timer.stopped", "delay.started", "runner.ran", "particles.shown", "sound.played", "blast.done", "sky.applied", "commandblock.ran", "command.ran"]) TELLS[id] = [SET, [], "on"];
for (const id of ["message.shown", "bossbar.shown", "bossbar.hidden", "effect.applied", "vitals.applied"]) TELLS[id] = [IT, [], "on"];
const ofBlock = (event) => [NOBODY.includes(event) ? ALL : DID, [BLOCK_, ...(ON_BLOCK[event] || [])]];
for (const type of ["sensor", "chest", "door"]) for (const event of Object.keys(TYPES[type].out)) TELLS[`${type}.${event}`] ||= ofBlock(event);
for (const type of ["zone", "players"]) for (const event of Object.keys(TYPES[type].out)) TELLS[`${type}.${event}`] ||= [DID, DEEDS[event] || []];
const typeOf = (id) => isBlock(id) || isKind(id) ? "block" : app.scene.components.find((c) => c.id === id)?.type;

// [{ n, k, about }]: the name a function can use, what kind of thing it is, and what it means.
export function tells(from, event) {
  const type = typeOf(from), [who, more, on] = type === "block" ? ofBlock(event) : type === "runner" && event !== "ran" ? [event === "join" ? "the player who joins" : event === "told" ? SET : ALL, [], event === "told" ? "on" : ""] : TELLS[`${type}.${event}`] || [DID, []];
  const at = type === "block" ? "of the block" : on ? "of where it began" : type === "players" ? "of the player" : type === "runner" ? "of the runner" : "of the component", list = [["player", "player", who], ...["x", "y", "z"].map((n) => [n, "whole", `the ${n} ${at}`]), ["place", "place", `the place ${at}`], ...more,
    ...(type === "runner" ? [] : [["event", "text", `what happened: ${event}`]]), ["from", "text", type === "block" ? "the name of the block" : "the name of the component"]];
  return Object.assign(list.map(([n, k, about]) => ({ n, k, about })), { on: !!on });
}
// Short enough for a line: player, x, y, z, block.
export const words = (list) => list.filter((t) => !["event", "from", "place"].includes(t.n)).map((t) => t.n).join(", ");

// What a function of the project asks for, with the kinds that its blocks say.
export function wantsOf(id) {
  const f = E.functionList().find((x) => x.id === id);
  if (!f) return [];
  const known = {};
  for (const b of app.project.scripts[f.script]?.blocks?.blocks || []) if (b.type === "m_function" && b.fields?.NAME === f.name) for (const p of b.extraState?.params || []) known[p.n] = p.k;
  return [...f.parameters.matchAll(/(map<[^>]*>|[\w.]+)\s+(\w+)\s*(?:=[^,]*)?(?:,|$)/g)].map(([, t, n]) => ({ n, k: known[n] || (t.startsWith("map<") ? "more" : Object.keys(KINDS).find((k) => KINDS[k][1] === t.replace("flint.", "")) || "text") }));
}
const OWN = ["number", "whole", "text", "yes", "item", "block", "mob", "effect", "sound", "particle"];      // what can be written on a wire
const USUAL = { item: "diamond", block: "stone", mob: "zombie", effect: "speed", sound: "entity.experience_orb.pickup", particle: "flame", number: "0", whole: "0", yes: "no" };
const REST = { player: "", entity: "the player", place: "where it happens", world: "the overworld", stack: "the item the player holds" };
// What a function gets for one thing it asks for, in words.
function meant(w, told) {
  const t = told.find((x) => x.n === w.n);
  if (w.k === "player" || w.k === "entity") return told[0].about;
  if (REST[w.k]) return REST[w.k];
  if (t && (OWN.includes(t.k))) return t.about;
  const usual = USUAL[w.k] ? mc.pack && ["item", "block", "mob"].includes(w.k) ? mc.nameOf(USUAL[w.k]) : USUAL[w.k] : "the player's name";
  return told.on ? `as told before, or ${usual}` : usual;
}
export const askedWords = (id) => { const l = wantsOf(id); return l.length ? "gets " + l.map((w) => w.k === "more" ? "everything else" : labelOf(w.n)).join(", ") : "gets nothing"; };

const clean = (name) => name.toLowerCase().trim().replace(/[^a-z0-9_]+/g, "_").replace(/^[^a-z]+|_+$/g, "");
const open = new Set();
// The line under a wire to a function: what the function gets, and values of the wire's own.
//   give: what is there now; set(next): changes it; choose: opens the picker with pictures.
export function givesEditor(key, id, told, give, set, choose, redraw) {
  const list = wantsOf(id), more = list.some((w) => w.k === "more"), extra = Object.keys(give).filter((n) => !list.some((w) => w.n === n && w.k !== "more")), shown = open.has(key);
  const put = (n, v) => { const next = { ...give }; if (v === "" || v === undefined) delete next[n]; else next[n] = v; set(next); };
  const short = [...list.filter((w) => w.k !== "more").map((w) => w.n in give ? `${labelOf(w.n)}: ${give[w.n]}` : labelOf(w.n)), ...extra.filter(() => more).map((n) => `${labelOf(n)}: ${give[n]}`), ...(more ? ["everything else"] : [])].join(", ");
  const entry = (n, k, hint, free) => {
    const pick = ["item", "block", "mob", "effect", "sound", "particle"].includes(k);
    const input = suggest(h("input", { value: n in give ? String(give[n]) : "", placeholder: hint, title: hint, "aria-label": labelOf(n), spellcheck: false, "data-give": n, onchange: (e) => put(n, free && e.target.value === "" ? " " : e.target.value) }));
    return h("div.give", free ? h("button.own", { title: "Call it something else", onclick: () => name(n) }, labelOf(n)) : h("span", labelOf(n)), input,
      pick && h("button.ghost", { title: "Choose", "aria-label": "Choose", onclick: (e) => { const r = e.currentTarget.getBoundingClientRect(); choose(k, r.right + 8, r.top, (v) => put(n, v)); } }, icon("search")),
      n in give && h("button.ghost", { title: free ? "Take it away" : "As usual again", "aria-label": free ? "Take it away" : "As usual again", onclick: () => put(n, "") }, icon("close")));
  };
  const name = async (old) => {
    let i = 1; while ("value" + i in give) i++;
    const v = await ask(old ? "Call it something else" : "Give something more", [{ key: "n", label: "Called", value: old || "value" + i, hint: "The function finds it under this name.", check: (n) => !clean(n) ? "Give it a name that starts with a letter" : clean(n) !== old && (clean(n) in give || list.some((w) => w.n === clean(n))) ? "It gets something with this name already" : "" },
      ...(old ? [] : [{ key: "v", label: "Is", value: "", hint: "A text or a number. {name} stands for a variable." }])], old ? "Change it" : "Give it");
    if (!v) return;
    blip("place_wood", 1.3);
    if (old) set(Object.fromEntries(Object.entries(give).map(([k, x]) => [k === old ? clean(v.n) : k, x]))); else put(clean(v.n), v.v || " ");
  };
  return h("div.gives", h("button.sum", { "aria-expanded": String(shown), title: "What the function gets", onclick: () => { shown ? open.delete(key) : open.add(key); blip(shown ? "close" : "menu"); redraw(); } }, !list.length ? "gets nothing" : shown ? "What it gets" : "gets " + short, list.length || extra.length ? icon("arrow") : null),
    shown && [...list.filter((w) => w.k !== "more").map((w) => OWN.includes(w.k) ? entry(w.n, w.k, meant(w, told)) : h("div.give", h("span", labelOf(w.n)), h("small", meant(w, told)))),
      ...(more ? extra.map((n) => entry(n, "text", "", true)) : extra.map((n) => h("div.give.lost_", h("span", labelOf(n)), h("small", "The function does not ask for this"), h("button.ghost", { title: "Take it away", "aria-label": "Take it away", onclick: () => put(n, "") }, icon("close"))))),
      more && h("p.note", `Also under their names: ${told.filter((t) => t.k !== "player" && t.k !== "place" && !["x", "y", "z"].includes(t.n)).map((t) => t.n).join(", ") || "nothing"}${told.on ? ", and what set it off told" : ""}.`),
      more && h("button.ghost", { "data-more": key, onclick: () => name() }, icon("plus"), "Give something more")]);
}
// The names a trigger passes on, each with what it means.
export const tellLine = (told) => h("div.tells", { "aria-label": "Tells the function" }, h("small", "tells"), told.filter((t) => !["event", "from"].includes(t.n)).map((t) => h("span", { title: t.about, tabindex: "0" }, t.n)), h("button", { title: "What each of them is", "aria-label": "What each of them is", onclick: (e) => { const r = e.currentTarget.getBoundingClientRect(); explain(r.x, r.bottom + 6, told); } }, "?"));
export function explain(x, y, told) {
  menu(x, y, told.map((t) => [h("span.what", h("code", t.n), h("small", t.about)), () => navigator.clipboard?.writeText(t.n).catch(() => {})]).concat(told.on ? [[h("span.what", h("code", "…"), h("small", "and all that it was told itself")), () => {}]] : []), "What it tells a function");
}
// Everything any trigger tells, for choosing names while a function is made.
export function everyTold() {
  const out = new Map();
  for (const [type, t] of Object.entries(TYPES)) for (const event of Object.keys(t.out)) for (const [n, k, about] of TELLS[`${type}.${event}`]?.[1] || []) { if (!out.has(n)) out.set(n, { n, k, about, by: new Set() }); out.get(n).by.add(t.label); }
  for (const event of Object.keys(ON_BLOCK)) for (const [n, k, about] of ofBlock(event)[1]) { if (!out.has(n)) out.set(n, { n, k, about, by: new Set() }); out.get(n).by.add("Any block"); }
  return [...out.values(), { n: "event", k: "text", about: "what happened, such as enter", by: new Set(["Every trigger"]) }, { n: "from", k: "text", about: "the name of what it happened to", by: new Set(["Every trigger"]) }];
}
