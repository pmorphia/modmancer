// Turns blocks into Flywheel. Values carry their types, so that a whole number becomes a double,
// or a player a name, wherever the function that takes them wants one.

export const literal = (text) => JSON.stringify(text).replace(/\{/g, "{{").replace(/\}/g, "}}");
const P = "flint.Player player";
export const EVENTS = {
  join: ["a player joins", [["player", "Player"]]], leave: ["a player leaves", [["player", "Player"]]],
  chat: ["a player says something", [["player", "Player"], ["message", "string"]], true],
  break_block: ["a player breaks a block", [["player", "Player"], ["place", "Place"], ["block", "string"]], true],
  use_block: ["a player right-clicks a block", [["player", "Player"], ["place", "Place"], ["block", "string"]], true],
  use_item: ["a player uses an item", [["player", "Player"], ["stack", "Stack"]], true],
  use_entity: ["a player right-clicks a creature", [["player", "Player"], ["entity", "Entity"]], true],
  attack: ["a player attacks", [["player", "Player"], ["entity", "Entity"]], true],
  hurt: ["something is hurt", [["entity", "Entity"], ["amount", "double"], ["cause", "string"]], true],
  death: ["something dies", [["entity", "Entity"], ["cause", "string"]]], respawn: ["a player respawns", [["player", "Player"]]],
  change_world: ["a player changes worlds", [["player", "Player"], ["world", "World"]]],
  start: ["the world starts", []], stop: ["the world stops", []], tick: ["the game ticks, 20 times a second", []],
};
export const SIGNATURES = { full: ["the player and place", [["player", "Player"], ["x", "int"], ["y", "int"], ["z", "int"]]], player: ["the player", [["player", "Player"]]], place: ["the place", [["x", "int"], ["y", "int"], ["z", "int"]]], none: ["nothing", []], each: ["each creature", [["entity", "Entity"], ["data", "string"]]], menu: ["a menu's player", [["player", "Player"], ["data", "string"]]] };
export const ARGS = { player: ["the player", "Player"], entity: ["the creature", "Entity"], place: ["the place", "Place"], block: ["the block's id", "string"], message: ["the message", "string"], stack: ["the item in hand", "Stack"], amount: ["the damage", "double"], cause: ["the cause", "string"], world: ["the world", "World"], x: ["x", "int"], y: ["y", "int"], z: ["z", "int"], data: ["the data", "string"], given: ["everything else", "map<string, string>"] };
// What a function can get, as people choose it, and the type that is in Flywheel.
export const KINDS = {
  player: ["a player", "Player"], entity: ["a creature", "Entity"], place: ["a place", "Place"], number: ["a number", "double"], whole: ["a whole number", "int"], text: ["a text", "string"], yes: ["yes or no", "bool"],
  item: ["a kind of item", "string"], block: ["a kind of block", "string"], mob: ["a kind of creature", "string"], stack: ["an item with its count", "Stack"], effect: ["an effect", "string"], sound: ["a sound", "string"], particle: ["a particle", "string"], world: ["a world", "World"],
  more: ["everything else, by name", "map<string, string>"],
};
export const MORE = KINDS.more[1];
export const kindOf = (type) => Object.keys(KINDS).find((k) => KINDS[k][1] === type) || "text";
// Names stay as their author wrote them, but for those that say who or what it is all about.
const SPOKEN = ["player", "entity", "place", "world", "stack", "given"];
export const labelOf = (name, type) => SPOKEN.includes(name) && (!type || ARGS[name][1] === type) ? ARGS[name][0] : name.replace(/_/g, " ");
// What a block tells the blocks inside it: pairs of a name and a type.
export function ownArgs(b) {
  const F = (n) => b.getFieldValue(n);
  switch (b.type) {
    case "m_event": return EVENTS[F("E")]?.[1] || [];
    case "m_function": return (b.params_ || []).map((p) => [p.n, KINDS[p.k]?.[1] || "string"]);
    case "m_value": return F("S") === "player" ? [["player", "Player"]] : [];
    case "m_command": return [["player", "Player"], ...commandArgs(F("U") || "").filter(([a]) => a !== "player")];
    case "m_key": case "m_each_player": return [["player", "Player"]];
    case "m_used": return [["player", "Player"], ["stack", "Stack"]];
    case "m_count": return [[F("NAME"), "int"]];
    case "m_each_given": return [["name", "string"], ["value", "string"]];
  }
  return [];
}
const COMMAND_TYPES = { int: "int", number: "double", bool: "bool", word: "string", text: "string", player: "Player", entity: "Entity", item: "Stack", block: "string", place: "Place" };
export const commandArgs = (usage) => [...usage.matchAll(/[<[](\w+):(\w+)[>\]]/g)].map((m) => [m[1], COMMAND_TYPES[m[2]] || "string"]);
const typeName = (t) => /^[A-Z]/.test(t) ? "flint." + t : t;
const identifier = (name) => "v_" + name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");

