// How script blocks behave: the arguments that a "when" or a function shows as blocks to pull out,
// the places for them where a function is called, and the words that say what an empty place means.
import { app, ask, menu, h, blip } from "./util.js";
import { everyTold } from "./tells.js";
import { ARGS, EVENTS, SIGNATURES, KINDS, MORE, ownArgs, commandArgs, kindOf, labelOf } from "./generate.js";

const CHECK = { int: "Number", double: "Number", string: "String", bool: "Boolean", Player: "Player", Entity: "Entity", Place: "Place", World: "World", Stack: "Stack", [MORE]: "Given" };
const HATS = ["m_event", "m_function", "m_value", "m_command", "m_key", "m_used", "m_each_player", "m_count", "m_each_given"];
const RESERVED = /^(and|or|not|if|else|elif|end|do|for|in|while|match|case|return|returns|function|class|struct|enum|import|as|is|var|const|private|public|true|false|null|this|super|try|catch|finally|throw|break|continue|int|double|string|bool|char|float|map|set|otherwise|defer|lock|spawn|yield|async|await|interface|extends|implements|type|with|print|flint|tidy|new|abstract|static|override|step|units|unit|test|assert)$/;
const quietly = (f) => { Blockly.Events.disable(); try { return f(); } finally { Blockly.Events.enable(); } };

// What is known where a block is: what the blocks around it tell, the nearest first.
export function knownAt(block) {
  const out = new Map();
  for (let b = block; b; b = b.getSurroundParent()) for (const [n, t] of ownArgs(b)) if (!out.has(n)) out.set(n, t);
  return out;
}
const isChip = (b) => /^P_/.test(b.outputConnection?.targetConnection?.getParentInput()?.name || "");
const homeOf = (chip) => chip.outputConnection?.targetConnection?.getSourceBlock();

// Arguments ---------------------------------------------------------------------------------

function field(B) {
  return class Arg extends B.Field {
    constructor(value) { super(value ?? "player"); this.SERIALIZABLE = true; this.EDITABLE = true; this.CURSOR = "pointer"; }
    static fromJson(o) { return new Arg(o.value); }
    initView() { super.initView(); this.getSvgRoot()?.classList.add("argument"); }
    getText_() { return labelOf(String(this.getValue()), this.getSourceBlock()?.kind_); }
    showEditor_() {
      const b = this.getSourceBlock(), r = this.getSvgRoot().getBoundingClientRect(), home = isChip(b) && homeOf(b);
      if (b.isInFlyout) return;
      if (home) { if (home.type === "m_function") editMenu(home, String(this.getValue()), r.x, r.bottom + 6); return; }
      const all = [...knownAt(b)].filter(([n]) => n !== this.getValue());
      if (all.length) menu(r.x, r.bottom + 6, all.map(([n, t]) => [labelOf(n, t), () => { this.setValue(n); }]), "Use instead");
    }
  };
}
// An argument on its "when" or function is never taken away: pulling at it gives a copy.
class Pull {
  constructor(block) { this.block = block; }
  isMovable() { return !this.block.workspace.isReadOnly() && !this.block.isDeadOrDying(); }
  startDrag(e) {
    const at = this.block.getRelativeToSurfaceXY(), copy = Blockly.serialization.blocks.append({ ...argument(this.block.getFieldValue("A"), this.block.kind_), x: at.x, y: at.y }, this.block.workspace, { recordUndo: true });
    Blockly.common.setSelected?.(copy);
    return copy.startDrag(e);
  }
  drag() {} endDrag() {} revertDrag() {}
}
export const argument = (A, t) => ({ type: "m_arg", fields: { A }, extraState: { t } });
export const withArgs = (json, args) => ({ ...json, inputs: { ...Object.fromEntries(args.map(([n, t], i) => ["P_" + i, { block: argument(n, t) }])), ...json.inputs } });

