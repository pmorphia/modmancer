// Ember, a small flame that flies from place to place and shows the first steps. Each step ends
// when you have done the thing, not when you press Next.
import { $, h, app, on, setSetting, Spring, animate, blip, clamp, calm } from "./util.js";
import * as E from "./editor.js";
import { openPage } from "./panels.js";

const key = (k) => h("kbd", k);
let turned = 0, flown = 0, zone = null, sign = null;
const STEPS = [
  { title: "I'm Ember", say: () => ["This is your mod, seen from inside. Let's build a doorway that greets people. It takes about three minutes."], target: null, next: "Light the way" },
  { title: "Look around", say: () => ["Hold the ", key("right mouse button"), " and move the mouse."], target: "#world", on: "looked", done: () => (turned += 6) > 260 },
  { title: "Fly", say: () => [key("W"), " ", key("A"), " ", key("S"), " ", key("D"), " move you. ", key("Space"), " goes up, ", key("Shift"), " down. Hold ", key("Ctrl"), " to go faster."], target: "#world", on: "flew", done: () => ++flown > 28 },
  { title: "Hang up a sign", say: () => ["Drag ", h("b", "Text"), " into the world and let go where it should float."], target: "[data-type=text]", before: () => openPage("components"), on: "placed", done: (c) => c.type === "text" && (sign = c.id) },
  { title: "Make it yours", say: () => ["This panel holds everything about the sign. Change its text, then press ", key("Tab"), "."], target: "#inspector textarea", before: () => sign && E.find(sign) && E.select([sign]), on: "scene", done: () => sign && E.find(sign)?.props.text !== "&lWelcome!" },
  { title: "Feel who comes", say: () => ["Drag a ", h("b", "Trigger zone"), " to the ground near the sign. It notices players who walk in."], target: "[data-type=zone]", before: () => openPage("components"), on: "placed", done: (c) => c.type === "zone" && (zone = c.id) },
  { title: "Something to say", say: () => ["Now place a ", h("b", "Message"), " anywhere. It shows words on the player's screen."], target: "[data-type=message]", on: "placed", done: (c) => c.type === "message" },
  { title: "Connect them", say: () => ["Take the wire (", key("C"), ") and drag from the zone to the message. In the window, drag from ", h("b", "A player enters"), " over to ", h("b", "Show"), "."], target: "[data-tool=wire]", on: "linked", done: () => true },
  { title: "Now, blocks", say: () => ["Every block of the game is on this page, yours too."], target: "[data-page=blocks]", on: "page", done: (p) => p === "blocks" },
  { title: "Raise a wall", say: () => ["Take the box (", key("B"), "). Drag a floor, let go, move up, and click. ", key("Ctrl"), " ", key("Z"), " takes anything back."], target: "[data-tool=box]", before: () => E.hold("block:stone_bricks"), on: "boxed", done: () => true },
  { title: "Change the hour", say: () => ["The sun up here is the theme. Pick another time of day."], target: "#sky-dial", on: "theme", done: () => true },
  { title: "It's alive", say: () => [h("b", "Play"), " starts Minecraft with your mod. ", key("Ctrl"), " ", key("Tab"), " switches between the editor, scripts, resources, and the mod itself."], target: "#play", next: "What then?" },
  { title: "Try again", say: () => ["The game goes on where you left it. The red ", h("b", "Reset"), " resets player and world, so you can try your mod from the start. Your mod is not touched."], target: "#reset", next: "Done" },
];
const FLAME = [["....y....", "...yy....", "...yoy...", "..yooy.y.", ".yoorooy.", ".yorrroy.", ".oorwroo.", "..orwwo..", "...ooo..."], [".....y...", "....yy...", "...yoy...", ".y.yooy..", ".yoorooy.", ".yorrroy.", ".oorwroo.", "..owwro..", "...ooo..."]];
const TINT = { y: "#ffd45e", o: "#ff9a33", r: "#f25c2a", w: "#fff6cf" };

let step = -1, guide, say, flame, halo, frame = 0;
const x = new Spring(0, 70, 12), y = new Spring(0, 70, 12), hx = new Spring(0, 160, 20), hy = new Spring(0, 160, 20), hw = new Spring(0, 160, 20), hh = new Spring(0, 160, 20);
for (const name of new Set(STEPS.map((s) => s.on).filter(Boolean))) on(name, (...data) => { const s = STEPS[step]; if (s?.on === name && !s.over && s.done(...data)) { s.over = true; blip("step"); burst(); setTimeout(() => go(step + 1), 450); } });

