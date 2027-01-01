# Bowrush guide

Open [index.html](../index.html) in a browser. Solo play works offline and requires no installation or build step. The game uses Russian when the browser language is Russian and English otherwise. Existing progress stays in the same browser.

## Playing

Choose **Play** to search for a public arena. If no other players are available, the arena starts with bots. Select **Solo** to play offline. The arena holds up to 14 archers. Private rooms and invitations are a work in progress and connections may fail. Public play uses Trystero and WebRTC, with the host running the match.

| Action | Keyboard and mouse | Touchscreen |
| --- | --- | --- |
| Move | WASD or arrow keys | Left stick |
| Aim and fire | Aim and hold left mouse | Right stick |
| Dash | Space | Lightning button |
| Choose an upgrade | 1, 2, 3 or click | Tap a card |
| Pause | Esc or P | Pause button |

Phones use landscape orientation. Solo pauses when the phone is held vertically. Online matches continue while the pause screen or rotation notice is open.

The **Character** editor offers ten presets, modular equipment, colors, effects and three locally saved outfits. In the sand theme, appearances can evolve at levels 10, 20, 30, 50, 75 and 100. The classic theme keeps its existing artwork. The appearance setting can be disabled in the editor.

## Arena and progression

Collect crystals for XP and hearts for health. Choose an upgrade whenever you level up. Many abilities combine into evolutions once their prerequisites are met. Every fifth level offers at least one epic or better card. Every tenth level offers legendary or better cards. Mythic cards become available at level 20. A reroll is available initially and refreshes every five levels.

At levels 7, 14 and every multiple of seven thereafter, one card lets you remove all ranks of a disruptive ability you have taken. The remaining two cards are normal upgrades. If no eligible ability is present, all three choices are normal upgrades. An exiled ability can be offered again later.

There are two lava rivers with three bridges each. Dashing can cross walls and lava when the landing point is clear. Dragons defend fixed nests and respawn after 34 seconds. From level 15, they also launch arena-wide attacks. Red circles warn of incoming attacks.

When an archer dies, 70% of XP earned during that life drops as crystals. Automatic bot levels do not count as earned XP. Anyone may collect these crystals, and collected inheritance counts toward their own future drop immediately. It is converted to level progress gradually, at up to one fifteenth of a level per second and no more than 8 XP per second. Regular kill rewards are separate. A death marker appears on the minimap, and a player who collects a substantial share is marked temporarily.

Crystals are worth 1, 3, 7, 15, 35, 75, 150 or 300 XP. Large piles can combine into larger stacks. Treasure caches appear around the arena. Gold Rush begins after 150 seconds and periodically places crystals in the center for 20 seconds. Bots also compete for this loot.

A crown marks archers with a bounty for multiple kills. Assists reward recent contributors. Online revenge gives a bonus for eliminating the player who killed you. Dragon nests build up a separate reward over time.

The menu record is the best score in one life. Open it for total kills, completed lives and best combo. Solo and online records, settings, appearances and progress are stored in the browser. Solo and online progress are saved separately.

## Project layout

- `index.html` is the game entry point.
- `src/arena.js` contains the simulation, abilities, loot and bot behavior.
- `src/art.js`, `src/classic.js` and `src/wardrobe.js` draw the game and character editor.
- `src/game.js`, `src/network.js` and `src/progress.js` handle the interface, networking and persistence.
- `src/i18n.js` contains English display translations. The original ability identifiers are retained for saved-game and network compatibility.
- `styles/` contains the theme and mobile stylesheets.
- `assets/` contains artwork, fonts, sound effects, third-party libraries and their licenses.
- `tests/` contains the simulation and network tests.

Run the tests with Node.js.

```sh
node --test tests/*.test.cjs
```

The bundled networking library uses [Trystero](https://github.com/dmotz/trystero). Its licenses and the Nunito and Russo One font licenses are in `assets/`. Crystal and heart sounds include processed CC0 assets from Kenney Interface Sounds and Kenney Impact Sounds.
