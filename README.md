<div align="center">

<img src="docs/banner.svg" alt="VOLT - FPS playground and aim trainer" width="100%" />

<br/>

<a href="https://jeaxtech.org/apps/volt"><img alt="Download on jeaxtech.org" src="https://img.shields.io/badge/Download%20on-jeaxtech.org-ff6a3d?style=for-the-badge&labelColor=141417"></a>
[![Release](https://img.shields.io/github/v/release/jeaxwdd/VOLT?label=Release&style=for-the-badge&color=d8d8de&labelColor=141417)](https://github.com/jeaxwdd/VOLT/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-8d8d96?style=for-the-badge&labelColor=141417)](LICENSE)

**An FPS you hang out in.** Run parkour, train your aim, throw darts or start a match, all from one hall and in sight
of your friends. Open a room, send the six-letter code, and you are playing. Free and open source.

<img src="docs/gameplay.webp" alt="VOLT gameplay: the hall, the casino, the game room, a parkour run and an aim range" width="88%" />

</div>

---

## ⬇️ Download & play

| | How | Updates |
|---|---|---|
| 📦 **Windows app** *(recommended)* | Download **`VOLT-Setup.exe`** from [**jeaxtech.org**](https://jeaxtech.org/apps/volt) or from [Releases](https://github.com/jeaxwdd/VOLT/releases/latest). No admin rights needed. | **By itself** |
| 🖥️ **Portable** | **`VOLT-Portable.exe`** from [Releases](https://github.com/jeaxwdd/VOLT/releases/latest): one file, no install. | Tells you when there is a new version |
| 🌐 **Browser** | Download this repo and double-click **`PLAY VOLT.bat`**, or open `dist/index.html`. You can train and join rooms, but not open one. | By hand |

**Automatic updates:** the Windows app looks for a new version on jeaxtech.org when it starts, downloads it in the background
and installs it when you close the game. A button in the top bar does it at once. Settings, records and coins stay.

> [!NOTE]
> VOLT was called **AimLabs Pro** until version 2. Install VOLT once over the old version; from then on it updates itself.

> [!NOTE]
> The exe is not code-signed, so Windows SmartScreen may show *"Windows protected your PC"* the first time →
> **More info → Run anyway**. The full source is in this repo and the exe is built from it with `npm run dist:exe`.

---

## 🎯 Drills

<img src="docs/arenas.jpg" alt="Six arenas" width="100%" />

| Drill | Trains | How it scores |
|---|---|---|
| **Gridshot** | Flick speed & consistency | 3 static targets, instant respawn |
| **Spidershot** | Center ↔ outer flicks | Alternates center / random edge |
| **Microshot** | Micro-adjustments, headshot placement | Tiny targets, big points |
| **Sphere Tracking** | Smooth tracking | Score per second the crosshair stays on the sphere |
| **Reflex 360** | Wide turns & awareness | Targets spawn all around you |
| **Strafe Targets** | Leading moving targets | Targets strafe left / right |
| **AD Strafe Tracker** | Tracking a human-like enemy | Humanoid bot with erratic A-D counter-strafes, headshot crit zone |

Every drill keeps your **personal best**, and the results screen tells you when you beat it.

## 🌐 Play online with friends

<img src="docs/free-room.jpg" alt="The Free Room: parkour behind the left windows, aim ranges behind the right ones" width="100%" />

The game opens on the **Free Room**: one big hall where everybody does what they like, in sight of the others.

| Where | What |
|---|---|
| **Left and right** | A whole parkour course behind the glass on each side. Choose one of 21 courses and **Easy, Medium or Hard** on the board next to the door, then walk through. While somebody runs, the sign above the window shows them live. |
| **Front** | Four aim ranges behind glass, each with six drills and three difficulties. 45 seconds a round. |
| **Back** | The stage. Only the host can choose a mode and map there and start a match for everybody (or let everybody vote). |
| **Beside the stage** | The red carpet leads into the **casino**, the neon gate into the **game room**. |

Press **F** to watch the others and **E** to join whoever you are watching. **Esc** has a button to go straight to any place.

### The game room

<img src="docs/game-room.jpg" alt="The game room: table football, darts, basketball and bowling" width="100%" />

- **Basketball:** two hoops, 45 seconds. Hold the left button and let go in the green part of the bar. Baskets from behind the line count 3, from the third in a row on you get 1 more.
- **Darts:** three boards, 301 for up to four players. Hold the button to steady your hand.
- **Bowling:** two lanes, ten frames with real scoring for up to four players. **A** or **D** while you hold the button gives the ball spin.
- **Table football:** two tables, against a friend or the bot. The mouse slides your men, a click kicks. First to 5.

Everybody sees every throw, the room keeps the records, and there are a few coins to win. Darts and bowling can also be played without a game, just to practise.

### The casino

<img src="docs/gates.jpg" alt="The entrance of the casino" width="100%" />

<img src="docs/casino.jpg" alt="Players dressed up in the casino" width="100%" />

**Play money only.** Coins are earned by playing (kills, matches, courses, aim rounds, drills). They cannot be bought and are worth nothing outside the game.

- **Tables and machines:** roulette, blackjack (pays 3 to 2, no splitting), baccarat, dice, heads or tails against another player, six slot machines, crash, horse racing, a lucky wheel, plinko, mines and video poker. Everybody sees the same wheel, cards and horses.
- **Fair odds:** the host's PC draws every result after the bets are closed. Bets give back 95 to 99 % over time, and four slot spins in ten pay something.
- **Shop and cases:** 257 things: 16 characters (bear, zombie, dragon ...), pets that walk behind you, dances, kill effects, hats, masks and glasses, clothes, capes and wings, weapon and knife skins, gloves and bullet trails. Try everything on first. In team fights clothes and wings are hidden, so teams stay easy to tell apart.
- **Everybody starts with 5000 coins.**
- **Broke?** The cashier gives you 300 coins when you have less than 100.

Pick a chip, look at a button and click or press **E**. Coins and things are saved on your PC and come along into every room.

<img src="docs/casino-shop.jpg" alt="The shop" width="100%" />

1. One player presses **Enter the Free Room** in the Windows app. **Esc** and the start page show the **room code**, e.g. `K7F3QX`.
2. Friends type the code under **Join a room**. That is all: no extra program, no account, everyone from their own home.

| | |
|---|---|
| <img src="docs/free-aim.jpg" alt="In an aim range" /> | <img src="docs/free-watch.jpg" alt="Watching a friend run a course" /> |

The room runs on the host's PC and everybody connects straight to it (WebRTC, free, no data limit). Free public relays only
introduce the players to each other. Some networks, mostly mobile ones, do not allow direct connections; then the address of
the host's PC works on the same Wi-Fi or over a VPN. Best host: the player with the best internet, connected by cable.

**A dropped connection is no advantage.** Whoever is cut off in a fight stands still, hits from that time do not count, and the
player continues where the others last saw them.

| Mode | Rules |
|---|---|
| **Versus** | 1v1, 1v2, 1v3, 1v4, 2v2, 2v3, 2v4, 3v3, 3v4 or 4v4 in rounds, first to 5. Bots fill empty places, everyone else watches, winners stay. |
| **Team vs Bots** | Everyone together against the bots, first to 40. |
| **Zombies** | Everyone together, or alone: ten waves, each bigger and faster. Whoever is caught is back after the wave. |
| **Free for All** / **Team Fight** | First to 20 kills / first team to 30. |
| **Gun Game** | Every kill gives you the next gun, eleven in total. |
| **Snipers Only** | AWP only, first to 15. |
| **Hold the Zone** | Stand alone in the zone to score, first to 60. |
| **Parkour Race** | 21 courses in three difficulties, two of them for surfing, with checkpoints, jump pads and room records. Up to 30 minutes. Can be played alone. |
| **Parkour Practice** | The same courses without a finish line for the match: restart as often as you like. |
| **Training Grounds** | Two shared training maps: target walls, moving bots and a jump corner. |
| **Aim Race** | The same targets for everyone, first hit counts. Can be played alone. |

### Watching

Every fighting map has a **viewing room behind glass**. Whoever is not fighting walks around in there, sees the match live and is
seen by the fighters. Press **F** to follow a fighter with the camera, and again to go back to the glass. Shoot **WATCH** in the room
if you only want to watch, or **RED** / **BLUE** to choose your team.

### Bots

Easy, normal or hard, up to eight in the free-for-all and team modes. They walk with the same movement as players, find their way through
every map, and aim at where you were a moment ago, so dodging works.

Everyone has 100 health, and it counts where you hit: head, chest, stomach, arms, legs and feet all take different damage. AK-47, Vandal,
Desert Eagle and AWP kill with one bullet in the head. In fights recoil cannot be switched off.

| | | |
|---|---|---|
| <img src="docs/online-coop.jpg" alt="Team vs Bots on Courtyard" /> | <img src="docs/online-parkour.jpg" alt="Parkour race on Harbor Run" /> | <img src="docs/online-training.jpg" alt="Training Hall with targets and bots" /> |

> [!NOTE]
> Rooms are made for playing with people you know. The server checks health, score and fire rate, but it has no anti-cheat.

## 🔫 Weapons

<img src="docs/menu-weapons.png" alt="Weapon armory" width="100%" />

AK-47 · M4A1-S · Vandal · Phantom · AWP · MP9 · Spectre · Desert Eagle · Sheriff · USP-S · Glock-18 — each with its own fire rate,
magazine, reload time, recoil and **procedurally synthesized sound** (transient crack + muzzle body + low thump + room
reverb, with per-shot pitch variation and synced reload foley).

You carry one main weapon, one pistol and one knife. Press **G** to choose them. There are seven knives (combat, bayonet,
karambit, butterfly, tanto, kukri and stiletto), each with its own way to draw, slash and spin when you inspect it with **V**.
Left click slashes, right click stabs, and a stab in the back kills.

### Recoil styles

Pick how weapons kick under **Settings → Mouse & Recoil**, plus a 0 – 200 % strength slider:

| Style | What it feels like |
|---|---|
| **CS2** | Every gun climbs hard for about 10 bullets, then swings left and right until you stop. The view follows it, so you learn to pull down and counter the swing. |
| **Valorant** | The first two bullets land on the crosshair; after that bullets climb and spread above it while the crosshair moves little. Rewards tapping and bursts. |
| **Simple** | Climbs straight up, with no sideways swing. |
| **Off** | Laser beam, for pure aim practice (drills only). |

In online fights running and jumping also cost accuracy, and the AWP is only accurate through the scope.

## 🌍 Languages

English and Turkish. The game follows your system language; change it any time under **Settings → Language** and everything switches at once.

## 🖱️ Sensitivity that actually matches your game

<img src="docs/menu-sensitivity.png" alt="Mouse & sensitivity settings" width="100%" />

Pick **CS2, Valorant, Apex or Overwatch 2**, type your DPI and your in-game sensitivity — the trainer uses that game's
exact yaw value, so your **cm / 360°** is identical. Live converter for all four games, scoped multiplier, invert Y,
and **raw input** (bypasses Windows mouse acceleration). Need to tweak mid-session? The **pause menu** has a
sensitivity box with ±10 % buttons.

## 📊 Profile & Discord

<img src="docs/menu-profile.png" alt="Profile: time played and per-drill stats" width="100%" />

The **Profile** tab shows total time played, time spent in drills, drills finished, shots fired and a per-drill
breakdown with your best scores; total time is also shown in the top bar. In the desktop app your Discord status
shows **Playing VOLT** with the current drill, weapon and arena.

## ✛ Crosshair lab

<img src="docs/menu-crosshair.png" alt="Crosshair lab" width="100%" />

Cross / dot / circle styles, color, length, thickness, gap, center dot and outline, plus quick presets.

<details>
<summary><b>📸 More screenshots</b></summary>
<br/>

| | |
|---|---|
| <img src="docs/menu-training.png" alt="Drill select" /> | <img src="docs/menu-arenas.png" alt="Arenas" /> |
| <img src="docs/play-strafe-tracker.jpg" alt="Strafe Tracker" /> | <img src="docs/gameover.png" alt="Results screen" /> |

</details>

---

## ⌨️ Controls

| Key | Action |
|---|---|
| **Left click** | Shoot (hold for full-auto) |
| **Right click** | Aim down sights / sniper scope |
| **1 / 2 / 3** | Main weapon, pistol, knife |
| **Mouse wheel / Q** | Next weapon / last weapon |
| **G** | Choose your weapons and knife |
| **V** | Inspect the weapon |
| **X** | Parkour: hide or show the knife |
| **L** | Parkour: lyrics of the song you hear in Spotify, on or off |
| **R** | Reload |
| **C** | Infinite ammo on / off (drills) |
| **M** | Mute / unmute |
| **ESC** | Pause (sensitivity, restart, menu) |
| **F11** | Fullscreen |
| **WASD, Space, Shift** | Online: move, jump, walk |
| **Space held + A or D + mouse** | Bunny hop and air strafe like in CS: turn the mouse to the side you strafe to. Everywhere except fights |
| **Tab / Enter** | Online: scoreboard / chat |
| **T** | Parkour: restart the run |
| **F** | Online: watch the next player |
| **E** | Free Room: press the button you look at, or join the player you watch |
| **B** | Free Room: back to the hall |
| **H** | Dance, everywhere except in a fight |
| **1 / 2 / 3** | Online, after a match: rematch / next map / back to the room |

Every key can be changed under **Settings → Keys**, and set back one by one or all at once.

## 🛠️ Build from source

```bash
npm install
npm run dev        # live dev server on http://localhost:3000
npm run build      # single-file build -> dist/index.html
npm run app        # run the desktop (Electron) version
npm run dist:exe   # portable exe and installer -> release/
npm test           # sensitivity, map, server, casino and game room checks
npm run server     # room without the game window (port 27900)
```

Stack: [three.js](https://threejs.org) for rendering, Web Audio API for all sound (no audio files),
[Vite](https://vitejs.dev) + `vite-plugin-singlefile` to bundle everything into one HTML file, and
[Electron](https://www.electronjs.org) for the `.exe`.

```
src/
├─ main.js                  game loop, input, UI wiring
├─ audio/SoundEngine.js     procedural gun / hit / UI sounds
├─ core/                    settings (+ sensitivity math), particles
├─ environment/MapManager   arenas (shared room builder + per-theme props)
├─ gamemodes/               drill configs, target spawning, scoring
├─ weapons/                 weapon stats, viewmodels, recoil & firing
├─ ui/CrosshairRenderer.js
└─ online/                  online client: connection, scene, HUD, menu
server/                     online room (runs inside the app or on its own)
shared/                     movement, maps, modes and the Free Room, used by both sides
electron/main.cjs           desktop wrapper (window, FPS switches, room hosting)
src/online/p2p.js           room codes: direct connections between players
electron/update.cjs         automatic updates from jeaxtech.org
electron/music.cjs          the song Spotify plays, for the lyrics
electron/discord.cjs        Discord Rich Presence over the local IPC pipe
electron/gpu.cjs            asks Windows for the fast graphics card
```

## 📝 What's new

**v3.3**
- **Zombies:** a new mode for one player or the whole room, on every fighting map. Ten waves, more and faster zombies every time, coins for every wave.
- **16 characters** to play as, **11 pets** that follow you, **10 dances** (press **H**, you see yourself from outside) and **8 effects** for a kill.
- **More to wear:** new weapon and knife skins, hats, faces, clothes and things for your back, and a Fun Case.
- **Levels:** everything you earn by playing counts, and every level pays coins. **A gift every day** on the start page, better for every day in a row.
- **Where you hit counts:** head, chest, stomach, arms, legs and feet all take different damage.
- **Surf courses, seven new or rebuilt maps, two new guns** (Sheriff and Spectre), a new Free Room and new menus.
- **Players who are shot at no longer freeze**, and they fall the right way.
- **Improve my FPS** (3.3.1, Settings > Display): measures your PC, picks fast enough settings with one click, and shows what slowed down your last game.
- **Everybody in a room needs v3.3.**

**v3.1**
- **Bunny hop and air strafe like in CS**, on the parkour courses and in the Free Room: hold Space, press only A or D in the air and turn the mouse the same way. Good hops take you from 6.6 to 12 m/s, and the screen shows your speed. Fights stay without it, so they remain fair.
- **Friends no longer freeze when you shoot at them.** After a few lost packets a room-code connection goes silent for up to a second, and shots made that happen more often. Positions now take turns on three connections and skip a silent one. With 60 ms delay and 5% loss the longest freeze while shooting went from about 0.8 s to 0.03 s. Everybody in the room should have this version.
- **Everybody starts with 5000 casino coins** (play money); older players with less are filled up once. The rocket (crash) gives back 99% whenever you get out, blows up at the start less often and flies to ×100 at most. Better odds: slots pay on four spins in ten instead of one in four, and dice, horses, baccarat ties, crash and mines all pay more.
- **Tasks in the training drills:** three new ones every day and 39 achievement steps, all paid in casino coins and shown after the run.
- **Push your friends on the parkour courses:** checkpoint platforms have pink edges now; close to a friend there, press E or click. Whoever falls continues from that same checkpoint.
- **Knives like in CS:** seven of them, each with its own animations and its own inspect move (**V**), and 19 knife skins in the shop and in the Skin Case. You hold the knife on the parkour courses too; **X** hides it.
- **One main weapon, one pistol, one knife.** Choose them with **G**; switch with **1 / 2 / 3**, the mouse wheel or **Q**. Each gun keeps its own ammo when you switch.
- **Change every key** on the new Keys page in the settings, and reset one key or all of them.
- **Prizes for the fastest on parkour:** coins for a course record, for beating your own best time and for the first three in a race.
- **Send coins to a friend** on the "Richest players" board in the casino.
- **Song lyrics in the sky:** play a song in Spotify, press **L** on a parkour course, and the line being sung floats around you in the colors of the cover. Size, place, colors and timing are in the settings. The words come from [LRCLIB](https://lrclib.net); only the name of the song is sent there, and only while this is on.
- **You hear where people are:** footsteps, shots and knives get quieter with distance and come from the right side. Walking with Shift is silent.
- **The horse race no longer slows the game down.**
- **Less delay online:** other players are shown closer to where they are right now, and positions wait at most 8 ms in a full room.
- **See the map before you choose it:** the match board and the room menu show a picture of every map.
- **Casino and game room are much quieter**, and casino tables far away are barely heard.
- **Everybody in a room needs v3.1.** It cannot share a room with older versions; the game updates itself.

**v3.0.1**
- **No more stutter when shooting on weaker PCs.** The first shot in every arena froze the picture while the graphics card built its effects; they are ready before the round starts now. A shot takes half the work it did, and gun sounds are mixed once instead of on every shot. With a processor slowed down eight times, firing in a drill went from 80 to 123 FPS.
- **Laptops with two graphics cards:** the game asks Windows for the fast one (Settings > Display > Graphics; a choice you made there stays). If it still runs on the slow one, the menu says so and tells you what to do.

**v3.0**
- **New name: VOLT** (it was AimLabs Pro). The setup replaces the old version; settings, records and coins stay.
- **Automatic updates** from [jeaxtech.org](https://jeaxtech.org/apps/volt): you never have to download a new version by hand again.
- The version number is shown under the logo.

**v2.9**
- **Game room** next to the Free Room: basketball, bowling, darts and table football.
- **New gates:** a red carpet with doormen into the casino, neon into the game room. Doors open when you come near.
- Everybody in a room needs v2.9.

**v2.8**
- **Casino** behind the Free Room with eleven games, coins you earn by playing, a shop and cases.
- **141 things to wear:** hats, masks, clothes, wings, weapon skins, gloves and bullet trails.
- **Smoother:** moving screens no longer cause stutter, and only the hall you are in is drawn.
- Everybody in a room needs v2.8.

**v2.7**
- **Free Room**: parkour, aim training and matches in one hall. You see each other through the glass, can watch anybody and join in at any time. It is the new start page.
- **Parkour courses are much longer** (135 to 243 jumps) and come in **Easy, Medium and Hard**, with a record for each.
- **Six aim drills for the Free Room**, with accuracy and room records.
- Only the host chooses and starts matches, unless they let everybody vote.
- Everyone in a room needs this version.

**v2.6**
- **New weapon models** for all nine guns: shaped bodies, rails, sights, wood and worn metal, gloved hands. The Weapons tab shows a picture of each.
- **Recoil reworked.** Pulling down against the kick now counts, so the view no longer drops below the target after a spray.
- **Reload times** now match the game each gun comes from (2.13 s for the MP9 up to 3.67 s for the AWP).
- **Parkour**: the twelve courses are longer, and there are six new ones: Cliff Steps, Rooftop Run, Downward Spiral, Slalom, Pad Express and Ultra Marathon (170 jumps). A race lasts up to 15 minutes.
- **New online room** with clearer panels, and online characters with proper bodies, bending knees and a visible kick when they shoot.
- **Tidier menus**: six tabs instead of nine, shorter cards, fewer labels on screen while playing.
- **FPS**: automatic quality when the PC cannot keep up, a limit on queued GPU frames, and recovery when the graphics driver restarts.
- **Room codes instead of Tailscale.** Send six characters and play; players connect directly to the host.
- **No more lag advantage**: a dropped connection no longer lets you move or hit unseen.
- Everyone in a room needs this version.

**v2.5**
- **All seven parkour courses are about twice as long**, and five new ones: Hurdle Road, Stepping Stones, Free Fall, Tightrope and Marathon (80 jumps).
- After a fall you are back at the checkpoint right away, also high up. A parkour race lasts up to 10 minutes.
- Rooms need v2.5 on every PC.

**v2.4.1**
- **Parkour stutter fixed.** Its scenes are so light that uncapped frames piled up in the GPU queue (pauses up to 80 ms), and capped frames sometimes arrived 18 ms late. Frames are now evenly spaced; "unlimited" stops at 1000 FPS.

**v2.4**
- **Versus in every size** from 1v1 to 4v4, played in rounds, with team choice.
- **Bots** in three levels for every fighting mode, plus *Team vs Bots*.
- **Viewing rooms**: spectators stand behind glass in the arena, walk around, and can follow a fighter with the camera.
- *Training Grounds* and *Parkour Practice* modes. New maps: four arenas, three parkour courses, two training maps.
- **Installer** next to the portable exe.
- Rooms need v2.4 on every PC.

**v2.3**
- **Recoil rebuilt for all nine guns.** The view used to sink back to the target in the middle of a spray, so with infinite ammo a full spray was a laser. Now each gun holds its own pattern for as long as you fire.
- Online fights: moving, jumping and unscoped AWP shots are less accurate.
- **Turkish**: every text in the game, switchable instantly in the Language tab.
- Rooms need the same version on every PC: v2.2 and v2.3 cannot play together.

**v2.2**
- **Online rooms** over Tailscale or a local network: eight modes, six fighting maps, four parkour courses and two aim ranges.
- Movement, aim and shots happen instantly on your side; positions are sent 60 times a second and passed on right away.
- Each map is a single draw call: about 1000 FPS uncapped with ten players shooting on the test machine.

**v2.1**
- **FPS fix**: the FPS cap skipped frames, and every skipped frame made Chromium wait ~9 ms for the next one, so a 240 cap ran at ~110 FPS and menus at ~55. Frames are now paced on a fixed schedule: caps are hit exactly (240 → 240) and uncapped runs at 2 500 – 3 000 FPS. Menus run at up to 240 FPS instead of 60.
- **Recoil styles**: CS2 spray patterns, Valorant first-shot accuracy with bullet spread, simple climb or off, plus a strength slider. The first bullet of a spray now always goes exactly where you aim.
- **New interface**: neutral dark theme with a single accent color, no neon glow or blur, Windows' Bahnschrift font (works offline), animated tabs, cards and dialogs, toggle switches and a segmented recoil picker.
- **Profile tab** with time played, drill time, runs, shots and per-drill stats; playtime in the top bar.
- **Discord Rich Presence** in the desktop app (drill, weapon, arena, elapsed time).
- Gun models get studio reflections (metal no longer renders almost black). Cleaner drill, weapon and arena names.

**v2.0.1 — performance**
- Fixed the ~200 ms freeze when shooting: particle / tracer / target materials were disposed after each use, which made three.js delete and **recompile the shader on the next shot**. Materials are now pooled and shaders pre-warmed at startup.
- Particle motion moved to the GPU (vertex shader): no more per-frame buffer uploads stalling the pipeline. Frame rate while spraying went from ~840 to ~3300 FPS on the test machine; worst frame 225 ms → 16 ms.
- The muzzle-flash light no longer toggles the scene's light count (which forced shader variant switches).

**v2.0**

<details>
<summary><b>Bug fixes</b></summary>

- **Pausing with ESC** didn't work while the mouse was locked (browsers swallow that key) — losing mouse lock now pauses the drill, alt-tab too.
- **Shots used last frame's aim**: moving and clicking in the same frame fired where you *were* aiming. Shots and tracking now use the newest mouse input.
- **Sphere Tracking was broken**: the target disappeared on the first hit and never came back.
- **Apex sensitivity was 3.3× too slow** (used Overwatch's yaw); the converter and the camera now share one table.
- **Volume and crosshair settings weren't restored** on launch — and changing one crosshair value overwrote your saved crosshair with defaults.
- **Center hits never counted as crits** on sphere targets.
- Crosshair got **clipped** at large size / gap values; crosshair and gun were drawn **over the menus**.
- Targets could **spawn on top of each other**; Reflex 360 had **no back wall** (shots behind you hit nothing).
- Restarting from pause could leave the old run's timer / trigger running; the timer drifted and kept counting KPS during pauses.
- Memory leaks: target rings and arena textures were never freed; particle bursts disposed a *shared* material (shader recompile stutter).
- Gunshots allocated a new noise buffer and a 44 100-point distortion curve **every shot** (audio hitching on full-auto).
- Muzzle flash floated in the air on the Glock and MP9; tracking summary assumed every drill lasts 60 s; tracking HUD briefly showed `0.1958000000002841925s`.
</details>

<details>
<summary><b>Improvements</b></summary>

- Windows **portable .exe** (no browser frame cap), app icon, F11 fullscreen.
- Rebuilt weapon audio, dry-fire click, reload foley timed to each gun's reload.
- Raw mouse input option, sensitivity in the pause menu, sensitivity range up to 20.
- Personal bests per drill, "new record" results screen, low-time timer pulse, reload indicator.
- Shaded targets, gridded side walls and depth fog in every arena, crates / containers now stop bullets.
</details>

---

<div align="center">

Made by **jeaxwd** · MIT License · Not affiliated with Aim Lab, Valve or Riot Games.

</div>
