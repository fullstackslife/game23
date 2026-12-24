# Lane Defense — Portal Ready

Checked on **2026-12-24**. Nothing has been submitted to CrazyGames or Poki.

## What is ready

- **Sound kit is in the repo.** 14 real MP3 files from `fullstackslife/sound-kit` at commit `0d8087c1e97714d8474e6c4f593a26ff4f8ed71d`:
  - `public/sounds/tower_defense/`: shot, cannon, laser, flame, explosion, hit, leak, wave_start, wave_clear, victory, defeat.
  - `public/sounds/ui/`: click, confirm, back.
  - `public/sounds/LICENSE.md`: kit license note (ElevenLabs library, Brian's Creator plan).
- **All generated sound effects are gone.** Towers, hits, kills, waves, leaks, abilities, flags, and UI actions play the real kit files. Background music is still a small procedural loop and keeps its own Music slider. The Sound slider controls effects only. Mute still works.
- **Audio is safe.** All 14 files preload in the background and decode on the first tap or key press. Missing, blocked, or failed files are skipped silently. A throttle, short fades, and a voice cap keep rapid fire clean. The game never breaks if audio is unavailable.
- **No external requests.** Google Fonts were replaced by self-hosted fonts. The portal build loads everything from inside the build, with relative paths. The files in `store/` are not loaded by the game or the build.
- **Fast portal build.** `VITE_BASE=./ npm run build` gives a `dist/` folder of about 0.79 MB and 27 files: JS 289 kB (90 kB gzip), CSS 2.3 kB, fonts about 112 kB plus their license texts, audio about 264 kB.
- **Mobile-safe layout is intact.** No gameplay values changed. Desktop, 800×450 portal embed, phone portrait, and landscape layouts are still supported. Touch controls, saved runs, Daily Challenge, achievements, and settings are unchanged.
- **Portal art and screenshots are in `store/` (11 PNG files, about 7.6 MB).**
  - Made from the real game visuals: headless Chrome captures of real Classic / Training Ground play, the game's slate and brass palette, its self-hosted fonts (Barlow Condensed and IBM Plex Sans), and the game's own tower and enemy sprites (`src/systems/silhouettes.ts`). No AI art, no third-party art, no copyrighted characters, and no external requests.
  - The game name is written exactly as the game shows it: `Lane Defense`. Cover text is large and stays legible at small card sizes.
  - The CrazyGames covers share one look: the wave 3 real-play scene with the title, the game tagline, and three feature chips (`5 MODES`, `7 MAPS`, `11 TOWERS`). The portrait cover frames the gameplay in a panel on a slate page. No HUD buttons or HUD text show in any cover.
  - The Poki thumbnail is 628×628, a full-bleed real-play board crop from wave 3 with towers and swarming enemies. It has **no text**, no logos, no borders, no padding, and no HUD. Its dark olive, blue, orange, and pink colours contrast with Poki's `#83FFE7` page background.
  - The 512×512 app icon is text-free: a real Basic tower sprite over a brass-rimmed slate tile with a lane, chevrons, and two enemy sprites. It stays readable at 48 px.
  - The five screenshots are clean 1920×1080 captures of real play with the mouse parked off the board, the tutorial tip dismissed, and no debug overlays.
  - **Results card layout fix.** `drawResults()` now sets `ctx.textBaseline = 'alphabetic'` before it draws the results text. The title, mode line, score, and wave line no longer overlap. The results screenshot shows this fixed layout.
- **Submission pack is ready in `docs/portal-submission/`.**
  - `README.md`: short and long description, controls list, feature bullets, genre and tags, the captured 5-shot screenshot set, and the wider optional 11-shot list.
  - `CHECKLIST.md`: current CrazyGames and Poki requirements with source links, what the build meets, what it still needs, and who can do it.
- **Checks passed:** TypeScript, 126 tests in 21 files, the production portal build, and a store asset check (file count, PNG dimensions, RGB mode, and file sizes).

## Store files (ready to upload)

All files are PNG, RGB, 8-bit, and saved with compression. Total size is about 7.6 MB.

| File | Size | Use |
| --- | --- | --- |
| `store/crazygames-cover-1920x1080.png` | 1920×1080, 1.1 MB | CrazyGames landscape cover |
| `store/crazygames-cover-800x1200.png` | 800×1200, 559 KB | CrazyGames portrait cover |
| `store/crazygames-cover-800x800.png` | 800×800, 418 KB | CrazyGames square cover |
| `store/poki-thumbnail-628x628.png` | 628×628, 331 KB | Poki static thumbnail (player fit test); full-bleed, no text or logos, no borders or padding, no HUD |
| `store/app-icon-512x512.png` | 512×512, 153 KB | 512×512 app icon (text-free; for store listing, home screen, or avatar use) |
| `store/og-image-1200x630.png` | 1200×630, 495 KB | Open Graph image for link and social previews |
| `store/screenshots/01-menu-1920x1080.png` | 1920×1080, 977 KB | Screenshot: main menu with Classic hero card, four mode cards, difficulty chips, and Daily / Achievements strips |
| `store/screenshots/02-early-wave-1920x1080.png` | 1920×1080, 1.0 MB | Screenshot: Classic Normal wave 1 on Training Ground with 5 towers and early enemies |
| `store/screenshots/03-busy-wave-1920x1080.png` | 1920×1080, 1.1 MB | Screenshot: Classic Normal wave 3 on Training Ground with more than 10 towers, many enemy types, and active fire |
| `store/screenshots/04-leak-1920x1080.png` | 1920×1080, 1.1 MB | Screenshot: wave 1 leak with lives at 19, red leak flash, and the `Leak −1 life` toast |
| `store/screenshots/05-results-1920x1080.png` | 1920×1080, 492 KB | Screenshot: results card (`DEFEAT`, score 1350, `Wave 2 cleared`, Normal, new record) |

## What still needs work before submission

- **CrazyGames SDK (only for Full Launch).** Basic Launch does not require the SDK. Full Launch needs `gameplayStart` / `gameplayStop` events, mute integration through the SDK, and a check that the game can land directly in gameplay instead of the mode menu.
- **Poki SDK.** Poki needs `init`, `gameLoadingFinished`, `gameplayStart`, `gameplayStop`, and `commercialBreak` events. The game also needs an entry-flow check and ad-break pause/mute handling.
- **Embed checks.** Test 16:9 full-canvas scaling and 800×450 text readability inside the portal iframe or Poki Inspector.
- **Portal build artifact.** Build with `VITE_BASE=./ npm run build` when uploading. The GitHub Pages build uses `/game23/` and is not the portal upload.

## What only Brian can do

- **Portal accounts and submission.** Create or use Brian's CrazyGames and Poki developer accounts, upload the build and the art from `store/`, complete metadata, and submit for review. Nothing is submitted yet.
- **Videos for the stores.**
  - CrazyGames: two 15–20 second preview videos (landscape 1080p and portrait 1080p, ≤ 50 MB). The three cover images are ready in `store/`.
  - Poki: an animated thumbnail (short video preview) required before global release. The static 628×628 thumbnail is ready in `store/poki-thumbnail-628x628.png` for the player fit test.
  - A short gameplay clip (15–20 seconds) for the CrazyGames preview videos, plus any optional extra screenshots from the wider 11-shot list in `docs/portal-submission/README.md`. The required 5-shot real-play set is ready in `store/screenshots/`.
- **Real phone and tablet testing.** Touch placement, drag-paint walls, HUD scrolling, audio unlock on the first tap, private browsing, and performance on a real phone and tablet. The layout and audio logic are tested, but no real-device pass has been done.
- **Real portal iframe test.** Confirm audio starts after the first tap inside the portal frame, confirm missing-audio behavior, and play through a full wave in the portal embed.
- **License check.** Confirm the ElevenLabs Creator plan is active. If it lapses to the free plan, add the elevenlabs.io attribution required by the kit license note in `public/sounds/LICENSE.md`.
- **Terms review.** Read the current CrazyGames and Poki partner terms (revenue share, exclusivity, QA rules) before accepting them.

## Bottom line

The build, sound integration, copy pack, CrazyGames covers, Poki static thumbnail, app icon, Open Graph image, and 5 real-play screenshots are ready. Full Launch on CrazyGames and any release on Poki need SDK work first. Preview videos, the animated Poki thumbnail, portal accounts, real-device tests, and the actual submissions are Brian's to do. Nothing is submitted yet.
