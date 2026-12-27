# Lane Defense - Portal Submission Copy Pack

Checked against current CrazyGames and Poki requirements on **2026-12-24**. Portal SDK integration added on **2026-12-27**.
See [CHECKLIST.md](./CHECKLIST.md) for requirement-by-requirement status and source links.

**Portal build command:** `npm run build:portal` (output in `dist/`). It builds with relative paths for portal uploads.
The GitHub Pages workflow builds with `VITE_BASE=/game23/`; use `npm run build:portal` for portal uploads so every asset path is relative. `VITE_BASE=./ npm run build` still works and gives the same relative-path build.

## Portal SDK integration

The game includes one small wrapper, `src/portal/portal.ts`, that detects the portal and no-ops when no SDK is present. The only external URLs in the build are the two SDK scripts below, and each is requested only when its portal is detected.

| Portal | SDK script URL | When it loads |
| --- | --- | --- |
| CrazyGames | `https://sdk.crazygames.com/crazygames-sdk-v3.js` | Host `*.crazygames.com`, or `?portal=crazygames`, `?isCrazyGames=true`, `?useLocalSdk=true` |
| Poki | `https://game-cdn.poki.com/scripts/v2/poki-sdk.js` | Host `*.poki.com` or `*.poki-gdn.com`, or `?poki_url=...`, or `?portal=poki` |

- Local play, GitHub Pages and a plain iframe match no portal, so they make no SDK requests and need no SDK. `?portal=none` forces portal mode off. If the script fails, is blocked, or its global is missing, every portal call is a no-op and the game stays playable with no console errors.
- **CrazyGames (Full Launch):** awaits `SDK.init()`, then uses `SDK.game.gameplayStart()` and `SDK.game.gameplayStop()` around real play. Events stop in the menu, pause, settings, briefing and results, and start again when play resumes. The SDK mute setting is read from `SDK.game.settings.muteAudio` and watched with `addSettingsChangeListener`; it overrides the in-game mute toggle. On resume from pause and Replay, a `midgame` ad is requested through `SDK.ad.requestAd` with all three callbacks: sound mutes on `adStarted` and unmutes on `adFinished` or `adError`. Direct-to-gameplay entry uses `?direct=1` (also `?directToGameplay=1` or `?autostart=1`) and starts a Classic Normal run instead of the menu.
- **Poki:** awaits `PokiSDK.init()` (a rejected init, for example from an ad blocker, still loads the game), calls `PokiSDK.gameLoadingFinished()` once after the first screen is drawn, and sends paired `PokiSDK.gameplayStart()` / `PokiSDK.gameplayStop()` events with no duplicates. `PokiSDK.commercialBreak()` runs on resume from pause and Replay: gameplay events stop, sound mutes, the game stays paused or on results, and after the break resolves sound unmutes and gameplay resumes with `gameplayStart()`.
- **No events during ads:** both portals suppress gameplay events while an ad or commercial break is running.

### How to test the SDK work

1. Build with `npm run build:portal` and serve `dist/` with `npm run preview`.
2. Plain no-SDK check: open `/` and `/?direct=1`. The menu and the direct run both work, DevTools Network shows no SDK requests or other external requests, and the console has no errors or warnings.
3. Portal detection check on localhost: `?portal=crazygames` and `?portal=poki` request only that portal's SDK script. `?portal=crazygames&direct=1` and `?portal=poki&direct=1` start in gameplay. Block the SDK script in DevTools to confirm the no-SDK path still plays cleanly.
4. Portal iframe or Inspector check (CrazyGames Inspector for Full Launch, Poki Inspector for Poki):
   - Open the game and confirm the startup order (`init` then `gameLoadingFinished` on Poki; `gameplayStart` when play starts).
   - Start a run: `gameplayStart`. Pause, open settings, open a briefing, or reach results: `gameplayStop`. Resume or Replay: ad break (Poki `commercialBreak` or CrazyGames `midgame` ad), then `gameplayStart`.
   - Toggle mute in the portal settings. Sound must stay off even if the in-game mute toggle is changed. During an ad or commercial break, sound must be muted and the game paused until it ends.
   - For CrazyGames direct entry, load the game with `?direct=1` (or add it to the game URL in the portal) and confirm the run starts without the menu.
5. Snapshots of the no-SDK and stub-SDK checks were run with a headless browser against the production build: no-SDK direct play placed a tower with no console errors or warnings; stub CrazyGames and Poki SDKs showed the expected event order, including pause, resume and break.

## Short description

Build a deadly maze, upgrade your towers, and defend the lane against waves, bosses, and a rival AI in Classic, Survival, Boss Rush, Duel, and Capture the Flag.

## Long description

