# Lane Defense

Browser tower defense built with **Vite**, **TypeScript**, and **Canvas 2D**. Five modes: Classic, Survival, Boss Rush, **Duel** (mirrored maze vs AI), and **Capture the Flag**. High scores persist in `localStorage`, per mode **and** difficulty (shown as “Best” on each menu card for the selected difficulty).

**Repo:** https://github.com/fullstackslife/game23 · **Play:** https://fullstackslife.github.io/game23/ · **Cloud workflow:** see [CLOUD.md](./CLOUD.md).

**Portal submission pack:** see [PORTAL-READY.md](./PORTAL-READY.md) for what is ready and what Brian must do, [docs/portal-submission/](./docs/portal-submission/README.md) for store copy, controls, and the CrazyGames / Poki checklist, and [`store/`](./store/) for ready-to-upload covers, thumbnails, app icon, Open Graph image, real-play screenshots, and videos. The store videos are `store/crazygames-preview-basic-1920x1080.mp4` (silent CrazyGames landscape preview), `store/crazygames-preview-portrait-1080x1920.mp4` (silent CrazyGames portrait art-frame preview), `store/preview-daily-continue-sound-1920x1080.mp4` (features preview with sound), and `store/poki-animated-thumbnail-1080x1080.mp4` (Poki animated thumbnail).

## Run locally

```bash
npm install
npm run dev
```

Open the URL Vite prints (usually `http://localhost:5173`).

## Build

```bash
npm run build
npm run preview
```

Static output goes to `dist/`. Deploy that folder to any static host.

## Deploy

- **Vercel:** Connect the repo; `vercel.json` sets build command and SPA fallback.
- **Railway:** Add a static site service or use `npx serve dist` after `npm run build` with root directory `dist`.
- **GitHub Pages:** Actions workflow builds with `VITE_BASE=/<repo>/` so assets resolve on project sites.

### GitHub Pages

1. Push this repo to GitHub (e.g. `fullstackslife/game23`).
2. In the repo: **Settings → Pages → Build and deployment → Source** → choose **GitHub Actions**.
3. Push to `main` (or run **Actions → Deploy to GitHub Pages → Run workflow**). The workflow in `.github/workflows/deploy-pages.yml` runs `npm ci`, builds with `VITE_BASE=/${{ github.event.repository.name }}/`, uploads `dist/`, and deploys.
4. Open the live URL: **`https://<github-username-or-org>.github.io/<repo>/`** (for this project, e.g. `https://fullstackslife.github.io/game23/`).

Local production-style build (match the repo name you publish under):

```bash
# PowerShell
$env:VITE_BASE="/game23/"; npm run build

# bash
VITE_BASE=/game23/ npm run build
```

Then inspect `dist/index.html` — script and stylesheet `href`s should be prefixed with `/game23/`.

## Controls

