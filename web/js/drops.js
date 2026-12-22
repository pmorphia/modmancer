// What happens when a script, a variable, or a trait is let go over something: over a block or a
// component of the scene, or over a property, an event, or a trait in the panel.
import { app, menu, toast } from "./util.js";
import * as E from "./editor.js";
import { TYPES, BLOCK, TRAITS } from "./components.js";

const parse = (thing) => { const i = thing.indexOf(":"); return { kind: thing.slice(0, i), id: thing.slice(i + 1) }; };
const functionOf = (id) => E.functionList().find((f) => f.id === id);
// The name by which a function's result is used in texts and properties, if it gives one.
const valueName = (id) => app.project.values?.find((v) => v.source === "function" && `${v.module}.${v.member}` === id)?.name;
export const nameFrom = (thing) => { const { kind, id } = parse(thing); return kind === "variable" ? id : kind === "script" ? valueName(id) : null; };
const nothingBack = (id) => toast(`${id.split(".").pop()} gives nothing back, so it cannot decide a value. Drop it on something that happens, or use the block “value … is …” in a script`, "bad");

export function setProp(c, key, value) { E.change(() => { c.props[key] = value; }); }
const add = (text, name) => text ? `${text}${/\s$/.test(text) ? "" : " "}{${name}}` : `{${name}}`;
const CAN = (p) => !["items", "trades", "script"].includes(p.type);

// A property takes variables and functions; one for a script takes the script itself.
export function asProperty(e, p, get, set) {
  e.takes = (thing) => { const { kind } = parse(thing); return p.type === "script" ? kind === "script" : kind === "variable" || kind === "script"; };
  e.gives = (thing) => {
    if (p.type === "script") return set(parse(thing).id);
    const name = nameFrom(thing);
    if (!name) return nothingBack(parse(thing).id);
    set(p.type === "text" ? add(get(), name) : `{${name}}`);
  };
  return e;
}
// Something that happens takes scripts, for one or for several at once.
export function asEvent(e, ids, event) {
  e.takes = (thing) => thing.startsWith("script:");
  e.gives = (thing) => call(ids, event, parse(thing).id);
  return e;
}
export function call(ids, event, script) {
  if (ids.length === 1) return E.link(ids[0], event, "", script);
  E.change(() => { for (const from of ids) { const l = { from, event, to: "", action: script }; if (!E.linked(l)) app.scene.links.push(l); } });
  toast(`${ids.length} blocks call ${script.split(".").pop()}`, "good"); E.chooseBlocks([], "add");
}

function decide(c, name, x, y) {
  const list = TYPES[c.type].props.filter(CAN);
  if (!list.length) return toast(`${c.name} has no properties`, "bad");
  menu(x, y, list.map((p) => [p.label, () => { setProp(c, p.key, p.type === "text" ? add(c.props[p.key], name) : `{${name}}`); E.select([c.id]); }, "variables"]), `{${name}} decides`);
}

// In the scene. `aim` is what is under the pointer.
export function drop({ kind, id }, aim, x, y) {
  if (kind === "trait") {
    if (!aim.cell) return toast(`${TRAITS[id].label} is for blocks: let go over one`);
    return E.mark(E.withOthers(aim.cell), id);
  }
  const c = aim.component && E.find(aim.id);
  if (kind === "variable") {
    if (c) return decide(c, id, x, y);
    const at = E.standing(aim.hit);
    if (at) { at[1] += 1.5; E.place("text", at, { name: id, props: { text: `${id}: {${id}}` } }); }
    return;
  }
  const f = functionOf(id);
  if (!f) return toast("This function is gone", "bad");
  const runner = () => { const at = E.standing(aim.hit); if (at) E.place("runner", at, { name: f.name, props: { script: id } }); };
  const title = f.name + "()";
  if (c?.type === "runner") { setProp(c, "script", id); return E.select([c.id]); }
  if (c) {
    const outs = Object.entries(TYPES[c.type].out), name = valueName(id);
    const go = (e) => () => { E.link(c.id, e, "", id); E.select([c.id]); };
    if (!outs.length && !name) return nothingBack(id);
    if (outs.length === 1 && !name) return go(outs[0][0])();
    if (!outs.length) return decide(c, name, x, y);
    return menu(x, y, [...outs.map(([e, label]) => ["When " + label, go(e), "wire"]), ...(name ? [null, ["Decide a property…", () => decide(c, name, x, y), "variables"]] : [])], title);
  }
  if (aim.cell) {
    const ids = E.withOthers(aim.cell).map((k) => "@" + k.join());
    return menu(x, y, [...Object.entries(BLOCK.out).map(([e, label]) => ["When " + label, () => { if (ids.length === 1) E.chooseBlocks([aim.cell]); call(ids, e, id); }, "wire"]), null, ["Run it at this place", runner, "components"]], title);
  }
  runner();
}
