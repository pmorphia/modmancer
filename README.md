# Modmancer

A world editor for Minecraft mods made with [Flint](../flint). You fly through your mod, place
things in it, connect them with wires, and press Play.

```sh
modmancer                 # the editor in a window; it asks which mod
modmancer my-mod          # a Flint project, a directory with a jar.cw
modmancer serve my-mod    # in the browser, at http://127.0.0.1:4757/ (--port, --host, --no-open)
```

From a checkout: `flywheel cli.fw -- my-mod`.

It needs Flint (a checkout beside this one, or `pulley pull polymorphia.flint`) and, to build and
play, what Flint (alpha-8 or newer) needs: Flywheel 2.37 or later and JDK 25. `FLYWHEEL_COMPILER` and
`MODMANCER_FLINT` name others. Blocks and items look as they do in the game once Flint has
downloaded Minecraft; before that only a few painted ones are shown. None of Minecraft's files come
with Modmancer.

## The four tabs

**Ctrl+Tab** switches between them. Browsers keep Ctrl+Tab for themselves: use **Ctrl+\`** or
**Alt+1** to **Alt+4** there.

A new mod is empty. Its world for trying it out is flat, or a landscape from a seed (with Flint alpha-6); the *Mod* page
changes that later, for the next world that *Reset* makes.

With a landscape, the editor shows the land around the scene as it is in that world, 112 blocks each
way. The game makes a new world once, without a window, and the land appears piece by piece while it
does; after each game it is read again. Every
block of the ground, grass on a plain or a tree on a hill, can be selected, dug away, moved, and
changed like those you placed. Only what you change becomes part of the mod.

- **Editor**: the scene. The library on the right has *Components* (mobs, villagers, loot, shops,
  text, triggers, timers, teleporters, and more), *Blocks*, *Items*, *Variables*, and *Scripts*. Drag anything into
  the world, or into the hotbar. An item in the world becomes an item spawn, and a function becomes a
  Runner that gives it its position.
- **Scripts**: Blockly blocks for all of Flint, made from Flint's own reference, with the Flywheel
  they become beside them. What an event or a function gets is shown on it as orange blocks: pull them
  out and use them. The + on a function adds more, as many as you
  like and called what you like, or what triggers are known to tell. `/` finds a block by its words. *Go on as text* turns a script into a file you write by hand.
- **Resources**: a pixel editor that repaints the scene as you draw, sounds, and every other file.
- **Mod**: its name and version, where the scene stands, and Play, Build, Check, and Test.

| Editor | |
|---|---|
| Right button, W A S D, Space, Shift | look, fly, up, down; the wheel while turning sets the speed |
| Ctrl while flying | three times as fast |
| Q E B N L G C | select, place, box, brush, line, push and pull, connect |
| 1 to 9, wheel, middle button | hotbar, next slot, pick a block |
| click, Ctrl + click, Shift + click | select a component or a block, one more, every block up to there |
| drag over the ground, double-click a block | select what is in the frame, all blocks of its kind that hang together |
| R, Shift + R, T | turn right, turn left, tip over or upside down: what is selected, or the block in your hand before you place it |
| arrows, Page Up and Down, Del | move (Shift: half a block, for components), delete |
| Ctrl + Z, Y, C, V, D, A | undo, redo, copy, paste, duplicate, all |
| F, F5 | look closely, play |
| O | the lines around blocks |

A block follows where you look and what you put it on, until you turn it with **R** or **T**: then it stays
as you turned it, which stands above the scene; click that to let it follow again. Selected blocks each
turn where they are, also with the buttons beside *Direction* in their panel. Copied blocks turn
together: **R** before you place them.

Drag the edge of a sidebar, or of the output, to resize it; double-click the edge for the usual size.

The eye at the top has what makes the editor easier to look at: how strong the lines around blocks
are, light, haze, the width of view, thickness and color of outlines, text size, contrast, plain
letters, and less movement.

The lightning bolt beside **Play** keeps the game loaded in the background, without a window, and
loads it again after every change and as soon as you close it; Play then shows it at once. It needs Flint alpha-5 and about
1.5 GB of memory while it waits.

The window draws 60 times a second, also in the computer's power-saver profile (that needs Flywheel
2.39 or newer). If it hears a click but shows no new picture for three seconds, Modmancer saves, opens
the window again, and from then on draws in a safer way (*Safe drawing* behind the eye).

The red **Reset** button resets player and world: the game starts from the beginning, in a new world
(`.flint/client/saves/Development`). The mod itself is not touched. If the game is open, it starts again.
The land in the editor stays as it is, since the same seed gives the same land; it only changes when you
chose another world or seed under *Mod*.

## Variables

Write `{name}` in any text, or drag a variable onto any property: a number, a switch, a choice, an
item. The *Variables* page lists everything a name can stand for:

- variables made there: a number, a text, or yes or no, for everyone or for each player, kept or not
  when the world closes. The *Variables* blocks of scripts read and change them;
- variables at the top of your scripts and of your main file, and numbers saved for each player;
- functions that give something back, such as the block *value … is …*. They are called whenever
  the value is needed;
- counters of the scene, by their name, and `{player}`, `{players}`, `{target}`, `{x}`, `{y}`, `{z}`.

If two files have the same name, the second one's is called `file.name`. Floating texts and boss
bars change as soon as the value does; a floating text is about the player who is nearest.

## Scripts and blocks

Drag a script onto a property and it decides the value, onto something that happens (*When…*) and it
is called then, onto a component or a block, or onto the ground, where it becomes a Runner.

Blocks can be *Protected*, *Locked*, *Bouncy*, *Painful*, or *Crumbling*: drag one of these onto a
block, or select many blocks and switch it on for all. Blocks can also be at either end of a wire: when a
player right-clicks, breaks, or steps on them, and to be taken away or put back.

*Edit every …*, above the properties of a selected block, is about all blocks of its kind: those in the
scene, those in the world, and those placed later. There you change its name, its pictures (they open in
the pixel editor), how hard, bright, slippery, or fast it is, what it is (*Protected* and so on), and
what happens when players use it. Hardness, light, and the like need Flint alpha-7.

Much can set something off. Blocks, and *Block sensor*, *Loot chest*, and *Moving wall* too, notice players who
touch them from any side, step on or off, look at them, click, break, place, or shoot them; those that
keep items notice being opened, closed, looted, emptied, and filled. An *Item spawn* knows who picks its
item up, a *Mob spawn* who hits or kills its creatures, a *Villager* who trades, and a *Trigger zone* also
notices creatures, items that fall in, and what players do inside it. *Player events* is about players
wherever they are: jumping, sneaking, crafting, eating, chatting, dying, and more. Most other components
tell when they have done their part, so that wires can go on from there. Where the list is long, those
that lead somewhere come first, and *Find one of …* searches it. When a player
hurts a creature, *one is hurt* tells who it was.

**Connect** (C) opens two panels: what happens on the left, what to do on the right. Drag wires from
one to the other, as many as you like, and click a wire to cut it. With the keyboard: Enter on one
side, arrows, Enter on the other.

Under each *When…* stands what it **tells** a function, and ? says what each of these is: always
`player`, `x`, `y`, `z`, `place`, `from`, and `event`, and often more, such as `block`, `mob`, `count`,
`price`, `item`, `amount`, `cause`, or `message`. A function that asks for something with one of these names gets it. A delay, a counter, and
the like also pass on what they were told themselves. Texts can name them too: `You broke {block}`.

Click *gets …* under a wire to a function, or under the function of a Runner, to see where each thing it
asks for comes from, and to write a value of its own for this wire.

A function that gets **everything else, by name** takes any number of values, called whatever you like:
add them with *Give something more* under a wire, or with the + on `call`. Inside, *given … or else …*
looks one up, *was given …* asks whether it is there, and *for each thing given* goes through them all.

How fast the camera turns, the sounds, and their loudness are under **Mod**. While the game is in front,
the editor draws only once a second, so that the game gets the graphics card.

## What it writes

Your mod stays an ordinary Flint project. Modmancer adds

- `modmancer/scene.json`, the scene, and `modmancer/scripts/`, the blocks of scripts;
- `modmancer_scene.fw`, `modmancer/content.fw`, `modmancer/stage.fw`, and the `scripts/NAME.fw` of
  scripts made of blocks. It writes these again, so do not edit them.

With the first change, `main` in `jar.cw` becomes `modmancer_scene.fw`, which starts your own main
file and then the scene. To stop using Modmancer, set it back. For `flint test`, `tests.fw` needs the
line `import .modmancer_scene`; new mods have it.

Public functions of your main file and of `scripts/` can be connected to components. They get what
they ask for: a `flint.Player`, a `flint.Place`, and `int`, `double`, `string`, or `bool` under the names
that the trigger tells or the wire gives (`int x`, `string block`, `int count`). Without such a name a
number is 0 and a `string` is the player's name. A `map<string, string>` gets all of them.

## Limits

- Components that were moved or deleted since the last game take what they had put there with them.
- The scene is built when it changed since the world last saw it. Blocks that players changed there
  are built over; those outside it stay.
- A place in a landscape that was dug away and then filled again in the editor comes back in the game
  with the next *Reset*; in a flat world, with the next game.
- Chests, banners, heads, and the like have no pictures to draw on.
- *Protected* stops players, not explosions or commands.
- Where a component stands and which way it faces are fixed; variables do not move it.
- While you try a mod, slimes do not appear by themselves, and those already in the test world are
  removed once. Slimes that your mod makes stay. The finished mod changes nothing about slimes.
- Sounds other than `.ogg` are converted with `ffmpeg`, if it is installed.

## Inside

`modmancer.fw` is the host: a local server with a token, and the window. `lib/scene.fw` writes the
scene as Flywheel, `lib/project.fw` reads projects, `lib/mc.fw` reads the game's models, and
`template/modmancer/stage.fw` plays scenes in the game. `web/` is the interface, in JavaScript
without a build step, on three.js, Blockly, and CodeMirror (licenses in `web/vendor/`).
`flywheel --test tests/` runs the tests.
