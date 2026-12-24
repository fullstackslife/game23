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
- **Portal art and screenshots are in `store/` (11 PNG files, about 8.0 MB).**
  - Made from the real game visuals: headless Chrome captures of real Classic / Training Ground play, the game's slate and brass palette, its self-hosted fonts (Barlow Condensed and IBM Plex Sans), and the game's own tower and enemy sprites (`src/systems/silhouettes.ts`). No AI art, no third-party art, no copyrighted characters, and no external requests.
  - The game name is written exactly as the game shows it: `Lane Defense`. Cover text is large and stays legible at small card sizes.
  - The CrazyGames covers share one look: the wave 3 real-play scene with the title, the game tagline, and three feature chips (`5 MODES`, `7 MAPS`, `11 TOWERS`). The portrait cover frames the gameplay in a panel on a slate page. No HUD buttons or HUD text show in any cover.
  - The Poki thumbnail is 628×628, a full-bleed real-play board crop from wave 3 with towers and swarming enemies. It has **no text**, no logos, no borders, no padding, and no HUD. Its dark olive, blue, orange, and pink colours contrast with Poki's `#83FFE7` page background.
  - The 512×512 app icon is text-free: a real Basic tower sprite over a brass-rimmed slate tile with a lane, chevrons, and two enemy sprites. It stays readable at 48 px.
  - The five screenshots are clean 1920×1080 captures of real play with the mouse parked off the board, the tutorial tip dismissed, and no debug overlays.
  - **Results card layout fix.** `drawResults()` now sets `ctx.textBaseline = 'alphabetic'` before it draws the results text. The title, mode line, score, and wave line no longer overlap. The results screenshot shows this fixed layout.
