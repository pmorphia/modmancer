// What can be placed in a scene: its properties, the events it sends (`out`), and what it can be
// told to do (`in`). template/modmancer/stage.fw plays each of them in the game.

const seconds = (key, label, value, hint) => ({ key, label, type: "number", value, min: 0, step: 0.5, hint });
const n = (key, label, value, more = {}) => ({ key, label, type: "number", value, ...more });
const whole = (key, label, value, more = {}) => ({ key, label, type: "number", step: 1, min: 0, value, ...more });
const flag = (key, label, value) => ({ key, label, type: "flag", value });
const text = (key, label, value, more = {}) => ({ key, label, type: "text", value, ...more });
const pick = (key, label, value, options) => ({ key, label, type: "choice", value, options });
const id = (key, label, type, value) => ({ key, label, type, value });
const size = [n("width", "Width", 3, { min: 0.5, step: 0.5 }), n("height", "Height", 3, { min: 0.5, step: 0.5 }), n("depth", "Depth", 3, { min: 0.5, step: 0.5 })];
const cells = [whole("width", "Width", 2, { min: 1 }), whole("height", "Height", 3, { min: 1 }), whole("depth", "Depth", 1, { min: 1 })];
const radius = (value, hint) => n("radius", "Reach", value, { min: 0, step: 0.5, hint });

