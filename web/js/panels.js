// The panels beside the scene: the library on the right (components, blocks, items, scripts) and
// the properties of what is selected on the left.
import { app, $, h, icon, on, emit, cascade, popover, menu, animate, SOFT, gameUrl, projectUrl, toast, blip, pretty } from "./util.js";
import * as mc from "./mc.js";
import * as S from "./stage.js";
import * as W from "./world.js";
import * as E from "./editor.js";
import { TYPES, GROUPS } from "./components.js";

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
const PAGES = {
  components() {
    const found = Object.entries(TYPES).filter(([k, t]) => matches(words, k, t.label, t.about, t.group));
    return GROUPS.flatMap((g) => { const list = found.filter(([, t]) => t.group === g); return list.length ? [h("h3", g), h("div.cards", list.map(([k, t]) => E.draggable(h("button.card", { title: t.about, "data-type": k }, mc.iconOf(t.icon, 32), t.label), "component:" + k)))] : []; });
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
  scripts() {
    const list = E.functionList().filter((f) => matches(words, f.name, f.script)), groups = [...new Set(list.map((f) => f.script))];
    if (!list.length) return [h("div.empty", words ? "No function has this name" : "Functions you write appear here. Drag one into the world to run it at that place.", h("button.solid", { onclick: () => emit("go", "scripts") }, "Write a script"))];
    return groups.map((g) => [h("h3", g), list.filter((f) => f.script === g).map((f) => E.draggable(h("button.fn", { title: `function ${f.name}(${f.parameters})` }, icon("scripts"), h("code", f.name), h("small", f.parameters.split(",").map((p) => p.trim().split(/\s+/).pop()).join(" "))), "script:" + f.id))]);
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

function field(c, p) {
  const v = c.props[p.key], set = (n) => { edit(c, p.key, n); if (!["number", "text", "flag"].includes(p.type)) draw(true); };
  const hint = p.hint && h("small", p.hint);
  if (p.type === "flag") return h("label.row", { style: { gridTemplateColumns: "1fr 36px" } }, h("span", p.label), h("input", { type: "checkbox", checked: !!v, onchange: (e) => set(e.target.checked) }));
  if (p.type === "number") return h("label.row", h("span", p.label), num(v, set, p), hint);
  if (p.type === "text") return h(p.long ? "label.row.stack" : "label.row", h("span", p.label), h(p.long ? "textarea" : "input", { value: v, rows: 2, spellcheck: false, onfocus: E.begin, oninput: (e) => { c.props[p.key] = e.target.value; S.sync(); }, onblur: () => E.finish() }), hint);
  if (p.type === "choice") return h("label.row", h("span", p.label), h("select", { onchange: (e) => set(e.target.value) }, p.options.map((o) => h("option", { value: Array.isArray(o) ? o[0] : o, selected: (Array.isArray(o) ? o[0] : o) === v }, Array.isArray(o) ? o[1] : pretty(o)))));
  if (p.type === "script") return h("label.row.stack", h("span", p.label), E.functionList().length ? h("select", { onchange: (e) => set(e.target.value) }, h("option", { value: "" }, "Choose…"), E.functionList().map((f) => h("option", { value: f.id, selected: f.id === v }, `${f.script}: ${f.name}`))) : h("button.ghost", { onclick: () => emit("go", "scripts") }, icon("scripts"), "Write a script first"));
  if (p.type === "component") return h("label.row", h("span", p.label), h("select", { onchange: (e) => set(e.target.value) }, h("option", { value: "" }, "Choose…"), app.scene.components.filter((o) => o.id !== c.id).map((o) => h("option", { value: o.id, selected: o.id === v }, o.name))));
  if (p.type === "items" || p.type === "trades") {
    const trades = p.type === "trades", put = (i, more) => set(v.map((o, k) => k === i ? { ...o, ...more } : o).filter(Boolean));
    return h("div.row.stack", h("span", p.label), h("div", v.map((o, i) => trades
      ? h("div.entry.trade", chooser("item", o.item, (id) => put(i, { item: id })), num(o.count, (n) => put(i, { count: n }), { min: 1, max: 64, step: 1 }), chooser("item", o.price, (id) => put(i, { price: id })), num(o.priceCount, (n) => put(i, { priceCount: n }), { min: 1, max: 64, step: 1 }), h("small", "The first for the second"), h("button.ghost.danger", { title: "Remove", "aria-label": "Remove", onclick: () => set(v.filter((_, k) => k !== i)) }, icon("close")))
      : h("div.entry", chooser("item", o.item, (id) => put(i, { item: id })), num(o.count, (n) => put(i, { count: n }), { min: 1, max: 64, step: 1 }), h("button.ghost.danger", { title: "Remove", "aria-label": "Remove", onclick: () => set(v.filter((_, k) => k !== i)) }, icon("close")))),
      h("button.ghost", { onclick: () => set([...v, trades ? { item: "bread", count: 1, price: "emerald", priceCount: 1 } : { item: "bread", count: 1 }]) }, icon("plus"), "Add")));
  }
  return h("div.row", h("span", p.label), chooser(p.type, v, set), hint);
}

function linkRow(l, words) {
  const target = l.to && E.find(l.to), broken = !l.to && !E.functionList().some((f) => f.id === l.action);
  return h("div.link", { class: broken ? "link broken" : "link", title: broken ? "This function is gone" : "" }, icon("arrow"), words || (target ? `${target.name}: ${TYPES[target.type].in[l.action]}` : l.action.split(".").pop() + "()"),
    h("button", { title: "Disconnect", "aria-label": "Disconnect", onclick: () => { E.change(() => { app.scene.links = app.scene.links.filter((o) => o !== l && JSON.stringify(o) !== JSON.stringify(l)); }); blip("unplug"); draw(true); } }, icon("close")));
}

function draw(keep) {
  const ids = [...S.selected], cell = E.chosenBlock, key = ids.join() + (cell || "");
  const scroll = box.scrollTop, fresh = key !== shown;
  shown = key;
  if (!key || !app.scene) { box.hidden = true; return; }
  box.hidden = false;
  if (cell) {
    const state = W.getBlock(...cell);
    if (!state) { box.hidden = true; return; }
    const { id, props } = mc.parseState(state), options = mc.propertiesOf(id);
    box.replaceChildren(h("header", mc.iconOf(id, 40), h("h2", mc.nameOf(id))), h("p", `Block at ${cell.join(" ")}`),
      ...Object.entries(options).map(([k, values]) => h("label.row", h("span", pretty(k)), values.length === 2 && values.includes("true") ? h("input", { type: "checkbox", checked: props[k] === "true", onchange: (e) => E.setChosen(mc.formatState(id, { ...props, [k]: String(e.target.checked) })) })
        : h("select", { onchange: (e) => E.setChosen(mc.formatState(id, { ...props, [k]: e.target.value })) }, values.map((v) => h("option", { value: v, selected: props[k] === v }, pretty(v)))))),
      h("footer", h("button.ghost", { onclick: () => E.hold("block:" + id) }, icon("pick"), "Pick"), h("button.ghost.danger", { onclick: E.remove }, icon("trash"), "Break")));
  } else if (ids.length > 1) {
    const kinds = {}; for (const id of ids) kinds[E.find(id).type] = (kinds[E.find(id).type] || 0) + 1;
    box.replaceChildren(h("header", h("h2", `${ids.length} selected`)), h("p", Object.entries(kinds).map(([k, n]) => `${n} × ${TYPES[k].label}`).join(", ")),
      ...ids.slice(0, 12).map((id) => h("button.fn", { onclick: () => E.select([id]) }, mc.iconOf(TYPES[E.find(id).type].icon, 22), E.find(id).name)),
      h("footer", h("button.ghost", { onclick: () => E.duplicate() }, icon("copy"), "Duplicate"), h("button.ghost.danger", { onclick: E.remove }, icon("trash"), "Delete")));
  } else {
    const c = E.find(ids[0]), t = TYPES[c.type], outs = Object.entries(t.out), arriving = app.scene.links.filter((l) => l.to === c.id);
    const move = (i) => num(c.pos[i], (v) => { E.change(() => { c.pos[i] = i === 1 ? Math.max(0, v) : v; }); }, { step: 0.5 });
    box.replaceChildren(
      h("header", mc.iconOf(t.icon, 38), h("input", { value: c.name, "aria-label": "Name", spellcheck: false, onchange: (e) => E.change(() => { c.name = e.target.value.trim() || t.label; }) })), h("p", t.about),
      ...(app.problems || []).filter((p) => p.part === c.id).map((p) => h("div.warning", p.message)),
      ...t.props.map((p) => field(c, p)),
      h("div.row", h("span", "Position"), h("div.three", move(0), move(1), move(2))),
      h("label.row", h("span", "Faces"), h("select", { onchange: (e) => E.change(() => { c.yaw = +e.target.value; }) }, ["South", "South-west", "West", "North-west", "North", "North-east", "East", "South-east"].map((n, i) => h("option", { value: i * 45, selected: c.yaw === i * 45 }, n)))),
      outs.length > 0 && h("h4", "When…"),
      ...outs.map(([event, label]) => h("div.event", h("div", label, h("button.ghost", { title: "Connect", onclick: (e) => by(e, (x, y) => connectMenu(c, event, x, y)) }, icon("plus"), "then")), app.scene.links.filter((l) => l.from === c.id && l.event === event).map((l) => linkRow(l)))),
      arriving.length > 0 && h("h4", "Told by"), ...arriving.map((l) => linkRow(l, `${E.find(l.from)?.name}: ${t.in[l.action]}`)),
      h("footer", h("button.ghost", { title: "Look closely (F)", onclick: E.focusSelection }, icon("eye")), h("button.ghost", { title: "Duplicate (Ctrl+D)", onclick: () => E.duplicate() }, icon("copy")), c.type === "sound" && h("button.ghost", { title: "Listen", onclick: () => hear(c.props.sound) }, icon("play")), h("button.ghost.danger", { title: "Delete", onclick: E.remove }, icon("trash"), "Delete")));
    for (const n of [...box.childNodes]) if (n.nodeType === 3) n.remove();
  }
  if (fresh) { box.scrollTop = 0; animate(box, [{ transform: "translateX(-24px) rotateY(14deg)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 420 }); } else box.scrollTop = scroll;
}
function connectMenu(c, event, x, y) {
  const parts = app.scene.components.filter((o) => o.id !== c.id && Object.keys(TYPES[o.type].in).length);
  menu(x, y, [...parts.map((o) => [o.name, () => { const ins = Object.entries(TYPES[o.type].in); ins.length === 1 ? E.link(c.id, event, o.id, ins[0][0]) : menu(x, y, ins.map(([a, l]) => [l, () => E.link(c.id, event, o.id, a), "arrow"]), o.name); }, "wire"]),
    parts.length ? null : undefined, ...E.functionList().map((f) => [`${f.name}()`, () => E.link(c.id, event, "", f.id), "scripts"]), ["New script…", () => emit("go", "scripts"), "plus"]].filter((e) => e !== undefined), `When ${TYPES[c.type].out[event]}`);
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
