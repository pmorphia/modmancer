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
play, what Flint needs: Flywheel 2.37 or later and JDK 25. `FLYWHEEL_COMPILER` and
`MODMANCER_FLINT` name others. Blocks and items look as they do in the game once Flint has
downloaded Minecraft; before that only a few painted ones are shown. None of Minecraft's files come
with Modmancer.

## The four tabs

**Ctrl+Tab** switches between them. Browsers keep Ctrl+Tab for themselves: use **Ctrl+\`** or
**Alt+1** to **Alt+4** there.

- **Editor**: the scene. The library on the right has *Components* (mobs, villagers, loot, shops,
  text, triggers, timers, teleporters, and more), *Blocks*, *Items*, and *Scripts*. Drag anything into
  the world, or into the hotbar. An item in the world becomes an item spawn, and a function becomes a
  Runner that gives it its position.
- **Scripts**: Blockly blocks for all of Flint, made from Flint's own reference, with the Flywheel
  they become beside them. *Go on as text* turns a script into a file you write by hand.
- **Resources**: a pixel editor that repaints the scene as you draw, sounds, and every other file.
- **Mod**: its name and version, where the scene stands, and Play, Build, Check, and Test.

| Editor | |
|---|---|
| Right button, W A S D, Space, Shift | look, fly, up, down; the wheel while turning sets the speed |
| Q E B N L G C | select, place, box, brush, line, push and pull, connect |
| 1 to 9, wheel, middle button | hotbar, next slot, pick a block |
| Ctrl or Shift + click, drag over the ground | select several |
| R, arrows, Page Up and Down, Del | turn, move (Shift: half a block), delete |
| Ctrl + Z, Y, C, V, D, A | undo, redo, copy, paste, duplicate, all |
| F, F5 | look closely, play |

Drag the edge of a sidebar, or of the output, to resize it; double-click the edge for the usual size.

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
they ask for: a `flint.Player`, a `flint.Place`, `int` or `double` `x`, `y`, `z`, or a `string` with
the player's name.

## Limits

- The scene is built when it changed since the world last saw it. Blocks that players changed there
  are built over; those outside it stay.
- The ground itself cannot be dug in the editor.
- While you try a mod, slimes do not appear by themselves, and those already in the test world are
  removed once. Slimes that your mod makes stay. The finished mod changes nothing about slimes.
- Sounds other than `.ogg` are converted with `ffmpeg`, if it is installed.

## Inside

`modmancer.fw` is the host: a local server with a token, and the window. `lib/scene.fw` writes the
scene as Flywheel, `lib/project.fw` reads projects, `lib/mc.fw` reads the game's models, and
`template/modmancer/stage.fw` plays scenes in the game. `web/` is the interface, in JavaScript
without a build step, on three.js, Blockly, and CodeMirror (licenses in `web/vendor/`).
`flywheel --test tests/` runs the tests.