**Lane Defense** is a fast, maze-style tower defense game for desktop and touch screens. You do not follow a fixed road: place towers to bend the route, make the march as long as you can, and cover every extra tile with firepower. Every tower earns gold from the detour it actually covers, so a long maze only pays when it is well defended.

Play five modes across seven hand-painted maps. **Classic** teaches the basics and unlocks new towers as you clear waves. **Survival** pushes endless waves with escalating pressure. **Boss Rush** tests your maze against phased bosses that summon adds, shield themselves, and mend. **Duel** puts you against an adaptive AI in a mirrored arena where towers trade fire, troops siege the enemy base, and you can repair damaged towers. **Capture the Flag** uses the same mirror match, but you must grab the enemy banner and carry it home three times.

Choose from eleven tower types with two upgrade paths each, set target priority per tower, use Rally, Frost Field, and Artillery Strike during a wave, and tune your defence with repair, sell, undo, and drag-paint. A seeded **Daily Challenge** gives every player the same run each UTC day, and eighteen achievements unlock five cosmetic board finishes. Separate Music and Sound sliders, reduced particle modes, colorblind path styling, and touch-friendly controls make the game comfortable to play.

No account and no login. Ads, when present, are served only through the portal SDK. High scores, saved runs, Daily results, settings, achievements, and cosmetics stay on your device. The whole build is about 0.81 MB, and the game keeps working in private browsing when storage is blocked.

## Genre and tags

- **Primary genre:** Tower Defense
- **Secondary genres:** Strategy, Arcade, Action
- **Mode:** Single-player vs AI (no online multiplayer, no accounts)
- **Suggested tags:** tower-defense, strategy, maze, defense, base-defense, upgrades, waves, boss-rush, vs-ai, capture-the-flag, daily-challenge, achievements, 2d, casual, touch-friendly, keyboard, no-login
- **Suggested portal categories:** Strategy / Tower Defense / Action

## Feature bullets

- Five modes: Classic, Survival, Boss Rush, Duel (vs AI), and Capture the Flag (vs AI).
- Seven maps with distinct art: Training Ground, Crossroads, Switchback, Citadel, Gauntlet, Duel Arena, and Flag Field.
- Maze pathing: towers block tiles, the route redraws live, and blocking the exit is blocked with clear feedback. Flying enemies ignore the maze.
- Eleven tower types (Basic, Sniper, Splash, Slow, Laser, Poison, Volley, Support, Flame, Bomb, Flak) with two upgrade paths at level 2 and a final boost at level 3.
- Damage types, resistances, target priority per tower, and clear enemy matchups.
- Active DEFEND abilities: Rally, Frost Field, and Artillery Strike, each with its own cooldown.
- Duel and Capture the Flag against an AI that builds mazes, upgrades guns, dispatches counter-picks, repairs towers, escorts carriers, and intercepts flag runners.
- Boss phases with summon, shield, and mend mechanics.
- Daily Challenge: one seeded run per UTC day with a local best score, plus versioned saved runs and a Continue card.
- Quality-of-life: wave preview, undo, sell, repair, drag-paint walls, path heatmap, colorblind path style, auto-start waves, particle density, and speed toggle.
- Eighteen achievements and five cosmetic board finishes.
- Separate Music and Sound sliders, a mute toggle, and self-hosted fonts.
- Keyboard, mouse, and touch controls; responsive layout for desktop, portal embeds (800×450), tablets, and phones.
- Small build (about 0.81 MB total, 27 files, 14 vendored MP3 sound effects).
- No login, no analytics, and no external requests outside the portal SDK script. Ads are served only through the portal SDK. Local saves are wrapped for private browsing.

## Controls

### Menu

| Input | Action |
| --- | --- |
| Click / tap a mode card, or `1`–`5` | Start Classic, Survival, Boss Rush, Duel, or Capture the Flag |
| `E` / `N` / `H` | Select Easy / Normal / Hard |
| `A` or the achievements strip | Open the Achievements gallery |
| `C` or the Cosmetics tab | Open board finishes / switch rewards tabs |
| `[` / `]` or the Classic map pill | Cycle the Classic map |
| Continue card | Resume the last saved run |
| Daily Challenge card | Start or resume today's Daily Challenge |
| `Esc` / `Enter` / `Space` (gallery open) | Close the gallery |

### Gameplay

