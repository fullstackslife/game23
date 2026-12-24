# Lane Defense — Portal Ready

Checked on **2026-12-24**. Nothing has been submitted to CrazyGames or Poki.

## What is ready

- **Sound kit is in the repo.** 14 real MP3 files from `fullstackslife/sound-kit` at commit `0d8087c1e97714d8474e6c4f593a26ff4f8ed71d`:
  - `public/sounds/tower_defense/`: shot, cannon, laser, flame, explosion, hit, leak, wave_start, wave_clear, victory, defeat.
  - `public/sounds/ui/`: click, confirm, back.
  - `public/sounds/LICENSE.md`: kit license note (ElevenLabs library, Brian's Creator plan).
- **All generated sound effects are gone.** Towers, hits, kills, waves, leaks, abilities, flags, and UI actions play the real kit files. Background music is still a small procedural loop and keeps its own Music slider. The Sound slider controls effects only. Mute still works.
- **Audio is safe.** All 14 files preload in the background and decode on the first tap or key press. Missing, blocked, or failed files are skipped silently. A throttle, short fades, and a voice cap keep rapid fire clean. The game never breaks if audio is unavailable.
- **No external requests.** Google Fonts were replaced by self-hosted fonts. The portal build loads everything from inside the build, with relative paths.
- **Fast portal build.** `VITE_BASE=./ npm run build` gives a `dist/` folder of about 0.79 MB and 27 files: JS 289 kB (90 kB gzip), CSS 2.3 kB, fonts about 112 kB plus their license texts, audio about 264 kB.
- **Mobile-safe layout is intact.** No gameplay values changed. Desktop, 800×450 portal embed, phone portrait, and landscape layouts are still supported. Touch controls, saved runs, Daily Challenge, achievements, and settings are unchanged.
- **Submission pack is ready in `docs/portal-submission/`.**
  - `README.md`: short and long description, controls list, feature bullets, genre and tags, and an 11-shot screenshot list.
  - `CHECKLIST.md`: current CrazyGames and Poki requirements with source links, what the build meets, what it still needs, and who can do it.
- **Checks passed:** TypeScript, the full test suite, and the production portal build.

## What still needs work before submission

- **CrazyGames SDK (only for Full Launch).** Basic Launch does not require the SDK. Full Launch needs `gameplayStart` / `gameplayStop` events, mute integration through the SDK, and a check that the game can land directly in gameplay instead of the mode menu.
- **Poki SDK.** Poki needs `init`, `gameLoadingFinished`, `gameplayStart`, `gameplayStop`, and `commercialBreak` events. The game also needs an entry-flow check and ad-break pause/mute handling.
- **Embed checks.** Test 16:9 full-canvas scaling and 800×450 text readability inside the portal iframe or Poki Inspector.
- **Portal build artifact.** Build with `VITE_BASE=./ npm run build` when uploading. The GitHub Pages build uses `/game23/` and is not the portal upload.

## What only Brian can do

- **Portal accounts and submission.** Create or use Brian's CrazyGames and Poki developer accounts, upload the build, complete metadata, and submit for review. Nothing is submitted yet.
- **Art and video for the stores.**
  - CrazyGames: three covers (1920×1080, 800×1200, 800×800) and two 15–20 second preview videos (landscape 1080p and portrait 1080p, ≤ 50 MB).
  - Poki: a static square full-bleed thumbnail (at least 628×628, no text, no borders or padding) to start a player fit test, plus an animated thumbnail (short video preview) required before global release.
  - Screenshots and gameplay clip from the list in `docs/portal-submission/README.md`.
- **Real phone and tablet testing.** Touch placement, drag-paint walls, HUD scrolling, audio unlock on the first tap, private browsing, and performance on a real phone and tablet. The layout and audio logic are tested, but no real-device pass has been done.
- **Real portal iframe test.** Confirm audio starts after the first tap inside the portal frame, confirm missing-audio behavior, and play through a full wave in the portal embed.
- **License check.** Confirm the ElevenLabs Creator plan is active. If it lapses to the free plan, add the elevenlabs.io attribution required by the kit license note in `public/sounds/LICENSE.md`.
- **Terms review.** Read the current CrazyGames and Poki partner terms (revenue share, exclusivity, QA rules) before accepting them.

## Bottom line

The build and sound integration are ready to upload to CrazyGames for Basic Launch review, and the copy pack is ready for both portals. Full Launch on CrazyGames and any release on Poki need SDK work first. Covers, static and animated thumbnails, preview videos, portal accounts, real-device tests, and the actual submissions are Brian's to do.