| Input | Action |
|-------|--------|
| `E` / `N` / `H` (menu) | Easy / Normal / Hard |
| Click mode card or `1`–`5` | Start that mode (4 = Duel, 5 = Capture the Flag) |
| `A` or achievement strip (menu) | Open Achievements (also closes the rewards overlay) |
| `C` or Cosmetics tab (menu) | Open board finishes / switch rewards tabs |
| **Continue** card (menu) | Resume the last saved run (build phase, or the point where you left the page) |
| **Daily Challenge** card (menu) | Play today's seeded Daily; resumes today's saved Daily if one is in progress |
| `[` / `]` or click the map pill on the Classic card (menu) | Cycle the Classic map (remembered between visits) |
| `T` / `R` (Duel / CTF) | Towers / Troops HUD panel |
| Tap troop slot / `1`–`9` (Duel / CTF Troops panel) | Select that troop (does **not** send it) |
| **Send** button / `Enter` / `D` (Duel / CTF) | Dispatch the selected troop |
| Click build tile | Place selected tower (tile highlights green/red under the ghost; taps flash the hit tile) |
| Click tower | Select for upgrade, repair, target priority, or sell |
| `F` / **Target** button | Cycle selected tower's target priority: **First → Last → Strongest → Closest → Air-first** |
| **Repair** button (Duel / CTF) | Heal the selected player tower to full HP; cost rises with missing HP, 30% cheaper during PREP |
| `Q` / `W` / `E` or bottom-right bar | **Rally** / **Frost Field** / **Artillery Strike** during DEFEND (or a live Duel / CTF bout) |
| `1`–`9` (+HUD scroll) | Tower type (locked slots unlock over Classic waves) |
| `‹` `›`, wheel, or swipe HUD | Scroll tower / troop bar |
| `U` / Upgrade button | Upgrade selected tower (first upgrade opens path choice) |
| `A` / `B` | Pick upgrade path when modal is open |
| `S` / Sell button | Sell selected tower |
| `Z` / Undo button | Undo last placement during BUILD |
| Start Wave / Start Bout / `Enter` | Begin the next wave or bout (manual mode skips the auto-start countdown) |
| Hover / tap shop slot | Show tower or troop info card (touch pins it; tap the card to close, or tap elsewhere on the map) |
| Pause button / `Esc` | Pause / resume |
| Pause menu **Resume** / **Menu** (`Q`) | Resume, or save the run and return to the menu (no result or high score is recorded; Continue resumes it) |
| Results **Replay** (`R` / `Enter`) | Restart the same mode and difficulty (a Daily replays today's Daily) |
| Results **Menu** (`Esc` / `M` / `Space`) | Back to the mode menu |
| Tip banner | Tap or Esc to dismiss tutorial tip |
| `Space` / Speed chip | Toggle speed ×1 / ×2 |
| `M` | Toggle mute (HUD chip) |

## Sound kit and license

The 14 sound effects are vendored from [fullstackslife/sound-kit](https://github.com/fullstackslife/sound-kit) at commit `0d8087c1e97714d8474e6c4f593a26ff4f8ed71d`:

- `public/sounds/tower_defense/`: `shot`, `cannon`, `laser`, `flame`, `explosion`, `hit`, `leak`, `wave_start`, `wave_clear`, `victory`, `defeat`.
- `public/sounds/ui/`: `click`, `confirm`, `back`.

The kit files are ElevenLabs library sound effects. The kit does not apply a new open-source license. Brian's paid ElevenLabs Creator plan covers commercial use without attribution while that plan is active; the free plan requires attribution to elevenlabs.io. The full note is in [`public/sounds/LICENSE.md`](./public/sounds/LICENSE.md). Check the current ElevenLabs terms and keep the Creator plan active, or add the required attribution if the plan changes.

Background music stays a small procedural Web Audio loop, so there is no music download. The 14 sound effects preload in the background and decode on the first gesture. Separate **Music** and **Sound** sliders control the two buses; blocked, missing, or failed audio files are skipped silently, so the game never breaks when audio is unavailable. No generated sound effects are used.

Fonts are self-hosted in `src/assets/fonts/` (Barlow Condensed and IBM Plex Sans, SIL Open Font License 1.1). Their license texts ship in `public/licenses/` (`barlow-condensed-OFL.txt`, `ibm-plex-sans-OFL.txt`). The portal build makes no external requests. See [PORTAL-READY.md](./PORTAL-READY.md).

### Saved runs, Daily Challenge and cosmetics (batch 4)

- **Saved runs & Continue** — the active run is saved locally during BUILD / PREP whenever the board, gold, wave or score changes, when you quit from the pause menu, and safely when the page is hidden, navigated away from, or reloaded (`pagehide` / `visibilitychange` / `beforeunload`). The menu shows a **Continue** card for the last run (mode / map, wave or bout, Daily label when it is today's Daily). Resuming rebuilds the maze route from the saved towers and re-paths enemies, so a save made after a maze change stays valid. Finishing a run clears the save. Saves use a versioned envelope (`game23-saved-run-v1`, version `1`): older, newer, malformed, blocked-storage or impossible saves are discarded quietly and never crash the game. Hover, pause, settings and transient effects are scrubbed and rebuilt on load.
- **Daily Challenge** — one seeded run per UTC day (`game23-daily-v1`), same seed, mode, map and difficulty for every player, with no server. A 7-day rotation visits all seven maps (Classic on Training Ground / Crossroads / Switchback, Survival on Citadel, Boss Rush on Gauntlet, Duel on Duel Arena, CTF on Flag Field), all on Normal. Daily crit rolls use the saved xorshift seed (`src/systems/rng.ts`, FNV-1a hash of the date); ordinary runs keep `Math.random` and unchanged balance. Best score, best wave, run count and win flag are stored per UTC date (newest 30 dates kept); Daily runs do not overwrite normal mode high scores. The HUD shows **DAILY** during BUILD / PREP and beside DEFEND, and the results screen shows the Daily best.
- **Achievements & cosmetic board finishes** — 18 achievements now include **Thirty Deep** (reach wave 30 in any run) and **Map Master** (win all 7 maps; Citadel counts at Survival wave 20, with backfill from older win achievements). Five board finishes are drawn as a cheap wash + sheen + themed rim/corners after the cached terrain: **Slate Standard** (free), **Gilded Yard** (First Clear), **Frostbound** (Perfect Lane), **Emberforge** (Thirty Deep) and **Royal Standard** (Map Master). Open **Cosmetics** (`C` or the tab) to preview swatches and equip any unlocked finish; locked rows show their unlock achievement and cannot be selected. The choice persists in `game23-board-theme-v1` and is cached so drawing never touches storage per frame.

### Quality systems

- **Difficulty** — Easy/Normal/Hard scales starting gold/lives and enemy HP/speed/rewards.
- **Tutorial tips** (Classic, first runs) — guided BUILD → Route → choke → upgrade; Esc dismisses permanently.
- **Target priority** — each damaging player tower has its own order: **First** (default, closest to the goal it marches toward), **Last** (furthest back), **Strongest** (most current HP), **Closest**, and **Air-first** (flying targets first, then goal progress). It applies to projectile shots, the laser's primary target, and tower-vs-tower fire; in Duel the urgent anti-leak allocation still runs on the chosen pool. Support towers stay fixed; AI towers keep their original siege targeting (lowest HP fraction, then closest). Cycle with the selected-tower **Target** button or `F`.
- **Active DEFEND abilities** — usable while a wave/bout is live (not during BUILD / PREP). Each button shows **Ready** or its cooldown:
  - **Rally** (`Q`) — +40% fire rate for player towers for 6s · 26s cooldown · gold ring on affected towers.
  - **Frost Field** (`W`) — slows hostile troops within a 160px field centered on the densest cluster for 4s (frost resistance applies) · 30s cooldown.
  - **Artillery Strike** (`E`) — 78 explosive damage in an 86px blast around the densest hostile cluster · 24s cooldown. Needs a target; no cooldown is spent if there are no enemies.
- **Tower Repair (Duel / CTF)** — damaged player towers show a **Repair $N** button in the selected-tower bar. Cost is `ceil(missing HP × 0.45)` (minimum $1), ×0.7 during PREP, and heals to full; the button disables at full HP or when gold is short. AI towers cannot be repaired.
- **First-time Duel / CTF briefings** — a modal card explains the mode's win condition, controls, income timer, repair, and feedback on first entry (stored in `localStorage` as `game23-briefing-v1-<mode>`). The simulation and HUD wait behind it; click anywhere, `Enter`, or `Esc` dismisses it.
- **Tower unlocks** (Classic) — start with Basic/Slow/Splash; Flame/Flak/Bomb and others unlock as waves clear.
- **Damage types** — towers deal bullet / explosive / fire / frost / energy / toxin / flak; enemies resist or melt to specific channels.
- **Info cards** — hover a shop tower or troop slot (or tap on touch) to see cost, unlock timing, DPS / range or aura, traits, matchups, and upgrade path labels. The upgrade picker shows computed DPS, range, and key path effects (slow, burn, poison, splash, cluster, shots, pierce, crit) for level 2 and level 3.
- **Weapon sounds** — towers, hits, kills, waves, leaks, abilities, flags, and UI actions play real sound-kit MP3 effects through a shared Web Audio bus; rapid fire is throttled and faded so dense mazes stay clean. Missing or blocked audio files are skipped silently. See [Sound kit and license](#sound-kit-and-license).
- **Damage numbers** + **leak flash** when creeps reach OUT.
- **Boss phases** — at ~66% / ~33% HP bosses speed up, harden, and use abilities (toasts + shake):
  - **Phase II · Brood Call** — spawns adds around the boss (Easy 2 Swarm · Normal 3 Swarm · Hard 3 Grunt).
  - **Phase III · Bulwark** — a pale-blue shield cuts incoming damage (Easy −40% for 2.2s · Normal −55% for 2.8s · Hard −65% for 3.2s), then **Mend** pulses heal the boss (3–5% max HP, capped at 40–45%) and nearby allies (Easy 2 pulses · Normal/Hard 3). Tuning lives in `src/content/bosses.ts`.

### High-end systems

1. **Undo (Z)** during BUILD — refunds last placements; stack clears when a wave starts.
2. **Wave preview** — NEXT strip shows upcoming enemy types/counts while building.
3. **Kill streak combo** — rapid kills raise score/gold up to **x2**; resets on leak/timeout.
4. **Particle pooling** + density setting (high/low/off) for dense mazes.
5. **Boss telegraph flash** on phase changes.
6. **Settings (⚙ / O)** — separate **Music** and **Sound** volume controls, auto-start waves (off = manual BUILD / PREP), particles, colorblind path, route heatmap (off by default).
7. **Responsive / mobile layout** — canvas scales to the viewport; phones get a portrait menu, taller touch HUD, Pause / Undo / Start Wave buttons, swipeable tower bar, and larger settings/upgrade targets; touch-friendly drag-paint walls. On short (landscape) phone screens the HUD trims to its controls so the map is larger. While a finger is down the placement ghost and route preview follow it. On desktop the menu and results fill the viewport edge to edge (1440×900 uses the whole frame): Classic is a large hero card with painted scene art and map picker, the other four modes sit in a 2×2 grid beside it, and difficulty + achievements share the bottom row. Wide but short frames (portal embeds at 800×450, 960×540, 1024×576) use a tighter header and trimmed card art so every card, difficulty chip and the achievements strip stays inside the frame.
8. **Drag-paint** — hold and drag to place multiple wall towers.
9. **Achievements** — local meta unlocks (First Clear, Maze Artist, Boss Slayer, Duelist, Flag Runner, Grand Tour, …), browsable from the menu gallery with locked placeholders.
10. **Path heatmap** — optional route coverage overlay: red tiles are outside tower range, blue tiles are covered (off by default; toggle in Settings).
11. **Music and sound** — a quiet procedural background loop (no music download) starts after the first click or key press and follows the **Music** slider. Gameplay and UI effects are 14 vendored MP3 files from `fullstackslife/sound-kit` and follow the **Sound** slider. `M` mutes both.

### Presentation

- **One visual system** — dark slate surfaces with brass rules, brackets and selection accents across the menu, HUD, overlays, results and board. Bright colours stay for mode identity and gameplay/status cues (gold, HP, damage types, route preview, Duel/CTF sides).
- **Unit readability** — enemies draw 26% larger (swarm 32%, bosses 10%), towers are slightly larger, and every unit casts a soft ground shadow toward the bottom-right from one top-left light direction.
- **Scene art previews** — menu cards show painted previews of the real map (skyline, board, route, portals, towers and troops), cached offscreen so they cost almost nothing per frame.
- **Per-map looks** — each map has its own floor palette, masonry colours, lighting, skyline and small environment details (see the table below).
- **Load** — no image or music assets; canvas art is drawn in code and background music is synthesized. The only audio files are 14 small vendored MP3 effects (about 264 KB total), and fonts are self-hosted. The portal build (`VITE_BASE=./ npm run build`) is about 0.79 MB with 27 files.
### Upgrade paths

At **level 2**, every tower chooses **Path A** or **Path B** (e.g. Basic: Rapid vs Heavy, Sniper: Pierce vs Crit). **Level 3** is a final boost on that path.

### Damage matchups

| Enemy | Weak to | Resists |
|-------|---------|---------|
| **Wagon** | Fire | Bullets, explosives, flak |
| **Hauler** | Explosives (Bomb/Splash) | Bullets |
| **Flyer / Drone / Skimmer** | Flak (air-only), energy | Frost, fire, many ground guns |
| **Armored** | Energy, fire | Bullets |
| **Regen** | Fire | Toxin |

**Flame** hits ground only (ideal vs Wagons). **Flak** hits air only (ideal vs Drones/Skimmers). **Bomb** is heavy explosive splash for Haulers and packs.

## Maze pathing (Desktop TD style)

Enemies follow the **shortest walkable route** from the green **IN** spawn to the red **OUT** exit. There is no fixed serpentine road — most tiles are buildable. **Towers block their tile** for pathing; selling or moving layout recomputes the route. A layered dirt road with chevrons shows the current shortest path (brighter build tiles mark legal plots).

You **cannot place a tower** that would fully seal spawn from exit (placement shows **Blocks path** and a red ghost). A **green path preview** appears on valid placements so you can see how the route will bend.

**Flying units** (Flyer, Drone, Skimmer) path **above the maze** — they ignore tower blockers, take a more direct air route, and still get a speed bonus. Seal the ground path without Flak and they will sail over your walls.

## Duel (vs AI)

Mirrored blank arena: **you build on the left half**, the AI on the right. Both sides place towers and **dispatch ground/flying troops** from their base. Units march toward the opposite base; leaks damage that base’s HP. First base to **0** loses. Passive income ticks during the bout (the HUD **Income** pill counts down to the next pulse, or shows `—` during PREP); switch HUD with **T** (towers) / **R** (troops). **Base HP is shown at both portals** (`YOU · HP n/max` and `AI · HP n/max`) with health bars, and damaged player towers can be **repaired** from the selected-tower bar (cheaper during PREP). First entry opens the Duel briefing.

**Siege (towers as targets):** In Duel (and CTF), towers have **structural HP**. Ground troops chip adjacent enemy towers while pushing (Breachers / Tanks demolish fastest; flyers still ignore structures). Friendly towers **trade fire with enemy towers** in range — urgent deep troops still get priority, otherwise mid-lane structures duel each other. Destroyed towers drop a gold bounty, reopen the maze route, and force both sides to adapt. Troop HP scales with bout length; kill gold from troops is tempered so wall-spam cannot print infinite defense.

**Economy:** Cheap towers (Basic, Slow, Support) are priced for maze walls; premium DPS (Sniper, Splash, Laser, Volley, Poison, Flame, Bomb, Flak) costs more for chokepoint firepower. Sell returns **65%** of tower cost and **50%** of upgrade spend (**+10%** during **BUILD** phases) so you can reshuffle between waves.

## Capture the Flag (vs AI)

Same mirrored build/dispatch loop as Duel on **Flag Field**, but the win condition is the flag: send a troop to grab the enemy banner, then **bring it back to your base**. The bout is a race to **3 captures** (best of 5) — the HUD **Caps / AI** pills show `n/3`. Each capture resets both flags to their stands and removes the scoring carrier; the toast shows the running tally and flags **Match point** at 2. Troops are **bulkier** (CTF roster: Courier, Raider, Skyjack, Shield, Medic, Regen, Juggernaut, Breaker) so escorts and interception matter. **Dropped flags** show a **9s return countdown** on a map pill with a shrinking bar; friendly troops can return them early, otherwise they auto-snap home when the timer ends. **Flag carriers** show a colored direction-arrow badge pointing toward the goal they are running to. **Both portals show capture progress** (`YOU · CAPS n/3`, `AI · CAPS n/3` with bars), the HUD **Income** pill counts down passive income, damaged towers can be repaired, and first entry opens the CTF briefing. Reaching the far portal without the flag does not damage the base.

## Versus AI behavior

The Duel / CTF opponent reads the board each think: incoming troops, air vs ground, your tower mix, maze length, and (in CTF) flag state. It builds during PREP, stretches a maze on its half, upgrades guns that already cover the lane, and banks gold for a planned push instead of spending every coin on another wall.

| Difficulty | Building | Troops (Duel) | CTF |
|------------|----------|---------------|-----|
| Easy | Short maze of cheap towers beside the route; no upgrades | Single cheap units, with a Flyer if the lane gets long | Short wall-up, then Courier or Skyjack grabs; no escort squads |
| Normal | Chokes that cover the live route and lengthen the detour; Flak as soon as a Flyer crosses, Splash vs packs, Laser/Sniper vs heavies; upgrades covering towers | Small mixed packs chosen against your wall (armor vs splash, Flyers if you have no Flak, Runners when your base is low) | Guards the flag stand, intercepts a carrier, reclaims a dropped flag, and sends Shield + Courier grabs |
| Hard | Deeper maze, siege towers that can trade with your mid-lane wall, and upgrades | Grouped siege pushes (Breacher or Tank lead, Healer, bodies; Flyers vs long mazes) and a finishing rush when your base is low | Stand guard, intercept towers on the carrier's route home, Shield + Medic + Courier squads, and escorts its own carrier |

### Maze-focused systems

- **Route (HUD):** Tile count of the forced spawn→exit path; `(+N)` is how many tiles you added vs the empty map. Clearing a wave grants a **capped gold bonus only for extra detour tiles covered by at least one living, ground-capable damaging player tower in range** (support towers and air-only Flak do not count). Paid tiles cannot exceed `(+N)`. The Route pill turns green only when at least one extra tile is covered; Survival still scales the per-tile rate with waves and Classic still bumps early waves. Cheap unminded walls no longer pay for themselves just by adding length.
- **BUILD / DEFEND:** BUILD and PREP wait for you by default — press Start Wave / Start Bout (or Enter) when ready. Turn on **Auto-start waves** in Settings for countdowns (Classic / Boss Rush 8s, Survival 6s, Duel / CTF 5.5s; phones get about 1.55× longer, and countdowns pause while the upgrade picker or a first-time briefing is open). Reshape the maze and watch the route update.
- **Choke bonus:** Towers get a small damage/fire-rate bump when **3+** enemies on the current route are in range (thin ring when active).
- **Runner / Breacher:** Runners surge on **short** routes and slow on **long** mazes; Breachers are bulky, leak **2** lives, and show up in later Classic/Survival/Boss waves.
- **Wagon / Hauler:** Type-matchup ground threats — bring Flame for wagons, Bomb/Splash for haulers.
- **Drone / Skimmer:** Advanced air units that ignore the maze; counter with Flak (and Laser for Skimmers).
- **Boss Rush:** Longer prep timers; killing a boss with a **tower-covered detour** pays a **maze bonus chunk** on top of wave-end gold (an uncovered cheap wall adds length but no chunk).

## Modes & maps

| Mode | Map | Layout | Look |
|------|-----|--------|------|
| Classic (default) | Training Ground | Open field, central rock splits north/south lanes | Warm daylight drill yard; olive checkered plots, training targets, crates, hay and a watchtower skyline |
| Classic (alt) | Crossroads | Four corner blocks + centre pillar leave a plus-shaped cross | Amber trade post; sandstone rocks, striped awnings, crates, corner lanterns and a central signpost |
| Classic (alt) | Switchback | Three staggered ridges pre-bend the route into an S | Cold alpine pass; snow-capped ridges, pines, ridge pennants and blue dusk light |
| Survival | Citadel | Central keep wall, longer detours | Moonlit stone keep; blue-grey ashlar, crenellations, blue banners, brass braziers and arrow slits |
| Boss Rush | Gauntlet | Staggered interior walls create chambers | Dark forge; iron plates, rivets, glowing ember seams, grate vents and embers |
| Duel | Duel Arena | Blank mirrored halves | Sand arena; brass braziers, rival blue/orange banners, stone curb and a brass rune line |
| Capture the Flag | Flag Field | Mid pylon, mirrored flag run | Dusk field; brass-trimmed relay pylons, lantern posts, rope boundary and fireflies |

Only Classic offers a map pick (on the menu). Survival, Boss Rush, Duel, and CTF always use their fixed map from `MAP_FOR_MODE`.

## Structure

- `src/core/` — loop, input, types
- `src/systems/` — pathfind (BFS maze), pathing, combat, targeting, abilities, waves, economy, render, particles, terrain, `audio` (sound-kit preload/playback + procedural music), `rng` (seeded Daily rolls), `mapLooks` (per-map art direction), `mapScene` (cached scene art)
- `src/scenes/` — menu, game, results
- `src/content/` — towers, enemies, maps, modes, abilities, briefings
- `src/ui/` — HUD helpers, ability bar, layout, settings, `theme` (slate/brass palette + shared light direction), high scores, achievements, `runSave` (versioned Continue saves), `daily` (seeded Daily config + local best board), `cosmetics` (board finishes)
- `src/assets/fonts/` — self-hosted WOFF2 fonts (no external requests)
- `public/sounds/` — 14 vendored sound-kit MP3 files + `LICENSE.md`
- `public/licenses/` — SIL OFL 1.1 license texts for the self-hosted fonts
- `docs/portal-submission/` — copy pack, screenshot list, and CrazyGames / Poki checklist; `PORTAL-READY.md` at the repo root
- `store/` — ready-to-upload portal art and videos: CrazyGames covers (1920×1080, 800×1200, 800×800), Poki static thumbnail (628×628, no text), 512×512 app icon, 1200×630 Open Graph image, 5 real-play 1920×1080 screenshots in `store/screenshots/`, CrazyGames landscape preview `crazygames-preview-basic-1920x1080.mp4`, features preview `preview-daily-continue-sound-1920x1080.mp4`, and Poki animated thumbnail `poki-animated-thumbnail-1080x1080.mp4`