function shape(b, args) {
  const now = JSON.stringify(args);
  if (b.shape_ === now) return;
  b.shape_ = now;
  quietly(() => {
    for (const i of [...b.inputList]) if (/^[PR]_/.test(i.name)) { i.connection?.targetBlock()?.dispose(false); b.removeInput(i.name); }
    const next = b.getInput("ADD") ? "ADD" : "DO", put = (name) => { if (b.getInput(next)) b.moveInputBefore(name, next); };
    args.forEach((_, i) => { if (i && i % 5 === 0) { b.appendEndRowInput("R_" + i); put("R_" + i); } b.appendValueInput("P_" + i); put("P_" + i); });      // many of them go on below
  });
}
function fill(b) {
  if (b.isInFlyout) return;
  ownArgs(b).forEach(([n, t], i) => {
    const input = b.getInput("P_" + i);
    if (!input) return;
    let chip = input.connection.targetBlock();
    if (!chip) quietly(() => { chip = Blockly.serialization.blocks.append(argument(n, t), b.workspace); input.connection.connect(chip.outputConnection); });
    if (!chip.pulls_) { chip.pulls_ = true; chip.setDeletable(false); chip.contextMenu = false; chip.setDragStrategy?.(new Pull(chip)); }
  });
}

// What a function gets ----------------------------------------------------------------------

function setParams(b, params) {
  const before = JSON.stringify(b.saveExtraState());
  b.params_ = params; shape(b, ownArgs(b)); fill(b);
  Blockly.Events.fire(new (Blockly.Events.get(Blockly.Events.BLOCK_CHANGE))(b, "mutation", null, before, JSON.stringify(b.saveExtraState())));
}
const clean = (name) => name.toLowerCase().trim().replace(/[^a-z0-9_]+/g, "_").replace(/^[^a-z]+|_+$/g, "");
async function editParam(b, old) {
  const params = b.params_, now = params.find((p) => p.n === old), split = (text) => old ? [text] : text.split(",").filter((t) => t.trim());
  const wrong = (text, { k }) => { const l = split(text).map(clean); return !l.length || l.includes("") ? "Give it a name that starts with a letter" : l.some((n) => RESERVED.test(n)) ? `“${l.find((n) => RESERVED.test(n))}” has a meaning of its own, choose another` : new Set(l).size < l.length || params.some((p) => p !== now && l.includes(p.n)) ? "It gets something with this name already" : k === "more" && (l.length > 1 || params.some((p) => p !== now && p.k === "more")) ? "Once is enough: it holds all there is" : ""; };
  let i = 1; while (params.some((p) => p.n === "value" + i)) i++;
  const v = await ask(old ? "Change what it gets" : "It also gets…", [{ key: "k", label: "What", value: now?.k || "number", options: Object.entries(KINDS).map(([k, x]) => [k, x[0]]) }, { key: "n", label: "Called", value: old || "value" + i, check: wrong, hint: old ? "It is a block that you can pull out and use inside." : "Any name you like. For several at once, put commas between them." }], old ? "Change it" : "Add it");
  if (!v || b.isDeadOrDying()) return;
  const names = split(v.n).map(clean), n = names[0];
  Blockly.Events.setGroup(true);
  if (now && n !== old) renameArg(b, old, n);
  setParams(b, now ? params.map((p) => p === now ? { n, k: v.k } : p) : [...params, ...names.map((n) => ({ n, k: v.k }))]);
  tend(b.workspace);
  Blockly.Events.setGroup(false);
  blip("place_wood", 1.3);
}
function renameArg(b, old, n) {
  for (const d of b.getDescendants(false)) {
    if (d.type === "m_arg" && !isChip(d) && d.getFieldValue("A") === old) d.setFieldValue(n, "A");
    if (d.type === "m_text" && d.getFieldValue("T").includes(`{${old}}`)) d.setFieldValue(d.getFieldValue("T").replaceAll(`{${old}}`, `{${n}}`), "T");
  }
  const name = b.getFieldValue("NAME");
  for (const c of b.workspace.getBlocksByType("m_call")) if (c.getFieldValue("F") === name) { const i = c.getInput("A_" + old); if (i) { i.name = "A_" + n; c.params_ = c.params_.map((p) => p.n === old ? { ...p, n } : p); } }
}
function editMenu(b, n, x, y) {
  const i = b.params_.findIndex((p) => p.n === n), move = (d) => () => { const l = [...b.params_]; [l[i], l[i + d]] = [l[i + d], l[i]]; setParams(b, l); tend(b.workspace); };
  menu(x, y, [["Change…", () => editParam(b, n), "pencil"], ...(i > 0 ? [["Move left", move(-1)]] : []), ...(i < b.params_.length - 1 ? [["Move right", move(1)]] : []), ["Take it away", () => { setParams(b, b.params_.filter((p) => p.n !== n)); tend(b.workspace); blip("remove"); }, "trash"]], `${labelOf(n)}: ${KINDS[b.params_[i]?.k]?.[0] || ""}`);
}
// What + offers: a name of one's own, everything at once, or what triggers are known to tell.
function addMenu(b, x, y) {
  const has = (n) => b.params_.some((p) => p.n === n), add = (list) => () => { Blockly.Events.setGroup(true); setParams(b, [...b.params_, ...list.filter((p) => !has(p.n)).map(({ n, k }) => ({ n, k }))]); tend(b.workspace); Blockly.Events.setGroup(false); blip("place_wood", 1.3); };
  const row = (n, about) => h("span.what", h("code", n), h("small", about)), place = ["x", "y", "z"].map((n) => ({ n, k: "whole" }));
  menu(x, y, [[row("A name of your own…", "As many as you like, each a number, a text, a player, or something else"), () => editParam(b), "plus"],
    ...(b.params_.some((p) => p.k === "more") ? [] : [[row("Everything else, by name", "Any number of values, called what you like where the function is used"), add([{ n: has("given") ? "given_too" : "given", k: "more" }]), "plus"]]), null,
    ...(has("player") ? [] : [[row("player", "Who it is about. Every trigger tells it"), add([{ n: "player", k: "player" }])]]), ...(["x", "y", "z"].every(has) ? [] : [[row("x, y, z", "Where it happens. Every trigger tells it"), add(place)]]),
    ...everyTold().filter((t) => !has(t.n)).map((t) => [row(t.n, `${t.about[0].toUpperCase() + t.about.slice(1)}. Told by: ${[...t.by].join(", ")}`), add([t])])], "It also gets…");
}
const PLUS = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" shape-rendering="crispEdges"><rect width="22" height="22" fill="#000" opacity=".28"/><path d="M9 4h4v5h5v4h-5v5H9v-5H4V9h5z" fill="#fff"/></svg>');

