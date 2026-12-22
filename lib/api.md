# Functions

Every function of `import flint`, by subject. `flint docs WORD` searches this list.
`flint.Player`, `flint.Entity`, `flint.World`, `flint.Place`, `flint.Stack`, and `flint.Menu` are the types;
a `Player` can be given wherever an `Entity` is wanted.

## Events and time

### on

```flywheel
on(string event, string handler)
```

Calls a function of your mod when something happens: `flint.on("join", "welcome")` calls `function
welcome(flint.Player player)`. The function may leave out parameters from the end. Where the list
says so, returning false stops the event. Events: start, stop, tick, join, leave, chat,
break_block, use_block, use_item, use_entity, attack, hurt, death, respawn, change_world; `flint
docs events` lists their parameters.

### after

```flywheel
after(double seconds, string handler, string data = "") returns int
```

Calls a function once, after some seconds. A string given as `data` is passed to it. Returns a
number for `cancel`.

### every

```flywheel
every(double seconds, string handler, string data = "") returns int
```

Calls a function again and again, every so many seconds (0.05 is every tick). Returns a number for
`cancel`.

### cancel

```flywheel
cancel(int task)
```

Stops what `after` or `every` started.

### ready

```flywheel
ready(Player player, string name, double seconds) returns bool
```

Whether a player may do something again: true at most once every so many seconds for each name. `if
flint.ready(player, "dash", 3.0) do`

### tick

```flywheel
tick() returns int
```

Ticks since the server started; there are 20 each second.

## Commands and keys

### command

```flywheel
command(string usage, string handler, bool op = false)
```

Adds a command, described by one line: `flint.command("coins give <who:player> <amount:int>
[reason:text]", "give_coins")`. Plain words are subcommands, `<name:type>` arguments, and
`[name:type]` ones that may be left out: the function then gets "", 0, false, or, for a player, the
one who ran it. Types: int, number, bool, word, text (the rest of the line), player, entity, item,
block, place. The function gets the player who ran it, then the arguments; without that first
parameter the console can run it too. A string it returns is shown as the reply. With `op=true`
only operators may use it.

### run

```flywheel
run(string command)
```

Runs any game command as the server, without the slash: `flint.run("time set day")`.

### run_as

```flywheel
run_as(Player player, string command)
```

Runs a command as a player, with that player's permissions and position.

### key

```flywheel
key(string name, string key, string handler)
```

Adds a key, which players can change in the controls screen: `flint.key("dash", "r", "dash")` calls
`function dash(flint.Player player)` on the server. Keys are letters, digits, and names such as
space, f6, or left_shift. The mod must be on the client too.

## Messages

### tell

```flywheel
tell(Player player, string message)
```

Shows a message to one player. In every text, `&a` is green, `&c` red, `&l` bold, `&r` plain, and
so on (`flint docs colors`); `&&` is one &.

### broadcast

```flywheel
broadcast(string message)
```

Shows a message to everyone, and in the server's log.

### actionbar

```flywheel
actionbar(Player player, string message)
```

Shows a short message above a player's hotbar.

### title

```flywheel
title(Player player, string title, string subtitle = "", double seconds = 3.0)
```

Shows large text in the middle of a player's screen.

### sidebar

```flywheel
sidebar(Player player, string title, string lines)
```

Shows a list at the right of a player's screen; `\n` separates its lines. Call it again to change
it. Empty lines remove it.

### bossbar

```flywheel
bossbar(Player player, string name, string text, double filled, string color = "purple")
```

Shows a bar at the top of a player's screen, filled from 0.0 to 1.0. Call it again with the same
name to change it. Colors: pink, blue, red, green, yellow, purple, white.

### remove_bossbar

```flywheel
remove_bossbar(Player player, string name)
```

Removes a bar that `bossbar` shows.

### hud

```flywheel
hud(Player player, string name, string text, int x, int y)
```

Shows text at a place on a player's screen, in pixels from the top left. Empty text removes it.
Does nothing when that player's game does not have the mod.

## Players

### player_count

```flywheel
player_count() returns int
```

How many players are online.

### player_at

```flywheel
player_at(int index) returns Player
```

One of the online players, from 0 up to `player_count()` - 1.

### is_online

