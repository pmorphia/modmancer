// The Mod page: what the mod is called, where its scene stands, and ways to build and test it.
import { app, api, $, h, icon, on, emit, setSetting, toast, cascade } from "./util.js";
import { save } from "./editor.js";
import { run } from "./run.js";
import { looks } from "./look.js";
import { THEMES, setTheme } from "./theme.js";

export function draw() {
  const { about, main, id } = app.project, o = app.scene.origin;
  const entry = (label, key, hint, check) => { const [section, name] = key.split("."); return h("label.row", h("span", label), h("input", { value: about[key] || "", spellcheck: false, onchange: async (e) => {
    const value = e.target.value.trim();
    if (check && !check.test(value)) { e.target.value = about[key] || ""; return toast(hint, "bad"); }
    try { await api("project/about", { section, key: name, value }); about[key] = value; if (key === "Jar.name") $("#project-name").textContent = value; } catch (x) { toast(x.message, "bad"); }
  } }), hint && h("small", hint)); };
  const check = (label, value, set) => h("label.row.check", h("span", label), h("input", { type: "checkbox", checked: value, onchange: (e) => set(e.target.checked) }));
  const number = (key) => h("input", { type: "number", step: 1, value: o[key], onchange: (e) => { o[key] = Math.round(+e.target.value) || 0; e.target.value = o[key]; save(); emit("moved-scene"); } });
  const world = async (key, value) => { try { await api("project/about", { section: "World", key, value }); about["World." + key] = value; save(); emit("other-world"); toast("Press Reset, and the next game starts in this world"); draw(); } catch (x) { toast(x.message, "bad"); } };
  const sheet = h("div.sheet", h("h1", about["Jar.name"] || id), h("div.columns",
    h("div", h("section", h("h2", "About"), entry("Name", "Jar.name"), entry("Version", "Jar.version", "Numbers with points, such as 0.2.0", /^\d+(\.\d+)*[\w.+-]*$/), entry("Description", "Jar.description"), entry("Authors", "Flint.authors", "Separated by commas"), entry("License", "Flint.license"), entry("Website", "Flint.website"),
      h("div.row", h("span", "Id"), h("code", id)), h("div.row", h("span", "Your main file"), h("code", main || "none"))),
    h("section", h("h2", "In the game"), app.info.worlds && [
      h("label.row", h("span", "World"), h("select", { onchange: (e) => world("type", e.target.value) }, [["flat", "Flat"], ["normal", "Landscape, from a seed"], ["large_biomes", "Large biomes"], ["amplified", "Amplified"]].map(([k, name]) => h("option", { value: k, selected: k === (about["World.type"] || "flat") }, name)))),
      (about["World.type"] || "flat") !== "flat" && h("label.row", h("span", "Seed"), h("input", { value: about["World.seed"] || "", placeholder: "Any", spellcheck: false, onchange: (e) => world("seed", e.target.value.trim()) }))], h("label.row", h("span", "Scene stands"), h("select", { onchange: (e) => { o.mode = e.target.value; save(); draw(); emit("moved-scene"); } }, h("option", { value: "ground", selected: o.mode === "ground" }, "On the ground"), h("option", { value: "fixed", selected: o.mode === "fixed" }, "At a height"))),
      h("div.row", h("span", o.mode === "fixed" ? "At x y z" : "At x z"), h("div.three", number("x"), o.mode === "fixed" && number("y"), number("z")), o.mode !== "fixed" && (about["World.type"] || "flat") !== "flat" && h("small", "Counted from where the game starts players")),
      check("Hide the game's messages about commands", app.scene.quiet !== false, (v) => { app.scene.quiet = v; save(); }))),
    h("div", h("section", h("h2", "Run"), h("div.run", h("button.solid", { onclick: () => run("client") }, icon("play"), "Play"), h("button.solid", { onclick: () => run("build") }, icon("box"), "Build the jar"), h("button.ghost", { onclick: () => run("check") }, "Look for mistakes"), h("button.ghost", { onclick: () => run("test") }, "Run the tests"))),
      h("section", h("h2", "Modmancer"),
        h("label.row", h("span", "Time of day"), h("select", { onchange: (e) => setTheme(e.target.value) }, Object.entries(THEMES).map(([k, t]) => h("option", { value: k, selected: document.documentElement.dataset.theme === k }, t.name)))),
        h("label.row", h("span", "Camera turns"), h("input", { type: "range", min: 0.2, max: 4, step: 0.1, value: app.settings.sensitivity || 1, onchange: (e) => setSetting("sensitivity", +e.target.value) })),
        check("Sounds", app.settings.sounds !== false, (v) => setSetting("sounds", v)), h("label.row", h("span", "Loudness"), h("input", { type: "range", min: 0.1, max: 1, step: 0.05, value: app.settings.volume ?? 0.7, oninput: (e) => { app.settings.volume = +e.target.value; }, onchange: (e) => setSetting("volume", +e.target.value) }))),
      h("section", h("h2", "Easier to look at"), looks()))));
  $("#view-mod").replaceChildren(sheet);
  cascade(sheet.querySelectorAll("section"));
}
