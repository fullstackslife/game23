# Lane Defense

Browser tower defense built with **Vite**, **TypeScript**, and **Canvas 2D**. Five modes: Classic, Survival, Boss Rush, **Duel** (mirrored maze vs AI), and **Capture the Flag**. High scores persist in `localStorage`, per mode **and** difficulty (shown as “Best” on each menu card for the selected difficulty).

**Repo:** https://github.com/fullstackslife/game23 · **Play:** https://fullstackslife.github.io/game23/ · **Cloud workflow:** see [CLOUD.md](./CLOUD.md).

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
| `A` or achievement strip (menu) | Open / close the achievement gallery |
| `[` / `]` or click the map pill on the Classic card (menu) | Cycle the Classic map (remembered between visits) |
| `T` / `R` (Duel / CTF) | Towers / Troops HUD panel |
| Tap troop slot / `1`–`9` (Duel / CTF Troops panel) | Select that troop (does **not** send it) |
| **Send** button / `Enter` / `D` (Duel / CTF) | Dispatch the selected troop |
| Click build tile | Place selected tower (tile highlights green/red under the ghost; taps flash the hit tile) |
| Click tower | Select for upgrade/sell |
| `1`–`9` (+HUD scroll) | Tower type (locked slots unlock over Classic waves) |
| `‹` `›`, wheel, or swipe HUD | Scroll tower / troop bar |
| `U` / Upgrade button | Upgrade selected tower (first upgrade opens path choice) |
| `A` / `B` | Pick upgrade path when modal is open |
| `S` / Sell button | Sell selected tower |
| `Z` / Undo button | Undo last placement during BUILD |
| Start Wave / Start Bout / `Enter` | Begin the next wave or bout (manual mode skips the auto-start countdown) |
| Hover / tap shop slot | Show tower or troop info card (touch pins it; tap the card to close, or tap elsewhere on the map) |
| Pause button / `Esc` | Pause / resume |
| Pause menu **Resume** / **Menu** (`Q`) | Resume, or quit the run to the menu (no result or high score is recorded) |
| Results **Replay** (`R` / `Enter`) | Restart the same mode and difficulty |
| Results **Menu** (`Esc` / `M` / `Space`) | Back to the mode menu |
| Tip banner | Tap or Esc to dismiss tutorial tip |
| `Space` / Speed chip | Toggle speed ×1 / ×2 |
| `M` | Toggle mute (HUD chip) |

### Quality systems

- **Difficulty** — Easy/Normal/Hard scales starting gold/lives and enemy HP/speed/rewards.
- **Tutorial tips** (Classic, first runs) — guided BUILD → Route → choke → upgrade; Esc dismisses permanently.
- **Tower unlocks** (Classic) — start with Basic/Slow/Splash; Flame/Flak/Bomb and others unlock as waves clear.
- **Damage types** — towers deal bullet / explosive / fire / frost / energy / toxin / flak; enemies resist or melt to specific channels.
- **Info cards** — hover a shop tower or troop slot (or tap on touch) to see cost, unlock timing, DPS / range or aura, traits, matchups, and upgrade path labels. The upgrade picker shows computed DPS, range, and key path effects (slow, burn, poison, splash, cluster, shots, pierce, crit) for level 2 and level 3.
- **Weapon sounds** — each tower family fires with its own synthesized sound; laser pulses and kill bursts are throttled so dense mazes stay clean.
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
6. **Settings (⚙ / O)** — volume, auto-start waves (off = manual BUILD / PREP), particles, colorblind path, route heatmap (off by default).
7. **Responsive / mobile layout** — canvas scales to the viewport; phones get a portrait menu, taller touch HUD, Pause / Undo / Start Wave buttons, swipeable tower bar, and larger settings/upgrade targets; touch-friendly drag-paint walls. On short (landscape) phone screens the HUD trims to its controls so the map is larger. While a finger is down the placement ghost and route preview follow it.
8. **Drag-paint** — hold and drag to place multiple wall towers.
9. **Achievements** — local meta unlocks (First Clear, Maze Artist, Boss Slayer, Duelist, Flag Runner, Grand Tour, …), browsable from the menu gallery with locked placeholders.
10. **Path heatmap** — optional route coverage overlay: red tiles are outside tower range, blue tiles are covered (off by default; toggle in Settings).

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

Mirrored blank arena: **you build on the left half**, the AI on the right. Both sides place towers and **dispatch ground/flying troops** from their base. Units march toward the opposite base; leaks damage that base’s HP. First base to **0** loses. Passive income ticks during the bout; switch HUD with **T** (towers) / **R** (troops).

**Siege (towers as targets):** In Duel (and CTF), towers have **structural HP**. Ground troops chip adjacent enemy towers while pushing (Breachers / Tanks demolish fastest; flyers still ignore structures). Friendly towers **trade fire with enemy towers** in range — urgent deep troops still get priority, otherwise mid-lane structures duel each other. Destroyed towers drop a gold bounty, reopen the maze route, and force both sides to adapt. Troop HP scales with bout length; kill gold from troops is tempered so wall-spam cannot print infinite defense.

