// Runs the game with the mod through Flint, and shows what it says.
import { app, api, $, h, icon, toast, animate, SOFT, emit, on, blip } from "./util.js";
import { save } from "./editor.js";

const panel = $("#console");
let job = 0, output, title, follow = true;
const NAMES = { client: "The game", test: "Tests", check: "Check", build: "Build", server: "Server" };

export function drawPlay() {
  const b = $("#play");
  b.replaceChildren(icon(job ? "stop" : "play"), job ? "Stop" : "Play");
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
  for (const line of text.replace(/\x1b\[[0-9;]*m/g, "").split(/(?<=\n)/)) output.append(h("span", { class: /error|✗|exception|problem/i.test(line) ? "bad" : /^\[|INFO/.test(line) ? "dim" : "" }, line));
  while (output.childNodes.length > 3000) output.firstChild.remove();
  if (follow) output.scrollTop = output.scrollHeight;
}
export async function run(mode = "client") {
  if (job) return stop();
  if (!app.project) return;
  try {
    emit("before-run");
    await save.now();
    const { id } = await api("run/start", { mode });
    job = id; drawPlay(); emit("playing", mode);
    openConsole(); output.replaceChildren(); follow = true;
    title.textContent = NAMES[mode];
    write(mode === "client" ? "Building the mod and starting Minecraft. The first time takes a while.\n" : "");
    let offset = 0, log = "";
    for (;;) {
      const r = await api("run/poll", { id, offset });
      if (r.text) write(r.text);
      if (r.game && r.game !== log) { const old = log.slice(-400), at = old ? r.game.lastIndexOf(old) : -1; write(at >= 0 ? r.game.slice(at + old.length) : r.game); log = r.game; }
      offset = r.offset;
      if (!r.alive) {
        const well = r.status === 0;
        title.textContent = `${NAMES[mode]}: ${well ? "done" : "ended with a problem"}`;
        if (mode !== "client" || (!well && r.status > 0)) toast(well ? { check: "No mistakes found", build: "Built: the jar is in build/", test: "All tests passed" }[mode] || "Done" : "Flint found a problem; the output says what", well ? "good" : "bad");
        if (well) blip("good");
        break;
      }
      await new Promise((d) => setTimeout(d, 500));
    }
  } catch (e) { toast(e.message, "bad"); }
  job = 0; drawPlay();
}
export async function stop() { if (job) await api("run/stop", { id: job }).catch((e) => toast(e.message, "bad")); }
$("#play").addEventListener("click", () => run());
addEventListener("keydown", (e) => { if (e.key === "F5") { e.preventDefault(); run(); } });
drawPlay();
