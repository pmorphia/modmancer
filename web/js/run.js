// Runs the game with the mod through Flint, and shows what it says.
import { app, api, $, h, icon, toast, animate, SOFT, emit, on, blip } from "./util.js";
import { save } from "./editor.js";

const panel = $("#console");
let job = 0, starting = false, stopping = false, output, title, follow = true;
const NAMES = { client: "The game", test: "Tests", check: "Check", build: "Build", server: "Server" };

export function drawPlay() {
  const b = $("#play");
  b.replaceChildren(icon(job ? "stop" : "play"), starting ? "Starting" : job && stopping ? "Stopping" : job ? "Stop" : "Play");
  b.setAttribute("aria-busy", starting || (!!job && stopping));
  b.title = job ? "Stop the game" : "Try the mod in Minecraft (F5)";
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
  if (starting) return;                    // pressed again before the host answered
  if (job) return stop();
  if (!app.project) return;
  starting = true; stopping = false; drawPlay();
  try {
    emit("before-run");
    await save.now();
    const { id } = await api("run/start", { mode }, 20);
    job = id; starting = false; drawPlay(); if (mode === "client") { emit("playing"); blip("launch"); }
    openConsole(); output.replaceChildren(); follow = true;
    title.textContent = NAMES[mode];
    write(mode === "client" ? "Building the mod and starting Minecraft. The first time takes a while.\n" : "");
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
}
export async function stop() { if (!job || stopping) return; stopping = true; drawPlay(); await api("run/stop", { id: job }, 10).catch((e) => { stopping = false; drawPlay(); toast(e.message, "bad"); }); }
$("#play").addEventListener("click", () => run());
addEventListener("keydown", (e) => { if (e.key === "F5") { e.preventDefault(); run(); } });
drawPlay();