```flywheel
is_online(string name) returns bool
```

Whether a player with this name is online.

### player

```flywheel
player(string name) returns Player
```

The online player with this name; an error when there is none (see `is_online`).

### each_player

```flywheel
each_player(string handler, string data = "")
```

Calls a function with every online player: `function(flint.Player player, string data)`.

### uuid

```flywheel
uuid(Player player) returns string
```

A player's unique id, which stays the same when they change their name.

### is_op

```flywheel
is_op(Player player) returns bool
```

Whether a player is an operator.

### kick

```flywheel
kick(Player player, string reason = "Kicked")
```

Disconnects a player.

### gamemode

```flywheel
gamemode(Player player) returns string
```

A player's game mode: survival, creative, adventure, or spectator.

### set_gamemode

```flywheel
set_gamemode(Player player, string mode)
```

Changes a player's game mode.

### food

```flywheel
food(Player player) returns int
```

How full a player is, from 0 to 20.

### set_food

```flywheel
set_food(Player player, int food)
```

Sets how full a player is, from 0 to 20.

### level

```flywheel
level(Player player) returns int
```

A player's experience level.

### add_levels

```flywheel
add_levels(Player player, int levels)
```

Adds experience levels, or takes them when negative.

### add_xp

```flywheel
add_xp(Player player, int points)
```

Adds experience points.

### allow_flight

```flywheel
allow_flight(Player player, bool allowed)
```

Lets a player fly as in creative mode, or stops them.

### ping

```flywheel
ping(Player player) returns int
```

The delay of a player's connection, in milliseconds.

### play_sound

```flywheel
play_sound(Player player, string sound, double volume = 1.0, double pitch = 1.0)
```

Plays a sound to one player, such as "block.note_block.pling".

## Items and inventories

### stack

```flywheel
stack(string item, int count = 1) returns Stack
```

Makes a stack of items. The item may carry data as in /give:
`flint.stack("diamond_sword[enchantments={sharpness:5}]")`.

### give

```flywheel
give(Player player, string item, int count = 1)
```

Gives a player items; what does not fit is dropped at their feet.

### give_stack

```flywheel
give_stack(Player player, Stack stack)
```

Gives a player a stack made with `stack`.

### count_item

```flywheel
count_item(Player player, string item) returns int
```

How many of an item a player carries.

### take

```flywheel
take(Player player, string item, int count = 1) returns bool
```

Takes items from a player. Returns false, and takes nothing, when they have too few.

### clear_inventory

```flywheel
clear_inventory(Player player)
```

Empties a player's inventory.

### held

```flywheel
held(Player player) returns Stack
```

The stack in a player's main hand.

### item_id

```flywheel
item_id(Stack stack) returns string
```

The id of a stack's item, such as "minecraft:stone"; "minecraft:air" for an empty one.

### count

```flywheel
count(Stack stack) returns int
```

How many items a stack has.

### set_count

```flywheel
set_count(Stack stack, int count)
```

Changes how many items a stack has; 0 removes it.

### rename

```flywheel
rename(Stack stack, string name)
```

Renames a stack of items.

### set_lore

```flywheel
set_lore(Stack stack, string lines)
```

Sets the lines under a stack's name; `\n` separates them.

### set_glint

```flywheel
set_glint(Stack stack, bool shine = true)
```

Makes a stack shine as if enchanted, or not.

## Menus

### menu

```flywheel
menu(string title, int rows) returns Menu
```

Makes a chest-shaped menu of 1 to 6 rows of 9 slots. Put buttons in it with `button`, and show it
with `open`.

### button

```flywheel
button(Menu menu, int slot, Stack stack, string handler = "", string data = "")
```

Puts an item in a menu's slot (0 is the top left). A click calls the function, as
`function(flint.Player player, string data)`.

### open

```flywheel
open(Player player, Menu menu)
```

Shows a menu to a player.

### close

```flywheel
close(Player player)
```

Closes the menu or chest a player has open.

## Entities (players too)

### name

```flywheel
name(Entity entity) returns string
```

The name of a player or other entity.

### kind

```flywheel
kind(Entity entity) returns string
```

What an entity is, such as "minecraft:zombie".

### same

```flywheel
same(Entity a, Entity b) returns bool
```

Whether two values are the same entity.

