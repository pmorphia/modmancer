// How script blocks behave: the arguments that a "when" or a function shows as blocks to pull out,
// the places for them where a function is called, and the words that say what an empty place means.
import { app, ask, menu, h, blip } from "./util.js";
import { ARGS, EVENTS, SIGNATURES, KINDS, ownArgs, commandArgs, kindOf, labelOf } from "./generate.js";

const CHECK = { int: "Number", double: "Number", string: "String", bool: "Boolean", Player: "Player", Entity: "Entity", Place: "Place", World: "World", Stack: "Stack" };
const HATS = ["m_event", "m_function", "m_value", "m_command", "m_key", "m_used", "m_each_player", "m_count"];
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
    for (const i of [...b.inputList]) if (/^P_/.test(i.name)) { i.connection.targetBlock()?.dispose(false); b.removeInput(i.name); }
    args.forEach((_, i) => { b.appendValueInput("P_" + i); const next = b.getInput("ADD") ? "ADD" : "DO"; if (b.getInput(next)) b.moveInputBefore("P_" + i, next); });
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
  const params = b.params_, now = params.find((p) => p.n === old), wrong = (n) => !clean(n) ? "Give it a name that starts with a letter" : RESERVED.test(clean(n)) ? "This word has a meaning of its own, choose another" : params.some((p) => p !== now && p.n === clean(n)) ? "It gets something with this name already" : "";
  let i = 1; while (params.some((p) => p.n === "value" + i)) i++;
  const v = await ask(old ? "Change what it gets" : "It also gets…", [{ key: "k", label: "What", value: now?.k || "number", options: Object.entries(KINDS).map(([k, x]) => [k, x[0]]) }, { key: "n", label: "Called", value: old || "value" + i, check: wrong, hint: "It becomes a block that you can pull out and use inside." }], old ? "Change it" : "Add it");
  if (!v || b.isDeadOrDying()) return;
  const n = clean(v.n);
  Blockly.Events.setGroup(true);
  if (now && n !== old) renameArg(b, old, n);
  setParams(b, now ? params.map((p) => p === now ? { n, k: v.k } : p) : [...params, { n, k: v.k }]);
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
    for (const i of [...b.inputList]) if (/^A_/.test(i.name)) {
      const t = i.connection.targetBlock();
      if (t) { if (t.isShadow() && kinds.get(i.name.slice(2)) !== params.find((p) => "A_" + p.n === i.name)?.k) t.dispose(false); else { if (t.isShadow()) kept.set(i.name, { state: i.connection.getShadowState(true) }); else { t.outputConnection.disconnect(); kept.set(i.name, { block: t }); } } }
      i.connection.setShadowState(null); b.removeInput(i.name);
    }
    for (const p of params) {
      const name = "A_" + p.n, c = b.appendValueInput(name).appendField(labelOf(p.n, KINDS[p.k][1])).connection, type = KINDS[p.k][1];
      if (type !== "string") c.setCheck(type === "Player" || type === "Entity" ? ["Player", "Entity"] : CHECK[type]);
      const k = kept.get(name);
      c.setShadowState(k?.state || startOf(p));
      if (k?.block && !k.block.isDeadOrDying()) c.connect(k.block.outputConnection);      // does nothing when it no longer fits
    }
    b.params_ = params;
  });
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
      this.getInput("ADD").appendField(new B.FieldImage(PLUS, 22, 22, "Add something it gets", () => !this.isInFlyout && editParam(this)));
    }
    shape(this, ownArgs(this));
  });
  more(["m_call"], function () { this.params_ = []; this.saveExtraState = () => this.params_.length ? { params: this.params_ } : null; this.loadExtraState = (s) => shapeCall(this, s.params || []); });
}
export { HATS };