| Input | Action |
| --- | --- |
| Click / tap a build tile | Place the selected tower |
| Click / tap a tower | Select it for upgrade, repair, target priority, or sell |
| Hold and drag (mouse or touch) | Drag-paint multiple wall placements |
| Hover / tap a shop slot | Show tower or troop info card (touch pins it) |
| `1`–`9`, `‹` `›`, mouse wheel, or swipe HUD | Select or scroll towers / troops; `T` / `R` switch HUD panels in Duel and CTF |
| `F` or Target button | Cycle target priority: First → Last → Strongest → Closest → Air-first |
| `U` / Upgrade button, then `A` or `B` | Upgrade the selected tower and pick its path |
| `S` / Sell button | Sell the selected tower |
| `Z` / Undo button | Undo the last placement during BUILD |
| Repair button (Duel / CTF) | Heal the selected damaged player tower |
| Start Wave / Start Bout / `Enter` | Start the next wave or bout |
| `Q` / `W` / `E` or ability bar | Rally / Frost Field / Artillery Strike during DEFEND |
| Troop slot + Send button, or `D` / `Enter` | Select and dispatch a troop (Duel / CTF) |
| `Esc` or Pause button | Pause / resume |
| Pause menu: Resume / Menu (`Q`) | Resume, or save and return to the menu |
| `Space` or Speed chip | Toggle game speed ×1 / ×2 |
| `M` or mute chip | Toggle mute |
| `,` / `<` / `O` or Settings button | Open or close Settings (Music, Sound, auto-start, particles, colorblind path, heatmap) |
| Results: `R` / `Enter` / Replay button | Replay the same mode and difficulty |
| Results: `Esc` / `M` / `Space` / Menu button | Return to the menu |
| Tip banner: tap or `Esc` | Dismiss the tutorial tip |

### Touch controls

- Tap mode cards, buttons, shop slots, build tiles, and towers.
- Tap a troop slot to select it, then tap **Send** to dispatch it.
- Tap a shop slot to pin its info card; tap the card or the map to close it.
- Swipe the tower or troop bar (or use the arrow buttons) to scroll.
- Use the on-screen Pause, Undo, Start Wave, Speed, Mute, Settings, and ability buttons.

## Store art

Ready-to-upload art is in [`store/`](../../store/). It is made from real gameplay captures and the game's own fonts, palette, and sprites. See [PORTAL-READY.md](../../PORTAL-READY.md#store-files-ready-to-upload) for every file, size, and use.

- **CrazyGames covers:** `store/crazygames-cover-1920x1080.png`, `store/crazygames-cover-800x1200.png`, `store/crazygames-cover-800x800.png` (title `Lane Defense`, tagline, and `5 MODES` / `7 MAPS` / `11 TOWERS` chips).
- **Poki static thumbnail:** `store/poki-thumbnail-628x628.png` (full-bleed real-play board crop, no text or logos, no borders or padding).
- **App icon:** `store/app-icon-512x512.png` (text-free tower, lane, and enemy emblem).
- **Open Graph image:** `store/og-image-1200x630.png` (title and real gameplay for link previews).
- **Screenshots:** the 5 captured 1920×1080 files in `store/screenshots/` (listed below).
- **CrazyGames landscape preview video:** `store/crazygames-preview-basic-1920x1080.mp4` - 1920×1080, 30 fps, 18.27 s, H.264, no audio stream, 5.1 MB. Opens on the static 1920×1080 cover, then live scripted play: menu Continue (`Classic · Wave 10`), build and upgrade towers, wave 10, in-game `×2`, hard cut inside the wave to the final boss kill and VICTORY card. No cursor, added text, or promo copy.
- **CrazyGames portrait preview video:** `store/crazygames-preview-portrait-1080x1920.mp4` - 1080×1920, 30 fps, 17.90 s, H.264, no audio stream, 2.5 MB. Full-bleed portrait art frame built like Rot Raid's portrait preview: slate grid background, brass corner brackets, kicker, title `Lane Defense`, tagline, mode line, and `5 MODES` / `7 MAPS` / `11 TOWERS` chips. Live 16:9 gameplay sits in a rounded bezel window (1008×567 at 36,390) with a real-play art band from the portrait cover below and no black bars. 1.05 s static cover in the window, 0.25 s fade to the live menu, Continue card (`Classic · Wave 10`, Easy run), build three towers and upgrade the new Flame through the upgrade path picker, wave 10 at ×2, one hard cut inside the wave to the final burst and VICTORY results card (~2.7 s hold). No cursor, promo overlays, or watermark. Made at 1080×1920 (9:16) as requested; CrazyGames documents the portrait preview as 2:3 (1080×1620).
- **Features preview with sound:** `store/preview-daily-continue-sound-1920x1080.mp4` - 1920×1080, 30 fps, 19.20 s, H.264 + AAC stereo, 2.8 MB. Live Daily Challenge, tower build, wave with sound, `Esc` pause/resume, pause → Menu save, menu Continue (`Daily Dec 24 · Training Ground · Wave 1`), resume, `M` mute/unmute (silent segment), Settings with Sound 70% → 60%, final pause/resume. Use where sound is allowed; not as the CrazyGames silent preview.
- **Poki animated thumbnail:** `store/poki-animated-thumbnail-1080x1080.mp4` - 1080×1080, 50 fps CFR, 5.78 s, H.264, no audio stream, 3.8 MB. Clean loop that opens and closes on the static 628×628 thumbnail art (first/last frame SSIM 0.95), with three full-bleed real-play scenes: towers firing on a boss and adds, grunts leaking along the lane with red alarm vignette flashes (OUT gate, toast, and floater cropped out), and the final boss burst with golden victory flash. No captions, titles, HUD overlays, toasts, gate labels, or cursor; tiny real-game damage/gold numbers remain on a few frames. 50 fps CFR from a 1080×1080 screencast capture (~23–44 unique frames/s, so some frames repeat).