// Calls: a place for each thing the function gets --------------------------------------------

const START = { number: { type: "m_number", fields: { N: 0 } }, whole: { type: "m_number", fields: { N: 1 } }, text: { type: "m_text", fields: { T: "" } }, yes: { type: "m_bool", fields: { B: "true" } } };
const PICKED = { item: "diamond", block: "stone", mob: "zombie", effect: "speed", sound: "entity.experience_orb.pickup", particle: "flame" };
export const autoFor = (w, n) => ({ type: "m_auto", extraState: { w, n } });
const startOf = ({ n, k }) => PICKED[k] ? { type: "m_pick", fields: { V: PICKED[k], K: k } } : START[k] && !(n in ARGS && ARGS[n][1] === KINDS[k][1]) ? START[k] : autoFor(KINDS[k][1], n);
function shapeCall(b, params) {
  if (JSON.stringify(b.params_) === JSON.stringify(params)) return;
  quietly(() => {
    const kept = new Map(), kinds = new Map((b.params_ || []).map((p) => [p.n, p.k]));
    for (const i of [...b.inputList]) if (/^B_/.test(i.name)) b.removeInput(i.name); else if (/^A_/.test(i.name)) {
      const t = i.connection.targetBlock();
      if (t) { if (t.isShadow() && kinds.get(i.name.slice(2)) !== params.find((p) => "A_" + p.n === i.name)?.k) t.dispose(false); else { if (t.isShadow()) kept.set(i.name, { state: i.connection.getShadowState(true) }); else { t.outputConnection.disconnect(); kept.set(i.name, { block: t }); } } }
      i.connection.setShadowState(null); b.removeInput(i.name);
    }
    b.more_ ||= []; b.gives_ = params.some((p) => p.k === "more");
    let put = 0;
    for (const p of params) {
      if (p.k === "more") continue;
      if (put && put % 3 === 0) b.appendEndRowInput("B_" + put);
      put++;
      const name = "A_" + p.n, c = b.appendValueInput(name).appendField(labelOf(p.n, KINDS[p.k][1])).connection, type = KINDS[p.k][1];
      if (type !== "string") c.setCheck(type === "Player" || type === "Entity" ? ["Player", "Entity"] : CHECK[type]);
      const k = kept.get(name);
      c.setShadowState(k?.state || startOf(p));
      if (k?.block && !k.block.isDeadOrDying()) c.connect(k.block.outputConnection);      // does nothing when it no longer fits
    }
    b.params_ = params;
    shapeGiven(b);
  });
}
// The values with names of one's own that a call gives to a function that gets everything else.
function shapeGiven(b) {
  // What was in a place goes along to its new name, and comes back when taking it away is undone.
  const kept = new Map(), were = b.inputList.filter((i) => /^G_/.test(i.name)).map((i) => i.name.slice(2)), past = b.past_ ||= new Map();
  const renamed = were.length === b.more_.length ? new Map(were.map((n, i) => ["G_" + n, "G_" + b.more_[i]])) : new Map();
  for (const i of [...b.inputList]) if (/^H_/.test(i.name)) b.removeInput(i.name); else if (/^G_|^MORE$/.test(i.name)) {
    const c = i.connection, t = c?.targetBlock();
    if (t && !t.isShadow()) { t.outputConnection.disconnect(); kept.set(renamed.get(i.name) || i.name, t); } else if (t) { const s = c.getShadowState(true); past.set(i.name, s); kept.set(renamed.get(i.name) || i.name, s); }
    c?.setShadowState(null); b.removeInput(i.name);
  }
  if (!b.gives_) return;
  let put = b.params_.filter((p) => p.k !== "more").length;
  for (const n of b.more_) {
    if (put && put % 3 === 0) b.appendEndRowInput("H_" + put);
    put++;
    const label = new Blockly.FieldLabel(labelOf(n) + ":", "own-name"), c = b.appendValueInput("G_" + n).appendField(label).connection, k = kept.get("G_" + n) || past.get("G_" + n);
    label.setTooltip("Click to change"); label.CLICKABLE = true; label.isClickable = () => true; label.showEditor_ = () => givenMenu(b, n, label);
    c.setShadowState(k && !k.outputConnection ? k : START.text);
    if (k?.outputConnection && !k.isDeadOrDying()) c.connect(k.outputConnection);
  }
  b.appendDummyInput("MORE").appendField(new Blockly.FieldImage(PLUS, 22, 22, "Give something more", () => !b.isInFlyout && nameGiven(b)));
}
function setGiven(b, more) {
  const before = JSON.stringify(b.saveExtraState());
  quietly(() => { b.more_ = more; shapeGiven(b); });
  Blockly.Events.fire(new (Blockly.Events.get(Blockly.Events.BLOCK_CHANGE))(b, "mutation", null, before, JSON.stringify(b.saveExtraState())));
}
async function nameGiven(b, old) {
  let i = 1; while (b.more_.includes("value" + i)) i++;
  const split = (text) => old ? [text] : text.split(",").filter((t) => t.trim());
  const v = await ask(old ? "Call it something else" : "Give something more", [{ key: "n", label: "Called", value: old || "value" + i, hint: old ? "The function finds it under this name." : "The function finds it under this name. For several at once, put commas between them.", check: (t) => { const l = split(t).map(clean); return !l.length || l.includes("") ? "Give it a name that starts with a letter" : new Set(l).size < l.length || l.some((n) => n !== old && (b.more_.includes(n) || b.params_.some((p) => p.n === n && p.k !== "more"))) ? "It gets something with this name already" : ""; } }], old ? "Change it" : "Add it");
  if (!v || b.isDeadOrDying()) return;
  const names = split(v.n).map(clean);
  setGiven(b, old ? b.more_.map((n) => n === old ? names[0] : n) : [...b.more_, ...names]);
  blip("place_wood", 1.3);
}
function givenMenu(b, n, label) {
  if (b.isInFlyout) return;
  const r = label.getSvgRoot().getBoundingClientRect();
  menu(r.x, r.bottom + 6, [["Call it something else…", () => nameGiven(b, n), "pencil"], ["Take it away", () => { setGiven(b, b.more_.filter((x) => x !== n)); blip("remove"); }, "trash"]], labelOf(n));
}

