// Starts the editor, and moves between its four workspaces.
import { app, api, $, h, icon, on, emit, animate, blip, toast, ask, calm, Spring } from "./util.js";
import { setTheme, buildDial, tiles } from "./theme.js";
import * as mc from "./mc.js";
import * as W from "./world.js";
import * as S from "./stage.js";
import * as E from "./editor.js";
import { drawLibrary } from "./panels.js";
import "./run.js";
import "./resize.js";
import "./watch.js";
import "./land.js";
import { openLooks } from "./look.js";
import * as scripts from "./scripts.js";
import * as resources from "./resources.js";
import * as mod from "./mod.js";
import { startTutorial, stopTutorial } from "./tutorial.js";

const TABS = { editor: "Editor", scripts: "Scripts", resources: "Resources", mod: "Mod" }, names = Object.keys(TABS);
const hopX = new Spring(0, 90, 13);
let hop = 1;

export function go(tab, detail) {
  if (!app.project) return;
  if (tab === app.tab && !detail) return;
  const from = app.tab, way = names.indexOf(tab) > names.indexOf(from) ? 1 : -1, old = $("#view-" + from), next = $("#view-" + tab);
  app.tab = tab;
  if (from !== tab) {
    document.activeElement?.blur?.();
    // The workspaces are sides of one block, and it turns, seen from a little above and without
    // perspective: each side is then a flat shape that only stretches and leans, which plain matrices
    // can do. Never use 3D transforms on pages: with much on them, WebKit stops drawing for seconds.
    for (const v of $("#views").children) { v.getAnimations().forEach((a) => a.cancel()); v.classList.remove("turns"); v.hidden = v !== old && v !== next; }
    W.setAwake(tab === "editor");
    const half = $("#views").clientWidth / 2, high = 0.1;
    const side = (fresh) => {
      const out = [];
      for (let i = 0; i <= 30; i++) {
        const t = i / 30, a = t * t * (3 - 2 * t) * Math.PI / 2, c = Math.cos(a), s = Math.sin(a), k = 1 - 0.13 * Math.sin(a * 2);
        const [wide, lean, x, y] = fresh ? [s, -c, c, s - 1] : [c, s, -s, c - 1];      // of a side that is 2 wide
        out.push({ transform: `matrix(${[Math.max(0.002, wide) * k, way * lean * high * k, 0, k, way * x * half * k, y * half * high * k].map((n) => n.toFixed(5)).join()})` });
      }
      return out;
    };
    old.classList.add("turns"); next.classList.add("turns");
    animate(old, side(false), { duration: 560, easing: "linear", fill: "forwards" });
    animate(next, side(true), { duration: 560, easing: "linear" }).onfinish = () => { next.classList.remove("turns"); old.classList.remove("turns"); old.getAnimations().forEach((a) => a.cancel()); old.hidden = true; };
    blip("tab", 0.9 + names.indexOf(tab) * 0.12);
  }
  markTab();
  if (tab === "scripts") detail && app.project.scripts[detail] ? scripts.openScript(detail) : scripts.draw();
  if (tab === "resources") resources.draw(detail);
  if (tab === "mod") mod.draw();
  emit("tab", tab);
}
on("go", go);
on("open-script", (module) => { const name = module.replace(/^scripts\//, ""); app.project.scripts[name] ? go("scripts", name) : go("resources", module + ".fw"); });

function markTab() {
  for (const b of $("#tabs").querySelectorAll("button")) { const on_ = b.dataset.tab === app.tab; b.setAttribute("aria-selected", on_); b.tabIndex = on_ ? 0 : -1; if (on_) { const x = b.offsetLeft + b.offsetWidth / 2 - 7; if (Math.abs(x - hopX.target) > 1) { hopX.target = x; hop = 0; leap(); } } }
}
function buildTabs() {
  $("#tabs").append(...names.map((t, i) => h("button", { role: "tab", "data-tab": t, "aria-controls": "view-" + t, title: `${TABS[t]} (Alt+${i + 1})`, onclick: () => go(t) }, icon(t), h("span", TABS[t]))));
  $("#tabs").addEventListener("keydown", (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { go(names[(names.indexOf(app.tab) + d + 4) % 4]); $(`#tabs [data-tab=${app.tab}]`).focus(); } });
  document.fonts?.ready.then(markTab); addEventListener("resize", markTab);
}
let leaping = false;
function leap() {                          // the copper cube hops to the open tab
  if (leaping) return;
  leaping = true;
  let last = performance.now();
  (function tick(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (hop >= 1 && hopX.still) { leaping = false; return; }
    requestAnimationFrame(tick);
    hop = Math.min(1, hop + dt / 0.46);
    hopX.step(dt);
    $("#hopper").style.transform = `translate(${hopX.value}px, ${calm() ? 0 : -Math.sin(hop * Math.PI) * 30}px) rotate(${calm() ? 0 : hop * 180}deg)`;
  })(last);
}

// Ctrl+Tab, as between windows: hold Ctrl, press Tab until the right one is up, let go.
let choice = -1;
function switcher(step) {
  if (choice < 0) { choice = names.indexOf(app.tab); const s = h("div", { id: "switcher" }, names.map((t) => h("div.px", icon(t), TABS[t]))); $("#layer").append(s); animate(s, [{ opacity: 0, transform: "scale(1.12)" }, { opacity: 1, transform: "none" }], { duration: 260 }); }
  choice = (choice + step + names.length) % names.length;
  [...$("#switcher").children].forEach((e, i) => e.classList.toggle("on", i === choice));
  blip("tick", 1 + choice * 0.15);
}
const settle = () => { if (choice < 0) return; const t = names[choice]; choice = -1; $("#switcher")?.remove(); go(t); };
addEventListener("keydown", (e) => {
  if (!app.project) return;
  if (e.ctrlKey && (e.code === "Tab" || e.code === "Backquote")) { e.preventDefault(); e.stopPropagation(); switcher(e.shiftKey ? -1 : 1); }
  else if (e.altKey && /^Digit[1-4]$/.test(e.code)) { e.preventDefault(); go(names[+e.code[5] - 1]); }
  else if ((e.ctrlKey || e.metaKey) && e.code === "KeyS") { e.preventDefault(); E.save.now().then(() => { toast("Saved"); blip("saved"); }); }
}, true);
addEventListener("keyup", (e) => e.key === "Control" && settle(), true);
addEventListener("blur", settle);

// Projects ---------------------------------------------------------------------------------

async function load(info, fresh) {
  if (info) { app.info = info; app.project = info.project; }
  const p = app.project;
  app.scene = { origin: { mode: "ground", x: 0, y: 64, z: 0 }, components: [], links: [], palette: [], blocks: [], content: [], quiet: true, variables: [], marks: {}, types: {}, ...(p.scene || {}) };
  app.problems = [];
  E.forget(); S.selected.clear(); E.chosen.clear();
  E.bar.slots = app.scene.hotbar || E.bar.slots; E.bar.active = 0;
  await mc.loadOwn();
  W.loadBlocks(app.scene);
  if (fresh) starter();
  S.sync(); E.drawBar(); drawLibrary(); E.drawTools(); emit("selection");
  $("#project-name").textContent = p.about["Jar.name"] || p.id;
  document.title = `${p.about["Jar.name"] || p.id} · Modmancer`;
  $("#saved").textContent = "";
  W.rebuildGround(); W.reveal(); emit("marks"); emit("loaded");
  if (fresh) E.save();
}
const WORLDS = [["flat", "Flat"], ["normal", "Landscape, from a seed"]];
// A new mod starts with a small place to stand on.
function starter() {
  const b = (x, y, z, s) => W.setBlock(x, y, z, s);
  for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) if (Math.abs(x) + Math.abs(z) < 6) b(x, 0, z, Math.abs(x) + Math.abs(z) > 3 ? "minecraft:cobblestone" : "minecraft:stone_bricks");
  for (const [x, z] of [[-3, -2], [3, -2], [-3, 2], [3, 2]]) { b(x, 1, z, mc.defaultState("oak_fence")); b(x, 2, z, mc.defaultState("lantern")); }
  app.scene.components.push({ id: "c1", type: "text", name: "Title", pos: [0.5, 3, 0.5], yaw: 0, props: { text: `&6&l${app.project.about["Jar.name"] || app.project.id}`, size: 3, turns: true, background: false, shadow: true, onload: true } });
}

function projects() {
  if ($("#projects")) return;
  const close = () => { box.remove(); removeEventListener("keydown", key, true); }, key = (e) => { if (e.key === "Escape" && app.project && !$(".dialog")) { e.stopPropagation(); close(); } };
  const opened = async (work, fresh) => {
    try { if (E.save.waiting()) await E.save.now(); const info = await work; close(); stopTutorial(false); await load(info, fresh); go("editor"); if (app.tab !== "editor") return; greet(); } catch (e) { toast(e.message, "bad"); }
  };
  const make = async () => { const v = await ask("New mod", [{ key: "name", label: "Name", placeholder: "Crystal Caves", check: (n) => /^[a-z]/i.test(n.trim()) && n.trim().length > 1 ? "" : "Start with a letter, and use 2 or more" }, ...(app.info.worlds ? [{ key: "world", label: "World", value: "flat", options: WORLDS }, { key: "seed", label: "Seed", placeholder: "Any", hint: "A number or words. The same seed makes the same land.", when: (v) => v.world !== "flat" }] : []), { key: "directory", label: "In the folder", value: app.info.cwd }], "Start it"); if (v) opened(api("project/new", v), true); };
  const find = async () => { const v = await ask("Open a mod", [{ key: "path", label: "Its folder, the one with jar.cw", value: app.info.cwd }], "Open"); if (v) opened(api("project/open", v)); };
  const box = h("div", { id: "projects", onpointerdown: (e) => e.target === box && app.project && close() }, h("div.welcome.px",
    h("div.left", h("div", h("h1", "Modmancer"), h("p", "Walk through your mod while you make it. Place things, connect them, press Play.")), h("div", { style: { display: "grid", gap: "6px" } }, h("button.solid", { onclick: make }, icon("plus"), "New mod"), h("button.ghost", { onclick: find }, icon("import"), "Open a folder"))),
    h("div.recent", h("h2", "Your mods"), app.info.recent.length ? app.info.recent.map((p) => h("button", { onclick: () => opened(api("project/open", { path: p })) }, p.split("/").pop(), h("small", p))) : h("p", { style: { color: "var(--dim)" } }, "Mods you open appear here."),
      !app.info.flint && h("div.warning", "Flint is not installed. Get it with: pulley pull polymorphia.flint"), !app.info.makesJars && h("div.warning", "This Flywheel cannot build mods; version 2.37 or newer can. Editing works."))));
  $("#layer").append(box); addEventListener("keydown", key, true);
  animate(box.firstChild, [{ transform: "translateY(46px)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 520 });
  api("info").then((i) => { app.info = i; }).catch(() => {});
}
function greet() {
  if (!app.settings.taught) setTimeout(startTutorial, calm() ? 0 : 1100);
  if (mc.plain) toast("Minecraft's files are not on this computer yet, so only a few blocks are shown. Press Play once to fetch them, then reload.");
}

// The spark burns the curtain away, tile by tile.
function openCurtain() {
  const c = $("#curtain");
  if (calm()) return c.remove();
  blip("open");
  const t = tiles(getComputedStyle(c).backgroundColor, innerWidth / 2, innerHeight / 2, false, 900);
  c.remove(); t.done.then(t.gone);
}

// Blocks and the preview of pictures take a moment to start: better behind the curtain than on the first visit.
async function warm() {
  for (const [tab, start] of [["scripts", () => scripts.draw()], ["resources", () => resources.draw()]]) {
    const view = $("#view-" + tab);
    view.style.visibility = "hidden"; view.hidden = false;
    try { await start(); } catch (e) { console.error(e); }
    if (app.tab !== tab) view.hidden = true;
    view.style.visibility = "";
  }
}
async function boot() {
  try {
    app.info = await api("info");
    app.settings = app.info.settings; app.project = app.info.project;
    emit("ready");
    const hour = new Date().getHours();
    setTheme(app.settings.theme || (hour >= 7 && hour < 17 ? "noon" : hour >= 17 && hour < 21 ? "dusk" : "night"), 0, 0, false);
    buildDial(); buildTabs(); $("#help").append(icon("help")); $("#look").append(icon("eye")); $("#look").onclick = openLooks;
    $("#brand").onclick = projects; $("#help").onclick = () => { if (!app.project) return; go("editor"); startTutorial(); };
    await mc.loadPack();
    W.startWorld();
    if (app.project) await load(); else W.reveal();
    if (app.project) await warm();
    openCurtain();
    app.project ? greet() : projects();
  } catch (e) {
    console.error(e);
    $("#curtain")?.querySelector("p")?.replaceChildren(e.message);
  }
}
addEventListener("beforeunload", (e) => { if (E.save.waiting()) { E.save.now(); e.preventDefault(); } });
window.modmancer = { app, E, S, W, mc, go, startTutorial };       // for the console and for tests
boot();