### is_player

```flywheel
is_player(Entity entity) returns bool
```

Whether an entity is a player.

### as_player

```flywheel
as_player(Entity entity) returns Player
```

The player an entity is; an error when it is something else (see `is_player`).

### x

```flywheel
x(Entity entity) returns double
```

An entity's position, east.

### y

```flywheel
y(Entity entity) returns double
```

An entity's height.

### z

```flywheel
z(Entity entity) returns double
```

An entity's position, south.

### yaw

```flywheel
yaw(Entity entity) returns double
```

The direction an entity faces, in degrees: 0 is south, 90 west.

### pitch

```flywheel
pitch(Entity entity) returns double
```

How far an entity looks down, in degrees: -90 is straight up.

### distance

```flywheel
distance(Entity a, Entity b) returns double
```

The distance between two entities, in blocks.

### world

```flywheel
world(Entity entity) returns World
```

The world an entity is in.

### place_of

```flywheel
place_of(Entity entity) returns Place
```

The place (block) an entity stands at.

### teleport

```flywheel
teleport(Entity entity, double x, double y, double z)
```

Moves an entity within its world.

### teleport_to

```flywheel
teleport_to(Entity entity, Place place)
```

Moves an entity to the middle of a place, in any world.

### launch

```flywheel
launch(Entity entity, double x, double y, double z)
```

Throws an entity: blocks per tick to the east, up, and to the south.

### dash

```flywheel
dash(Entity entity, double speed, double up = 0.2)
```

Throws an entity the way it is looking.

### health

```flywheel
health(Entity entity) returns double
```

An entity's health; a player has 20.

### max_health

```flywheel
max_health(Entity entity) returns double
```

The most health an entity can have.

### set_health

```flywheel
set_health(Entity entity, double health)
```

Sets an entity's health.

### heal

```flywheel
heal(Entity entity)
```

Restores an entity's health, feeds a player, and puts out fire.

### damage

```flywheel
damage(Entity entity, double amount)
```

Hurts an entity.

### kill

```flywheel
kill(Entity entity)
```

Kills an entity.

### remove

```flywheel
remove(Entity entity)
```

Removes an entity without a death. Players cannot be removed (see `kick`).

### burn

```flywheel
burn(Entity entity, double seconds)
```

Sets an entity on fire; 0 puts it out.

### effect

```flywheel
effect(Entity entity, string effect, double seconds = 30.0, int level = 1)
```

Gives an entity a potion effect such as "speed".

### has_effect

```flywheel
has_effect(Entity entity, string effect) returns bool
```

Whether an entity has a potion effect.

### clear_effects

```flywheel
clear_effects(Entity entity)
```

Removes every potion effect.

### set_glowing

```flywheel
set_glowing(Entity entity, bool glowing)
```

Shows an entity's outline through walls, or not.

### set_name

```flywheel
set_name(Entity entity, string name)
```

Gives an entity a name that shows above it.

### is_sneaking

```flywheel
is_sneaking(Entity entity) returns bool
```

Whether an entity is sneaking.

### is_sprinting

```flywheel
is_sprinting(Entity entity) returns bool
```

Whether an entity is sprinting.

### is_on_ground

```flywheel
is_on_ground(Entity entity) returns bool
```

Whether an entity stands on something.

### sees_block

```flywheel
sees_block(Entity entity, double reach = 5.0) returns bool
```

Whether an entity looks at a block closer than `reach` blocks (see `looking_at`).

### looking_at

```flywheel
looking_at(Entity entity, double reach = 5.0) returns Place
```

The place an entity looks at: a block, or the air `reach` blocks away.

### each_near

```flywheel
each_near(Entity entity, double radius, string handler, string data = "")
```

Calls a function with every other entity closer than `radius` blocks, as `function(flint.Entity
entity, string data)`.

## Worlds and blocks

### overworld

```flywheel
overworld() returns World
```

The main world.

### world_named

```flywheel
world_named(string name) returns World
```

A world by its id: "overworld", "the_nether", "the_end", or a data pack's.

### world_id

```flywheel
world_id(World world) returns string
```

A world's id, such as "minecraft:overworld".

### place

```flywheel
place(World world, int x, int y, int z) returns Place
```

The place with these block coordinates.