**Economy:** Cheap towers (Basic, Slow, Support) are priced for maze walls; premium DPS (Sniper, Splash, Laser, Volley, Poison, Flame, Bomb, Flak) costs more for chokepoint firepower. Sell returns **65%** of tower cost and **50%** of upgrade spend (**+10%** during **BUILD** phases) so you can reshuffle between waves.

## Capture the Flag (vs AI)

Same mirrored build/dispatch loop as Duel on **Flag Field**, but the win condition is the flag: send a troop to grab the enemy banner, then **bring it back to your base**. The bout is a race to **3 captures** (best of 5) — the HUD **Caps / AI** pills show `n/3`. Each capture resets both flags to their stands and removes the scoring carrier; the toast shows the running tally and flags **Match point** at 2. Troops are **bulkier** (CTF roster: Courier, Raider, Skyjack, Shield, Medic, Regen, Juggernaut, Breaker) so escorts and interception matter. Dropped flags can be returned by friendlies or auto-snap home after a short timer. Reaching the far portal without the flag does not damage the base.

## Versus AI behavior

The Duel / CTF opponent reads the board each think: incoming troops, air vs ground, your tower mix, maze length, and (in CTF) flag state. It builds during PREP, stretches a maze on its half, upgrades guns that already cover the lane, and banks gold for a planned push instead of spending every coin on another wall.

| Difficulty | Building | Troops (Duel) | CTF |
|------------|----------|---------------|-----|
| Easy | Short maze of cheap towers beside the route; no upgrades | Single cheap units, with a Flyer if the lane gets long | Short wall-up, then Courier or Skyjack grabs; no escort squads |
| Normal | Chokes that cover the live route and lengthen the detour; Flak as soon as a Flyer crosses, Splash vs packs, Laser/Sniper vs heavies; upgrades covering towers | Small mixed packs chosen against your wall (armor vs splash, Flyers if you have no Flak, Runners when your base is low) | Guards the flag stand, intercepts a carrier, reclaims a dropped flag, and sends Shield + Courier grabs |
| Hard | Deeper maze, siege towers that can trade with your mid-lane wall, and upgrades | Grouped siege pushes (Breacher or Tank lead, Healer, bodies; Flyers vs long mazes) and a finishing rush when your base is low | Stand guard, intercept towers on the carrier's route home, Shield + Medic + Courier squads, and escorts its own carrier |

### Maze-focused systems

- **Route (HUD):** Tile count of the forced spawn→exit path; `(+N)` is how many tiles you added vs the empty map. Clearing a wave grants a **capped gold bonus** from that extra length (Survival scales the rate with waves; Classic bumps early waves).
- **BUILD / DEFEND:** BUILD and PREP wait for you by default — press Start Wave / Start Bout (or Enter) when ready. Turn on **Auto-start waves** in Settings for countdowns (Classic / Boss Rush 8s, Survival 6s, Duel / CTF 5.5s; phones get about 1.55× longer, and the countdown pauses while the upgrade picker is open). Reshape the maze and watch the route update.
- **Choke bonus:** Towers get a small damage/fire-rate bump when **3+** enemies on the current route are in range (thin ring when active).
- **Runner / Breacher:** Runners surge on **short** routes and slow on **long** mazes; Breachers are bulky, leak **2** lives, and show up in later Classic/Survival/Boss waves.
- **Wagon / Hauler:** Type-matchup ground threats — bring Flame for wagons, Bomb/Splash for haulers.
- **Drone / Skimmer:** Advanced air units that ignore the maze; counter with Flak (and Laser for Skimmers).
- **Boss Rush:** Longer prep timers; killing a boss with a lengthened maze pays a **maze bonus chunk** on top of wave-end gold.

## Modes & maps

| Mode | Map |
|------|-----|
| Classic (default) | Training Ground — open field, central rock splits north/south lanes |
| Classic (alt) | Crossroads — four corner blocks + centre pillar leave a plus-shaped cross; double chokes around the pillar |
| Classic (alt) | Switchback — three staggered ridges pre-bend the route into an S; build inside each bend |
| Survival | Citadel — central rock, longer detours |
| Boss Rush | Gauntlet — pillar corners, choke plays |
| Duel | Duel Arena — blank mirrored halves |
| Capture the Flag | Flag Field — mid pylon, mirrored flag run |

Only Classic offers a map pick (on the menu). Survival, Boss Rush, Duel, and CTF always use their fixed map from `MAP_FOR_MODE`.

## Structure

- `src/core/` — loop, input, types
- `src/systems/` — pathfind (BFS maze), pathing, combat, waves, economy, render, particles
- `src/scenes/` — menu, game, results
- `src/content/` — towers, enemies, maps, modes
- `src/ui/` — HUD helpers, high scores