export const TYPES = {
  mob: { label: "Mob spawn", group: "Life", icon: "zombie_spawn_egg", about: "Spawns creatures here, once or in waves.",
    props: [id("mob", "Creature", "mob", "zombie"), whole("count", "How many", 1, { min: 1 }), whole("limit", "At most alive", 8, { min: 1 }), whole("radius", "Spread out", 0), seconds("every", "Every … s", 0, "0 spawns only when told to"), text("title", "Name", ""), n("health", "Health", 0, { min: 0, hint: "0 is usual for the creature" }), flag("glow", "Glowing outline", false), flag("onload", "When the world loads", true)],
    out: { spawned: "it spawns", click: "a player right-clicks one", hit: "a player hits one", hurt: "one is hurt", killed: "a player kills one", death: "one dies", cleared: "all are dead" }, in: { spawn: "Spawn", clear: "Remove all" } },
  villager: { label: "Villager", group: "Life", icon: "villager_spawn_egg", about: "Talks when clicked, and trades if you give it offers.",
    props: [text("title", "Name", "Villager"), pick("profession", "Job", "farmer", ["none", "armorer", "butcher", "cartographer", "cleric", "farmer", "fisherman", "fletcher", "leatherworker", "librarian", "mason", "nitwit", "shepherd", "toolsmith", "weaponsmith"]), pick("biome", "Clothes from", "plains", ["plains", "desert", "jungle", "savanna", "snow", "swamp", "taiga"]), text("lines", "Says", "Hello there!", { hint: "Separate lines with | and one is picked" }), { key: "trades", label: "Trades", type: "trades", value: [] }, flag("still", "Stands still", true), flag("safe", "Cannot be hurt", true)],
    out: { click: "a player clicks it", traded: "a player trades with it", hit: "a player hits it", hurt: "it is hurt", death: "it dies" }, in: {} },
  item: { label: "Item spawn", group: "Things", icon: "diamond", about: "Drops an item here: once when the world is made, or again and again.",
    props: [id("item", "Item", "item", "diamond"), whole("count", "How many", 1, { min: 1 }), seconds("every", "Again every … s", 0, "0 drops it once"), flag("onload", "When the world loads", true)], out: { dropped: "it appears", picked: "a player picks it up" }, in: { drop: "Drop it" } },
  chest: { label: "Loot chest", group: "Things", icon: "chest", about: "A container that fills itself.",
    props: [pick("block", "Container", "chest", ["chest", "trapped_chest", "barrel"]), { key: "items", label: "Contents", type: "items", value: [{ item: "bread", count: 3 }] }, seconds("every", "Refill every … s", 0, "0 fills it once")], out: { opened: "a player opens it", closed: "a player closes it", looted: "a player takes something out", emptied: "a player takes the last thing out", filled: "a player puts something in", used: "a player right-clicks it", hit: "a player left-clicks it", broken: "a player breaks it", touch: "a player touches it", untouch: "a player no longer touches it", looked: "a player looks at it", unlooked: "a player looks away", shot: "a player shoots it", refilled: "it is refilled" }, in: { refill: "Refill" } },
  gift: { label: "Gift", group: "Things", icon: "bundle", about: "Puts items into the player's inventory.",
    props: [{ key: "items", label: "Items", type: "items", value: [{ item: "stone_sword", count: 1 }] }, flag("once", "Once for each player", true)], out: { given: "it is given", refused: "a player had it already" }, in: { give: "Give" } },
  shop: { label: "Shop", group: "Things", icon: "emerald", about: "Opens a menu where players buy things.",
    props: [text("title", "Title", "Shop"), { key: "offers", label: "For sale", type: "trades", value: [{ item: "golden_apple", count: 1, price: "emerald", priceCount: 5 }] }], out: { opened: "it opens", bought: "something is bought", poor: "a player cannot pay" }, in: { open: "Open" } },

  text: { label: "Text", group: "Words", icon: "oak_sign", about: "Floating text. &a makes it green, &l bold.",
    props: [text("text", "Text", "&lWelcome!", { long: true }), n("size", "Size", 2, { min: 0.2, step: 0.2 }), flag("turns", "Turns to the player", true), flag("background", "Dark background", false), flag("shadow", "Shadow", true), flag("onload", "Shown from the start", true)], out: { shown: "it appears", hidden: "it disappears" }, in: { show: "Show", hide: "Hide" } },
  message: { label: "Message", group: "Words", icon: "writable_book", about: "Tells the player something on their screen.",
    props: [pick("style", "Where", "title", [["title", "Large title"], ["actionbar", "Above the hotbar"], ["chat", "Chat"]]), text("text", "Text", "&6Hello {player}", { hint: "{player} is the player's name; type { for more" }), text("subtitle", "Second line", ""), seconds("seconds", "For … s", 3)], out: { shown: "it is shown" }, in: { show: "Show" } },
  bossbar: { label: "Boss bar", group: "Words", icon: "dragon_breath", about: "A bar at the top of the screen.",
    props: [text("text", "Text", "The Guardian"), n("filled", "Filled %", 100, { min: 0, max: 100, step: 5 }), pick("color", "Color", "purple", ["purple", "pink", "blue", "red", "green", "yellow", "white"])], out: { shown: "it is shown", hidden: "it is hidden" }, in: { show: "Show", hide: "Hide" } },

  zone: { label: "Trigger zone", group: "Triggers", icon: "tripwire_hook", about: "Notices players who walk in or out.",
    props: [...size, seconds("every", "Inside, every … s", 1)], out: { enter: "a player enters", leave: "a player leaves", stay: "a player is inside", first: "the first player enters", empty: "the last player leaves", jump: "a player jumps inside", sneak: "a player sneaks inside", chat: "a player writes something inside", use: "a player uses an item inside", break: "a player breaks a block inside", place: "a player places a block inside", hurt: "a player is hurt inside", death: "a player dies inside", kill: "a player inside kills a creature", creature: "a creature enters", creature_out: "a creature leaves", item: "an item falls in" }, in: {} },
  button: { label: "Click target", group: "Triggers", icon: "target", about: "An invisible box to click. Put it over a block.",
    props: [n("width", "Width", 1.1, { min: 0.1, step: 0.1 }), n("height", "Height", 1.1, { min: 0.1, step: 0.1 })], out: { click: "a player clicks it", hit: "a player left-clicks it" }, in: {} },
  sensor: { label: "Block sensor", group: "Triggers", icon: "observer", about: "Watches the block at this place.",
    props: [flag("protect", "Cannot be broken", false)], out: { used: "it is right-clicked", hit: "a player left-clicks it", broken: "a player breaks it", step: "a player steps on it", stepoff: "a player steps off it", touch: "a player touches it", touching: "a player keeps touching it, every second", untouch: "a player no longer touches it", looked: "a player looks at it", unlooked: "a player looks away", shot: "a player shoots it", powered: "redstone powers it", unpowered: "it loses redstone power", changed: "it changes into something else", opened: "a player opens it", closed: "a player closes it", looted: "a player takes something out", emptied: "a player takes the last thing out", filled: "a player puts something in", placed: "a player places a block here" }, in: {} },
  players: { label: "Player events", group: "Triggers", icon: "name_tag", about: "Notices what players do, wherever they are.", props: [], out: { join: "a player joins", first: "a player joins for the first time", leave: "a player leaves the game", death: "a player dies", respawn: "a player comes back after dying", hurt: "a player is hurt", attack: "a player hits a creature", kill: "a player kills a creature", jump: "a player jumps", sneak: "a player starts to sneak", unsneak: "a player stops sneaking", sprint: "a player starts to sprint", unsprint: "a player stops sprinting", chat: "a player writes something", picked: "a player picks up an item", drop: "a player throws an item away", craft: "a player crafts something", eat: "a player eats or drinks", use: "a player uses an item", trade: "a player trades", break: "a player breaks a block", place: "a player places a block", level: "a player gains a level", sleep: "a player goes to bed", wake: "a player gets up", world: "a player goes to another world" }, in: {} },
  timer: { label: "Timer", group: "Triggers", icon: "clock", about: "Rings again and again.",
    props: [seconds("every", "Every … s", 5), flag("running", "Runs from the start", true)], out: { ring: "it rings", started: "it is started", stopped: "it is stopped" }, in: { start: "Start", stop: "Stop", ring: "Ring now" } },
  runner: { label: "Runner", group: "Triggers", icon: "golden_boots", about: "Runs one of your functions, and gives it this position.",
    props: [{ key: "script", label: "Function", type: "script", value: "" }, pick("when", "When", "load", [["load", "The world loads"], ["join", "A player joins"], ["every", "Again and again"], ["told", "Only when told to"]]), seconds("every", "Every … s", 5)], out: { ran: "it has run" }, in: { run: "Run" } },

  delay: { label: "Delay", group: "Logic", icon: "repeater", about: "Waits, then passes the signal on.", props: [seconds("seconds", "Wait … s", 2)], out: { started: "it starts to wait", done: "the time is over" }, in: { start: "Start" } },
  chance: { label: "Chance", group: "Logic", icon: "rabbit_foot", about: "Passes the signal one of two ways.", props: [n("percent", "Yes, in %", 50, { min: 0, max: 100, step: 5 })], out: { yes: "yes", no: "no" }, in: { roll: "Roll" } },
  counter: { label: "Counter", group: "Logic", icon: "comparator", about: "Counts signals up to a goal.",
    props: [whole("goal", "Goal", 5, { min: 1 }), whole("step", "Each adds", 1), flag("bar", "Show a bar", true), text("title", "Bar text", "Progress")], out: { changed: "it counts", reached: "the goal is reached", restarted: "it starts over" }, in: { add: "Count", reset: "Start over" } },

  teleporter: { label: "Teleporter", group: "Moving", icon: "ender_pearl", about: "Sends players to another component.",
    props: [{ key: "target", label: "To", type: "component", value: "" }, flag("step", "By stepping on it", true)], out: { sent: "a player is sent" }, in: { send: "Send" } },
  spawnpoint: { label: "Start point", group: "Moving", icon: "compass", about: "Where new players start.", props: [flag("always", "Each time they join", false)], out: { sent: "a player is brought here" }, in: { send: "Bring here" } },
  checkpoint: { label: "Checkpoint", group: "Moving", icon: "white_bed", about: "Players who reach it come back here after dying.", props: [radius(1.5), text("text", "Says", "&aCheckpoint")], out: { reached: "a player reaches it" }, in: { reach: "Set" } },
  launcher: { label: "Launch pad", group: "Moving", icon: "slime_ball", about: "Throws players up, and forward the way it faces.", props: [n("up", "Up", 1.2, { step: 0.1 }), n("forward", "Forward", 0, { step: 0.1 }), flag("step", "By stepping on it", true)], out: { launched: "a player is launched", landed: "that player lands" }, in: { launch: "Launch" } },

  particles: { label: "Particles", group: "World", icon: "blaze_powder", about: "Sparks, smoke, hearts, and the rest.", props: [id("particle", "Kind", "particle", "flame"), whole("count", "How many", 8, { min: 1 }), n("spread", "Spread", 0.3, { min: 0, step: 0.1 }), seconds("every", "Every … s", 0.5, "0 shows them only when told to")], out: { shown: "they are shown" }, in: { burst: "Show once" } },
  sound: { label: "Sound", group: "World", icon: "note_block", about: "Plays a sound here.", props: [id("sound", "Sound", "sound", "block.note_block.pling"), n("volume", "Loudness", 1, { min: 0, step: 0.1 }), n("pitch", "Pitch", 1, { min: 0.5, max: 2, step: 0.1 }), seconds("every", "Every … s", 0, "0 plays only when told to")], out: { played: "it plays" }, in: { play: "Play" } },
  effect: { label: "Effect", group: "World", icon: "potion", about: "Gives players near it a potion effect.", props: [id("effect", "Effect", "effect", "speed"), whole("level", "Level", 1, { min: 1 }), seconds("seconds", "For … s", 5), radius(3, "0 works only when told to")], out: { applied: "a player gets it" }, in: { apply: "Apply" } },
  vitals: { label: "Heal or hurt", group: "World", icon: "golden_apple", about: "Heals or hurts players near it.", props: [pick("mode", "Does", "heal", [["heal", "Heal"], ["damage", "Hurt"], ["burn", "Set on fire"], ["kill", "Kill"]]), n("amount", "How much", 4, { min: 0 }), radius(2, "0 works only when told to")], out: { applied: "it is done to a player" }, in: { apply: "Apply" } },
  door: { label: "Moving wall", group: "World", icon: "iron_door", about: "Fills a space with blocks and takes them away.", props: [...cells, id("closed", "Closed", "block", "iron_bars"), id("open", "Open", "block", "air")], out: { opened: "it opens", closed: "it closes", used: "a player right-clicks it", hit: "a player left-clicks it", touch: "a player touches it", untouch: "a player no longer touches it", looked: "a player looks at it", unlooked: "a player looks away", shot: "a player shoots it" }, in: { open: "Open", close: "Close", toggle: "Open or close" } },
  blast: { label: "Blast", group: "World", icon: "tnt", about: "An explosion or a bolt of lightning.", props: [pick("kind", "Kind", "explosion", [["explosion", "Explosion"], ["lightning", "Lightning"]]), n("power", "Power", 3, { min: 0 }), flag("breaks", "Breaks blocks", false)], out: { done: "it goes off" }, in: { boom: "Set off" } },
  sky: { label: "Time and weather", group: "World", icon: "sunflower", about: "Changes the sky.", props: [pick("time", "Time", "noon", ["keep", "day", "noon", "night", "midnight"]), pick("weather", "Weather", "clear", ["keep", "clear", "rain", "thunder"]), flag("onload", "When the world loads", true)], out: { applied: "it is changed", dawn: "the day begins", dusk: "the night begins", rain: "it starts to rain", dry: "the rain ends" }, in: { apply: "Change" } },
  commandblock: { label: "Command block", group: "World", icon: "command_block", about: "A real command block. Impulse runs once, Repeating 20 times a second, Chain after the one that points at it. Redstone and wires can set it off.",
    props: [text("command", "Command", "say hello", { long: true, hint: "{player} is the player who set it off, or the nearest; type { for more" }), pick("kind", "Kind", "impulse", [["impulse", "Impulse"], ["repeating", "Repeating"], ["chain", "Chain"]]), pick("power", "Runs", "redstone", [["redstone", "When told to"], ["always", "By itself"]]), pick("points", "Arrow points", "ahead", [["ahead", "Forward"], ["up", "Up"], ["down", "Down"]]), flag("conditional", "Only if the one behind it worked", false)], out: { ran: "it is told to run" }, in: { run: "Run", stop: "Stop" } },
  command: { label: "Command", group: "World", icon: "repeating_command_block", about: "Runs any command of the game.", props: [text("command", "Command", "say hello", { hint: "{target} is the player; {x} {y} {z} is where the signal came from" })], out: { ran: "it has run" }, in: { run: "Run" } },
};
for (const t of Object.values(TYPES)) for (const p of t.props) p.type ||= "text";