## Screenshot list

### Captured real-play set (ready)

Five clean 1920×1080 PNG screenshots from real Classic Normal play on Training Ground are in [`store/screenshots/`](../../store/screenshots/). Each has the mouse parked off the board, the tutorial tip dismissed, and no debug overlays.

| File | Scene | Suggested caption |
| --- | --- | --- |
| `01-menu-1920x1080.png` | Main menu: Classic hero card, four mode cards, difficulty chips, Daily and Achievements strips | "Five modes, seven maps, one lane to hold." |
| `02-early-wave-1920x1080.png` | Classic Normal, Training Ground, wave 1: 5 towers, early grunts, and first shots | "Build the maze. Bend the route." |
| `03-busy-wave-1920x1080.png` | Classic Normal, Training Ground, wave 3: more than 10 towers, mixed enemies, active fire | "Hold the lane against swarms and flyers." |
| `04-leak-1920x1080.png` | Classic Normal, Training Ground, wave 1: lives drop from 20 to 19 with red flash and `Leak −1 life` toast | "One leak costs a life. Keep the maze long." |
| `05-results-1920x1080.png` | Results card: `DEFEAT`, score 1350, `Wave 2 cleared`, Normal, new record, Replay / Menu | "Every run sets a new mark to beat." |

### Extra planned shots (optional for later)

The wider 11-shot plan below is optional for future store updates and is **not yet captured**. The 5-shot set above covers the current store need.

| # | File name | Size | Scene | Suggested caption |
| --- | --- | --- | --- | --- |
| 1 | `01-menu-desktop.png` | 1920×1080 | Menu with Classic hero card, four mode cards, difficulty chips, Continue / Daily cards | "Five modes, seven maps, one lane to hold." |
| 2 | `02-classic-build-maze.png` | 1920×1080 | Classic BUILD phase with a bent maze, range rings, route preview, and NEXT wave strip | "Bend the route. Cover every tile." |
| 3 | `03-classic-defend-boss.png` | 1920×1080 | Classic or Boss Rush DEFEND wave with boss, upgrades, and ability bar ready | "Hold the lane against bosses and swarms." |
| 4 | `04-upgrade-paths.png` | 1920×1080 | Level 2 upgrade picker comparing Path A and Path B stats | "Choose a path. Change the fight." |
| 5 | `05-duel-siege.png` | 1920×1080 | Duel arena with both bases, towers trading fire, troop dispatch HUD, and Repair button | "Duel: out-build and out-push the AI." |
| 6 | `06-capture-the-flag.png` | 1920×1080 | CTF bout with a flag carrier, capture HUD, and dropped-flag timer | "Capture the Flag: grab, escort, return." |
| 7 | `07-daily-results.png` | 1920×1080 | Results screen after a Daily run showing score, best, and achievements progress | "One seed. One Daily Challenge. Every day." |
| 8 | `08-achievements-cosmetics.png` | 1920×1080 | Achievements gallery on the Cosmetics tab with a board finish equipped | "Unlock 18 achievements and five board finishes." |
| 9 | `09-mobile-portrait.png` | 1080×1920 | Phone portrait gameplay with touch HUD, Start Wave, Undo, and tower bar | "Touch controls built for phones." |
| 10 | `10-mobile-landscape.png` | 1920×1080 | Phone landscape gameplay with trimmed HUD and clear battlefield | "Play in landscape or portrait." |
| 11 | `11-settings.png` | 1920×1080 | Settings overlay showing separate Music and Sound sliders, particle density, colorblind path, and heatmap | "Tune sound, visuals, and accessibility." |

The preview videos and Poki animated thumbnail are already recorded and ready in `store/` (see [Store art](#store-art)), including the silent CrazyGames portrait preview (`store/crazygames-preview-portrait-1080x1920.mp4`). See [CHECKLIST.md](./CHECKLIST.md) for what is still left (portal iframe/Inspector checks, device tests, and uploads).