- **Preview videos and the animated Poki thumbnail are in `store/` (4 MP4 files, about 14.1 MB).** All four are H.264, `yuv420p`, TV range, `+faststart`, with no cursor, captions, watermarks, or promotional overlays. The portrait file's kicker, title, tagline, mode line, and chips belong to the static art frame, styled like the covers and Rot Raid's portrait preview. They were recorded in real time from the production build (`http://127.0.0.1:4173/`) with scripted mouse and keyboard input.
  - `store/crazygames-preview-basic-1920x1080.mp4`: 18.27 s, 30 fps, 1920×1080, **no audio stream**, 5.1 MB. Basic loop: opens on the static `store/crazygames-cover-1920x1080.png` (0.85 s hold + 0.25 s fade), live menu with the Continue card (`Classic · Wave 10`), build three towers and upgrade one, start wave 10, in-game `×2` speed, then a hard cut inside the same wave to the final boss burst, golden victory flash, and the VICTORY results card. No black bars are added (the live clip shows the game's native 1920×1080 frame with slate side margins), no promotional text.
  - `store/crazygames-preview-portrait-1080x1920.mp4`: 17.90 s, 30 fps, 1080×1920, **no audio stream**, 2.5 MB. Full-bleed portrait art frame built like Rot Raid's portrait preview: slate background with grid, soft glows, brass corner brackets, kicker `MAZE TOWER DEFENSE`, title `Lane Defense`, tagline, mode line, and `5 MODES` / `7 MAPS` / `11 TOWERS` chips. Live gameplay sits in a rounded 16:9 window (1008×567 at 36,390) with a brass bezel, and a clean real-play art band from the portrait cover fills the lower section. No black bars. Opens for 1.05 s on the static landscape cover inside the window, fades 0.25 s to the live menu, hovers and clicks the Continue card (`Classic · Wave 10`, Easy run), builds three towers (two Flame, one Splash) and upgrades the new Flame through the upgrade path picker, starts wave 10, toggles in-game `×2`, then hard-cuts inside the same wave to the final burst and holds the VICTORY results card for about 2.7 s. No cursor, no promo overlays, no watermarks. The 1920×1080 capture averaged about 23 unique frames/s, so some 30 fps output frames repeat (same method as the Poki animated thumbnail). Aspect note: this file is 1080×1920 (9:16) as Brian requested; CrazyGames lists the portrait preview as 2:3, which is 1080×1620.
  - `store/preview-daily-continue-sound-1920x1080.mp4`: 19.20 s, 30 fps, 1920×1080, H.264 + AAC stereo 48 kHz, 2.8 MB. Features loop with sound: Daily Challenge (`Dec 24 UTC · Classic · Training Ground`), build four towers, wave 1 with sound, `Esc` pause and resume, pause → Menu saves the run, menu Continue card (`Daily Dec 24 · Training Ground · Wave 1`), resume at the same point, `M` mute (HUD chip `M*`; audio drops to silence), `M` unmute, Settings overlay with the Sound slider changed from 70% to 60%, close, final pause and resume. Meant for portal, press, or store pages where sound is allowed.
  - `store/poki-animated-thumbnail-1080x1080.mp4`: 5.78 s, 50 fps CFR, 1080×1080, **no audio stream**, 3.8 MB. Clean loop that opens and closes on the static `store/poki-thumbnail-628x628.png` artwork (first/last frame SSIM 0.95). Three full-bleed cropped scenes from real play with no captions, titles, HUD overlays, toasts, gate labels, or cursor: (1) dense maze towers firing on a wave-10 boss and its adds, (2) a leak: grunts run along the lane as red alarm vignette flashes pulse (the OUT gate, `Leak −1 life` toast, and `−1 LIFE` floater are cropped out), (3) final boss burst and golden victory flash. Small real-game combat numbers (damage/gold) remain on a few frames. Short crossfades separate the scenes and loop back to the static art. Encoded at 50 fps CFR from a 1080×1080 headless-Chrome screencast; the capture delivered about 23–44 unique frames/s depending on scene, so some frames repeat.
- **Submission pack is ready in `docs/portal-submission/`.**
  - `README.md`: short and long description, controls list, feature bullets, genre and tags, the captured 5-shot screenshot set, and the wider optional 11-shot list.
  - `CHECKLIST.md`: current CrazyGames and Poki requirements with source links, what the build meets, what it still needs, and who can do it.
- **Checks passed:** TypeScript, 126 tests in 21 files, the production portal build, external-request scan of `dist/`, a store asset check (file count, PNG dimensions, RGB mode, and file sizes), and ffprobe checks of the 4 MP4 files (resolution, frame rate, duration, codec, pixel format, and audio streams). The previews are 30 fps CFR sampled from the real-time headless-Chrome capture. Preview 2 audio was measured with `volumedetect`: overall mean −17.5 dB / peak −1.2 dB, and the mute window is effectively silent (mean −72.5 dB, peak −48.5 dB).

## Store files (ready to upload)

PNG files are RGB, 8-bit, and saved with compression (11 files, about 8.0 MB). MP4 files are H.264 `yuv420p`, TV range, `+faststart` (4 files, about 14.1 MB). Total `store/` size is about 22.1 MB (15 files). Sizes use 1 MB = 1,000,000 bytes.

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

### Video files

| File | Specs | Use |
| --- | --- | --- |
| `store/poki-animated-thumbnail-1080x1080.mp4` | 1080×1080, 50 fps CFR, 5.78 s, H.264, no audio, 3.8 MB | Poki animated thumbnail (short video preview); clean loop, opens/closes on the static thumbnail art, three scenes (towers firing, leak, win); no captions, HUD overlays, or gate labels |
| `store/crazygames-preview-basic-1920x1080.mp4` | 1920×1080, 30 fps, 18.27 s, H.264, no audio, 5.1 MB | CrazyGames landscape 1080p preview video: silent, opens on the static landscape cover, real-time play from menu → build → wave 10 → win (one cut inside the wave) |
| `store/crazygames-preview-portrait-1080x1920.mp4` | 1080×1920, 30 fps, 17.90 s, H.264, no audio, 2.5 MB | CrazyGames portrait preview video: silent, full-bleed art frame in Rot Raid's portrait style with live 16:9 gameplay in a rounded bezel window and a real-play art band below; cover → menu → short build + upgrade → wave 10 → VICTORY results card. Made at 1080×1920 (9:16) as requested; CrazyGames lists 2:3 (1080×1620) |
| `store/preview-daily-continue-sound-1920x1080.mp4` | 1920×1080, 30 fps, 19.20 s, H.264 + AAC stereo 48 kHz, 2.8 MB | Features preview with sound: Daily Challenge, saved-run Continue, pause, mute, and Settings; usable where sound is allowed (not the CrazyGames silent preview) |

## What still needs work before submission

- **CrazyGames SDK (only for Full Launch).** Basic Launch does not require the SDK. Full Launch needs `gameplayStart` / `gameplayStop` events, mute integration through the SDK, and a check that the game can land directly in gameplay instead of the mode menu.
- **Poki SDK.** Poki needs `init`, `gameLoadingFinished`, `gameplayStart`, `gameplayStop`, and `commercialBreak` events. The game also needs an entry-flow check and ad-break pause/mute handling.
- **Embed checks.** Test 16:9 full-canvas scaling and 800×450 text readability inside the portal iframe or Poki Inspector.
- **Portal build artifact.** Build with `VITE_BASE=./ npm run build` when uploading. The GitHub Pages build uses `/game23/` and is not the portal upload.

## What only Brian can do

- **Portal accounts and submission.** Create or use Brian's CrazyGames and Poki developer accounts, upload the build and the art from `store/`, complete metadata, and submit for review. Nothing is submitted yet.
- **Upload the store art and videos.** CrazyGames: upload the 3 cover PNGs, `store/crazygames-preview-basic-1920x1080.mp4`, and `store/crazygames-preview-portrait-1080x1920.mp4`. Check the portrait file against the upload slot: it is 1080×1920 (9:16) as requested, while CrazyGames documents the portrait preview as 2:3 (1080×1620). Poki: upload `store/poki-thumbnail-628x628.png` and `store/poki-animated-thumbnail-1080x1080.mp4`. The features clip `store/preview-daily-continue-sound-1920x1080.mp4` is ready for other pages where sound is allowed. Optional extra screenshots from the wider 11-shot list in `docs/portal-submission/README.md` are still optional; the required 5-shot real-play set is ready in `store/screenshots/`.
- **Real phone and tablet testing.** Touch placement, drag-paint walls, HUD scrolling, audio unlock on the first tap, private browsing, and performance on a real phone and tablet. The layout and audio logic are tested, but no real-device pass has been done.
- **Real portal iframe test.** Confirm audio starts after the first tap inside the portal frame, confirm missing-audio behavior, and play through a full wave in the portal embed.
- **License check.** Confirm the ElevenLabs Creator plan is active. If it lapses to the free plan, add the elevenlabs.io attribution required by the kit license note in `public/sounds/LICENSE.md`.
- **Terms review.** Read the current CrazyGames and Poki partner terms (revenue share, exclusivity, QA rules) before accepting them.

## Bottom line

The build, sound integration, copy pack, CrazyGames covers and both silent CrazyGames previews (landscape and portrait art frame), Poki static and animated thumbnails, the sound-enabled features preview, app icon, Open Graph image, and 5 real-play screenshots are ready. Full Launch on CrazyGames and any release on Poki need SDK work first. Portal accounts, the 1080×1920 vs 2:3 upload check, real-device tests, and the actual uploads and submissions are Brian's to do. Nothing is submitted yet.
