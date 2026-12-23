// The panels beside the scene: the library on the right (components, blocks, items, scripts) and
// the properties of what is selected on the left.
import { app, $, h, icon, on, emit, cascade, popover, menu, animate, SOFT, gameUrl, projectUrl, toast, blip, pretty } from "./util.js";
import * as mc from "./mc.js";
import * as S from "./stage.js";
import * as W from "./world.js";
import * as E from "./editor.js";
import { TYPES, GROUPS, BLOCK, KIND, TRAITS, STRENGTHS, bound, namesIn } from "./components.js";
import { page as variablePage, pickName, suggest, known, KINDS as HOLDS } from "./vars.js";
import { asProperty, asEvent, call, setProp } from "./drops.js";
import { openWires } from "./wires.js";
import { canTurn, wayOf } from "./turn.js";
import { tells, tellLine, givesEditor } from "./tells.js";

// Cells draw their pictures when they come into sight: there are more than a thousand blocks.
const seen = new IntersectionObserver((entries) => { for (const e of entries) if (e.isIntersecting) { seen.unobserve(e.target); e.target.fill(); } }, { rootMargin: "120px" });
function cell(thing, onclick) {
  const b = h("button.cell", { title: E.thingName(thing), "aria-label": E.thingName(thing) });
  b.fill = () => b.append(E.thingIcon(thing, 34));
  seen.observe(b);
  if (onclick) b.addEventListener("click", onclick); else E.draggable(b, thing);
  return b;
}
const matches = (words, ...texts) => { const t = texts.join(" ").toLowerCase(); return words.toLowerCase().split(/\s+/).every((w) => t.includes(w)); };