// Empty places say what is meant ---------------------------------------------------------------

function autoText(b) {
  const parent = b.getParent(), known = parent && !b.isInFlyout ? knownAt(parent) : null, free = !known || !HATS.includes(b.getRootBlock().type), has = (n) => free || known.has(n), n = b.arg_;
  if (n && ARGS[n] && !["player", "entity", "place", "world", "stack"].includes(n)) return known?.has(n) || free ? ARGS[n][0] : ["x", "y", "z"].includes(n) && has("place") ? `the place's ${n}` : ["x", "y", "z"].includes(n) && has("player") ? `the player's ${n}` : `which ${n}?`;
  switch (b.want_) {
    case "Player": return has("player") ? "the player" : "which player?";
    case "Entity": return !free && known.has("entity") ? "the creature" : has("player") ? "the player" : "which creature?";
    case "Place": return !free && known.has("place") ? "the place" : has("player") ? "the player's place" : has("x") ? "this place" : "which place?";
    case "World": return "this world";
    case "Stack": return !free && known.has("stack") ? "the item in hand" : has("player") ? "the item held" : "which item?";
  }
  return "nothing";
}

// Everything that follows from a change somewhere else, brought up to date.
export function tend(ws) {
  for (const type of HATS) for (const b of ws.getBlocksByType(type)) { shape(b, ownArgs(b)); fill(b); }
  const functions = new Map(ws.getBlocksByType("m_function").map((b) => [b.getFieldValue("NAME"), b.params_]));
  for (const b of ws.getBlocksByType("m_call")) { const p = functions.get(b.getFieldValue("F")); if (p) shapeCall(b, p.map((x) => ({ ...x }))); }
  // A function further down was not there yet when the block that calls it was read.
  for (const b of ws.getAllBlocks(false)) for (const key of ["F", "handler"]) { const f = b.getField(key), now = f?.getOptions && f.getOptions(false).find((o) => o[1] === f.getValue()); if (now && now[0] !== f.getText()) quietly(() => { f.doValueUpdate_(f.getValue()); f.forceRerender(); }); }
  for (const b of ws.getBlocksByType("m_arg")) {
    const t = isChip(b) ? ownArgs(homeOf(b)).find(([n]) => n === b.getFieldValue("A"))?.[1] : knownAt(b).get(b.getFieldValue("A"));
    if (t && t !== b.kind_) { b.kind_ = t; quietly(() => b.setOutput(true, CHECK[t])); b.getField("A").forceRerender?.(); }
  }
  quietly(() => { for (const b of ws.getBlocksByType("m_auto")) { const t = autoText(b); if (b.getFieldValue("T") !== t) b.setFieldValue(t, "T"); } });
}
export function renamed(ws, old, now) {                  // a function got another name: those that call it follow
  for (const b of ws.getAllBlocks(false)) for (const f of ["F", "handler"]) if (b.type !== "m_function" && b.getField(f) && b.getFieldValue(f) === old) b.setFieldValue(now, f);
}