### offset

```flywheel
offset(Place place, int x, int y, int z) returns Place
```

The place some blocks away from another: east, up, south.

### surface

```flywheel
surface(Place place) returns Place
```

The first free place above the ground here.

### place_x

```flywheel
place_x(Place place) returns int
```

A place's block coordinate, east.

### place_y

```flywheel
place_y(Place place) returns int
```

A place's height.

### place_z

```flywheel
place_z(Place place) returns int
```

A place's block coordinate, south.

### place_world

```flywheel
place_world(Place place) returns World
```

The world a place is in.

### block_at

```flywheel
block_at(Place place) returns string
```

The id of the block at a place, such as "minecraft:stone".

### set_block

```flywheel
set_block(Place place, string block)
```

Puts a block at a place. States are written as in /setblock: "oak_log[axis=x]".

### break_block

```flywheel
break_block(Place place, bool drops = true)
```

Breaks the block at a place.

### fill

```flywheel
fill(Place from, Place to, string block) returns int
```

Fills the box between two places with a block, at most 1000000. Returns how many changed.

### spawn

```flywheel
spawn(string kind, Place place) returns Entity
```

Creates an entity such as "zombie" at a place.

### drop

```flywheel
drop(Place place, Stack stack)
```

Drops a stack at a place.

### explode

```flywheel
explode(Place place, double power = 4.0, bool breaks = true)
```

Makes an explosion; TNT has power 4.

### lightning

```flywheel
lightning(Place place)
```

Strikes lightning.

### particles

```flywheel
particles(Place place, string particle, int count = 10, double spread = 0.5)
```

Shows particles such as "heart" or "flame" around a place.

### sound

```flywheel
sound(Place place, string sound, double volume = 1.0, double pitch = 1.0)
```

Plays a sound at a place, for everyone near it.

### time

```flywheel
time(World world) returns int
```

The time of day in ticks: 0 is sunrise, 6000 noon, 18000 midnight.

### set_time

```flywheel
set_time(World world, string time)
```

Sets the time of day: ticks, or "day", "noon", "night", "midnight".

### is_raining

```flywheel
is_raining(World world) returns bool
```

Whether it rains or snows.

### set_weather

```flywheel
set_weather(World world, string weather)
```

Changes the weather: "clear", "rain", or "thunder".

### seed

```flywheel
seed(World world) returns int
```

The world's seed.

### world_spawn

```flywheel
world_spawn(World world) returns Place
```

Where new players start in the world.

## New items and blocks

### item

```flywheel
item(string name, int stack = 64)
```

Adds an item. `flint.item("ruby")` is "yourmod:ruby" in the game.

### food_item

```flywheel
food_item(string name, int food, double saturation = 0.6, bool always = false)
```

Adds something to eat, which fills up to 20.

### tool

```flywheel
tool(string name, string kind, string strength)
```

Adds a tool: a sword, pickaxe, axe, shovel, or hoe, as strong as wood, stone, copper, iron, gold,
diamond, or netherite. `flint.tool("ruby_sword", "sword", "diamond")`

### block

```flywheel
block(string name, double hardness = 1.5, double resistance = 6.0, int light = 0)
```

Adds a block and its item. Stone has hardness 1.5 and resistance 6; light is 0 to 15.

### when_used

```flywheel
when_used(string item, string handler)
```

Calls `function(flint.Player player, flint.Stack stack)` when a player right-clicks with this item
in hand: `flint.when_used("mymod:wand", "cast")`.

## Saved values and settings

### save_text

```flywheel
save_text(string name, string value)
```

Keeps a text in the world's files, across restarts. For one value per player, put
`flint.uuid(player)` in the name.

### load_text

```flywheel
load_text(string name, string fallback = "") returns string
```

Reads what `save_text` kept.

### save_int

```flywheel
save_int(string name, int value)
```

Keeps a whole number in the world's files.

### load_int

```flywheel
load_int(string name, int fallback = 0) returns int
```

Reads what `save_int` kept.

### save_number

```flywheel
save_number(string name, double value)
```

Keeps a number in the world's files.

### load_number

```flywheel
load_number(string name, double fallback = 0.0) returns double
```

Reads what `save_number` kept.

### save_bool

