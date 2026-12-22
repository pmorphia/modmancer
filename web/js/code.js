// The text editor for Flywheel: CodeMirror with the highlighter and suggestions of Solenoid.
import { h } from "./util.js";

let setup;
function parts() {
  if (setup) return setup;
  const { EditorView, keymap, lineNumbers, highlightActiveLine, drawSelection } = CM.view, L = CM.language, t = CM.highlight.tags, FL = FlywheelLang;
  const colors = L.HighlightStyle.define([
    { tag: [t.keyword, t.controlKeyword, t.modifier, t.definitionKeyword], color: "var(--accent)" }, { tag: [t.string, t.special(t.string)], color: "var(--second)" }, { tag: t.comment, color: "var(--dim)", fontStyle: "italic" },
    { tag: [t.number, t.bool, t.atom, t.null], color: "color-mix(in srgb, var(--second) 60%, var(--ink))" }, { tag: [t.typeName, t.className], color: "color-mix(in srgb, var(--accent) 55%, var(--ink))" },
    { tag: [t.function(t.variableName), t.escape], color: "var(--ink)", fontWeight: "600" }]);
  const flywheel = L.StreamLanguage.define(FL.mode);
  return setup = (language, readOnly, changed, save) => [
    lineNumbers(), drawSelection(), L.syntaxHighlighting(colors), L.bracketMatching(), L.indentUnit.of("    "),
    language === "fw" ? flywheel : language === "json" ? CM.json() : [], CM.state.EditorState.readOnly.of(readOnly), EditorView.editable.of(!readOnly),
    readOnly ? [] : [CM.commands.history(), highlightActiveLine(), CM.search.search(), keymap.of([{ key: "Mod-s", run: () => { save?.(); return true; } }, ...CM.search.searchKeymap, ...CM.commands.historyKeymap, CM.commands.indentWithTab, ...CM.commands.defaultKeymap])],
    EditorView.updateListener.of((u) => { if (u.docChanged) changed?.(u.state.doc.toString()); }),
  ];
}
export function codeEditor(text, { language = "fw", readOnly = false, changed, save } = {}) {
  const host = h("div.cm-host");
  const view = new CM.view.EditorView({ parent: host, state: CM.state.EditorState.create({ doc: text, extensions: parts()(language, readOnly, changed, save) }) });
  return { host, view, set(next) { if (view.state.doc.toString() !== next) view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: next } }); } };
}