// Reading and writing -----------------------------------------------------------------------

const walk = (blocks, f) => { for (const b of blocks || []) for (let x = b; x; x = x.next?.block) { f(x); for (const i of Object.values(x.inputs || {})) walk([i.block, i.shadow].filter(Boolean), f); if (x.next?.shadow) walk([x.next.shadow], f); } };
export function modern(script) {                         // scripts of older versions
  const s = JSON.parse(JSON.stringify(script || {}));
  walk(s.blocks?.blocks, (b) => {
    if (b.type === "m_function" && !b.extraState) { b.extraState = { params: (SIGNATURES[b.fields?.S]?.[1] || SIGNATURES.full[1]).map(([n, t]) => ({ n, k: kindOf(t) })) }; delete b.fields?.S; }
    if (b.type === "m_command_arg") b.type = "m_arg";
  });
  return s;
}
export function load(script, ws) { Blockly.serialization.workspaces.load(modern(script), ws); }
export function save(ws) {                               // without what is drawn again anyway
  const s = Blockly.serialization.workspaces.save(ws);
  walk(s.blocks?.blocks, (b) => {
    for (const [k, i] of Object.entries(b.inputs || {})) { if (i.shadow?.type === "m_auto") delete i.shadow; if (/^P_/.test(k) || !i.block && !i.shadow) delete b.inputs[k]; }
    if (b.inputs && !Object.keys(b.inputs).length) delete b.inputs;
  });
  return s;
}

