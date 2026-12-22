// Everything that a {name} can stand for: variables made here, those of scripts, what functions
// give back, counters, and a few that are always there. They work in every text and property.
import { app, $, h, icon, ask, confirm, menu, popover, toast, blip, on, emit } from "./util.js";
import * as E from "./editor.js";
import { NAME, namesIn } from "./components.js";
import { everyTold } from "./tells.js";

const ALWAYS = { player: ["text", "The name of the player it is about"], players: ["number", "How many players are online"], target: ["text", "The player, for commands"], x: ["number", "Where it happens"], y: ["number", "How high it happens"], z: ["number", "Where it happens"] };
export const KINDS = { number: "Number", text: "Text", yes: "Yes or no" };
export const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
const file = (v) => v.module.replace(/^scripts\//, "");

export function variables() {
  const own = app.scene.variables.map((v) => ({ name: v.name, type: v.type, group: "Yours", about: `${v.each ? "Each player has one" : "The same for everyone"}${v.keep ? ", kept when the world closes" : ""}`, own: v }));
  const taken = new Set(own.map((v) => v.name)), out = [...own];
  const add = (v) => { if (!taken.has(v.name)) { taken.add(v.name); out.push(v); } };
  for (const c of app.scene.components) if (c.type === "counter" && slug(c.name)) add({ name: slug(c.name), type: "number", group: "Counters in the scene", about: `What ${c.name} has counted` });
  for (const v of app.project.values || []) add({ name: v.name, type: v.type, script: v.module, group: { variable: "From your scripts", saved: "Saved for each player", function: "Worked out by functions" }[v.source], about: v.source === "function" ? `What ${v.member}() in ${file(v)} gives back` : `In ${file(v)}`, thing: v.source === "function" ? `script:${v.module}.${v.member}` : null });
  for (const [name, [type, about]] of Object.entries(ALWAYS)) add({ name, type, about, group: "Always there" });
  for (const t of everyTold()) add({ name: t.n, type: t.k === "whole" ? "number" : "text", about: `${t.about[0].toUpperCase() + t.about.slice(1)}. Told by: ${[...t.by].join(", ")}`, group: "Told by triggers" });
  return out;
}
export const known = (name) => variables().some((v) => v.name === name);
export const uses = (name) => app.scene.components.filter((c) => namesIn(JSON.stringify(c.props)).includes(name)).length;

// Makes a variable, or changes one.
export async function editVariable(old) {
  const others = new Set(variables().map((v) => v.name).filter((n) => n !== old?.name));
  const v = await ask(old ? `Change {${old.name}}` : "New variable", [
    { key: "name", label: "Name", value: old?.name || "", placeholder: "coins", check: (n) => !/^[A-Za-z_]\w*$/.test(n) ? "Use letters, digits, and _, and start with a letter" : others.has(n) ? "Something else is called this already" : "" },
    { key: "type", label: "Holds", value: old?.type || "number", options: Object.entries(KINDS) },
    { key: "start", label: "Starts as", value: old ? String(old.start) : "", placeholder: "0", hint: "For yes or no, write yes or no", check: (s, all) => all.type === "number" && s.trim() && !Number.isFinite(Number(s)) ? "This is not a number" : "" },
    { key: "each", label: "Belongs to", value: old?.each ? "each" : "all", options: [["all", "Everyone together"], ["each", "Each player, one of their own"]] },
    { key: "keep", label: "When the world closes", value: old && !old.keep ? "no" : "yes", options: [["yes", "It is kept"], ["no", "It starts over"]] },
  ], old ? "Change it" : "Make it");
  if (!v) return null;
  const s = v.start.trim(), made = { name: v.name, type: v.type, start: v.type === "number" ? Number(s) || 0 : v.type === "yes" ? /^(yes|true|1)$/i.test(s) ? "yes" : "no" : v.start, each: v.each === "each", keep: v.keep === "yes" };
  E.change(() => {
    if (!old) return app.scene.variables.push(made);
    app.scene.variables = app.scene.variables.map((o) => o.name === old.name ? made : o);
    if (old.name !== made.name) for (const c of app.scene.components) c.props = JSON.parse(JSON.stringify(c.props).replace(NAME, (all, n) => n === old.name ? `{${made.name}}` : all));
  });
  if (old) emit("variable-changed", old.name, made.name);
  blip("component"); emit("variables", made.name);
  return made;
}
export async function removeVariable(v) {
  const n = uses(v.name);
  if (n && !await confirm(`Delete {${v.name}}?`, `${n === 1 ? "One component uses" : n + " components use"} it, and will say {${v.name}} instead.`, "Delete it")) return;
  E.change(() => { app.scene.variables = app.scene.variables.filter((o) => o.name !== v.name); });
  blip("remove"); emit("variables");
}

// A list to choose a name from.
export function pickName(x, y, done, wants) {
  const body = h("div.menu.scroll"), all = variables().sort((a, b) => (b.type === wants) - (a.type === wants));
  const draw = (w = "") => {
    const found = all.filter((v) => v.name.toLowerCase().includes(w.toLowerCase()));
    body.replaceChildren(...found.map((v) => h("button", { title: v.about, onclick: () => { close(); done(v.name); } }, icon("variables"), h("code", `{${v.name}}`), h("small", KINDS[v.type]))),
      h("button", { onclick: async () => { close(); const v = await editVariable(); if (v) done(v.name); } }, icon("plus"), "New variable…"));
  };
  draw();
  const close = popover(x, y, h("div.picker", h("div.find", icon("search"), h("input", { placeholder: "Search variables", oninput: (e) => draw(e.target.value), onkeydown: (e) => { if (e.key === "Enter") { e.preventDefault(); body.firstChild?.click(); } } })), body));
}

// Offers names while one is being typed: after { and up to }.
export function suggest(input) {
  let list = null, at = 0, found = [];
  const end = () => { list?.remove(); list = null; };
  const take = (name) => {
    const cut = input.value.lastIndexOf("{", input.selectionStart - 1), rest = input.value.slice(input.selectionStart).replace(/^\}/, "");
    input.value = input.value.slice(0, cut) + `{${name}}` + rest;
    input.setSelectionRange(cut + name.length + 2, cut + name.length + 2); input.dispatchEvent(new Event("input")); end();
  };
  const show = () => {
    const typed = input.value.slice(0, input.selectionStart).match(/\{([\w.]*)$/);
    found = typed ? variables().filter((v) => v.name.toLowerCase().startsWith(typed[1].toLowerCase())).slice(0, 8) : [];
    if (!found.length) return end();
    at = Math.min(at, found.length - 1);
    const r = input.getBoundingClientRect();
    if (!list) { list = h("div.suggest", { role: "listbox" }); $("#layer").append(list); }
    Object.assign(list.style, { left: r.left + "px", top: r.bottom + 2 + "px", minWidth: r.width + "px" });
    list.replaceChildren(...found.map((v, i) => h("button", { role: "option", "aria-selected": i === at, title: v.about, onpointerdown: (e) => { e.preventDefault(); take(v.name); } }, h("code", `{${v.name}}`), h("small", KINDS[v.type]))));
  };
  input.addEventListener("input", (e) => { if (e.isTrusted) show(); }); input.addEventListener("blur", end);
  input.addEventListener("keydown", (e) => {
    if (!list) return;
    const way = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (way) { e.preventDefault(); at = (at + way + found.length) % found.length; show(); }
    else if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); take(found[at].name); }
    else if (e.key === "Escape") { e.stopPropagation(); end(); }
  });
  return input;
}

