// Every sound of the editor, made on the spot from a few waves and some noise, so there is nothing
// to load. A recipe is a list of layers: [wave, from Hz, to Hz, seconds, volume, delay, sharpness].
// "noise" is hiss around the frequency; the higher the sharpness, the more it sounds like a tone.
import { app } from "./util.js";

const N = "noise", TRI = "triangle", SIN = "sine", SQ = "square", SAW = "sawtooth";
const chord = (wave, notes, length, volume, gap = 0.05) => notes.map((f, i) => [wave, f, f, length, volume, i * gap]);
const RECIPES = {
  // Blocks, by what they are made of
  place_stone: [[N, 900, 420, 0.07, 0.3, 0, 1.2], [TRI, 190, 95, 0.09, 0.2]], break_stone: [[N, 1500, 380, 0.13, 0.32, 0, 0.8], [N, 700, 300, 0.1, 0.2, 0.05, 1.5], [TRI, 130, 60, 0.12, 0.14]],
  place_wood: [[TRI, 260, 150, 0.08, 0.24], [N, 620, 380, 0.05, 0.22, 0, 3]], break_wood: [[N, 950, 420, 0.1, 0.26, 0, 2.5], [TRI, 220, 90, 0.12, 0.18], [N, 1300, 700, 0.05, 0.14, 0.06, 3]],
  place_soil: [[N, 480, 260, 0.09, 0.36, 0, 0.8], [SIN, 120, 70, 0.08, 0.16]], break_soil: [[N, 650, 260, 0.14, 0.36, 0, 0.7], [N, 420, 200, 0.09, 0.2, 0.06, 0.8]],
  place_sand: [[N, 2400, 1300, 0.11, 0.17, 0, 0.7]], break_sand: [[N, 2900, 1100, 0.18, 0.19, 0, 0.6]],
  place_plant: [[N, 3300, 1900, 0.08, 0.14, 0, 0.9], [N, 1500, 900, 0.05, 0.08, 0.03, 1]], break_plant: [[N, 3800, 1700, 0.12, 0.17, 0, 0.8]],
  place_glass: [[SIN, 1900, 1750, 0.12, 0.08], [SIN, 2950, 2800, 0.09, 0.04], [N, 4200, 3000, 0.03, 0.08, 0, 2]], break_glass: [[N, 5200, 3200, 0.16, 0.15, 0, 1], [SIN, 2600, 2300, 0.14, 0.05, 0.02], [SIN, 3500, 3100, 0.16, 0.04, 0.05], [SIN, 4300, 3900, 0.12, 0.03, 0.09]],
  place_metal: [[TRI, 760, 720, 0.16, 0.11], [SIN, 1830, 1790, 0.2, 0.05], [N, 2500, 1500, 0.03, 0.12, 0, 2]], break_metal: [[TRI, 620, 540, 0.2, 0.12], [SIN, 1480, 1390, 0.24, 0.06], [N, 2600, 1200, 0.07, 0.16, 0, 1.5]],
  place_wool: [[N, 380, 210, 0.08, 0.3, 0, 0.7]], break_wool: [[N, 460, 200, 0.12, 0.3, 0, 0.6]],
  place_crystal: [[SIN, 1320, 1320, 0.32, 0.07], [SIN, 1980, 1980, 0.26, 0.04, 0.04], [N, 3800, 3000, 0.03, 0.07, 0, 2]], break_crystal: [[SIN, 1760, 1760, 0.3, 0.07], [SIN, 1320, 1320, 0.34, 0.06, 0.05], [SIN, 990, 990, 0.4, 0.05, 0.1], [N, 4600, 2600, 0.09, 0.1, 0, 1]],
  place_water: [[SIN, 320, 760, 0.11, 0.14], [SIN, 480, 980, 0.09, 0.08, 0.07]], break_water: [[SIN, 760, 260, 0.14, 0.14], [N, 900, 500, 0.12, 0.09, 0, 1]],
  place_fire: [[N, 1100, 500, 0.22, 0.2, 0, 0.6], [N, 3000, 2600, 0.02, 0.12, 0.08, 3]], break_fire: [[N, 5200, 2200, 0.24, 0.13, 0, 0.6]],
  // Building
  fill: [[N, 700, 300, 0.12, 0.26, 0, 1], [TRI, 160, 80, 0.14, 0.2], [TRI, 240, 120, 0.1, 0.13, 0.06], [TRI, 320, 160, 0.1, 0.1, 0.11]], clear: [[N, 1900, 260, 0.3, 0.24, 0, 0.7], [TRI, 170, 45, 0.26, 0.16]],
  copy: [[SIN, 880, 880, 0.07, 0.08], [SIN, 1174, 1174, 0.09, 0.08, 0.06]], paste: [[SIN, 1174, 1174, 0.06, 0.07], [TRI, 440, 220, 0.12, 0.16, 0.05], [N, 600, 300, 0.09, 0.2, 0.05, 1]],
  corner: [[TRI, 520, 620, 0.05, 0.11]], stretch: [[TRI, 440, 440, 0.03, 0.07]], extrude: [[TRI, 150, 330, 0.18, 0.16], [N, 500, 900, 0.14, 0.14, 0, 1.5]], sink: [[TRI, 330, 130, 0.18, 0.16], [N, 900, 400, 0.14, 0.14, 0, 1.5]],
  smooth: [[N, 900, 1400, 0.09, 0.12, 0, 0.6]], paint: [[N, 1700, 1200, 0.07, 0.12, 0, 0.8], [SIN, 520, 620, 0.05, 0.05]], turn: [[TRI, 420, 560, 0.05, 0.1], [TRI, 560, 700, 0.05, 0.08, 0.05]], pick: [[SIN, 620, 1240, 0.08, 0.09]],
  // Components
  component: [[SIN, 392, 392, 0.12, 0.1], [SIN, 587, 587, 0.18, 0.09, 0.05], [N, 700, 300, 0.07, 0.2, 0, 1]], remove: [[SIN, 440, 160, 0.16, 0.11], [N, 1300, 300, 0.14, 0.18, 0, 0.8]], select: [[SIN, 700, 880, 0.05, 0.07]], many: [[SIN, 700, 880, 0.05, 0.06], [SIN, 880, 1100, 0.05, 0.06, 0.04], [SIN, 1100, 1320, 0.06, 0.05, 0.08]], deselect: [[SIN, 620, 480, 0.05, 0.05]],
  duplicate: [[SIN, 494, 494, 0.08, 0.09], [SIN, 494, 740, 0.12, 0.09, 0.07]], lift: [[SIN, 300, 460, 0.07, 0.08]], drop: [[TRI, 300, 150, 0.09, 0.18], [N, 600, 300, 0.05, 0.16, 0, 1]], notch: [[TRI, 340, 340, 0.022, 0.06]],
  spool: [[SIN, 330, 520, 0.12, 0.08]], wire: [[SIN, 420, 1260, 0.22, 0.09], [SIN, 1260, 1260, 0.2, 0.05, 0.16], [N, 5000, 3000, 0.03, 0.07, 0.18, 2]], unplug: [[SIN, 900, 280, 0.14, 0.09], [N, 2400, 900, 0.04, 0.1, 0, 2]],
  // The interface
  hover: [[SIN, 1500, 1500, 0.012, 0.014]], tick: [[SQ, 900, 900, 0.018, 0.022]], press: [[TRI, 520, 360, 0.035, 0.09]], on: [[TRI, 480, 480, 0.04, 0.09], [TRI, 720, 720, 0.06, 0.09, 0.045]], off: [[TRI, 720, 720, 0.04, 0.08], [TRI, 480, 480, 0.06, 0.08, 0.045]],
  slide: [[TRI, 600, 600, 0.018, 0.05]], choose: [[TRI, 560, 700, 0.05, 0.08]], type: [[N, 2600, 2000, 0.018, 0.1, 0, 2.5], [TRI, 340, 260, 0.015, 0.035]], enter: [[TRI, 440, 440, 0.04, 0.07], [TRI, 660, 660, 0.06, 0.07, 0.04]],
  slot: [[TRI, 330, 300, 0.04, 0.12], [N, 1500, 1100, 0.02, 0.07, 0, 2]], tool: [[TRI, 420, 630, 0.05, 0.1], [N, 2200, 1600, 0.02, 0.06, 0, 2]], grab: [[SIN, 380, 620, 0.07, 0.09]], page: [[N, 1900, 3200, 0.09, 0.09, 0, 0.8], [TRI, 520, 620, 0.05, 0.05]],
  tab: [[N, 700, 1500, 0.2, 0.09, 0, 0.7], [TRI, 320, 480, 0.12, 0.1], [TRI, 200, 130, 0.09, 0.14, 0.3]], menu: [[SIN, 520, 780, 0.06, 0.07], [N, 2600, 3400, 0.04, 0.04, 0, 1]], close: [[SIN, 700, 440, 0.06, 0.06]], dialog: [[SIN, 330, 330, 0.12, 0.07], [SIN, 494, 494, 0.16, 0.07, 0.06]],
  undo: [[SIN, 660, 420, 0.09, 0.09], [N, 1500, 700, 0.07, 0.06, 0, 1]], redo: [[SIN, 420, 660, 0.09, 0.09], [N, 700, 1500, 0.07, 0.06, 0, 1]], nothing: [[TRI, 170, 150, 0.07, 0.12]],
  note: [[SIN, 780, 780, 0.09, 0.06]], good: chord(SIN, [660, 990], 0.22, 0.08, 0.08), bad: [[SQ, 160, 150, 0.09, 0.05], [SQ, 120, 105, 0.16, 0.05, 0.1]], saved: chord(SIN, [784, 1047], 0.1, 0.045, 0.06),
  // Moments
  noon: chord(SIN, [523, 659, 784, 1047], 0.7, 0.06, 0.07), dusk: chord(TRI, [392, 494, 587, 740], 0.8, 0.06, 0.09), night: chord(SIN, [294, 440, 523, 659], 1, 0.06, 0.11), nether: [[SAW, 73, 69, 1, 0.05], [SAW, 110, 104, 0.9, 0.035, 0.08], [N, 300, 160, 0.9, 0.2, 0, 0.6]],
  launch: [[N, 260, 1700, 0.5, 0.16, 0, 0.7], ...chord(TRI, [262, 330, 392, 523], 0.3, 0.09, 0.09)], ready: chord(SIN, [523, 784, 1047], 0.4, 0.07, 0.08), halt: chord(TRI, [392, 262], 0.2, 0.1, 0.09), open: [[N, 300, 2200, 0.7, 0.1, 0, 0.6], ...chord(SIN, [262, 392, 523, 784], 0.9, 0.05, 0.1)],
  step: chord(SIN, [659, 784, 1047], 0.3, 0.07, 0.07), finale: chord(SIN, [523, 659, 784, 1047, 1319, 1568], 0.6, 0.07, 0.09), ember: [[N, 1500, 700, 0.12, 0.07, 0, 0.7], [SIN, 880, 1320, 0.1, 0.05]], fly: [[N, 400, 1300, 0.4, 0.13, 0, 0.7]],
  // Painting
  dot: [[SIN, 760, 700, 0.03, 0.07], [N, 2100, 1700, 0.02, 0.05, 0, 1.5]], erase: [[N, 1500, 1100, 0.05, 0.11, 0, 0.8]], pour: [[SIN, 240, 620, 0.16, 0.12], [SIN, 330, 860, 0.14, 0.08, 0.09], [SIN, 440, 1100, 0.14, 0.06, 0.18]], shade: [[N, 1200, 900, 0.05, 0.09, 0, 1.5]], color: [[SIN, 988, 1174, 0.06, 0.06]],
};
const MATERIALS = [
  ["water", /water|bubble|kelp|seagrass/], ["fire", /lava|fire|magma|torch/], ["crystal", /amethyst|diamond|emerald|crystal|prismarine|beacon|end_rod|sea_lantern/], ["glass", /glass|ice$|ice_|glowstone|lantern$|lamp|froglight/],
  ["metal", /iron|gold|copper|netherite|chain|anvil|bell|cauldron|hopper|rail|lightning/], ["wool", /wool|carpet|_bed$|bed\[|snow|moss|cobweb|sponge|banner|slime|honey/], ["sand", /sand$|sand\[|gravel|concrete_powder|soul_/],
  ["plant", /leaves|grass$|fern|flower|sapling|vine|roots|bush|tulip|orchid|allium|daisy|dandelion|poppy|wheat|carrots|potatoes|beetroots|cactus|bamboo|sugar_cane|mushroom$|lily|azalea|hay/],
  ["soil", /dirt|grass_block|podzol|mycelium|farmland|mud$|clay$|path/], ["wood", /planks|log|wood|oak|spruce|birch|jungle|acacia|cherry|mangrove|crimson|warped|chest|barrel|table|bookshelf|ladder|sign|fence|door|pumpkin|melon|crate|loom|lectern/],
];
export function materialOf(block) {
  const id = block.replace(/^[^:]*:/, "").replace(/\[.*/, "");
  return MATERIALS.find(([, known]) => known.test(id))?.[0] || "stone";
}
const wobble = () => 0.92 + Math.random() * 0.18;
export const placed = (block, pitch = 1) => blip("place_" + materialOf(block || "stone"), pitch * wobble());
export const broken = (block, pitch = 1) => blip("break_" + materialOf(block || "stone"), pitch * wobble());

let audio, out, hiss, idle, voices = 0;
const last = {};
export let playedAt = 0;                 // when anything but a hover was heard, so a click is not doubled

const loudness = () => (app.settings.volume ?? 0.7) * 1.5;
function wake() {
  if (!audio) {
    audio = new AudioContext({ latencyHint: "interactive" });
    const press = audio.createDynamicsCompressor();
    out = audio.createGain();
    out.connect(press).connect(audio.destination);
    hiss = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
    const d = hiss.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (audio.state === "suspended") audio.resume();
  out.gain.value = loudness();
  clearTimeout(idle);                    // a silent output still costs time, so it sleeps
  idle = setTimeout(() => { if (!wind_) audio.suspend(); }, 12000);
}
export function blip(kind, pitch = 1) {
  if (app.settings.sounds === false || !RECIPES[kind]) return;
  const now = performance.now();
  if (now - (last[kind] || -99) < 28 || (voices > 48 && kind !== "good")) return;
  last[kind] = now;
  if (kind !== "hover") playedAt = now;
  try {
    wake();
    for (const [wave, from, to, length, volume, delay = 0, sharp = 1] of RECIPES[kind]) {
      const t = audio.currentTime + delay, gain = audio.createGain(), end = t + length;
      let source;
      if (wave === N) {
        source = audio.createBufferSource(); source.buffer = hiss; source.loop = true;
        const band = audio.createBiquadFilter(); band.type = "bandpass"; band.Q.value = sharp;
        band.frequency.setValueAtTime(from * pitch, t); band.frequency.exponentialRampToValueAtTime(to * pitch, end);
        source.connect(band).connect(gain);
        source.start(t, Math.random() * 0.8);
      } else {
        source = audio.createOscillator(); source.type = wave;
        source.frequency.setValueAtTime(from * pitch, t); source.frequency.exponentialRampToValueAtTime(to * pitch, end);
        source.connect(gain); source.start(t);
      }
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(volume, t + Math.min(0.004, length / 4));   // no click at the start
      gain.gain.exponentialRampToValueAtTime(0.0001, end);
      gain.connect(out);
      source.stop(end + 0.01);
      voices++; source.onended = () => { voices--; gain.disconnect(); };
    }
  } catch { /* no sound here */ }
}

// Air that rushes past while you fly; `amount` goes from 0 to 1.
let wind_ = null;
export function wind(amount) {
  if (!wind_ && (amount < 0.12 || app.settings.sounds === false)) return;
  try {
    if (!wind_) {
      wake();
      const source = audio.createBufferSource(), band = audio.createBiquadFilter(), gain = audio.createGain();
      source.buffer = hiss; source.loop = true; band.type = "bandpass"; band.Q.value = 0.6; gain.gain.value = 0;
      source.connect(band).connect(gain).connect(out); source.start();
      wind_ = { source, band, gain };
    }
    if (amount < 0.02 || app.settings.sounds === false) { wind_.source.stop(); wind_.gain.disconnect(); wind_ = null; wake(); return; }
    wind_.gain.gain.setTargetAtTime(amount * amount * 0.11, audio.currentTime, 0.06);
    wind_.band.frequency.setTargetAtTime(260 + amount * 900, audio.currentTime, 0.08);
  } catch { wind_ = null; }
}

// Sounds for everything that can be pressed, so that no control has to ask for one.
const PRESSABLE = "button, .cell, .card, .fn, [role=menuitem], [role=radio], summary, .file", within = (e) => e.target.closest?.(PRESSABLE);
let under = null;
addEventListener("pointerover", (e) => { const b = within(e); if (b && b !== under && !e.buttons && !b.disabled) blip("hover", 0.9 + (b.offsetTop % 60) / 300); under = b; });
addEventListener("click", (e) => { const b = within(e), at = performance.now(); if (b) setTimeout(() => { if (playedAt < at - 60) blip("press"); }); });
addEventListener("change", (e) => {
  if (e.target.type === "checkbox") blip(e.target.checked ? "on" : "off");
  else if (e.target.tagName === "SELECT") blip("choose");
  else if (e.target.matches?.("input:not([type=range]), textarea")) blip("enter");
});
addEventListener("input", (e) => {
  const t = e.target;
  if (t.type === "range") blip("slide", 0.7 + (t.value - (t.min || 0)) / ((t.max || 100) - (t.min || 0)) * 0.8);
  else if (t.matches?.("input:not([type=checkbox]), textarea, .cm-content")) blip("type", wobble());
}, true);