export function defineParts(B) {
  B.fieldRegistry.register("m_argument", field(B));
  class Checker extends B.ConnectionChecker {            // nothing can take the place of an argument on its block
    doTypeChecks(a, b) { for (const c of [a, b]) if (/^P_/.test(c.getParentInput?.()?.name || "") && (c === a ? b : a).getSourceBlock().type !== "m_arg") return false; return super.doTypeChecks(a, b); }
    doDragChecks(a, b, d) { return ![a, b].some((c) => /^P_/.test(c.getParentInput?.()?.name || "")) && super.doDragChecks(a, b, d); }
  }
  B.registry.register(B.registry.Type.CONNECTION_CHECKER, "modmancer", Checker);
}
// After the blocks are defined: Blockly lets no extension keep more about a block than its fields.
export function attach(B) {
  const more = (types, f) => { for (const t of types) { const init = B.Blocks[t].init; B.Blocks[t].init = function () { init.call(this); f.call(this); }; } };
  more(["m_arg"], function () {
    this.kind_ = ARGS[this.getFieldValue("A")]?.[1] || "string";
    this.saveExtraState = () => ({ t: this.kind_ });
    this.loadExtraState = (s) => { this.kind_ = s.t || this.kind_; this.setOutput(true, CHECK[this.kind_]); };
    this.setOutput(true, CHECK[this.kind_]);
    this.setTooltip(() => (Object.values(KINDS).find((k) => k[1] === this.kind_)?.[0] || "") + (isChip(this) ? ". Pull it out to use it" : ""));
  });
  more(["m_auto"], function () { this.saveExtraState = () => ({ w: this.want_, n: this.arg_ }); this.loadExtraState = (s) => { this.want_ = s.w; this.arg_ = s.n; this.setFieldValue(autoText(this), "T"); }; });
  more(HATS, function () {
    const watch = (f, args) => this.getField(f)?.setValidator((v) => { shape(this, args(v)); return v; });
    if (this.type === "m_event") watch("E", (v) => EVENTS[v]?.[1] || []);
    if (this.type === "m_value") watch("S", (v) => v === "player" ? [["player", "Player"]] : []);
    if (this.type === "m_command") watch("U", (v) => [["player", "Player"], ...commandArgs(v).filter(([a]) => a !== "player")]);
    if (this.type === "m_count") this.getField("NAME").setValidator((v) => { const n = clean(v) || null; if (n) shape(this, [[n, "int"]]); return n; });
    if (this.type === "m_function") {
      this.params_ = [];
      this.saveExtraState = () => ({ params: this.params_ });
      this.loadExtraState = (s) => { this.params_ = s.params || []; shape(this, ownArgs(this)); };
      this.getInput("ADD").appendField(new B.FieldImage(PLUS, 22, 22, "Add something it gets", (f) => { if (this.isInFlyout) return; const r = f.getSvgRoot().getBoundingClientRect(); addMenu(this, r.x, r.bottom + 6); }));
    }
    shape(this, ownArgs(this));
  });
  more(["m_call"], function () { this.params_ = []; this.more_ = []; this.saveExtraState = () => this.params_.length ? { params: this.params_, ...(this.more_.length ? { more: this.more_ } : {}) } : null; this.loadExtraState = (s) => { this.more_ = s.more || []; if (JSON.stringify(this.params_) === JSON.stringify(s.params || [])) quietly(() => shapeGiven(this)); else shapeCall(this, s.params || []); }; });
  more(["m_event"], function () { this.setTooltip(() => { const l = EVENTS[this.getFieldValue("E")]?.[1] || []; return l.length ? "Tells " + l.map(([n, t]) => labelOf(n, t)).join(", ") + ". Pull them out to use them" : "Tells nothing more: it is not about anyone. Use “for every player” to reach players"; }); });
}
export { HATS };