const PACKS = `private function mm_pack(map<string, string> given) returns string
    string[] out = []
    for name, value in given do
        out.push(name + "=" + value.replace("%", "%25").replace("|", "%7C").replace("&", "%26"))
    end
    return out.join("&")
end

private function mm_unpack(string text) returns map<string, string>
    map<string, string> out = {}
    for one in text.split("&") do
        int at = one.find("=")
        if at > 0 do
            out[one.slice(0, at)] = one.slice(at + 1).replace("%26", "&").replace("%7C", "|").replace("%25", "%")
        end
    end
    return out
end
`.split("\n");
// globals: the variables made on the Variables page.
export function generate(workspace, script, api, globals = []) {
  const problems = [], functions = [], starts = [], used = new Set(), names = new Map();
  let count = 0, tidy = false, packs = false;
  const problem = (block, text) => problems.push({ id: block.id, text });
  const variable = (id) => {
    const v = workspace.getVariableMap().getVariableById(id);
    if (!names.has(id)) { let n = identifier(v.getName()), i = 2; while ([...names.values()].some((o) => o.name === n)) n = `${identifier(v.getName())}_${i++}`; names.set(id, { name: n, type: { Number: "double", String: "string", Boolean: "bool", Player: "Player", Place: "Place" }[v.getType()] || "double" }); }
    return names.get(id);
  };

  const inputOf = (b, n) => { const i = b.getInput(n) && b.getInputTargetBlock(n); return i && i.type !== "m_auto" ? i : null; };

  function fit(v, want, block) {
    if (v.t === want || want === "any" || (want === "Entity" && v.t === "Player")) return v.c;
    if (want === "double" && v.t === "int") return /^-?\d+$/.test(v.c) ? v.c : `double(${v.c})`;
    if (want === "int" && v.t === "double") return /^-?\d+(\.\d+)?$/.test(v.c) ? String(Math.trunc(Number(v.c))) : `int(${v.c})`;
    if (want === "string") {
      if (v.t === "Player" || v.t === "Entity") return `flint.name(${v.c})`;
      if (v.t === "Stack") return `flint.item_id(${v.c})`;
      if (v.t === "Place") return `flint.block_at(${v.c})`;
      if (v.t === "World") return `flint.world_id(${v.c})`;
      if (v.t === "double") { tidy = true; return `tidy(${v.c})`; }
      return `string(${v.c})`;
    }
    if (want === "bool" && v.t === "string") return `(${v.c}.lower() in ["yes", "true", "1"])`;
    if ((want === "double" || want === "int") && v.t === "string") return want === "int" ? `flint.to_int(${v.c})` : `flint.to_number(${v.c})`;
    if (want === "Player" && v.t === "Entity") return `flint.as_player(${v.c})`;
    if (want === "Place" && (v.t === "Player" || v.t === "Entity")) return `flint.place_of(${v.c})`;
    if (want === "World" && (v.t === "Player" || v.t === "Entity")) return `flint.world(${v.c})`;
    if (want === "World" && v.t === "Place") return `flint.place_world(${v.c})`;
    problem(block, `${v.t.toLowerCase()} does not fit here: this needs ${want.toLowerCase()}`);
    return v.c;
  }
  // Where "everything else, by name" is, for the blocks that look something up in it.
  const given = (b, ctx) => { const a = Object.entries(ctx.args).find(([, v]) => v.t === MORE); if (!a) problem(b, "This belongs in a function that gets everything else: press + on it and choose “everything else, by name”"); return a ? a[1].c : "{}"; };
  const named = (b) => literal(String(b.getFieldValue("N") || "").toLowerCase().trim().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, ""));
  // A variable of the Variables page, read or written.
  const STORE = { number: ["number", "double"], text: ["text", "string"], yes: ["bool", "bool"] };
  function shared(block, name, ctx) {
    const v = globals.find((g) => g.name === name);
    if (!v) { problem(block, name ? `There is no variable called ${name} any more` : "Make a variable first, on the Variables page of the editor"); return null; }
    if (v.each && !ctx.args.player) { problem(block, `${name} belongs to each player, and no player is known here; put this inside “for every player”`); return null; }
    const [store, t] = STORE[v.type], key = v.each ? `${literal(`mm_var_${name}_`)} + flint.uuid(${ctx.args.player.c})` : literal(`mm_var_${name}`);
    return { t, read: `flint.load_${store}(${key})`, write: (c) => `flint.save_${store}(${key}, ${c})` };
  }
  // A text with {names} in it, for the names that are known in this place.
  function say(block, text, ctx) {
    const pieces = text.split(/\{([A-Za-z_]\w*)\}/), out = [];
    let plain_ = pieces[0];
    for (let i = 1; i < pieces.length; i += 2) {
      const n = pieces[i], mine = [...names.values()].find((v) => v.name === identifier(n)), global = globals.find((g) => g.name === n);
      const own = tops.find((t) => t.type === "m_value" && t.getFieldValue("NAME") === n && (t.getFieldValue("S") !== "player" || ctx.args.player));
      const v = ctx.args[n] || (global && (!global.each || ctx.args.player) ? (({ read: c, t }) => ({ c, t }))(shared(block, n, ctx)) : mine ? recall(mine, ctx) : own ? { c: `${n}(${own.getFieldValue("S") === "player" ? ctx.args.player.c : ""})`, t: "any" } : n === "players" ? { c: "flint.player_count()", t: "int" } : null);
      if (!v) { plain_ += `{${n}}` + pieces[i + 1]; continue; }
      if (plain_) out.push(literal(plain_));
      out.push(v.t === "string" ? v.c : v.t === "any" ? `string(${v.c})` : fit(v, "string", block));
      plain_ = pieces[i + 1];
    }
    if (plain_ || !out.length) out.push(literal(plain_));
    if (out.length === 1) return out[0];
    return `(${out.join(" + ")})`;
  }
  // The value in an input, or what is meant when it is empty.
  function value(block, input, want, ctx) {
    const inner = inputOf(block, input);
    if (inner) return fit(expr(inner, ctx), want, inner);
    const { player, place, entity } = ctx.args;
    if (want === "Player" && player) return player.c;
    if (want === "Entity" && (entity || player)) return (entity || player).c;
    if (want === "Place" && (place || player)) return place ? place.c : `flint.place_of(${player.c})`;
    if (want === "Place" && ctx.args.x) return "flint.place(flint.overworld(), x, y, z)";
    if (want === "World") return player ? `flint.world(${player.c})` : "flint.overworld()";
    if (want === "Stack" && (ctx.args.stack || player)) return ctx.args.stack ? ctx.args.stack.c : `flint.held(${player.c})`;
    if (want === MORE) return Object.values(ctx.args).find((a) => a.t === MORE)?.c || "{}";
    if (want === "string") return '""';
    if (want === "bool") return "false";
    if (want === "int" || want === "double") return "0";
    problem(block, `Something is missing: put a ${want.toLowerCase()} in the empty place`);
    return "null";
  }

  function call(block, f, ctx) {
    if (f.name === "remove" && !inputOf(block, "entity") && !ctx.args.entity) problem(block, "Say which creature to remove; players cannot be removed");
    const given = f.params.map((p) => {
      if (p.handler) {
        const n = block.getFieldValue(p.name), target_ = tops.find((t) => t.type === "m_function" && t.getFieldValue("NAME") === n), first = f.name === "each_near" ? "Entity" : "Player";
        if (!n) problem(block, "Choose a function");
        else if (target_ && ownArgs(target_).map((a) => a[1]).join() !== first + ",string") problem(block, `${n} must get ${first === "Player" ? "a player" : "a creature"} and then a text, to be called from here`);
        return literal(n || "");
      }
      if (p.choices) return literal(block.getFieldValue(p.name));
      return value(block, p.name, p.type, ctx);
    });
    return { c: `flint.${f.name}(${given.join(", ")})`, t: f.returns };
  }

  // The game says minecraft:stone where a picked block says stone.
  const full = (b, v) => b.type === "m_pick" && !b.getFieldValue("V").includes(":") && b.getFieldValue("K") !== "sound" ? { c: literal("minecraft:" + b.getFieldValue("V")), t: "string" } : v;
  const bothNumbers = (b, ctx) => { const v = ["A", "B"].map((n) => inputOf(b, n)).map((i) => i ? expr(i, ctx) : { c: "0", t: "int" }), t = v.every((x) => x.t === "int") ? "int" : "double"; return { v: v.map((x) => fit(x, t, b)), t }; };
  const wide = (c, i) => i ? full(i, { c }).c : c;
  // Where a remembered player or place is not known yet, the one at hand is meant.
  const recall = (v, ctx) => {
    if (v.type === "Player") { const p = ctx.args.player?.c || "flint.player_at(0)"; return { c: `(flint.player(${v.name}) if flint.is_online(${v.name}) else ${p})`, t: "Player" }; }
    if (v.type === "Place") return { c: `(${v.name} otherwise ${ctx.args.player ? `flint.place_of(${ctx.args.player.c})` : "flint.surface(flint.place(flint.overworld(), 0, 64, 0))"})`, t: "Place" };
    return { c: v.name, t: v.type };
  };

  function expr(b, ctx) {
    const F = (n) => b.getFieldValue(n), V = (n, t) => value(b, n, t, ctx);
    switch (b.type) {
      case "m_number": { const n = Number(F("N")); return Number.isInteger(n) ? { c: String(n), t: "int" } : { c: String(n), t: "double" }; }
      case "m_text": return { c: say(b, F("T").replace(/\\n/g, "\n"), ctx), t: "string" };
      case "m_pick": return { c: literal(F("V")), t: "string" };
      case "m_bool": return { c: F("B"), t: "bool" };
      case "m_arg": {
        const a = F("A"), found = ctx.args[a];
        if (found) return found;
        problem(b, ctx.lost?.includes(a) ? `After waiting, ${ARGS[a]?.[0] || a} is not known any more` : `${ARGS[a]?.[0] || a} is not known here: ${ctx.what} does not tell it`);
        return { c: "null", t: ARGS[a]?.[1] || "string" };
      }
      case "m_command_arg": { const found = ctx.args[F("A")]; if (!found) problem(b, `The command has no part called ${F("A")}`); return found || { c: '""', t: "string" }; }
      case "m_math": {
        const op = F("O"), sides = ["A", "B"].map((n) => inputOf(b, n)).map((i) => i ? expr(i, ctx) : { c: "0", t: "int" }), whole = sides.every((s) => s.t === "int") && op !== "/";
        const [x, y] = sides.map((s) => fit(s, whole ? "int" : "double", b));
        if (op === "%" && y === "0") problem(b, "Dividing by 0 stops the script");
        return { c: `(${x} ${op} ${y})`, t: whole ? "int" : "double" };
      }
      case "m_round": return { c: `int(${V("A", "double")} + 0.5)`, t: "int" };
      case "m_compare": {
        const op = F("O"), [x, y] = ["A", "B"].map((n) => inputOf(b, n)).map((i) => i ? full(i, expr(i, ctx)) : { c: "0", t: "int" });
        const number = (v) => v.t === "int" || v.t === "double", type = x.t === y.t ? x.t : number(x) && number(y) || /[<>]/.test(op) && (number(x) || number(y)) ? "double" : "string";
        if (["Player", "Entity"].includes(type)) return { c: `${op === "!=" ? "not " : ""}flint.same(${x.c}, ${y.c})`, t: "bool" };
        if (/[<>]/.test(op) && (type === "bool" || /^[A-Z]/.test(type))) problem(b, "Only numbers can be larger or smaller");
        return { c: `(${fit(x, type, b)} ${op} ${fit(y, type, b)})`, t: "bool" };
      }
      case "m_logic": return { c: `(${V("A", "bool")} ${F("O")} ${V("B", "bool")})`, t: "bool" };
      case "m_not": return { c: `(not (${V("A", "bool")}))`, t: "bool" };
      case "m_join": return { c: `(${V("A", "string")} + ${V("B", "string")})`, t: "string" };
      case "m_get_number": case "m_get_text": case "m_get_bool": case "m_get_player": case "m_get_place": return recall(variable(F("V")), ctx);
      case "m_larger": { const { v, t } = bothNumbers(b, ctx); return { c: `(${v[0]} if ${v[0]} ${F("O")} ${v[1]} else ${v[1]})`, t }; }
      case "m_between": { const x = V("N", "double"); return { c: `(${x} >= ${V("A", "double")} and ${x} <= ${V("B", "double")})`, t: "bool" }; }
      case "m_length": return { c: `${V("A", "string")}.length`, t: "int" };
      case "m_contains": return { c: `${V("A", "string")}.contains(${V("B", "string")})`, t: "bool" };
      case "m_case": return { c: `${V("A", "string")}.${F("O")}()`, t: "string" };
      case "m_holds": return { c: `(flint.item_id(flint.held(${V("P", "Player")})) == ${wide(V("I", "string"), inputOf(b, "I"))})`, t: "bool" };
      case "m_is_kind": return { c: `(flint.kind(${V("E", "Entity")}) == ${wide(V("I", "string"), inputOf(b, "I"))})`, t: "bool" };
      case "m_given": { const g = given(b, ctx), n = named(b); return { c: `(${g}[${n}] if ${n} in ${g} else ${V("E", "string")})`, t: "string" }; }
      case "m_has_given": return { c: `(${named(b)} in ${given(b, ctx)})`, t: "bool" };
      case "m_auto": return { c: '""', t: "string" };
      case "m_var": { const v = shared(b, F("V"), ctx); return v ? { c: v.read, t: v.t } : { c: "0", t: "int" }; }
      case "m_choose": {
        const [x, y] = ["A", "B"].map((n) => inputOf(b, n)).map((i) => i ? expr(i, ctx) : { c: '""', t: "string" }), number = (v) => v.t === "int" || v.t === "double", t = x.t === y.t ? x.t : number(x) && number(y) ? "double" : "string";
        return { c: `(${fit(x, t, b)} if ${V("C", "bool")} else ${fit(y, t, b)})`, t };
      }
      case "m_saved": return { c: `flint.load_number(${savedName(b, ctx)})`, t: "double" };
    }
    const f = api.get(b.type);
    return f ? call(b, f, ctx) : { c: "null", t: "string" };
  }
  const savedName = (b, ctx) => `${literal(b.getFieldValue("K") + "_")} + flint.uuid(${value(b, "P", "Player", ctx)})`;

  function body(b, ctx, depth) {
    const pad = "    ".repeat(depth), out = [];
    for (; b; b = b.getNextBlock()) {
      if (!b.isEnabled()) continue;
      const F = (n) => b.getFieldValue(n), V = (n, t) => value(b, n, t, ctx), inside = (n, c = ctx) => body(b.getInputTargetBlock(n), c, depth + 1);
      switch (b.type) {
        case "m_if": out.push(`${pad}if ${V("C", "bool")} do`, ...inside("DO"), `${pad}end`); break;
        case "m_if_else": out.push(`${pad}if ${V("C", "bool")} do`, ...inside("DO"), `${pad}else do`, ...inside("ELSE"), `${pad}end`); break;
        case "m_repeat": out.push(`${pad}for step_${++count} in 0..<${V("N", "int")} do`, ...inside("DO", { ...ctx, loop: true }), `${pad}end`); break;
        case "m_count": { const n = `${F("NAME")}_${++count}`; out.push(`${pad}for ${n} in ${V("A", "int")}..${V("B", "int")} do`, ...inside("DO", { ...ctx, loop: true, args: { ...ctx.args, [F("NAME")]: { c: n, t: "int" } } }), `${pad}end`); break; }
        case "m_while": out.push(`${pad}for step_${++count} in 0..<1000 do`, `${pad}    if not (${V("C", "bool")}) do`, `${pad}        break`, `${pad}    end`, ...inside("DO", { ...ctx, loop: true }), `${pad}end`); break;
        case "m_break": if (!ctx.loop) problem(b, "There is no loop to leave here"); else out.push(`${pad}break`); break;
        case "m_stop": if (ctx.gives) problem(b, "A value has to say what it is, so it cannot stop early"); else out.push(ctx.cancel ? `${pad}return true` : `${pad}return`); break;
        case "m_each_player": {
          const n = ++count;
          out.push(`${pad}for index_${n} in 0..<flint.player_count() do`, `${pad}    var player_${n} = flint.player_at(index_${n})`, ...inside("DO", { ...ctx, loop: true, args: { ...ctx.args, player: { c: `player_${n}`, t: "Player" } } }), `${pad}end`);
          break;
        }
        case "m_each_given": {
          const n = ++count;
          out.push(`${pad}for name_${n}, value_${n} in ${given(b, ctx)} do`, ...inside("DO", { ...ctx, loop: true, args: { ...ctx.args, name: { c: `name_${n}`, t: "string" }, value: { c: `value_${n}`, t: "string" } } }), `${pad}end`);
          break;
        }
        case "m_wait": {                    // the rest becomes a function that is called later
          const name = `${script}_later_${++count}`, pack = [], open = [], args = {}, lost = [];
          let at = 0;
          for (const [key, v] of Object.entries(ctx.args)) {
            if (v.t === "Player") { pack.push(`flint.name(${v.c})`); open.push(`    if not flint.is_online(mm_cut[${at}]) do`, "        return", "    end", `    var ${key} = flint.player(mm_cut[${at}])`); at++; }
            else if (v.t === "string") { pack.push(`${v.c}.replace("|", "/")`); open.push(`    var ${key} = mm_cut[${at++}]`); }
            else if (["int", "double", "bool"].includes(v.t)) { pack.push(`string(${v.c})`); open.push(`    var ${key} = ${v.t}(mm_cut[${at++}])`); }
            else if (v.t === "Place") { pack.push(`flint.world_id(flint.place_world(${v.c}))`, ...["x", "y", "z"].map((a) => `string(flint.place_${a}(${v.c}))`)); open.push(`    var ${key} = flint.place(flint.world_named(mm_cut[${at}]), int(mm_cut[${at + 1}]), int(mm_cut[${at + 2}]), int(mm_cut[${at + 3}]))`); at += 4; }
            else if (v.t === MORE) { packs = true; pack.push(`mm_pack(${v.c})`); open.push(`    var ${key} = mm_unpack(mm_cut[${at++}])`); }
            else { lost.push(key); continue; }
            args[key] = { c: key, t: v.t };
          }
          out.push(`${pad}flint.after(${V("S", "double")}, "${name}", ${pack.join(' + "|" + ') || '""'})`);
          functions.push([`function ${name}(string mm_packed) returns void`, ...(at ? ['    var mm_cut = mm_packed.split("|")'] : []), ...open, ...body(b.getInputTargetBlock("DO"), { args, lost, what: "what was before" }, 1), "end"]);
          break;
        }
        case "m_cancel": if (!ctx.cancel) problem(b, `${ctx.what} cannot be stopped`); else out.push(`${pad}return false`); break;
        case "m_set_number": case "m_set_text": case "m_set_bool": case "m_set_player": case "m_set_place": { const v = variable(F("V")), c = V("A", v.type); out.push(`${pad}${v.name} = ${v.type === "Player" ? `flint.name(${c})` : c}`); break; }
        case "m_var_set": { const v = shared(b, F("V"), ctx); if (v) out.push(pad + v.write(V("A", v.t))); break; }
        case "m_var_add": { const v = shared(b, F("V"), ctx); if (!v) break; if (v.t !== "double") { problem(b, "Only numbers can be added to"); break; } out.push(pad + v.write(`${v.read} + ${V("A", "double")}`)); break; }
        case "m_change": out.push(`${pad}${variable(F("V")).name} += ${V("A", "double")}`); break;
        case "m_save": out.push(`${pad}flint.save_number(${savedName(b, ctx)}, ${V("A", "double")})`); break;
        case "m_add": { const n = savedName(b, ctx); out.push(`${pad}flint.save_number(${n}, flint.load_number(${n}) + ${V("A", "double")})`); break; }
        case "m_signal": if (!F("C")) problem(b, "Choose a component"); else out.push(`${pad}flint.after(0.05, "mm_signal", ${ctx.args.player ? `${literal(F("C") + "|")} + flint.name(${ctx.args.player.c})` : literal(F("C") + "|")})`); break;
        case "m_call": {
          const n = F("F"), target_ = tops.find((t) => t.type === "m_function" && t.getFieldValue("NAME") === n);
          if (!n) { problem(b, "Choose a function"); break; }
          const values = (target_ ? ownArgs(target_) : []).map(([a, t]) => {
            if (t === MORE) {                // the named values of this call
              const all = (b.more_ || []).map((k) => { const i = inputOf(b, "G_" + k); return `${literal(k)}: ${i ? fit(expr(i, ctx), "string", i) : '""'}`; });
              return all.length ? `{${all.join(", ")}}` : value(b, "A_" + a, t, ctx);
            }
            const here = ctx.args[a], inner = inputOf(b, "A_" + a);
            if (inner) return fit(expr(inner, ctx), t, inner);
            if (here && here.t === t) return here.c;
            if (["x", "y", "z"].includes(a) && ctx.args.place) return `flint.place_${a}(${ctx.args.place.c})`;
            if (["x", "y", "z"].includes(a) && ctx.args.player) return `flint.place_${a}(flint.place_of(${ctx.args.player.c}))`;
            return value(b, "A_" + a, t, ctx);
          });
          out.push(`${pad}${n}(${values.join(", ")})`);
          break;
        }
        default: { const f = api.get(b.type); if (f) out.push(pad + call(b, f, ctx).c); }
      }
    }
    return out;
  }

  const tops = workspace.getTopBlocks(true).filter((b) => b.isEnabled());
  const root = (b, name, params, cancel, what, list = params) => {
    const args = Object.fromEntries(params.map(([n, t]) => [n, { c: n, t }]));
    const lines = body(b.getInputTargetBlock("DO"), { args, cancel, what }, 1);
    functions.push([`function ${name}(${list.map(([n, t]) => `${typeName(t)} ${n}`).join(", ")}) returns ${cancel ? "bool" : "void"}`, ...lines, ...(cancel ? ["    return true"] : []), "end"]);
  };
  const unique = (base) => { let n = base, i = 2; while (used.has(n)) n = `${base}_${i++}`; used.add(n); return n; };
  for (const v of workspace.getVariableMap().getAllVariables()) variable(v.getId());
  for (const b of tops) {
    const F = (n) => b.getFieldValue(n);
    if (b.type === "m_event") { const e = F("E"), n = unique(`${script}_${e}`); starts.push(`flint.on("${e}", "${n}")`); root(b, n, EVENTS[e][1], EVENTS[e][2], `“${EVENTS[e][0]}”`); }
    else if (b.type === "m_function") { const n = F("NAME"); if (used.has(n)) problem(b, `Two functions are called ${n}`); used.add(n); root(b, n, ownArgs(b), false, `“${n}”`); }
    else if (b.type === "m_value") {
      const n = F("NAME"), args = F("S") === "player" ? { player: { c: "player", t: "Player" } } : {}, ctx = { args, gives: true, what: `“${n}”` };
      if (used.has(n)) problem(b, `Two functions are called ${n}`); used.add(n);
      const lines = body(b.getInputTargetBlock("DO"), ctx, 1), inner = inputOf(b, "V");
      let v = inner ? expr(inner, ctx) : { c: "0", t: "int" };
      if (!inner) problem(b, "Something is missing: what is the value?");
      if (/^[A-Z]/.test(v.t)) v = { c: fit(v, "string", b), t: "string" };
      functions.push([`function ${n}(${F("S") === "player" ? P : ""}) returns ${v.t}`, ...lines, `    return ${v.c}`, "end"]);
    }
    else if (b.type === "m_command") { const n = unique(`${script}_command`); starts.push(`flint.command(${literal(F("U"))}, "${n}"${F("OP") === "TRUE" ? ", op=true" : ""})`); if (!/^[a-z]\w*/.test(F("U"))) problem(b, "A command starts with a word, such as heal"); root(b, n, [["player", "Player"], ...commandArgs(F("U")).filter(([a]) => a !== "player")], false, "this command"); }
    else if (b.type === "m_key") { const n = unique(`${script}_key`); starts.push(`flint.key("${n}", ${literal(F("K"))}, "${n}")`); root(b, n, [["player", "Player"]], false, "a key"); }
    else if (b.type === "m_every") { const n = unique(`${script}_every`); starts.push(`flint.every(${Math.max(0.05, Number(F("N")))}, "${n}")`); root(b, n, [], false, "a timer"); }
    else if (b.type === "m_used") { const n = unique(`${script}_used`); starts.push(`flint.when_used(${literal(F("I"))}, "${n}")`); root(b, n, [["player", "Player"], ["stack", "Stack"]], false, "using an item"); }
  }
  const zero = { double: "0.0", string: '""', bool: "false", Player: '""', Place: "null" }, held = { Player: "string", Place: "flint.Place?" };
  const code = ["# Written by Modmancer from the blocks of this script; changes made here are lost.", "import flint", "",
    ...[...names.values()].map((v) => `${held[v.type] || v.type} ${v.name} = ${zero[v.type]}`), ...(names.size ? [""] : []), ...starts, ...(starts.length ? [""] : []),
    ...functions.flatMap((f) => [...f, ""]), ...(packs ? PACKS : []), ...(tidy ? ["private function tidy(double n) returns string", "    return string(int(n)) if n == double(int(n)) else string(n)", "end", ""] : [])].join("\n");
  return { code, problems };
}