const KINDS = {
  All: null, Stone: /stone|brick|deepslate|andesite|diorite|granite|tuff|basalt|calcite|quartz|cobble|prismarine|purpur/, Wood: /oak|spruce|birch|jungle|acacia|cherry|mangrove|bamboo|crimson|warped|planks|_log|_wood/,
  Color: /wool|concrete|terracotta|glass|carpet|candle|_bed|banner/, Nature: /grass|dirt|sand|flower|leaves|sapling|coral|moss|mushroom|vine|snow|ice|water|lava|mud|clay|gravel|_ore|bush|tulip|fern/,
  Light: /lantern|torch|glow|lamp|light|campfire|candle|beacon|end_rod|shroom/, Redstone: /redstone|piston|repeater|comparator|observer|lever|button|pressure|rail|dispenser|dropper|hopper|tnt|note_block|daylight|target|crafter/,
};
let kind = "All", page = "components", words = "";
const traits = () => Object.entries(TRAITS).filter(([k, t]) => matches(words, k, t.label, t.about, "blocks"));
const traitCards = (list) => h("div.cards", list.map(([k, t]) => E.draggable(h("button.card", { title: t.about + ". Drag it onto a block", "data-trait": k }, mc.iconOf(t.icon, 32), t.label), "trait:" + k, () => E.chosen.size ? E.mark(E.chosenCells(), k, !E.chosenCells().every((c) => E.marksOf(c)[k])) : E.hold("trait:" + k))));
const PAGES = {
  components() {
    const marks = traits(), found = Object.entries(TYPES).filter(([k, t]) => matches(words, k, t.label, t.about, t.group));
    return [...GROUPS.flatMap((g) => { const list = found.filter(([, t]) => t.group === g); return list.length ? [h("h3", g), h("div.cards", list.map(([k, t]) => E.draggable(h("button.card", { title: t.about, "data-type": k }, mc.iconOf(t.icon, 32), t.label), "component:" + k)))] : []; }), marks.length > 0 && h("h3", "For blocks"), marks.length > 0 && traitCards(marks)];
  },
  blocks() {
    const own = Object.keys(mc.pack.states).filter((id) => id.includes(":") && matches(words, id, mc.nameOf(id)));
    const list = mc.blockList().filter((id) => !id.includes(":") && (!KINDS[kind] || KINDS[kind].test(id)) && matches(words, id, mc.nameOf(id)));
    return [h("div", { style: { display: "flex", flexWrap: "wrap", gap: "3px", marginBottom: "8px" } }, Object.keys(KINDS).map((k) => h("button.chip", { "aria-pressed": k === kind, onclick: () => { kind = k; drawPage(); } }, k))),
      own.length && kind === "All" && [h("h3", "This mod"), h("div.grid", own.map((id) => cell("block:" + id)))], own.length && kind === "All" && h("h3", "Minecraft"),
      h("div.grid", list.map((id) => cell("block:" + id))), !list.length && !own.length && h("div.empty", `No block is called “${words}”`)];
  },
  items() {
    const all = mc.itemList().filter((id) => matches(words, id, mc.nameOf(id))), own = all.filter((id) => id.includes(":")), rest = all.filter((id) => !id.includes(":"));
    return [h("button.ghost", { onclick: () => emit("new-thing"), style: { width: "100%", marginBottom: "6px" } }, icon("plus"), "Make a new item or block"),
      own.length > 0 && [h("h3", "This mod"), h("div.grid", own.map((id) => cell("item:" + id))), h("h3", "Minecraft")], h("div.grid", rest.map((id) => cell("item:" + id))), !all.length && h("div.empty", `No item is called “${words}”`)];
  },
  variables: () => variablePage((...texts) => matches(words, ...texts)),
  scripts() {
    const list = E.functionList().filter((f) => matches(words, f.name, f.script)), groups = [...new Set(list.map((f) => f.script))];
    if (!list.length) return [h("div.empty", words ? "No function has this name" : "Functions you write appear here. Drag one onto a block, a component, a property, or into the world.", h("button.solid", { onclick: () => emit("go", "scripts") }, "Write a script"))];
    return groups.map((g) => [h("h3", g), list.filter((f) => f.script === g).map((f) => E.draggable(h("button.fn", { title: `function ${f.name}(${f.parameters})${f.gives ? " returns " + f.result : ""}. Drag it onto a block, a component, or ${f.gives ? "a property" : "something that happens"}` }, icon(f.gives ? "variables" : "scripts"), h("code", f.name), h("small", f.parameters.split(",").map((p) => p.trim().split(/\s+/).pop()).join(" "))), "script:" + f.id))]);
  },
};
export function drawLibrary() {
  $("#library").replaceChildren(
    h("div.pages", { role: "tablist" }, Object.keys(PAGES).map((p) => h("button", { role: "tab", "aria-selected": p === page, "data-page": p, onclick: () => openPage(p) }, icon(p), pretty(p)))),
    h("div.find", icon("search"), h("input", { placeholder: `Search ${page}`, "aria-label": "Search", value: words, oninput: (e) => { words = e.target.value; drawPage(); } })), h("div.page"));
  drawPage(true);
}
export function openPage(p) {
  if (p === page) return;
  const names = Object.keys(PAGES), way = names.indexOf(p) > names.indexOf(page) ? 1 : -1;
  page = p; words = "";
  drawLibrary(); blip("page", 0.9 + names.indexOf(p) * 0.1);
  animate($("#library .page"), [{ transform: `translateX(${way * 50}px)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 420, easing: SOFT });
  emit("page", p);
}
function drawPage(fresh) {
  const e = $("#library .page");
  if (!e || !app.scene) return;
  e.replaceChildren(...PAGES[page]().flat(3).filter(Boolean));
  e.scrollTop = 0;
  if (fresh) cascade(e.querySelectorAll(".card, .cell, .fn"));
}
export const refreshLibrary = () => drawPage();

// Choosing one of many ---------------------------------------------------------------------

const player = new Audio();
export function hear(id) {
  const [mod, name] = id.includes(":") ? id.split(":") : ["minecraft", id];
  player.src = mod === "minecraft" ? gameUrl("sound/" + name) : projectUrl(`assets/sounds/${name.replace(/\./g, "/")}.ogg`);
  player.play().catch(() => toast("This sound is not on this computer yet; `flint client` downloads them", "bad"));
}
const ownSounds = () => app.project.files.filter((f) => /^assets\/sounds\/.*\.ogg$/.test(f)).map((f) => `${app.project.id}:${f.slice(14, -4).replace(/\//g, ".")}`);
export function choose(kind, x, y, done) {
  const list = { item: mc.itemList, block: () => ["air", ...mc.blockList()], mob: mc.mobList, effect: mc.effectList, particle: () => mc.pack.particles, sound: () => [...ownSounds(), ...mc.pack.sounds] }[kind]();
  const pictures = kind === "item" || kind === "block", body = h("div.scroll");
  const draw = (w = "") => {
    const found = list.filter((id) => matches(w, id, mc.nameOf(id)));
    body.replaceChildren(pictures ? h("div.grid", found.map((id) => id === "air" ? h("button.cell", { title: "Nothing", onclick: () => pick("air") }, icon("close")) : cell(kind + ":" + id, () => pick(id))))
      : h("div.menu", found.slice(0, 300).map((id) => h("button", { onclick: () => { if (kind === "sound") hear(id); pick(id, kind === "sound"); } }, kind === "sound" && icon("sound"), kind === "sound" ? id : mc.nameOf(id)))));
  };
  const pick = (id, stay) => { done(id); if (!stay) close(); };
  draw();
  const close = popover(x, y, h("div.picker", h("div.find", icon("search"), h("input", { placeholder: "Search", oninput: (e) => draw(e.target.value) })), body));
}

// Properties -------------------------------------------------------------------------------

const box = $("#inspector");
let shown = "";
const edit = (c, key, value) => { E.change(() => { c.props[key] = value; }); };
const by = (e, f) => { const r = e.currentTarget.getBoundingClientRect(); f(r.right + 8, r.top); };
const lookOf = (kind, id) => kind === "item" || kind === "block" ? (id && id !== "air" ? mc.iconOf(id, 24) : null) : kind === "mob" ? (mc.pack.items[id + "_spawn_egg"] ? mc.iconOf(id + "_spawn_egg", 24) : null) : kind === "sound" ? icon("sound") : null;
const chooser = (kind, value, done) => h("button.choose", { onclick: (e) => by(e, (x, y) => choose(kind, x, y, done)) }, lookOf(kind, value), h("span", value === "air" ? "Nothing" : kind === "sound" ? value : value ? mc.nameOf(value) : "Choose…"));
const num = (value, done, p = {}) => h("input", { type: "number", value, min: p.min, max: p.max, step: p.step ?? "any", onchange: (e) => { let v = Number(e.target.value); if (!Number.isFinite(v)) v = value; if (p.min !== undefined) v = Math.max(p.min, v); if (p.max !== undefined) v = Math.min(p.max, v); if (p.step === 1) v = Math.round(v); e.target.value = v; done(v); } });

// Something that holds a value: its own control, or the name of the variable that decides it.
function control(p, v, set, live) {
  const name = p.type !== "text" && bound(v);
  if (name) return asProperty(h("div.bound", { class: known(name) ? "bound" : "bound gone", title: known(name) ? `{${name}} decides this while you play` : `Nothing is called {${name}}` }, icon("variables"), h("code", `{${name}}`), h("button", { title: "Use a value of its own", "aria-label": "Use a value of its own", onclick: () => { blip("unplug"); set(structuredClone(p.value)); } }, icon("close"))), p, () => v, set);
  const make = {
    flag: () => h("input", { type: "checkbox", checked: !!v, onchange: (e) => set(e.target.checked) }),
    number: () => num(v, set, p),
    text: () => suggest(h(p.long ? "textarea" : "input", { value: v, rows: 2, spellcheck: false, onfocus: E.begin, oninput: (e) => live(e.target.value), onblur: () => E.finish() })),
    choice: () => h("select", { onchange: (e) => set(e.target.value) }, p.options.map((o) => h("option", { value: Array.isArray(o) ? o[0] : o, selected: (Array.isArray(o) ? o[0] : o) === v }, Array.isArray(o) ? o[1] : pretty(o)))),
    script: () => E.functionList().length ? h("select", { onchange: (e) => set(e.target.value) }, h("option", { value: "" }, "Choose…"), E.functionList().map((f) => h("option", { value: f.id, selected: f.id === v }, `${f.script}: ${f.name}`))) : h("button.ghost", { onclick: () => emit("go", "scripts") }, icon("scripts"), "Write a script first"),
    component: () => h("select", { onchange: (e) => set(e.target.value) }, h("option", { value: "" }, "Choose…"), app.scene.components.filter((o) => o.id !== p.self).map((o) => h("option", { value: o.id, selected: o.id === v }, o.name))),
  }[p.type];
  const e = make ? make() : chooser(p.type, v, set);
  return p.entry ? asProperty(e, p, () => v, set) : e;
}
const WANTS = { number: "number", flag: "yes" };
function braces(p, input, v, set) {      // the button that brings a variable in
  return h("button.braces", { type: "button", title: "Let a variable decide", "aria-label": `Let a variable decide ${p.label}`, onclick: (e) => { e.preventDefault(); const text = p.type === "text" && input(), at = text ? [text.selectionStart, text.selectionEnd] : null;
    by(e, (x, y) => pickName(x, y, (name) => set(text ? text.value.slice(0, at[0]) + `{${name}}` + text.value.slice(at[1]) : `{${name}}`), WANTS[p.type] || "text")); } }, icon("variables"));
}
function field(c, p) {
  const v = c.props[p.key], set = (n) => { setProp(c, p.key, n); if (p.type !== "number" || typeof n === "string" || typeof v === "string") draw(true); };
  const hint = p.hint && h("small", p.hint);
  if (p.type === "items" || p.type === "trades") {
    const trades = p.type === "trades", put = (i, more) => set(v.map((o, k) => k === i ? { ...o, ...more } : o));
    const item = (i, key) => control({ type: "item", value: "bread", entry: true, label: "Item" }, v[i][key], (id) => put(i, { [key]: id })), count = (i, key) => control({ type: "number", value: 1, entry: true, min: 1, max: 64, step: 1, label: "Count" }, v[i][key], (n) => put(i, { [key]: n }));
    const gone = (i) => h("button.ghost.danger", { title: "Remove", "aria-label": "Remove", onclick: () => set(v.filter((_, k) => k !== i)) }, icon("close"));
    return h("div.row.stack", h("span", p.label), h("div", v.map((o, i) => trades ? h("div.entry.trade", item(i, "item"), count(i, "count"), item(i, "price"), count(i, "priceCount"), h("small", "The first for the second"), gone(i)) : h("div.entry", item(i, "item"), count(i, "count"), gone(i))),
      h("button.ghost", { onclick: () => set([...v, trades ? { item: "bread", count: 1, price: "emerald", priceCount: 1 } : { item: "bread", count: 1 }]) }, icon("plus"), "Add")));
  }
  const e = control({ ...p, self: c.id }, v, set, (text) => { c.props[p.key] = text; S.sync(); }), lost = p.type === "text" && namesIn(v).filter((n) => !known(n));
  const kind = p.type === "flag" && e.tagName === "INPUT" ? "flag" : p.long || p.type === "script" ? "stack" : "";
  const row = h(e.tagName === "DIV" || e.tagName === "BUTTON" ? "div.row" : "label.row", { class: `row prop ${kind}`, "data-prop": p.key }, h("span", p.label), h("div.with", e, !bound(v) && p.type !== "script" || p.type === "text" ? braces(p, () => e, v, set) : null), hint, lost?.length > 0 && p.key !== "command" && h("small.lost", `Nothing is called {${lost[0]}}`));
  const whole = asProperty(row, p, () => c.props[p.key], set);
  return p.type === "script" && v ? [whole, givesEditor(c.id + "|run", v, tells(c.id, c.props.when), c.props.give || {}, (give) => { E.change(() => { if (Object.keys(give).length) c.props.give = give; else delete c.props.give; }); draw(true); }, choose, () => draw(true))] : whole;
}

const nameAt = (id) => E.describe(id)?.name || "something that is gone";
function linkRow(l, words) {
  const broken = !l.to && !E.functionList().some((f) => f.id === l.action);
  const row = h("div.link", { class: broken ? "link broken" : "link", title: broken ? "This function is gone" : "" }, icon("arrow"), h("button.name_", { title: "Show it in the wires", onclick: () => openWires(l.from, l.to || "functions", l.event) }, words || (l.to ? `${nameAt(l.to)}: ${E.describe(l.to)?.type.in[l.action]}` : l.action.split(".").pop() + "()")),
    h("button", { title: "Disconnect", "aria-label": "Disconnect", onclick: () => { E.unlink(l); draw(true); } }, icon("close")));
  if (l.to || broken || words) return row;
  return [row, givesEditor(`${l.from}|${l.event}|${l.action}`, l.action, tells(l.from, l.event), l.give || {}, (give) => { E.change(() => { if (Object.keys(give).length) l.give = give; else delete l.give; }); draw(true); }, choose, () => draw(true))];
}
// What happens at a component, a block, or several blocks, and what each leads to.
// Many things can happen to some of them: those that lead nowhere yet then take one line each.
const MANY = 5;
let sought = "";
function events(ids, type) {
  const one = ids.length === 1, wired = (e) => app.scene.links.some((l) => ids.includes(l.from) && l.event === e), all = Object.entries(type.out), many = all.length > MANY;
  const outs = many ? [...all.filter(([e]) => wired(e)), ...all.filter(([e]) => !wired(e))] : all;
  const fits = (label) => sought.toLowerCase().split(/\s+/).every((w) => label.toLowerCase().includes(w));
  const rows = [], sift = () => { let none = true; for (const [row, label] of rows) { row.hidden = !fits(label); none &&= row.hidden; } nothing.hidden = !none; }, nothing = h("p.note", { hidden: true }, "Nothing here is called that");
  const find = many && h("input.sift", { type: "search", value: sought, placeholder: `Find one of ${all.length}`, "aria-label": "Find something that happens", spellcheck: false, oninput: (e) => { sought = e.target.value; sift(); } });
  const list = outs.map(([event, label]) => { const brief = many && !wired(event), row = asEvent(h("div.event", { class: brief ? "event brief" : "event", title: brief ? "Tells " + tells(ids[0], event).filter((t) => !["event", "from"].includes(t.n)).map((t) => t.n).join(", ") : "",  "data-event": event }, h("div", label, h("button.ghost", { title: one ? "Connect" : "Call a function", onclick: (e) => one ? openWires(ids[0], "", event) : by(e, (x, y) => menu(x, y, E.functionList().map((f) => [`${f.name}()`, () => call(ids, event, f.id), "scripts"]).concat([["New script…", () => emit("go", "scripts"), "plus"]]), "When " + label)) }, icon("wire"), "then")), brief ? null : tellLine(tells(ids[0], event)),
    one ? app.scene.links.filter((l) => l.from === ids[0] && l.event === event).map((l) => linkRow(l)) : h("small", `${app.scene.links.filter((l) => ids.includes(l.from) && l.event === event).length || "No"} wires from these`)), ids, event); rows.push([row, label]); return row; });
  if (many) sift();
  return [outs.length > 0 && h("h4", "When…"), find, ...list, many && nothing];
}
const told = (id, type) => { const list = app.scene.links.filter((l) => l.to === id); return [list.length > 0 && h("h4", "Told by"), ...list.map((l) => linkRow(l, `${nameAt(l.from)}: ${type.in[l.action]}`))]; };

// Everything about a kind of block, for all of them at once.
let every = "";
export function editKind(id) { every = id; draw(); blip("choose"); }
on("edit-kind", editKind);
function kindPanel(id) {
  const now = E.kindOf(id), usual = mc.usualName(id), self = "#" + id, made = app.scene.content.find((c) => c.kind === "block" && `${app.project.id}:${c.name}` === id);
  let count = 0; for (const [, , , s] of W.allBlocks()) if (mc.parseState(s).id === id) count++;
  const row = ({ key, label, hint, max, step }) => {
    // A block of this mod has these three already, where it was made.
    const own = made && ["hardness", "resistance", "light"].includes(key), v = own ? made[key] : now[key];
    return h("label.row.prop", { "data-kind": key }, h("span", label), h("input", { type: "number", value: v ?? "", placeholder: "As usual", min: 0, max, step: step || "any", onchange: (e) => {
      const text = e.target.value.trim(), n = text === "" || !Number.isFinite(+text) ? "" : Math.min(max, Math.max(0, step ? Math.round(+text) : +text));
      if (own) E.change(() => { made[key] = n === "" ? { hardness: 1.5, resistance: 6, light: 0 }[key] : n; }); else E.setKind(id, key, n);
      draw(true);
    } }), h("small", hint));
  };
  const pictures = mc.texturesOf(id).slice(0, 10), path = (t) => t.includes(":") ? `assets/textures/${t.split(":")[1]}.png` : mc.gamePath(t);
  const picture = (t) => { const changed = !t.includes(":") && app.project.files.includes(path(t)); return h("div.picture", { class: changed ? "picture changed" : "picture" }, h("button", { title: `Draw ${pretty(t.split("/").pop())}`, "data-texture": t, onclick: () => emit("edit-texture", t) }, mc.iconOf("texture:" + t, 44), h("small", pretty(t.split("/").pop()))),
    changed && h("button.ghost", { title: "Use the game's picture again", "aria-label": "Use the game's picture again", onclick: () => emit("usual-texture", t) }, icon("undo"))); };
  const traitBox = h("div.traits", Object.entries(TRAITS).map(([k, t]) => h("button.trait", { title: t.about, "aria-pressed": now[k] ? "true" : "false", onclick: () => { E.setKind(id, k, !now[k]); blip(now[k] ? "off" : "on"); draw(true); } }, mc.iconOf(t.icon, 24), h("span", t.label, h("small", t.about)))));
  traitBox.takes = (thing) => thing.startsWith("trait:"); traitBox.gives = (thing) => { E.setKind(id, thing.slice(6), true); blip("on"); draw(true); };
  const touched = Object.keys(now).length || app.scene.links.some((l) => l.from === self);
  return [h("button.ghost.back", { onclick: () => { every = ""; blip("choose"); draw(); } }, icon("arrow"), "Only this block"),
    h("header", mc.iconOf(id, 40), h("input", { value: now.name || usual, "aria-label": "Name", spellcheck: false, onchange: (e) => { const n = e.target.value.trim(); E.setKind(id, "name", n === usual ? "" : n); draw(true); } })),
    h("p", `Every ${usual}, everywhere: ${count ? `the ${count} in your scene, ` : ""}those in the world, and all that are placed later.`),
    h("h4", "It looks like"), pictures.length ? h("div.pictures", pictures.map(picture)) : h("p.note", "The game draws this block in a way of its own, so it has no picture to change."),
    h("h4", "It is"), ...STRENGTHS.map(row),
    h("h4", "Every one is"), traitBox, ...events([self], KIND),
    touched && h("footer", h("button.ghost.danger", { title: "Pictures stay as they are", onclick: () => { E.resetKind(id); draw(true); } }, icon("undo"), "As usual again"))];
}

function blockPanel(cells) {
  const states = cells.map((c) => mc.parseState(W.blockAt(...c) || "air")), ids = [...new Set(states.map((s) => s.id))], one = cells.length === 1, options = {};
  for (const id of ids.slice(0, 20)) for (const [k, values] of Object.entries(mc.propertiesOf(id))) options[k] = [...new Set([...(options[k] || []), ...values])];
  // The land leaves out what is as usual.
  for (const s of states) s.props = { ...mc.usualOf(s.id), ...s.props };
  const shared = (k) => { const all = new Set(states.filter((s) => k in s.props).map((s) => s.props[k])); return all.size === 1 ? [...all][0] : null; };
  const held = E.heldThing(), links = cells.length <= 400 ? cells.map((c) => "@" + c.join()) : [];
  const everyone = (k) => ids.every((id) => E.kindOf(id)[k]);
  const card = ([k, t]) => { const n = cells.filter((c) => E.marksOf(c)[k]).length; if (everyone(k)) return h("button.trait", { title: `Every ${mc.nameOf(ids[0])} is. Click to change that`, "aria-pressed": "true", onclick: () => editKind(ids[0]) }, mc.iconOf(t.icon, 24), h("span", t.label, h("small", "As every block of its kind"))); return h("button.trait", { title: t.about, "aria-pressed": n === cells.length ? "true" : n ? "mixed" : "false", onclick: () => E.mark(cells, k, n !== cells.length) }, mc.iconOf(t.icon, 24), h("span", t.label, h("small", t.about))); };
  const traitBox = h("div.traits", Object.entries(TRAITS).map(card));
  traitBox.takes = (thing) => thing.startsWith("trait:"); traitBox.gives = (thing) => E.mark(cells, thing.slice(6));
  const list = cells.length;
  return [h("header", mc.iconOf(ids[0], 40), h("h2", one ? mc.nameOf(ids[0]) : `${list} blocks`)),
    h("p", one ? `Block at ${cells[0].join(" ")}` : ids.slice(0, 4).map((id) => `${states.filter((s) => s.id === id).length} × ${mc.nameOf(id)}`).join(", ") + (ids.length > 4 ? `, and ${ids.length - 4} more kinds` : "")),
    ...ids.slice(0, 4).map((id) => h("button.every", { title: "Change how all of them look, what they are, and what they do", "data-every": id, onclick: () => editKind(id) }, mc.iconOf(id, 24), h("span", `Edit every ${mc.nameOf(id)}`), icon("arrow"))),
    cells.slice(0, 400).some((c) => canTurn(W.blockAt(...c))) && h("div.row.ways", h("span", "Direction", h("small", one ? wayOf(W.blockAt(...cells[0])) : "Each turns where it is")), h("div",
      ...[["left", "turnback", "Turn left (Shift+R)"], ["right", "turn", "Turn right (R)"], ["tip", "tip", "Tip over, or upside down (T)"]].map(([way, sign, title]) => h("button.chip", { title, "aria-label": title, "data-way": way, onclick: () => E.turnChosen(way) }, icon(sign))))),
    ...Object.entries(options).map(([k, values]) => { const now = shared(k); return h("label.row", h("span", pretty(k)), values.length === 2 && values.includes("true") ? h("input", { type: "checkbox", checked: now === "true", indeterminate: now === null, onchange: (e) => E.setProperty(k, String(e.target.checked)) })
      : h("select", { onchange: (e) => E.setProperty(k, e.target.value) }, now === null && h("option", { value: "", selected: true, disabled: true }, "Different"), values.map((v) => h("option", { value: v, selected: now === v }, pretty(v))))); }),
    h("h4", one ? "This block is" : "These blocks are"), traitBox,
    ...(links.length ? events(links, BLOCK) : []), ...(one ? told(links[0], BLOCK) : []),
    h("footer", h("button.ghost", { title: one ? "Take it into the hotbar" : "Take the first into the hotbar", onclick: () => E.hold("block:" + ids[0]) }, icon("pick"), "Pick"), held?.kind === "block" && !(one && ids[0] === held.id) && h("button.ghost", { title: `Turn into ${mc.nameOf(held.id)}, from the hotbar`, onclick: () => E.replaceChosen(held.id) }, mc.iconOf(held.id, 18), "Replace"), !one && h("button.ghost", { title: "Copy (Ctrl+C)", onclick: E.copy }, icon("copy")), h("button.ghost.danger", { onclick: E.remove }, icon("trash"), "Break"))];
}

function draw(keep) {
  const ids = [...S.selected], cells = E.chosenCells().filter((c) => W.blockAt(...c)), key = ids.join() + ";" + (cells.length > 200 ? cells.length : cells.join("|"));
  if (!ids.length && cells.length) { if (every && !cells.some((c) => mc.parseState(W.blockAt(...c)).id === every)) every = ""; } else every = "";
  const page_ = key + every, scroll = box.scrollTop, fresh = page_ !== shown;
  shown = page_;
  if (key === ";" || !app.scene) { box.hidden = true; return; }
  box.hidden = false;
  if (cells.length && !ids.length) {
    box.replaceChildren(...(every ? kindPanel(every) : blockPanel(cells)).flat().filter(Boolean));
  } else if (ids.length + cells.length > 1) {
    const kinds = {}; for (const id of ids) kinds[E.find(id).type] = (kinds[E.find(id).type] || 0) + 1;
    box.replaceChildren(h("header", h("h2", `${ids.length + cells.length} selected`)), h("p", (cells.length ? `${cells.length} × Block, ` : "") + Object.entries(kinds).map(([k, n]) => `${n} × ${TYPES[k].label}`).join(", ")),
      ...ids.slice(0, 12).map((id) => h("button.fn", { onclick: () => E.select([id]) }, mc.iconOf(TYPES[E.find(id).type].icon, 22), E.find(id).name)),
      h("footer", h("button.ghost", { onclick: () => E.duplicate() }, icon("copy"), "Duplicate"), h("button.ghost.danger", { onclick: E.remove }, icon("trash"), "Delete")));
  } else {
    const c = E.find(ids[0]), t = TYPES[c.type];
    const move = (i) => num(c.pos[i], (v) => { E.change(() => { c.pos[i] = i === 1 ? Math.max(W.bottom, v) : v; }); }, { step: 0.5 });
    box.replaceChildren(
      h("header", mc.iconOf(t.icon, 38), h("input", { value: c.name, "aria-label": "Name", spellcheck: false, onchange: (e) => E.change(() => { c.name = e.target.value.trim() || t.label; }) })), h("p", t.about),
      ...(app.problems || []).filter((p) => p.part === c.id).map((p) => h("div.warning", p.message)),
      ...t.props.flatMap((p) => field(c, p)),
      h("div.row", h("span", "Position"), h("div.three", move(0), move(1), move(2))),
      h("label.row", h("span", "Faces"), h("select", { onchange: (e) => E.change(() => { c.yaw = +e.target.value; }) }, ["South", "South-west", "West", "North-west", "North", "North-east", "East", "South-east"].map((n, i) => h("option", { value: i * 45, selected: c.yaw === i * 45 }, n)))),
      ...events([c.id], t), ...told(c.id, t),
      h("footer", h("button.ghost", { title: "Look closely (F)", onclick: E.focusSelection }, icon("eye")), h("button.ghost", { title: "Duplicate (Ctrl+D)", onclick: () => E.duplicate() }, icon("copy")), c.type === "sound" && h("button.ghost", { title: "Listen", onclick: () => hear(c.props.sound) }, icon("play")), h("button.ghost.danger", { title: "Delete", onclick: E.remove }, icon("trash"), "Delete")));
    for (const n of [...box.childNodes]) if (n.nodeType === 3) n.remove();
  }
  if (fresh) { box.scrollTop = 0; animate(box, [{ transform: "translateX(-24px)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 420 }); } else box.scrollTop = scroll;
}
on("selection", () => draw());
on("scene", () => { if (!box.contains(document.activeElement) || document.activeElement.type === "checkbox") draw(true); });
on("problems", () => { if (!box.contains(document.activeElement)) draw(true); });

// A line from the panel to the thing it is about.
const path = $("#tether path");
W.eachFrame(() => {
  const v = S.selected.size === 1 && !box.hidden && S.views.get([...S.selected][0]);
  if (!v) { path.setAttribute("d", ""); return; }
  const p = v.group.position.clone(); p.y += v.height * 0.6;
  const s = W.toScreen(p), x = box.offsetLeft + box.offsetWidth, y = box.offsetTop + 34;
  path.setAttribute("d", s.behind || s.x < x + 24 ? "" : `M${x} ${y}H${Math.round((x + s.x) / 2)}V${Math.round(s.y)}H${Math.round(s.x) - 14}`);
});

on("scene", () => { if (page === "variables") drawPage(); }); on("listing", () => { if (page === "variables" || page === "scripts") drawPage(); });