export function startTutorial() {
  stopTutorial(false);
  turned = flown = 0; zone = sign = null; for (const s of STEPS) s.over = false;
  flame = h("canvas.flame", { width: 9, height: 9 }); say = h("div.say.px");
  guide = h("div", { id: "guide", role: "dialog", "aria-label": "Tutorial" }, flame, say); halo = h("div", { id: "halo", hidden: true });
  document.body.append(halo, guide);
  x.value = x.target = innerWidth / 2; y.value = innerHeight + 60; y.target = innerHeight / 2;
  go(0);
  let last = performance.now();
  (function tick(now) {
    if (!guide) return;
    requestAnimationFrame(tick);
    const dt = (now - last) / 1000; last = now;
    guide.hidden = app.tab !== "editor"; if (guide.hidden) { halo.hidden = true; return; }
    aim();
    x.step(dt); y.step(dt);
    guide.style.transform = `translate(${x.value}px, ${y.value + (calm() ? 0 : Math.sin(now / 420) * 4)}px)`;
    flame.style.transform = `rotate(${clamp(x.speed * 0.03, -35, 35)}deg) scale(${1 + Math.min(0.3, Math.abs(y.speed) / 4000)})`;
    if (Math.floor(now / 130) !== frame) { frame = Math.floor(now / 130); const g = flame.getContext("2d"); g.clearRect(0, 0, 9, 9); FLAME[frame % 2].forEach((row, r) => [...row].forEach((c, i) => { if (TINT[c]) { g.fillStyle = TINT[c]; g.fillRect(i, r, 1, 1); } })); }
    if (!halo.hidden) { for (const s of [hx, hy, hw, hh]) s.step(dt); const p = calm() ? 0 : Math.sin(now / 300) * 3; halo.style.transform = `translate(${hx.value - 6 - p}px, ${hy.value - 6 - p}px)`; halo.style.width = hw.value + 12 + p * 2 + "px"; halo.style.height = hh.value + 12 + p * 2 + "px"; }
  })(last);
}
function aim() {
  const s = STEPS[step], e = s?.target && ($(".wires .hint") || $(s.target)),      // the wires window covers the rest
     r = e?.getBoundingClientRect(), big = s?.target === "#world";
  const wide = 286, tall = say.offsetHeight;
  halo.hidden = !r?.width || big;
  let left;
  if (!r?.width || big) { x.target = innerWidth / 2 - (big ? 60 : 130); y.target = big ? innerHeight * 0.68 : innerHeight / 2 - 60; left = false; }
  else {
    for (const [a, v] of [[hx, r.x], [hy, r.y], [hw, r.width], [hh, r.height]]) a.target = v;
    left = r.right + wide + 70 > innerWidth;
    x.target = left ? r.x - 34 : r.right + 34; y.target = clamp(r.y + r.height / 2, 40, innerHeight - 40);
  }
  Object.assign(say.style, { left: left ? `${-wide - 32}px` : "32px", top: `${clamp(-24, 12 - y.target, innerHeight - 12 - tall - y.target)}px` });
}
function go(n) {
  if (!guide) return;
  if (n >= STEPS.length) { blip("finale"); return stopTutorial(); }
  if (n) blip("fly"); else blip("ember");
  step = n;
  const s = STEPS[n];
  s.before?.();
  say.replaceChildren(h("h3", s.title), h("p", ...s.say()), h("footer", h("div.steps", STEPS.map((_, i) => h("i", { class: i <= n ? "done" : "" }))), h("div", h("button.ghost", { onclick: () => s.next ? stopTutorial() : go(n + 1) }, s.next ? "Close" : "Skip"), s.next && h("button.solid", { onclick: () => go(n + 1) }, s.next))));
  animate(say, [{ transform: "scale(.8) translateY(12px)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 460 });
}
function burst() { if (calm() || !guide) return; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28, p = h("i", { style: { position: "absolute", width: "6px", height: "6px", background: i % 2 ? "#ffd45e" : "#ff9a33" } }); guide.append(p); animate(p, [{ transform: "none" }, { transform: `translate(${Math.cos(a) * 60}px, ${Math.sin(a) * 60}px) scale(0)` }], { duration: 600, easing: "ease-out" }).onfinish = () => p.remove(); } }
export function stopTutorial(seen = true) { if (!guide) return; guide.remove(); halo.remove(); guide = null; step = -1; if (seen) setSetting("taught", true); }
