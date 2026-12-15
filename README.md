# Lane Defense

Browser tower defense built with **Vite**, **TypeScript**, and **Canvas 2D**. Three modes: Classic, Survival, and Boss Rush. High scores persist in `localStorage`.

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

## Controls

| Input | Action |
|-------|--------|
| Click build tile | Place selected tower |
| Click tower | Select for upgrade/sell |
| `1`–`8` | Tower type (scroll HUD for all eight) |
| `‹` `›` or wheel on HUD | Scroll tower bar |
| `U` | Upgrade selected tower (first upgrade opens path choice) |
| `A` / `B` | Pick upgrade path when modal is open |
| `S` | Sell selected tower |
| `Esc` | Cancel path modal, else pause |
| `Space` | Toggle speed ×1 / ×2 |

### Upgrade paths

At **level 2**, every tower chooses **Path A** or **Path B** (e.g. Basic: Rapid vs Heavy, Sniper: Pierce vs Crit). **Level 3** is a final boost on that path.

## Maze pathing (Desktop TD style)

Enemies follow the **shortest walkable route** from the green **IN** spawn to the red **OUT** exit. There is no fixed serpentine road — most tiles are buildable. **Towers block their tile** for pathing; selling or moving layout recomputes the route. A faint yellow line shows the current shortest path.

You **cannot place a tower** that would fully seal spawn from exit (placement shows **Blocks path** and a red ghost). A **green path preview** appears on valid placements so you can see how the route will bend. Flyers use the same maze grid as ground units (they still get a speed bonus, not corner cutting).

**Economy:** Cheap towers (Basic, Slow, Support) are priced for maze walls; premium DPS (Sniper, Splash, Laser, Volley, Poison) costs more for chokepoint firepower. Sell returns **65%** of tower cost and **50%** of upgrade spend so you can reshuffle the maze.

## Modes & maps

| Mode | Map |
|------|-----|
| Classic | Open Yard — wide open arena |
| Survival | Citadel — central rock, longer detours |
| Boss Rush | Gauntlet — pillar corners, choke plays |

## Structure

- `src/core/` — loop, input, types
- `src/systems/` — pathfind (BFS maze), pathing, combat, waves, economy, render, particles
- `src/scenes/` — menu, game, results
- `src/content/` — towers, enemies, maps, modes
- `src/ui/` — HUD helpers, high scores