```flywheel
save_bool(string name, bool value)
```

Keeps true or false in the world's files.

### load_bool

```flywheel
load_bool(string name, bool fallback = false) returns bool
```

Reads what `save_bool` kept.

### is_saved

```flywheel
is_saved(string name) returns bool
```

Whether a value is saved under this name.

### forget

```flywheel
forget(string name)
```

Forgets a saved value.

### setting_int

```flywheel
setting_int(string name, int fallback, string help = "") returns int
```

A whole number that server owners can change in config/yourmod.cw, which is written with this value
the first time.

### setting_number

```flywheel
setting_number(string name, double fallback, string help = "") returns double
```

A number that server owners can change (see `setting_int`).

### setting_text

```flywheel
setting_text(string name, string fallback, string help = "") returns string
```

A text that server owners can change (see `setting_int`).

### setting_bool

```flywheel
setting_bool(string name, bool fallback, string help = "") returns bool
```

True or false, for server owners to change (see `setting_int`).

## Text

### to_int

```flywheel
to_int(string text, int fallback = 0) returns int
```

The whole number a text says, or `fallback` when it says none.

### to_number

```flywheel
to_number(string text, double fallback = 0.0) returns double
```

The number a text says, or `fallback` when it says none.

### length

```flywheel
length(string text) returns int
```

How many characters a text has.

### contains

```flywheel
contains(string text, string part) returns bool
```

Whether a text has another in it.

### starts_with

```flywheel
starts_with(string text, string start) returns bool
```

Whether a text starts with another.

### lower

```flywheel
lower(string text) returns string
```

A text in lower case.

### upper

```flywheel
upper(string text) returns string
```

A text in upper case.

### replace

```flywheel
replace(string text, string old, string by) returns string
```

A text with every `old` replaced.

### part

```flywheel
part(string text, string separator, int index) returns string
```

One of the parts of a text between separators, from 0: `flint.part("a,b,c", ",", 1)` is "b". Empty
when there are not so many. With `part_count`, this walks through a list kept in one text.

### part_count

```flywheel
part_count(string text, string separator) returns int
```

How many parts a text has (see `part`); an empty text has none.

## Tests

### expect

```flywheel
expect(bool condition, string message = "expected to be true")
```

Fails the running test when the condition is false. `flint test` starts a server and calls every
function of tests.fw (or of the mod) whose name starts with `test_`.

### expect_equal

```flywheel
expect_equal(string actual, string expected)
```

Fails the running test when two texts differ; write other values as "{value}".

### test_player

```flywheel
test_player(string name = "Tester") returns Player
```

A pretend player at the spawn point with an empty inventory, for tests. A test function with a
`flint.Player` parameter is given one.

## Server and utilities

### log

```flywheel
log(string message)
```

Writes a line to the log under the mod's name. (`print` does too.)

### warn

```flywheel
warn(string message)
```

Writes a warning to the log.

### stop_server

```flywheel
stop_server()
```

Stops the server, saving the world.

### is_development

```flywheel
is_development() returns bool
```

Whether the game runs from `flint server`, `client`, `play`, or `dev`.

### stop_spawns

```flywheel
stop_spawns(string entity)
```

Keeps an entity from appearing in the world by itself, in every biome. Commands, spawn eggs,
spawners, and mods still make it. Call it while the mod loads, not in a handler.

### has_mod

```flywheel
has_mod(string mod) returns bool
```

Whether another mod is installed, by its id.

### game_version

```flywheel
game_version() returns string
```

The running game version, such as "26.4.1".

### tick_time

```flywheel
tick_time() returns double
```

How long a tick takes, in milliseconds; over 50 the server falls behind.

### random_int

```flywheel
random_int(int low, int high) returns int
```

A random whole number from `low` to `high`, both included.

### random_number

```flywheel
random_number(double low, double high) returns double
```

A random number from `low` up to `high`.

### chance

```flywheel
chance(double chance) returns bool
```

True with this chance, from 0.0 (never) to 1.0 (always).

### pick

```flywheel
pick(string choices) returns string
```

One of the texts separated by `|`, at random: `flint.pick("red|green|blue")`.

### pretty

```flywheel
pretty(string id) returns string
```

"ruby_sword" as people read it: "Ruby Sword".
