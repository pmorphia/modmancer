// Scripts made of blocks. The blocks for Flint's functions come from Flint's own reference, so
// a new version of Flint brings its new functions along.
import { app, api, $, h, icon, on, emit, toast, ask, confirm, debounce, animate, cascade, menu, pretty, blip, setSetting } from "./util.js";
import * as mc from "./mc.js";
import { choose as choosePicture } from "./panels.js";
import { TYPES } from "./components.js";
import { save as saveScene } from "./editor.js";
import { editVariable } from "./vars.js";
import { codeEditor } from "./code.js";
import { generate, EVENTS, ownArgs, labelOf } from "./generate.js";
import { defineParts, attach, tend, load, save, modern, renamed, withArgs, argument, autoFor, HATS } from "./blocks.js";

const view = $("#view-scripts");
let workspace = null, broken = false, open = null, code = null, functions = null, toolbox, loading = false;

const CHECKS = { int: "Number", double: "Number", string: "String", bool: "Boolean", Player: ["Player", "Entity"], Entity: ["Entity", "Player"], Place: ["Place"], World: ["World"], Stack: ["Stack"], Menu: ["Menu"] };
const OUTPUT = { int: "Number", double: "Number", string: "String", bool: "Boolean", Player: "Player", Entity: "Entity", Place: "Place", World: "World", Stack: "Stack", Menu: "Menu" };
const COLORS = { Variables: "#6d5fb0", When: "#c2622f", Do: "#b88a1b", Values: "#3e8272", "Remember": "#a24c63", Scene: "#2f8d7a", "Commands and keys": "#7a6a52", Messages: "#3b7ea3", Players: "#5a72b5", "Items and inventories": "#8a6a2c", Menus: "#7b5ea0", "Entities (players too)": "#a3503a", "Worlds and blocks": "#4f8a41", "Saved values and settings": "#a24c63", Text: "#5d7f33", "Server and utilities": "#6a7378", "Events and time": "#c2622f" };
// How a function reads as a block; the others show their name and parameters.
const SAY = {
  tell: "tell %player %message", broadcast: "tell everyone %message", actionbar: "above the hotbar of %player show %message", title: "show %player the title %title and %subtitle for %seconds s", sidebar: "list for %player titled %title with %lines", bossbar: "bar for %player named %name text %text filled %filled %color", remove_bossbar: "remove the bar %name from %player", hud: "on the screen of %player put %text at %x %y named %name",
  run: "run the game command %command", run_as: "as %player run %command", kick: "disconnect %player because %reason", gamemode: "game mode of %player", set_gamemode: "set %player to %mode mode", food: "hunger of %player", set_food: "set hunger of %player to %food", level: "level of %player", add_levels: "give %player %levels levels", add_xp: "give %player %points experience", allow_flight: "let %player fly %allowed", play_sound: "play %sound to %player loud %volume pitch %pitch", is_op: "%player is an operator", uuid: "id of %player", player: "player named %name", player_count: "players online", player_at: "player number %index", is_online: "%name is online", each_player: "for every player call %handler with %data", ping: "delay of %player",
  stack: "%count × %item", give: "give %player %count × %item", give_stack: "give %player %stack", count_item: "how many %item %player has", take: "take %count × %item from %player", clear_inventory: "empty the inventory of %player", held: "what %player holds", item_id: "kind of %stack", count: "how many in %stack", set_count: "make %stack be %count", rename: "name %stack %name", set_lore: "write under %stack %lines", set_glint: "make %stack shine %shine",
  menu: "menu titled %title with %rows rows", button: "in %menu slot %slot put %stack calls %handler with %data", open: "show %player %menu", close: "close the menu of %player", name: "name of %entity", kind: "kind of %entity", same: "%a is %b", is_player: "%entity is a player", as_player: "%entity as a player", x: "x of %entity", y: "y of %entity", z: "z of %entity", yaw: "direction of %entity", pitch: "how far down %entity looks", distance: "distance from %a to %b", world: "world of %entity", place_of: "place of %entity", teleport: "move %entity to x %x y %y z %z", teleport_to: "move %entity to %place", launch: "throw %entity east %x up %y south %z", dash: "dash %entity forward %speed up %up", health: "health of %entity", max_health: "most health of %entity", set_health: "set health of %entity to %health", heal: "heal %entity", damage: "hurt %entity by %amount", kill: "kill %entity", remove: "remove %entity", burn: "burn %entity for %seconds s", effect: "give %entity the effect %effect for %seconds s level %level", has_effect: "%entity has the effect %effect", clear_effects: "clear effects of %entity", set_glowing: "make %entity glow %glowing", set_name: "name %entity %name", is_sneaking: "%entity sneaks", is_sprinting: "%entity sprints", is_on_ground: "%entity is on the ground", sees_block: "%entity sees a block within %reach", looking_at: "where %entity looks within %reach", each_near: "for creatures within %radius of %entity call %handler with %data",
  overworld: "the overworld", world_named: "world called %name", world_id: "id of %world", world_spawn: "starting point of %world", place: "place in %world at x %x y %y z %z", offset: "%place moved east %x up %y south %z", surface: "ground above %place", place_x: "x of %place", place_y: "y of %place", place_z: "z of %place", place_world: "world of %place", block_at: "block at %place", set_block: "put %block at %place", break_block: "break the block at %place drops %drops", fill: "fill from %from to %to with %block", spawn: "spawn %kind at %place", drop: "drop %stack at %place", explode: "explode at %place power %power breaks blocks %breaks", lightning: "lightning at %place", particles: "%count × %particle at %place spread %spread", sound: "play %sound at %place loud %volume pitch %pitch", time: "time in %world", set_time: "set time in %world to %time", is_raining: "it rains in %world", set_weather: "make weather in %world %weather", seed: "seed of %world",
  random_int: "random whole number %low to %high", random_number: "random number %low to %high", chance: "chance of %chance out of 1", pick: "one of %choices at random", pretty: "%id as people read it", log: "write in the log %message", warn: "warn in the log %message", ready: "%player may do %name again, every %seconds s", tick: "ticks since the start",
};
const CHOICES = { mode: ["survival", "creative", "adventure", "spectator"], weather: ["clear", "rain", "thunder"], color: ["purple", "pink", "blue", "red", "green", "yellow", "white"] };
const PICKS = { item: "item", block: "block", effect: "effect", particle: "particle", sound: "sound", kind: "mob" };
const FIRST = { item: "diamond", block: "stone", effect: "speed", particle: "flame", sound: "entity.experience_orb.pickup", mob: "zombie" };
const SKIP = new Set(["on", "after", "every", "cancel", "command", "key", "item", "food_item", "tool", "block", "when_used", "stop_server", "is_development"]);