// A block of the scene can be at either end of a wire too. It is known by its place: "@x,y,z".
export const BLOCK = { label: "Block", icon: "stone", about: "", props: [], out: { used: "a player right-clicks it", hit: "a player left-clicks it", broken: "a player breaks it", placed: "a player places it", step: "a player steps on it", stepoff: "a player steps off it", touch: "a player touches it", touching: "a player keeps touching it, every second", untouch: "a player no longer touches it", looked: "a player looks at it", unlooked: "a player looks away", shot: "a player shoots it", powered: "redstone powers it", unpowered: "it loses redstone power", changed: "it changes into something else", opened: "a player opens it", closed: "a player closes it", looted: "a player takes something out", emptied: "a player takes the last thing out", filled: "a player puts something in" }, in: { show: "Put it back", hide: "Take it away" } };
// Every block of a kind, wherever it is. Its name in wires is "#stone".
export const KIND = { label: "Kind of block", icon: "stone", about: "", props: [], out: Object.fromEntries(Object.entries(BLOCK.out).filter(([e]) => !["powered", "unpowered", "changed"].includes(e))), in: {} };
export const isKind = (id) => id[0] === "#";
// What can be changed about a kind of block: the game's own name for it, and which values make sense.
export const STRENGTHS = [
  { key: "hardness", label: "Hardness", hint: "How long it takes to break: dirt 0.5, stone 1.5, obsidian 50", max: 1000 },
  { key: "resistance", label: "Blast resistance", hint: "Against explosions: stone 6, obsidian 1200", max: 1e6 },
  { key: "light", label: "Light", hint: "0 to 15; a torch gives 14. Blocks in the world light up after a reset", max: 15, step: 1 },
  { key: "friction", label: "Slipperiness", hint: "0.6 for most blocks, 0.98 for ice", max: 1.1 },
  { key: "speed", label: "Walking speed", hint: "1 is normal, 0.4 is soul sand", max: 5 },
  { key: "jump", label: "Jump height", hint: "1 is normal, 0.5 is honey", max: 5 },
];
// What blocks can be, besides what they are.
export const TRAITS = {
  protect: { label: "Protected", icon: "iron_bars", about: "Players cannot break it" },
  lock: { label: "Locked", icon: "tripwire_hook", about: "Right-clicking does not open or use it" },
  bounce: { label: "Bouncy", icon: "slime_ball", about: "Throws players into the air" },
  hurt: { label: "Painful", icon: "cactus", about: "Hurts players who step on it" },
  crumble: { label: "Crumbling", icon: "sand", about: "Breaks under players, and is back 5 seconds later" },
};
export const isBlock = (id) => id[0] === "@";

// A property is either a value of its own or has the name of a variable in it: "{coins}".
export const NAME = /\{([A-Za-z_][\w.]*)\}/g;
export const namesIn = (v) => typeof v === "string" ? [...v.matchAll(NAME)].map((m) => m[1]) : [];
export const bound = (v) => /^\{[A-Za-z_][\w.]*\}$/.test(v) ? v.slice(1, -1) : null;
// The properties as they are drawn here, where nobody knows yet what a variable will be.
export const real = (c) => Object.fromEntries(Object.entries(c.props).map(([k, v]) => { const p = TYPES[c.type].props.find((q) => q.key === k); return [k, p && p.type !== "text" && namesIn(v).length ? structuredClone(p.value) : v]; }));

export const defaults = (type) => Object.fromEntries(TYPES[type].props.map((p) => [p.key, structuredClone(p.value)]));
export const GROUPS = [...new Set(Object.values(TYPES).map((t) => t.group))];
