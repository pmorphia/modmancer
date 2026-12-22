// What makes the editor easier to look at: lines around blocks, contrast, sizes, colors, light, and
// less movement. The same controls are behind the eye at the top, where the scene stays in view,
// and on the Mod page.
import { app, $, h, on, emit, setSetting, popover, blip, toast } from "./util.js";

const root = document.documentElement, wants = matchMedia("(prefers-contrast: more)");
const MARKS = { "": "Like the theme", "#ffffff": "White", "#ffe100": "Yellow", "#00e5ff": "Cyan", "#ff4fd8": "Pink", "#111111": "Black" };

export function apply() {
  const s = app.settings;
  root.style.setProperty("--text", s.text || 1);
  s.mark ? root.style.setProperty("--mark", s.mark) : root.style.removeProperty("--mark");
  root.classList.toggle("contrast", s.contrast ?? wants.matches);
  root.classList.toggle("plain", !!s.plain);
  root.classList.toggle("calm", s.motion === "calm");
  emit("look");
}
on("ready", apply); wants.addEventListener("change", apply);
const keep = (key, value) => { setSetting(key, value); apply(); };

export function looks() {
  const s = app.settings;
  const slide = (label, key, usual, min, max, step, say) => {
    const now = s[key] ?? usual, input = h("input", { type: "range", min, max, step, value: now, "aria-valuetext": say(now),
      oninput: (e) => { s[key] = +e.target.value; e.target.setAttribute("aria-valuetext", say(s[key])); if (key !== "text") apply(); }, onchange: (e) => keep(key, +e.target.value) });
    return h("label.row", h("span", label), input);
  };
  const check = (label, value, set) => h("label.row.check", h("span", label), h("input", { type: "checkbox", checked: value, onchange: (e) => set(e.target.checked) }));
  const percent = (n) => Math.round(n * 100) + " percent";
  const colors = h("div.colors", { role: "radiogroup", "aria-label": "Color of the outline" }, Object.entries(MARKS).map(([value, name]) => h("button", {
    type: "button", role: "radio", title: name, "aria-label": name, "aria-checked": (s.mark || "") === value, style: { background: value || "var(--accent)" },
    onclick: (e) => { keep("mark", value); for (const b of colors.children) b.setAttribute("aria-checked", b === e.currentTarget); },
  })));
  return h("div.looks",
    h("h3", "The scene"),
    slide("Lines around blocks", "edges", 0.35, 0, 1, 0.05, (n) => n ? percent(n) : "off"),
    slide("Light", "light", 1, 0.6, 2.4, 0.1, percent),
    slide("Width of view", "view", 70, 45, 100, 5, (n) => n + " degrees"),
    check("Haze in the distance", s.haze !== false, (v) => keep("haze", v)),
    check("Names over components", s.names !== false, (v) => keep("names", v)),
    h("h3", "What you point at"),
    slide("Outline", "thick", 1, 1, 3, 0.25, (n) => n + " times as thick"),
    h("div.row", h("span", "Color"), colors),
    h("h3", "Everything else"),
    slide("Text size", "text", 1, 0.9, 1.5, 0.05, percent),
    check("More contrast", root.classList.contains("contrast"), (v) => keep("contrast", v)),
    check("Plain letters", !!s.plain, (v) => keep("plain", v)),
    check("Less movement", s.motion === "calm", (v) => keep("motion", v ? "calm" : "full")),
    window.modmancer_stuck && check("Safe drawing", s.drawing === "safe", (v) => { setSetting("drawing", v ? "safe" : ""); toast("Used from the next start of Modmancer"); }));
}
export function openLooks() {
  const r = $("#look").getBoundingClientRect();
  popover(r.right - 336 * (app.settings.text || 1), r.bottom + 8, looks());
}
// O turns the lines around blocks off, and on again.
export function flipEdges() {
  const s = app.settings, on_ = (s.edges ?? 0.35) > 0;
  if (on_) setSetting("edgesWere", s.edges ?? 0.35);
  keep("edges", on_ ? 0 : s.edgesWere || 0.35); blip(on_ ? "off" : "on");
}