function readApi(text) {
  const found = new Map(), groups = new Map();
  let group = "";
  for (const piece of text.split(/^(?=##+ )/m)) {
    const head = piece.match(/^(##+) (.*)/);
    if (!head) continue;
    if (head[1] === "##") { group = head[2].trim(); continue; }
    const m = piece.match(/```flywheel\n(\w+)\((.*?)\)(?: returns (\w+))?\n```\s*([\s\S]*)/);
    if (!m || SKIP.has(m[1]) || group === "Tests" || /setting_/.test(m[1])) continue;
    const params = m[2] ? m[2].split(/,\s*(?=[A-Za-z]+ \w+)/).map((p) => { const q = p.match(/^(\w+) (\w+)(?: = (.*))?$/); return { type: q[1], name: q[2], value: q[3], handler: q[2] === "handler", choices: CHOICES[q[2]] }; }) : [];
    const f = { name: m[1], params, returns: m[3], doc: m[4].replace(/`/g, "").replace(/\s+/g, " ").trim(), group };
    found.set("flint_" + f.name, f);
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push("flint_" + f.name);
  }
  return { found, groups };
}

const shadow = (type, fields) => ({ shadow: { type, fields } });
function shadowOf(p, f) {
  if (PICKS[p.name] && p.type === "string" && !["kind"].includes(p.name) || (p.name === "kind" && f.name === "spawn")) return shadow("m_pick", { V: FIRST[PICKS[p.name]], K: PICKS[p.name] });
  const given = p.value && p.value !== "null" ? p.value.replace(/^"|"$/g, "") : "";
  if (p.type === "string") return shadow("m_text", { T: given || { message: "Hello!", title: "Hello!", lines: "one\\ntwo", name: f.name === "world_named" ? "overworld" : "name", time: "day", choices: "red|green|blue", command: "say hello" }[p.name] || "" });
  if (p.type === "bool") return shadow("m_bool", { B: given || "true" });
  if (p.type === "int" || p.type === "double") return shadow("m_number", { N: Number(given || { amount: 4, seconds: 3, radius: 10, high: 6, low: 1, chance: 0.5, rows: 3, speed: 1.5, levels: 1, points: 10, health: 20, food: 20, filled: 1 }[p.name] || 0) });
  return null;
}

let needed = {};                           // what the script being opened chooses in its lists
function need(script) {
  needed = {};
  const add = (key, value) => { if (typeof value === "string" && value) (needed[key] ||= new Set()).add(value); };
  JSON.stringify(script, (key, value) => {
    if (/^m_var/.test(value?.type)) add("V", value.fields?.V); else if (["F", "C", "handler"].includes(key)) add(key, value);
    return value;
  });
}

function define(B) {
  // A field that opens the picker with pictures.
  class Pick extends B.Field {
    constructor(value) { super(value ?? "stone"); this.SERIALIZABLE = true; this.EDITABLE = true; this.CURSOR = "pointer"; }
    static fromJson(o) { return new Pick(o.value); }
    getText_() { const k = this.getSourceBlock()?.getFieldValue("K"); return k === "sound" ? String(this.getValue()) : mc.nameOf(String(this.getValue())); }
    showEditor_() { const r = this.getSvgRoot().getBoundingClientRect(); choosePicture(this.getSourceBlock().getFieldValue("K") || this.kind || "item", r.x, r.bottom + 6, (v) => this.setValue(v)); }
  }
  class PickItem extends Pick { constructor(v) { super(v); this.kind = "item"; } static fromJson(o) { return new PickItem(o.value); } }
  class Hidden extends B.FieldLabelSerializable { constructor(v) { super(v); this.SERIALIZABLE = true; } static fromJson(o) { return new Hidden(o.text); } initView() { super.initView(); } getText() { return ""; } }
  B.fieldRegistry.register("m_pick", Pick); B.fieldRegistry.register("m_pick_item", PickItem); B.fieldRegistry.register("m_hidden", Hidden);

  defineParts(B);
  const value = (name, check) => ({ type: "input_value", name, check }), drop = (name, options) => ({ type: "field_dropdown", name, options }), doing = { type: "input_statement", name: "DO" };
  const hat = (type, message0, args0, tooltip) => ({ type, message0, args0, message1: "%1", args1: [doing], style: "s_When", tooltip, inputsInline: true });
  const step = (type, message0, args0, group, more = {}) => ({ type, message0, args0, previousStatement: null, nextStatement: null, inputsInline: true, style: "s_" + group, ...more });
  const out = (type, message0, args0, output, group, more = {}) => ({ type, message0, args0, output, inputsInline: true, style: "s_" + group, ...more });
  const kept = (name, type) => ({ type: "field_variable", name, variable: { Number: "score", String: "word", Boolean: "open", Player: "winner", Place: "home" }[type], variableTypes: [type], defaultType: type });
  B.defineBlocksWithJsonArray([
    hat("m_event", "when %1", [drop("E", Object.entries(EVENTS).map(([k, e]) => [e[0], k]))]),
    { type: "m_function", message0: "function %1 gets %2", args0: [{ type: "field_input", name: "NAME", text: "my_function" }, { type: "input_dummy", name: "X" }], message1: "%1", args1: [{ type: "input_dummy", name: "ADD" }], message2: "%1", args2: [doing], style: "s_Scene", inputsInline: true, tooltip: "Does what is inside when it is called: by a component in the scene, through a wire, or by “call”. Press + for something more it gets; each becomes a block that you can pull out." },
    { type: "m_value", message0: "value %1 for %2", args0: [{ type: "field_input", name: "NAME", text: "my_value" }, drop("S", [["the player", "player"], ["everyone", "none"]])], message1: "%1", args1: [doing], message2: "is %1", args2: [value("V")], style: "s_Variables", inputsInline: true, tooltip: "Works something out. Write {its name} in any text or property of the scene, or drag it onto one." },
    out("m_choose", "%1 if %2 otherwise %3", [value("A"), value("C", "Boolean"), value("B")], null, "Values"),
    out("m_var", "variable %1", [{ type: "input_dummy", name: "X" }], null, "Variables", { extensions: ["m_shared"], tooltip: "A variable from the Variables page of the editor. In a text, write {its name}." }),
    step("m_var_set", "set variable %1 to %2", [{ type: "input_dummy", name: "X" }, value("A")], "Variables", { extensions: ["m_shared"] }), step("m_var_add", "add %2 to variable %1", [{ type: "input_dummy", name: "X" }, value("A", "Number")], "Variables", { extensions: ["m_shared"] }),
    hat("m_command", "when a player types / %1 only operators %2", [{ type: "field_input", name: "U", text: "gift <who:player> <amount:int>" }, { type: "field_checkbox", name: "OP", checked: false }], "Parts in < > are what the player fills in: a name, a colon, and int, number, bool, word, text, player, item, block, or place. Each becomes a block that you can pull out."),
    hat("m_key", "when a player presses %1", [{ type: "field_input", name: "K", text: "r" }]), hat("m_every", "every %1 seconds", [{ type: "field_number", name: "N", value: 5, min: 0.05 }]), hat("m_used", "when a player right-clicks with %1", [{ type: "m_pick_item", name: "I", value: "stick" }]),
    { ...step("m_if", "if %1", [value("C", "Boolean")], "Do"), message1: "%1", args1: [doing] }, { ...step("m_if_else", "if %1", [value("C", "Boolean")], "Do"), message1: "%1", args1: [doing], message2: "otherwise", message3: "%1", args3: [{ type: "input_statement", name: "ELSE" }] },
    { ...step("m_repeat", "repeat %1 times", [value("N", "Number")], "Do"), message1: "%1", args1: [doing] }, { ...step("m_each_player", "for every player", [], "Do"), message1: "%1", args1: [doing] },
    { ...step("m_count", "count %1 from %2 to %3", [{ type: "field_input", name: "NAME", text: "number" }, value("A", "Number"), value("B", "Number")], "Do"), message1: "%1", args1: [doing], tooltip: "Does what is inside once for each number." }, { ...step("m_while", "repeat while %1", [value("C", "Boolean")], "Do"), message1: "%1", args1: [doing], tooltip: "At most 1000 times, so that the game cannot hang." },
    { type: "m_break", message0: "leave the loop", previousStatement: null, style: "s_Do" }, { type: "m_stop", message0: "stop here", previousStatement: null, style: "s_Do", tooltip: "Nothing below or after this happens any more." },
    { ...step("m_wait", "after %1 seconds", [value("S", "Number")], "Do"), message1: "%1", args1: [doing], tooltip: "What is inside happens later; what is below happens at once." },
    { type: "m_cancel", message0: "stop it from happening", previousStatement: null, style: "s_Do" }, out("m_given", "given %1, or else %2", [{ type: "field_input", name: "N", text: "name" }, value("E")], null, "Scene", { tooltip: "Something the function was given under this name: by the trigger, by the wire, or by “call”. Works where a text, a number, or yes or no is wanted." }), out("m_has_given", "was given %1", [{ type: "field_input", name: "N", text: "name" }], "Boolean", "Scene", { tooltip: "Whether there is something with this name." }),
    { ...step("m_each_given", "for each thing given", [], "Scene"), message1: "%1", args1: [doing], tooltip: "Does what is inside once for each value the function was given, with its name." }, step("m_call", "call %1", [{ type: "input_dummy", name: "X" }], "Scene", { extensions: ["m_functions"] }),
    step("m_signal", "tell %1", [{ type: "input_dummy", name: "X" }], "Scene", { extensions: ["m_components"] }),
    out("m_number", "%1", [{ type: "field_number", name: "N", value: 0 }], "Number", "Values"), out("m_text", "“%1”", [{ type: "field_input", name: "T", text: "" }], "String", "Text"), out("m_pick", "%1%2", [{ type: "m_pick", name: "V", value: "stone" }, { type: "m_hidden", name: "K", text: "item" }], "String", "Worlds and blocks"),
    out("m_bool", "%1", [drop("B", [["yes", "true"], ["no", "false"]])], "Boolean", "Values"), out("m_arg", "%1", [{ type: "m_argument", name: "A", value: "player" }], null, "When"), out("m_auto", "%1", [{ type: "field_label_serializable", name: "T", text: "" }], null, "Empty"),
    out("m_math", "%1 %2 %3", [value("A", "Number"), drop("O", [["+", "+"], ["−", "-"], ["×", "*"], ["÷", "/"], ["remainder of ÷", "%"]]), value("B", "Number")], "Number", "Values"), out("m_round", "round %1", [value("A", "Number")], "Number", "Values"),
    out("m_compare", "%1 %2 %3", [value("A"), drop("O", [["=", "=="], ["≠", "!="], ["<", "<"], ["≤", "<="], [">", ">"], ["≥", ">="]]), value("B")], "Boolean", "Values"), out("m_logic", "%1 %2 %3", [value("A", "Boolean"), drop("O", [["and", "and"], ["or", "or"]]), value("B", "Boolean")], "Boolean", "Values"), out("m_not", "not %1", [value("A", "Boolean")], "Boolean", "Values"),
    out("m_larger", "the %1 of %2 and %3", [drop("O", [["larger", ">"], ["smaller", "<"]]), value("A", "Number"), value("B", "Number")], "Number", "Values"), out("m_between", "%1 is from %2 to %3", [value("N", "Number"), value("A", "Number"), value("B", "Number")], "Boolean", "Values"),
    out("m_length", "length of %1", [value("A")], "Number", "Text"), out("m_contains", "%1 contains %2", [value("A"), value("B")], "Boolean", "Text"), out("m_case", "%1 in %2 letters", [value("A"), drop("O", [["capital", "upper"], ["small", "lower"]])], "String", "Text"),
    out("m_holds", "%1 holds %2", [value("P", CHECKS.Player), value("I")], "Boolean", "Items and inventories", { extensions: ["m_empty"] }), out("m_is_kind", "%1 is a %2", [value("E", CHECKS.Entity), value("I")], "Boolean", "Entities (players too)", { extensions: ["m_empty"] }),
    out("m_join", "join %1 %2", [value("A"), value("B")], "String", "Text"),
    ...[["number", "Number"], ["text", "String"], ["bool", "Boolean"], ["player", "Player"], ["place", "Place"]].flatMap(([n, t]) => [out("m_get_" + n, "%1", [kept("V", t)], t, "Remember"), step("m_set_" + n, "set %1 to %2", [kept("V", t), value("A", t === "Player" ? CHECKS.Player : t)], "Remember", /^P/.test(t) ? { extensions: ["m_empty"] } : {})]), step("m_change", "add %2 to %1", [kept("V", "Number"), value("A", "Number")], "Remember"),
    out("m_saved", "saved %1 of %2", [{ type: "field_input", name: "K", text: "coins" }, value("P", CHECKS.Player)], "Number", "Remember", { tooltip: "A number kept for each player, also when the game is closed.", extensions: ["m_empty"] }), step("m_save", "set saved %1 of %2 to %3", [{ type: "field_input", name: "K", text: "coins" }, value("P", CHECKS.Player), value("A", "Number")], "Remember", { extensions: ["m_empty"] }), step("m_add", "add %3 to saved %1 of %2", [{ type: "field_input", name: "K", text: "coins" }, value("P", CHECKS.Player), value("A", "Number")], "Remember", { extensions: ["m_empty"] }),
  ]);
  attach(B);
  const names = () => { const l = (workspace?.getBlocksByType("m_function") || []).map((b) => b.getFieldValue("NAME")); return l.length ? l.map((n) => [n, n]) : [["no function yet", ""]]; };
  // A choice that is not there any more stays what it was, and says so.
  const free = (options, key) => function () { const list = options.call(this), now = this?.getValue?.(); for (const v of [now, ...(needed[key] || [])]) if (v && !list.some((o) => o[1] === v)) list.push([v + " (gone)", v]); return list; };
  B.Extensions.register("m_functions", function () { this.getInput("X").appendField(new B.FieldDropdown(free(names, "F")), "F"); });
  B.Extensions.register("m_shared", function () { this.getInput("X").appendField(new B.FieldDropdown(free(() => { const l = (app.scene?.variables || []).filter((v) => this.type !== "m_var_add" || v.type === "number"); return l.length ? l.map((v) => [v.name, v.name]) : [["no variable yet", ""]]; }, "V")), "V"); });
  B.Extensions.register("m_components", function () { this.getInput("X").appendField(new B.FieldDropdown(free(() => { const l = (app.scene?.components || []).flatMap((c) => Object.entries(TYPES[c.type].in).map(([a, t]) => [`${c.name}: ${t}`, `${c.id}.${a}`])); return l.length ? l : [["no component to tell", ""]]; }, "C")), "C"); });
  // What an empty place means is written in it.
  B.Extensions.register("m_empty", function () {
    const put = (n, w) => this.getInput(n)?.connection?.setShadowState(autoFor(w)), f = functions.found.get(this.type);
    if (f) for (const p of f.params) { if (["Player", "Entity", "Place", "World", "Stack"].includes(p.type)) put(p.name, p.type); }
    else { put("P", "Player"); put("E", "Entity"); if (this.type === "m_set_player") put("A", "Player"); if (this.type === "m_set_place") put("A", "Place"); }
  });

  const list = [];
  for (const [type, f] of functions.found) {
    let words = SAY[f.name];
    if (!words || f.params.some((p) => !words.includes("%" + p.name))) words = pretty(f.name).toLowerCase() + f.params.map((p) => ` ${p.name} %${p.name}`).join("");
    const order = [...words.matchAll(/%(\w+)/g)].map((m) => f.params.find((p) => p.name === m[1])).filter(Boolean);
    let i = 0;
    const message0 = words.replace(/%(\w+)/g, () => `%${++i}`);
    const args0 = order.map((p) => p.handler ? { type: "input_dummy", name: "H" } : p.choices ? drop(p.name, p.choices.map((c) => [c, c])) : value(p.name, p.type === "string" ? null : CHECKS[p.type]));
    const d = { type, message0, args0, inputsInline: true, style: "s_" + f.group, tooltip: f.doc };
    if (f.returns) d.output = OUTPUT[f.returns]; else d.previousStatement = d.nextStatement = null;
    if (order.some((p) => p.handler)) B.Extensions.isRegistered?.("m_handler") || B.Extensions.register("m_handler", function () { this.getInput("H").appendField(new B.FieldDropdown(free(names, "handler")), "handler"); });
    d.extensions = [...(order.some((p) => p.handler) ? ["m_handler"] : []), "m_empty"];
    list.push(d);
  }
  B.defineBlocksWithJsonArray(list);

  const auto = (type) => { const f = functions.found.get(type), inputs = {}; for (const p of f.params) if (!p.handler && !p.choices) { const s = shadowOf(p, f); if (s) inputs[p.name] = s; } return { kind: "block", type, inputs }; };
  const block = (type, inputs = {}, fields) => ({ kind: "block", type, inputs, fields }), number = (N) => shadow("m_number", { N }), words = (T) => shadow("m_text", { T });
  const probe = (type, fields, params_) => ownArgs({ type, params_, getFieldValue: (n) => fields[n] });
  const hatted = (type, fields, inputs) => withArgs(block(type, inputs, fields), probe(type, fields)), func = (params) => withArgs({ ...block("m_function"), extraState: { params } }, probe("m_function", {}, params));
  const category = (name, contents, more) => ({ kind: "category", name, colour: COLORS[name] || "#777", contents, ...more });
  const rest = (group, without = []) => (functions.groups.get(group) || []).filter((t) => !without.includes(t)).map(auto);
  toolbox = { kind: "categoryToolbox", contents: [
    category("When", [hatted("m_event", { E: "join" }), hatted("m_event", { E: "break_block" }), hatted("m_event", { E: "use_block" }), hatted("m_event", { E: "attack" }), hatted("m_event", { E: "death" }), hatted("m_event", { E: "chat" }), hatted("m_command", { U: "gift <who:player> <amount:int>" }), hatted("m_key", { K: "r" }), hatted("m_used", { I: "stick" }), block("m_every"), func([{ n: "player", k: "player" }])]),
    category("Do", [block("m_if"), block("m_if_else"), block("m_wait", { S: number(2) }), block("m_repeat", { N: number(3) }), hatted("m_count", { NAME: "number" }, { A: number(1), B: number(10) }), block("m_while"), hatted("m_each_player", {}), block("m_break"), block("m_stop"), block("m_cancel"), ...rest("Events and time")]),
    category("Scene", [func([{ n: "player", k: "player" }]), func([{ n: "player", k: "player" }, { n: "x", k: "whole" }, { n: "y", k: "whole" }, { n: "z", k: "whole" }]), block("m_signal"), block("m_call"), { kind: "label", text: "Any number of things, with names of your own" }, func([{ n: "player", k: "player" }, { n: "given", k: "more" }]), block("m_given", { E: words("") }), block("m_has_given"), hatted("m_each_given", {})]),
    category("Variables", undefined, { custom: "M_VARIABLES" }),
    category("Values", [block("m_number"), block("m_bool"), block("m_math", { A: number(1), B: number(1) }), block("m_round"), block("m_compare", { A: number(1), B: number(1) }), block("m_between", { N: number(5), A: number(1), B: number(10) }), block("m_logic"), block("m_not"), block("m_larger", { A: number(1), B: number(2) }), block("m_choose", { A: words("yes"), B: words("no") }), ...["flint_random_int", "flint_random_number", "flint_chance"].filter((t) => functions.found.has(t)).map(auto)]),
    category("Remember", undefined, { custom: "M_REMEMBER" }), { kind: "sep" },
    category("Messages", rest("Messages")), category("Players", rest("Players")), { ...category("Creatures", [block("m_is_kind", { I: shadow("m_pick", { V: "zombie", K: "mob" }) }), ...rest("Entities (players too)")]), colour: COLORS["Entities (players too)"] }, { ...category("World", rest("Worlds and blocks")), colour: COLORS["Worlds and blocks"] },
    { ...category("Items", [...["item", "block", "mob"].map((K) => block("m_pick", {}, { V: FIRST[K], K })), block("m_holds", { I: shadow("m_pick", { V: "diamond", K: "item" }) }), ...rest("Items and inventories")]), colour: COLORS["Items and inventories"] }, category("Menus", rest("Menus")), category("Text", [block("m_text"), block("m_join", { A: words("Hello "), B: words("you") }), block("m_length", { A: words("Hello") }), block("m_contains", { A: words("Hello"), B: words("ell") }), block("m_case", { A: words("Hello") }), ...rest("Text")]),
    { ...category("Game", [...rest("Commands and keys"), ...rest("Server and utilities", ["flint_random_int", "flint_random_number", "flint_chance"])]), colour: COLORS["Server and utilities"] },
  ] };
}
const titleOf = (b) => b.type === "m_event" ? "When " + EVENTS[b.getFieldValue("E")]?.[0] : b.type === "m_command" ? "/" + (b.getFieldValue("U") || "").split(" ")[0] : b.getFieldValue("NAME") || { m_key: "When a key is pressed", m_used: "When an item is used", m_each_player: "For every player", m_each_given: "For each thing given" }[b.type] || b.type;
const variableBlocks = (ws) => {
  // What the functions and events of this script get comes first.
  const seen = new Set(), got = HATS.flatMap((t) => ws.getBlocksByType(t)).filter((b) => ownArgs(b).length).map((b) => [titleOf(b), ownArgs(b)]).filter(([t]) => !seen.has(t) && seen.add(t));
  const all = app.scene?.variables || [], out = [...got.flatMap(([t, args]) => [{ kind: "label", text: t }, ...args.map(([n, k]) => ({ kind: "block", ...argument(n, k) }))]), ...(got.length ? [{ kind: "label", text: "Of the whole mod" }] : []), { kind: "button", text: "New variable…", callbackkey: "new_shared" }];
  const start = { number: { type: "m_number", fields: { N: 0 } }, text: { type: "m_text", fields: { T: "" } }, yes: { type: "m_bool", fields: { B: "true" } } };
  for (const v of all) { out.push({ kind: "block", type: "m_var", fields: { V: v.name } }, { kind: "block", type: "m_var_set", fields: { V: v.name }, inputs: { A: { shadow: start[v.type] } } }); if (v.type === "number") out.push({ kind: "block", type: "m_var_add", fields: { V: v.name }, inputs: { A: shadow("m_number", { N: 1 }) } }); }
  return [...out, { kind: "label", text: "Worked out when it is needed" }, withArgs({ kind: "block", type: "m_value", inputs: { V: shadow("m_number", { N: 1 }) } }, [["player", "Player"]])];
};
// When a variable of the scene gets another name or kind, the scripts that use it are written again.
on("variable-changed", async (old, now) => {
  const using = Object.entries(app.project.scripts).filter(([, s]) => /"m_var/.test(JSON.stringify(s)) || JSON.stringify(s).includes(`{${old}}`));
  if (!using.length) return;
  try {
    await prepare();
    if (store.waiting()) await store.now();
    for (const [name] of using) {
      const text = JSON.stringify(app.project.scripts[name]).replaceAll(`"V":"${old}"`, `"V":"${now}"`).replaceAll(`{${old}}`, `{${now}}`), blocks = JSON.parse(text), ws = new Blockly.Workspace();
      load(blocks, ws);
      await api("script/save", { name, blocks: text, code: generate(ws, name, functions.found, app.scene.variables).code });
      ws.dispose(); app.project.scripts[name] = blocks;
    }
    if (workspace) workspace.shown = null;
    await emitListing(); saveScene();
  } catch (e) { toast(e.message, "bad"); }
});
const remember = (ws) => {
  const out = [];
  for (const [type, n, label, start] of [["Number", "number", "number", { type: "m_number", fields: { N: 0 } }], ["String", "text", "text", { type: "m_text", fields: { T: "" } }], ["Boolean", "bool", "yes or no", { type: "m_bool", fields: { B: "true" } }], ["Player", "player", "player", null], ["Place", "place", "place", null]]) {
    out.push({ kind: "button", text: `New ${label}…`, callbackkey: "new_" + type });
    const all = ws.getVariableMap().getVariablesOfType(type);
    if (all.length) { const fields = { V: { id: all.at(-1).getId() } }; out.push({ kind: "block", type: "m_set_" + n, fields, ...(start && { inputs: { A: { shadow: start } } }) }); if (n === "number") out.push({ kind: "block", type: "m_change", fields, inputs: { A: shadow("m_number", { N: 1 }) } }); for (const v of all) out.push({ kind: "block", type: "m_get_" + n, fields: { V: { id: v.getId() } } }); }
  }
  return [...out, { kind: "label", text: "Kept for each player, also when the game closes" }, { kind: "block", type: "m_saved" }, { kind: "block", type: "m_add", inputs: { A: shadow("m_number", { N: 1 }) } }, { kind: "block", type: "m_save", inputs: { A: shadow("m_number", { N: 0 }) } }];
};

function theme(B) {
  const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  return B.Theme.defineTheme("modmancer-" + document.documentElement.dataset.theme, {
    name: "modmancer-" + document.documentElement.dataset.theme, base: B.Themes.Zelos, startHats: true,
    blockStyles: Object.fromEntries(Object.entries({ ...COLORS, Empty: "#5d6470" }).map(([k, c]) => ["s_" + k, { colourPrimary: c, colourSecondary: B.utils.colour.blend("#ffffff", c, 0.25), colourTertiary: B.utils.colour.blend("#000000", c, 0.28) }])),
    componentStyles: { workspaceBackgroundColour: css("--bg"), toolboxBackgroundColour: css("--panel"), toolboxForegroundColour: css("--ink"), flyoutBackgroundColour: css("--panel"), flyoutForegroundColour: css("--ink"), flyoutOpacity: 0.97, scrollbarColour: css("--line"), insertionMarkerColour: css("--accent"), insertionMarkerOpacity: 0.5, cursorColour: css("--accent") },
    fontStyle: { family: "Hanken, sans-serif", weight: "600", size: 11.5 },
  });
}

// The page ---------------------------------------------------------------------------------

// What a new script can start with. NAME stands for the name of the script.
const lone = (type, fields, inputs, next) => ({ type, fields, inputs, ...(next && { next: { block: next } }) }), into = (block) => ({ block });
const say_ = (T) => shadow("m_text", { T }), many = (N) => shadow("m_number", { N }), thing_ = (V, K) => shadow("m_pick", { V, K }), who = () => into(lone("m_arg", { A: "player" }));
const starter = (type, fields, first, more = {}) => ({ blocks: { languageVersion: 0, blocks: [{ type, x: 60, y: 50, fields, inputs: { ...(first && { DO: into(first) }), ...more } }] } });
const STARTERS = {
  empty: ["Nothing", () => ({})],
  hello: ["A function that greets the player", () => starter("m_function", { NAME: "NAME_hello", S: "full" }, lone("flint_title", {}, { title: say_("&6Hello!"), subtitle: say_(""), seconds: many(3) }, lone("flint_give", {}, { count: many(1), item: thing_("diamond", "item") })))],
  value: ["A value for texts and properties", () => starter("m_value", { NAME: "NAME_value", S: "player" }, null, { V: into(lone("m_join", {}, { A: say_("Hearts: "), B: into(lone("flint_health")) })) })],
  join: ["When a player joins", () => starter("m_event", { E: "join" }, lone("flint_title", {}, { title: say_("&6Welcome!"), subtitle: say_("Have a look around"), seconds: many(3) }))],
  command: ["A command that players type", () => starter("m_command", { U: "NAME", OP: false }, lone("flint_tell", {}, { message: say_("&aYou typed a command") }, lone("flint_heal")))],
  key: ["When a key is pressed", () => starter("m_key", { K: "r" }, lone("flint_dash", {}, { speed: many(1.5), up: many(0.2) }))],
  item: ["When an item is used", () => starter("m_used", { I: "blaze_rod" }, lone("flint_dash", {}, { speed: many(2), up: many(0.6) }))],
  broken: ["When a block is broken", () => starter("m_event", { E: "break_block" }, lone("m_if", {}, { C: into(lone("flint_chance", {}, { chance: many(0.1) })), DO: into(lone("flint_give", {}, { count: many(1), item: thing_("emerald", "item") }, lone("flint_tell", {}, { message: say_("&aYou found an emerald") }))) }))],
  count: ["Count something for each player", () => starter("m_event", { E: "break_block" }, lone("m_add", { K: "blocks" }, { P: who(), A: many(1) }, lone("flint_actionbar", {}, { message: into(lone("m_join", {}, { A: say_("Blocks broken: "), B: into(lone("m_saved", { K: "blocks" }, { P: who() })) })) })))],
  timer: ["Every few seconds", () => starter("m_every", { N: 30 }, lone("m_each_player", {}, { DO: into(lone("flint_actionbar", {}, { message: say_("&7Half a minute has passed") })) }))],
};
export async function newScript() {
  const taken = new Set([...Object.keys(app.project.scripts), ...app.project.files.filter((f) => f.startsWith("scripts/")).map((f) => f.slice(8, -3))]);
  let i = 1; while (taken.has("unnamed" + i)) i++;
  const v = await ask("New script", [{ key: "name", label: "Name", value: "unnamed" + i, check: (n) => !/^[a-z][a-z0-9_]*$/.test(n) ? "Use a-z, 0-9, and _, and start with a letter" : taken.has(n) ? "There is a script with this name" : "" }, { key: "from", label: "Starts with", value: "empty", options: Object.entries(STARTERS).map(([k, s]) => [k, s[0]]) }], "Make it");
  if (!v) return;
  app.project.scripts[v.name] = JSON.parse(JSON.stringify(STARTERS[v.from][1]()).replaceAll("NAME_", v.name + "_").replaceAll('"U":"NAME"', `"U":"${v.name}"`));
  await openScript(v.name);
  await store.now();
  emit("script-made", v.name);
}

const store = debounce(async () => {
  if (!open || !workspace || broken) return;     // what could not be read is not written over
  const name = open, blocks = save(workspace), made = generate(workspace, name, functions.found, app.scene.variables);
  app.project.scripts[name] = blocks;
  try {
    await api("script/save", { name, blocks: JSON.stringify(blocks), code: made.code });
    await emitListing(); saveScene();
  } catch (e) { toast(e.message, "bad"); }
}, 700);
async function emitListing() { Object.assign(app.project, await api("project/listing")); emit("listing"); }
on("before-run", () => store.waiting() && store.now());

function show() {
  if (!workspace || !open || broken) return;
  const { code: text, problems } = generate(workspace, open, functions.found, app.scene.variables);
  code.set(text);
  const by = new Map();
  for (const p of problems) by.set(p.id, [...(by.get(p.id) || []), p.text]);
  for (const b of workspace.getAllBlocks(false)) b.setWarningText(by.has(b.id) ? by.get(b.id).join("\n") : null);
  const list = $("#script-problems"), words = JSON.stringify(problems);
  if (list.words_ !== words) {
    list.words_ = words;
    list.replaceChildren(...problems.slice(0, 5).map((p) => h("button", { title: "Show the block", onclick: () => showBlock(p.id) }, p.text)), ...(problems.length > 5 ? [h("small", `and ${problems.length - 5} more`)] : []));
  }
}

function showBlock(id) {
  const b = workspace.getBlockById(id);
  if (!b) return;
  workspace.centerOnBlock(id); Blockly.common.setSelected(b); blip("select");
  animate(b.getSvgRoot().querySelector(".blocklyPath"), [{ opacity: 0.2 }, { opacity: 1 }, { opacity: 0.2 }, { opacity: 1 }], { duration: 700, easing: "ease" });
}

// The bar above the blocks ------------------------------------------------------------------

let shelf = null;                          // every block of the toolbox with the words it is found by
function stock() {
  if (shelf) return shelf;
  const ws = new Blockly.Workspace(), seen = new Set(); shelf = [];
  const add = (json, group) => {
    const key = json.type + JSON.stringify(json.fields || {}) + JSON.stringify(json.extraState || {});
    if (json.kind !== "block" || seen.has(key)) return;
    seen.add(key);
    try { const { kind, ...state } = json, b = Blockly.serialization.blocks.append(state, ws); shelf.push({ json, name: b.toString().toLowerCase(), about: `${group} ${b.getTooltip?.() || ""} ${b.type.replace(/^\w+?_/, "").replace(/_/g, " ")}`.toLowerCase() }); b.dispose(); } catch { /* one that cannot stand alone */ }
  };
  for (const c of toolbox.contents) for (const j of c.contents || []) add(j, c.name);
  for (const j of remember(ws)) add(j, "remember");
  ws.dispose();
  return shelf;
}
export { stock };
function search(text) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const mine = variableBlocks(workspace).filter((j) => j.kind === "block").map((json) => ({ json, name: JSON.stringify(json.fields || {}).toLowerCase() + " variable " + (json.type === "m_arg" ? labelOf(json.fields.A) : ""), about: "" }));
  return [...mine, ...stock()].map((x) => [x, words.reduce((n, w) => { const at = x.name.indexOf(w); return n + (at === 0 ? 4 : at > 0 && /\W/.test(x.name[at - 1]) ? 3 : at > 0 ? 1.5 : x.about.includes(w) ? 1 : -100); }, 0)]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([x]) => x.json);
}
function bar() {
  const find = h("input", { type: "search", id: "block-search", placeholder: "Find a block  ( / )", "aria-label": "Find a block", spellcheck: false });
  let found = [];
  const flyout = () => workspace.getFlyout(), hide = () => { flyout()?.hide(); };
  find.oninput = () => { found = search(find.value); workspace.getToolbox()?.clearSelection(); found.length ? flyout().show(found) : find.value.trim() ? flyout().show([{ kind: "label", text: "No block is called that" }]) : hide(); };
  find.onkeydown = (e) => {
    e.stopPropagation();
    if (e.key === "Escape") { find.value = ""; hide(); find.blur(); }
    if (e.key === "Enter" && found[0]) {           // the first one goes to the middle of what you see
      const { kind, ...state } = found[0], m = workspace.getMetricsManager().getViewMetrics(true);
      Blockly.Events.setGroup(true);
      const b = Blockly.serialization.blocks.append({ ...state, x: Math.round(m.left + m.width * 0.42), y: Math.round(m.top + m.height * 0.35) }, workspace, { recordUndo: true });
      Blockly.Events.setGroup(false);
      find.value = ""; hide(); find.blur(); Blockly.common.setSelected(b);
    }
  };
  const tool = (name, title, f, text) => h("button.tool", { title, "aria-label": title, onclick: () => { f(); blip("tick"); } }, text ? h("b", text) : icon(name));
  return h("div", { id: "script-bar" }, h("label", icon("search"), find), h("span.gap"),
    tool("undo", "Undo (Ctrl+Z)", () => workspace.undo(false)), tool("redo", "Redo (Ctrl+Shift+Z)", () => workspace.undo(true)), h("i"),
    tool("", "Smaller", () => workspace.zoomCenter(-1), "−"), tool("", "Larger", () => workspace.zoomCenter(1), "+"), tool("fit", "Show everything", () => { workspace.zoomToFit(); if (workspace.scale > 1) { workspace.setScale(1); workspace.scrollCenter(); } }), tool("tidy", "Put the blocks in order", () => workspace.cleanUp()), h("i"),
    tool("code", "Show or hide the code", () => { setSetting("code", app.settings.code === false); lay(); }));
}
function lay() { $("#workbench")?.classList.toggle("bare", app.settings.code === false); workspace && Blockly.svgResize(workspace); }
addEventListener("keydown", (e) => { if (e.key === "/" && app.tab === "scripts" && open && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) && !$("#layer").children.length) { e.preventDefault(); $("#block-search").focus(); } });

let due = false;                           // one change can be many events: the code is written once for all of them
function showSoon() { if (!due) { due = true; requestAnimationFrame(() => { due = false; tend(workspace); show(); }); } }

function drawList() {
  const names = Object.keys(app.project.scripts).sort(), written = app.project.files.filter((f) => /^scripts\/.*\.fw$/.test(f) && !app.project.scripts[f.slice(8, -3)]);
  $("#script-list").replaceChildren(
    h("h3", "Scripts", h("button", { title: "New script", "aria-label": "New script", onclick: newScript }, icon("plus"))),
    ...names.map((n) => h("button.item", { "aria-current": n === open, onclick: () => openScript(n), oncontextmenu: (e) => { e.preventDefault(); menu(e.clientX, e.clientY, [["Go on as text", () => toText(n), "code"], ["Delete", () => removeScript(n), "trash"]], n); } }, icon("scripts"), h("span", n))),
    ...(written.length ? [h("h3", "Written by hand"), ...written.map((f) => h("button.item", { onclick: () => emit("go", "resources", f) }, icon("code"), h("span", f.slice(8, -3))))] : []));
}
async function toText(name) {
  if (!await confirm("Go on as text?", `${name} becomes an ordinary Flywheel file that you write by hand. Its blocks are thrown away.`, "Use text")) return;
  if (store.waiting()) await store.now();
  await api("file/delete", { path: `modmancer/scripts/${name}.json` });
  delete app.project.scripts[name];
  if (open === name) open = null;
  const path = `scripts/${name}.fw`, { text } = await api("file/read", { path });
  await api("file/write", { path, text: text.replace(/^# Written by Modmancer.*\n/, "") });
  await emitListing(); draw(); emit("go", "resources", path);
}
async function removeScript(name) {
  if (!await confirm(`Delete ${name}?`, "Its blocks and functions are gone for good. Wires to them stop working.", "Delete it")) return;
  if (open === name) { open = null; store.waiting() && await store.now(); }
  delete app.project.scripts[name];
  await api("script/delete", { name });
  await emitListing(); saveScene(); draw();
}

export function openScript(name) {
  if (store.waiting() && open) store.now();
  open = name;
  return draw();
}
export const prepare = async () => { if (!functions) { functions = readApi((await api("api")).text); define(Blockly); } };
export async function draw() {
  if (!functions) await prepare();
  if (!$("#script-list")) {
    code = codeEditor("", { readOnly: true });
    view.replaceChildren(h("div.split", h("div.list", { id: "script-list" }), h("div", { id: "workbench" }, h("div", { id: "blockly" }, bar(), h("div", { id: "blocks" })), h("div", { id: "code" }, h("header", "Flywheel", h("small", "what the blocks say")), code.host, h("div", { id: "script-problems" })))));
    workspace = Blockly.inject("blocks", { toolbox, renderer: "zelos", media: "vendor/blockly-media/", theme: theme(Blockly), sounds: false, trashcan: false, plugins: { connectionChecker: "modmancer" }, grid: { spacing: 32, length: 2, colour: "#8887", snap: true }, zoom: { wheel: true, controls: false, startScale: 0.85, minScale: 0.35, maxScale: 2 }, move: { wheel: false, drag: true, scrollbars: true } });
    workspace.registerToolboxCategoryCallback("M_REMEMBER", remember); workspace.registerToolboxCategoryCallback("M_VARIABLES", variableBlocks);
    workspace.registerButtonCallback("new_shared", async () => { if (await editVariable()) workspace.refreshToolboxSelection(); });
    for (const t of ["Number", "String", "Boolean", "Player", "Place"]) workspace.registerButtonCallback("new_" + t, async () => { const v = await ask("Remember something", [{ key: "name", label: "Name", value: "", check: (n) => n.trim() ? "" : "Give it a name" }], "Make it"); if (v) { workspace.getVariableMap().createVariable(v.name.trim(), t); workspace.refreshToolboxSelection(); } });
    workspace.addChangeListener((e) => {
      if (loading || e.isUiEvent) { if (loading) return; if (e.type === Blockly.Events.BLOCK_DRAG) blip(e.isStart ? "lift" : "drop", e.isStart ? 1.2 : 1); else if (e.type === Blockly.Events.TOOLBOX_ITEM_SELECT) blip(e.newItem ? "page" : "close"); else if (e.type === Blockly.Events.SELECTED && e.newElementId) blip("select"); return; }
      if (e.type === Blockly.Events.BLOCK_DELETE) blip("remove"); else if (e.type === Blockly.Events.BLOCK_CREATE) blip("grab"); else if (e.type === Blockly.Events.BLOCK_CHANGE) blip("choose"); else if (e.type === Blockly.Events.BLOCK_MOVE && e.newParentId && e.newParentId !== e.oldParentId) blip("place_wood", 1.3);
      if (e.type === Blockly.Events.BLOCK_CHANGE && e.name === "NAME" && workspace.getBlockById(e.blockId)?.type === "m_function") renamed(workspace, e.oldValue, e.newValue);
      if (workspace.isDragging()) return;
      showSoon(); store();
    });
    // Names of functions and parts of the workspace must stay names.
    for (const type of ["m_function", "m_value"]) { const field = Blockly.Blocks[type].init; Blockly.Blocks[type].init = function () { field.call(this); this.getField("NAME").setValidator((v) => v.toLowerCase().trim().replace(/[^a-z0-9_]+/g, "_").replace(/^[^a-z]+/, "") || null); }; }
  }
  if (!open || !app.project.scripts[open]) open = Object.keys(app.project.scripts).sort()[0] || null;
  drawList();
  $("#workbench").style.visibility = open ? "" : "hidden";
  $("#no-script")?.remove();
  if (!open) { view.firstChild.append(h("div.empty", { id: "no-script", style: { position: "absolute", left: "224px", right: 0, top: "30%" } }, h("h2", { style: { fontSize: "38px", color: "var(--ink)" } }, "Teach your scene new tricks"), h("p", "A script is made of blocks that snap together. Components call its functions."), h("button.solid", { onclick: newScript }, icon("plus"), "New script"))); return; }
  loading = true;
  lay();
  const same = workspace.shown === open + app.project.root;
  if (!same) {
    Blockly.Events.disable();
    need(modern(app.project.scripts[open])); broken = false; try { workspace.clear(); load(app.project.scripts[open], workspace); tend(workspace); } catch (e) { broken = true; toast("This script cannot be read, so it is left as it is: " + e.message, "bad"); } finally { Blockly.Events.enable(); }
    workspace.shown = open + app.project.root; workspace.clearUndo(); workspace.scrollCenter();
    document.querySelectorAll("#blocks .blocklyBlockCanvas > .blocklyDraggable").forEach((e, i) => animate(e.firstElementChild, [{ opacity: 0 }, { opacity: 1 }], { delay: i * 50, duration: 260, easing: "ease-out", fill: "backwards" }));
  }
  loading = false;
  // Variables may have changed meanwhile, but writing the code again can wait until the page has turned.
  same ? setTimeout(() => app.tab === "scripts" && showSoon(), 620) : show();
}
on("theme", () => { workspace?.setTheme(theme(Blockly)); });
on("listing", () => app.tab === "scripts" && $("#script-list") && drawList());