// The page of the library.
const GROUPS = ["Yours", "Counters in the scene", "From your scripts", "Saved for each player", "Worked out by functions", "Always there"];
export function page(matches) {
  const all = variables().filter((v) => matches(v.name, v.about, v.group));
  const card = (v) => {
    const open = (e) => {
      if (v.own) return editVariable(v.own);
      const r = e.currentTarget?.getBoundingClientRect?.() || { left: e.clientX, bottom: e.clientY };
      menu(e.clientX || r.left, e.clientY || r.bottom, [["Copy its name", () => navigator.clipboard?.writeText(`{${v.name}}`).then(() => toast(`Copied {${v.name}}`), () => toast("This browser does not let Modmancer copy", "bad")), "copy"], ...(v.script ? [["Open the script", () => emit("open-script", v.script), "scripts"]] : [])], v.about);
    };
    const b = E.draggable(h("button.fn.variable", { title: v.about + ". Drag it onto a property, a component, or into the world" }, icon(v.thing ? "scripts" : "variables"), h("code", `{${v.name}}`), h("small", v.own ? `${KINDS[v.type]}, ${v.type === "text" ? `“${v.own.start}”` : v.own.start}` : KINDS[v.type])), "variable:" + v.name, open);
    return v.own ? h("div.pair_", b, h("button.ghost.danger", { title: `Delete {${v.name}}`, "aria-label": `Delete {${v.name}}`, onclick: () => removeVariable(v.own) }, icon("trash"))) : b;
  };
  return [h("button.ghost.wide_", { "data-new": "variable", onclick: () => editVariable() }, icon("plus"), "New variable"),
    !app.scene.variables.length && h("p.note", "A variable holds a number, a text, or yes or no. Write {its name} in any text, or drag it onto any property. Scripts change it."),
    ...GROUPS.flatMap((g) => { const list = all.filter((v) => v.group === g); return list.length ? [h("h3", g), ...list.map(card)] : []; })];
}
