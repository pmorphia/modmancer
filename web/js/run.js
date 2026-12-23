// Runs the game with the mod through Flint, and shows what it says.
import { app, api, $, h, icon, toast, confirm, animate, SOFT, emit, on, blip, debounce, setSetting } from "./util.js";
import { save } from "./editor.js";

const panel = $("#console");
let job = 0, kind = "", starting = false, stopping = false, resetting = false, output, title, follow = true;
const NAMES = { client: "The game", test: "Tests", check: "Check", build: "Build", server: "Server" };

export function drawPlay() {
  const b = $("#play");
  b.replaceChildren(icon(job ? "stop" : "play"), starting ? "Starting" : job && stopping ? "Stopping" : job ? "Stop" : "Play");
  b.setAttribute("aria-busy", starting || (!!job && stopping));
  drawReady();
  b.title = job ? "Stop the game" : "Try the mod in Minecraft (F5)";
  const r = $("#reset"), other = !!job && kind !== "client";
  r.replaceChildren(icon("reset"), h("span", resetting ? "Resetting" : "Reset"));
  r.setAttribute("aria-busy", resetting); r.setAttribute("aria-label", "Reset player and world"); r.disabled = resetting || starting || other;
  r.title = "Reset player and world";
}
export function openConsole() {
  if (!panel.hidden) return;
  title = h("span", "Output"); output = h("pre", { tabIndex: 0, onscroll: () => { follow = output.scrollTop + output.clientHeight > output.scrollHeight - 30; } });
  panel.replaceChildren(h("header", title, h("button.ghost", { title: "Close", "aria-label": "Close", onclick: closeConsole }, icon("close"))), output);
  panel.hidden = false;
  animate(panel, [{ transform: "translateY(100%)" }, { transform: "none" }], { duration: 480, easing: SOFT });
}
function closeConsole() { animate(panel, [{ transform: "none" }, { transform: "translateY(100%)" }], { duration: 220, easing: "ease-in" }).onfinish = () => { panel.hidden = true; }; }
function write(text) {
  const lines = document.createDocumentFragment();
  for (const line of text.replace(/\x1b\[[0-9;]*m/g, "").split(/(?<=\n)/).slice(-1000)) lines.append(h("span", { class: /error|✗|exception|problem/i.test(line) ? "bad" : /^\[|INFO/.test(line) ? "dim" : "" }, line));
  output.append(lines);
  while (output.childNodes.length > 1000) output.firstChild.remove();
  if (follow) output.scrollTop = output.scrollHeight;
}
export async function run(mode = "client") {
  if (starting || resetting) return;       // pressed again before the host answered
  if (job) return stop();
  if (!app.project) return;
  starting = true; stopping = false; making = ""; drawPlay();
  try {
    emit("before-run");
    await save.now();
    const waiting = mode === "client" && app.settings.ready ? (await api("run/show", {}, 20)).id : 0;
    warm = { id: 0, state: "off" };
    const { id } = waiting ? { id: waiting } : await api("run/start", { mode }, 20);
    job = id; kind = mode; starting = false; drawPlay(); if (mode === "client") { emit("playing"); emit("world-opens"); blip("launch"); }
    openConsole(); output.replaceChildren(); follow = true;
    title.textContent = NAMES[mode];
    write(waiting ? "The game was loaded already: here it is.\n" : mode === "client" ? "Building the mod and starting Minecraft. The first time takes a while.\n" : "");
    let offset = 0, log = "", lost = 0;
    for (;;) {
      let r;
      try { r = await api("run/poll", { id, offset }, 6); lost = 0; }
      catch (e) { if (++lost > 5) throw e; await new Promise((d) => setTimeout(d, 700)); continue; }     // one lost answer is not the end
      if (r.game?.includes("the scene is ready") && !log.includes("the scene is ready")) blip("ready");
      if (r.text) write(r.text);
      if (r.game && r.game !== log) { const old = log.slice(-400), at = old ? r.game.lastIndexOf(old) : -1; write(at >= 0 ? r.game.slice(at + old.length) : r.game); log = r.game; }
      offset = r.offset;
      if (!r.alive) {
        const well = r.status === 0;
        title.textContent = `${NAMES[mode]}: ${stopping ? "stopped" : well ? "done" : "ended with a problem"}`;
        if (stopping || well) blip("halt");
        if (!stopping && (mode !== "client" || (!well && r.status > 0))) toast(well ? { check: "No mistakes found", build: "Built: the jar is in build/", test: "All tests passed" }[mode] || "Done" : "Flint found a problem; the output says what", well ? "good" : "bad");
        break;
      }
      await new Promise((d) => setTimeout(d, mode === "client" ? 900 : 400));
    }
  } catch (e) { toast(e.message, "bad"); }
  job = 0; starting = stopping = false; drawPlay(); emit("played");
  load();
}
export async function stop() { if (!job || stopping) return; stopping = true; drawPlay(); await api("run/stop", { id: job }, 10).catch((e) => { stopping = false; drawPlay(); toast(e.message, "bad"); }); }
$("#play").addEventListener("click", () => run());

// The world the mod is tried in keeps what happened in it. This makes it new, and plays again if it was open.
export async function reset() {
  if (!app.project || resetting || starting || (job && kind !== "client")) return;
  if (!await confirm("Reset player and world?", "The game starts from the beginning. Your mod is not touched.", "Reset")) return;
  if (starting || resetting || (job && kind !== "client")) return;
  const again = !!job;
  resetting = true; if (job) stopping = true;
  turn++; warm = { id: 0, state: "off" }; drawPlay();
  let done = false;
  try {
    const { wiped } = await api("run/reset", { id: job }, 40);
    for (let i = 0; job && i < 100; i++) await new Promise((d) => setTimeout(d, 100));      // until run() has seen the end
    done = true; blip("remove"); toast(wiped ? "Player and world are reset" : "Player and world were new already", "good");
  } catch (e) { toast(e.message, "bad"); }
  resetting = false; drawPlay();
  if (done) emit("reset");
  if (done && again) run(); else load();
}
$("#reset").addEventListener("click", reset);

// The lightning switch: the game waits, loaded and without a window, and is loaded again after
// every change. Play then only has to show it.
let warm = { id: 0, state: "off" }, turn = 0;
const SAYS = { off: "Load the game in the background, so that Play starts at once", loading: "Loading the game in the background", ready: "The game is ready: Play shows it at once", trouble: "The game could not be loaded in the background" };
function drawReady() {
  const b = $("#ready"), on_ = !!app.settings.ready, state = !on_ ? "off" : job ? "off" : warm.state;
  if (!b.firstChild) b.append(icon("bolt"));
  b.setAttribute("aria-checked", on_); b.dataset.state = state;
  b.title = on_ && state !== "off" ? SAYS[state] + (warm.text ? "\n" + warm.text : "") + "\nClick to turn this off" : on_ ? "Loads the game again when you are done playing" : SAYS.off;
}
const setWarm = (state, text = "") => {
  if (state === warm.state && text === warm.text) return;
  if (state === "ready") { blip("ready"); animate($("#ready"), [{ transform: "scale(1.5) rotate(-14deg)" }, { transform: "none" }], { duration: 600 }); }
  Object.assign(warm, { state, text }); drawReady();
};
async function load() {
  if (!app.settings.ready || job || starting || resetting || !app.project) return;
  const mine = ++turn;
  setWarm("loading"); begun = performance.now();
  try {
    const { id } = await api("run/warm", {}, 60);
    warm.id = id; emit("world-opens");
    while (mine === turn && !job && !starting && app.settings.ready) {
      const r = await api("run/state", { id }, 10);
      if (mine !== turn || r.replaced) break;
      if (!r.alive) { setWarm("trouble", r.text.replace(/\x1b\[[0-9;]*m/g, "").trim().split("\n").slice(-4).join("\n")); break; }
      setWarm(r.ready ? "ready" : "loading");
      await new Promise((d) => setTimeout(d, r.ready ? 20000 : 1500));
    }
  } catch (e) { if (mine === turn) setWarm("trouble", e.message); }
}
// Whether a game is loading or runs that has the world open, and whether it is past loading.
let making = "";
export const gameState = () => making || (job ? kind === "client" ? "open" : "" : starting || resetting ? "loading" : warm.state === "ready" ? "ready" : warm.state === "loading" ? "loading" : warm.state === "trouble" ? "trouble" : "");
// Has the game make its world: it starts without a window, and `enough` says when it can end again.
// With the lightning switch on, a game waits anyway.
export async function makeWorld(enough) {
  if (job || starting || resetting) return;
  if (app.settings.ready) { if (warm.state === "off" || warm.state === "trouble") load(); return; }
  const mine = ++turn, project = app.project;
  making = "loading";
  try { await make(mine, project, enough); } finally { making = ""; }
}
async function make(mine, project, enough) {
  const { id } = await api("run/warm", {}, 60);
  emit("world-opens");
  for (let ready = 0; ;) {
    await new Promise((d) => setTimeout(d, 1000));
    if (mine !== turn || job || starting || resetting || project !== app.project) return;
    const r = await api("run/state", { id }, 10);
    if (r.replaced) return;
    if (!r.alive) throw new Error("the game could not start. Press Play to see why");
    if (r.ready) making = "ready";
    if (r.ready && (enough() || ++ready > 90)) return void await api("run/cool", {}, 20);         // it saves the world on its way out
  }
}
// Edits made while the game still loads are collected: each of them would stop a half-loaded game.
let begun = 0;
const soon = debounce(load, 2500), later = debounce(load, 7000);
const prepare = () => performance.now() - begun < 30000 ? later() : soon();
on("written", () => { if (!app.settings.ready || job || starting) return; if (app.project && warm.state !== "off") setWarm("loading"); prepare(); });
on("loaded", () => prepare()); on("ready", () => drawPlay());
$("#ready").addEventListener("click", () => {
  const on_ = !app.settings.ready;
  setSetting("ready", on_); blip(on_ ? "launch" : "off");
  if (on_) { if (!app.settings.readyTold) { setSetting("readyTold", true); toast("Minecraft now loads in the background after every change. It needs about 1.5 GB of memory while it waits"); } load(); }
  else { turn++; warm = { id: 0, state: "off" }; api("run/cool").catch(() => {}); drawReady(); }
});
addEventListener("keydown", (e) => { if (e.key === "F5") { e.preventDefault(); run(); } });
drawPlay();
