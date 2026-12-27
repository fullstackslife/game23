# Lane Defense - Portal Requirements Checklist

Checked against official documentation on **2026-12-24**. Requirements can change; re-check the links below before submission.

**Sources checked**

- CrazyGames introduction: https://docs.crazygames.com/requirements/intro
- CrazyGames technical requirements: https://docs.crazygames.com/requirements/technical
- CrazyGames gameplay requirements: https://docs.crazygames.com/requirements/gameplay
- CrazyGames game covers and preview videos: https://docs.crazygames.com/requirements/game-covers
- CrazyGames FAQ: https://docs.crazygames.com/faq/
- Poki requirements and quality: https://developers.poki.com/guide/requirements-quality
- Poki external resources policy: https://developers.poki.com/guide/external-resources-policy
- Poki game thumbnail: https://developers.poki.com/guide/game-thumbnail
- Poki SDK overview: https://developers.poki.com/guide/sdk-overview
- Poki Terms & Conditions for developers: https://app.poki.dev/2024.03.13_Terms_and_Conditions_Poki_for_Developers.pdf

**Verified portal build (2026-12-27)**

Command: `npm run build:portal` (same relative-path output as `VITE_BASE=./ npm run build`)

- Output size: about 0.81 MB total (`du -sh dist` = 812K), 27 files (including both font license texts under `dist/licenses/`).
- Main JavaScript: 293.31 kB raw, 91.67 kB gzip.
- CSS: 2.26 kB raw, 0.90 kB gzip.
- Fonts: 4 self-hosted WOFF2 files, about 112 KB total.
- Audio: 14 vendored MP3 files, about 264 KB total; license note at `dist/sounds/LICENSE.md`.
- All HTML asset paths are relative (`./assets/...`, `./favicon.svg`, `./sounds/...`).
- External URLs in the build: only the two portal SDK script URLs, `https://sdk.crazygames.com/crazygames-sdk-v3.js` and `https://game-cdn.poki.com/scripts/v2/poki-sdk.js`. They are requested only on a portal host or with a portal query parameter. No SDK, font, sound, image or analytics request is made on local play, GitHub Pages or a plain iframe.
- Checks: TypeScript, 133 tests in 22 files (7 new portal SDK tests), the production portal build, external URL scan of `dist/`, a headless-browser check with no SDK present (menu and direct gameplay, tower placement, no console errors or warnings, no SDK requests), and headless-browser checks with stub CrazyGames and Poki SDKs (event order for init, loading, gameplay start/stop, pause, resume, commercialBreak and midgame ad).
- GitHub Pages build uses `/game23/` as its base and still comes from the existing workflow. Use `npm run build:portal` for portal uploads. For any site deploy, use a branch deploy, not GitHub Actions.

Status labels: **Meets** = checked in this repo/build; **Verify** = needs a portal embed or real device check; **Gap** = work still needed; **Brian only** = needs Brian's account, device, or art/upload.

## CrazyGames

Remember: CrazyGames has two stages. **Basic Launch** does not require the SDK. **Full Launch** (ads, monetization, and other platform features) requires the SDK and extra integration.

| Requirement | Status | Notes |
| --- | --- | --- |
| Initial download ≤ 50 MB (≤ 20 MB for mobile homepage eligibility) | Meets | Portal build is about 0.81 MB total. The portal SDK script loads from the portal CDN, so the initial game download stays well under 20 MB. |
| Total size ≤ 250 MB, or ≤ 50 MB without the SDK | Meets | About 0.81 MB total, well below 50 MB. |
| File count ≤ 1500 | Meets | 27 files in `dist/`. |
| Relative paths only, no absolute paths | Meets | Portal build uses `VITE_BASE=./`; verified `dist/index.html` has `./assets/...` and `./favicon.svg`. Sound URLs are built relative to `document.baseURI`. |
| Works on desktop browsers (Chrome, Edge, Safari, Chromebook) | Verify | Uses Canvas 2D and Web Audio with no platform-only APIs. Needs a real-browser pass in the CrazyGames iframe, including Safari and a 4 GB Chromebook class device. |
| Mouse, keyboard, and touch controls | Meets | Full keyboard and mouse support; touch controls for placement, HUD, abilities, and menus. Touch needs a real device pass. |
| Readable at 800×450; text at least 11 px; 16:9 iframe sizes | Meets (layout) / Verify (embed) | Layout has compact handling for short/wide frames (800×450, 960×540, 1024×576) and is covered by layout tests. Confirm text size and readability in the real portal iframe. |
| English localization | Meets | All game text is English. |
| No external ads | Meets | No ad code or ad network in the build. |
| Basic Launch does not require the SDK | Meets | The SDK is integrated. If the build is used for Basic Launch, `gameplayStart` is still sent on play; CrazyGames disables ads for Basic Launch. |
| Full Launch: CrazyGames SDK `gameplayStart` / `gameplayStop` | Meets (code) / Verify (Inspector) | `SDK.init()` is awaited, then `gameplayStart` / `gameplayStop` fire around real play only. They stop in the menu, pause, settings, briefing and results, and there are no duplicates. Confirmed with a stub SDK in a headless browser; still confirm in CrazyGames Inspector. |
| Full Launch: mute setting through the SDK (`game.settings`) | Meets (code) / Verify (Inspector) | Reads `game.settings.muteAudio` and listens with `addSettingsChangeListener`. SDK mute overrides the in-game mute toggle and mutes music and sound effects. Ad mute state also mutes sound on `adStarted` and restores it on `adFinished` or `adError`. Confirm with the Inspector mute setting. |
| Full Launch: land directly in gameplay | Meets | `?direct=1` (also `?directToGameplay=1` or `?autostart=1`) skips the menu and starts a Classic Normal run. Add `?direct=1` to the game URL in the CrazyGames portal if the game is selected for Full Launch. Without the flag the game opens on the menu, one click to play. |
| Account / cloud save integration | Not applicable | The game has no accounts or cloud saves. Local saves use `localStorage`. |
| Ad-block safe, ads only through SDK | Meets (code) / Verify (Inspector) | No external ads or ad-block detection. A `midgame` ad is requested through `SDK.ad.requestAd` on resume from pause and Replay, with all three callbacks; a failed or blocked ad is ignored and the game continues. |
| Three cover images: 1920×1080 landscape, 800×1200 portrait, 800×800 square | Meets (files ready) / Brian only (upload) | `store/crazygames-cover-1920x1080.png`, `store/crazygames-cover-800x1200.png`, `store/crazygames-cover-800x800.png`. One consistent real-gameplay look with the game palette and fonts; title `Lane Defense` stays legible at small size. Upload is Brian-only. |
| Preview video - landscape 1080p: 15–20 s, 1920×1080, no sound, ≤ 50 MB, opens on static cover | Meets (file ready) / Brian only (upload) | `store/crazygames-preview-basic-1920x1080.mp4`: 18.27 s, 30 fps, H.264 `yuv420p`, **no audio stream**, 5.1 MB. Opens on the static 1920×1080 cover, then live scripted play: Continue (`Classic · Wave 10`), build and upgrade towers, start wave 10, in-game `×2`, hard cut inside the same wave to the final boss kill/golden victory flash, VICTORY results card. No cursor, no added black bars, no promo text. Upload is Brian-only. |
| Preview video - portrait: 15–20 s, 1080×1920, no sound, ≤ 50 MB | Meets (file ready) / Brian only (upload) | `store/crazygames-preview-portrait-1080x1920.mp4`: 17.90 s, 30 fps, H.264 `yuv420p`, **no audio stream**, 2.5 MB. Full-bleed portrait art frame built like Rot Raid's portrait preview: slate grid background, brass corner brackets, kicker, title `Lane Defense`, tagline, mode line, and `5 MODES` / `7 MAPS` / `11 TOWERS` chips. Live 16:9 gameplay sits in a rounded bezel window (1008×567 at 36,390), with a real-play art band from the portrait cover below and no black bars. 1.05 s static cover in the window → 0.25 s fade → live menu Continue card (`Classic · Wave 10`, Easy run) → build three towers and upgrade the new Flame through the upgrade path picker → wave 10 at ×2 → one hard cut inside the wave → final burst and VICTORY results card (~2.7 s hold). No cursor, no promo overlays, no watermark. 30 fps CFR from a real-time 1920×1080 screencast that averaged about 23 unique frames/s, so some frames repeat. Aspect note: made at 1080×1920 (9:16) as requested; CrazyGames documents the portrait preview as 2:3, which is 1080×1620. Upload is Brian-only. |
| Optional features preview with sound: Daily Challenge, saved-run Continue, pause, mute, Settings | Meets (file ready) | `store/preview-daily-continue-sound-1920x1080.mp4`: 19.20 s, 1920×1080, 30 fps, H.264 + AAC stereo, 2.8 MB. Recorded in real time with scripted input; includes a deliberate mute section where audio drops to silence (mean −72.5 dB). Do not upload this one as the CrazyGames silent preview; use it for pages that allow sound. |
| Developer account, game setup, upload, and QA submission | Gap - Brian only | Must be done in Brian's CrazyGames developer account. This pack does not submit anything. |
| Real-device and iframe QA | Gap - Brian only | Test on a real phone, tablet, and desktop in the portal embed. Check audio unlock after the first tap/click and performance on low-end hardware. |

## Poki

| Requirement | Status | Notes |
| --- | --- | --- |
| Desktop, mobile, and tablet support | Meets (layout) / Verify (device) | Responsive canvas layouts for desktop, portal embeds, phones, and tablets; touch HUD and larger touch targets on compact layouts. Needs a real phone and tablet pass. |
| 16:9 full-canvas scaling at sizes such as 640×360, 836×470, 1031×580 | Verify | Menu and results fill the viewport edge to edge. In-game canvas fits the viewport and keeps the board fully visible with no letterboxing; confirm it satisfies Poki's full-canvas rule in Poki Inspector at the listed sizes. |
| Pointer, mouse, keyboard, and touch controls; force mobile schemes on tablets | Verify | Controls exist for all inputs. Confirm tablet touch behavior and on-screen HUD in a real tablet browser. |
| Incognito / blocked `localStorage` support | Meets | Storage reads and writes are wrapped in `try/catch` (settings, mute, saves, Daily, achievements, cosmetics, scores). The game keeps running if storage fails. |
| No external requests at runtime (no Google Fonts, CDNs, external audio/images) | Meets | Google Fonts were removed; fonts are self-hosted and bundled. All 14 sound files are vendored and loaded from relative `./sounds/...` paths. No external host URLs in HTML or CSS. The only external URL is the Poki SDK script `https://game-cdn.poki.com/scripts/v2/poki-sdk.js`, requested only on a Poki host or with `?portal=poki`/`?poki_url`. |
| Page integration: game viewport does not scroll the parent page | Meets (CSS) / Verify (iframe) | `html`/`body` use `overflow: hidden` and `overscroll-behavior: none`; the canvas uses `touch-action: none` while the page allows `manipulation`. Confirm inside the Poki iframe during review. |
| No branding, splash screens, outgoing links, or external ads | Meets | No splash screen, links, ads, or external calls in the game UI. |
| No ad-block prevention; stays playable with an ad blocker | Meets | No ad-block detection or ad scripts. |
| Clean production build, no debug tools or test UI | Meets | Production build has no debug overlays or test controls. |
| Save system that works when storage is available | Meets | Versioned saved run with Continue, Daily bests, high scores, settings, achievements, and cosmetic finishes. |
| Poki SDK: `init`, `gameLoadingFinished`, `gameplayStart`, `gameplayStop`, `commercialBreak` (and rewarded ads if used) | Meets (code) / Verify (Inspector) | `PokiSDK.init()` is awaited (a rejection still loads the game), `gameLoadingFinished()` fires once after the first screen is drawn, `gameplayStart` / `gameplayStop` are paired with no duplicates, and `commercialBreak()` runs on resume from pause and Replay. No rewarded ads are used. Confirmed with a stub SDK in a headless browser; still confirm in Poki Inspector. |
| Streamlined entry / fast path to gameplay | Meets | `?direct=1` (also `?directToGameplay=1` or `?autostart=1`) skips the menu and starts a Classic Normal run. Without the flag the game opens on the menu, one click to play. Use the flag in the Poki URL if requested. |
| ESC or Space pause/resume | Meets | `Esc` pauses and resumes; the Pause button and pause menu also exist. `Space` toggles ×1/×2 speed. |
| Pause and audio handling during interruptions/ads | Meets (code) / Verify (Inspector) | During `commercialBreak()` the game stays paused or on results, gameplay events are suppressed, and sound is muted; after the break resolves sound unmutes and gameplay resumes. `Esc` pause exists and the run saves when the page hides. |
| Static thumbnail: full-bleed square, at least 628×628, no text, no borders or padding | Meets (file ready) / Brian only (upload) | `store/poki-thumbnail-628x628.png`: 628×628 full-bleed crop of real gameplay, no text, no borders or padding, strong contrast against Poki's `#83FFE7` background. Upload is Brian-only. Required to start a player fit test. |
| Animated thumbnail (short video preview): MP4, 1080×1080, ≥ 50 fps, 4–6 s, muted, clean loop | Meets (file ready) / Brian only (upload) | `store/poki-animated-thumbnail-1080x1080.mp4`: 1080×1080, 50 fps CFR, 5.78 s, H.264 `yuv420p`, no audio stream, 3.8 MB. Opens and closes on the static 628×628 thumbnail artwork (clean loop, first/last frame SSIM 0.95). Three full-bleed real-play scenes with no captions, titles, HUD overlays, toasts, gate labels, or cursor: towers firing on a boss and adds, grunts leaking along the lane with red alarm vignette flashes (OUT gate, toast, and floater cropped out), final boss burst and golden victory flash. Tiny real-game damage/gold numbers remain on a few frames. 50 fps CFR from a 1080×1080 screencast capture (~23–44 unique frames/s, so some frames repeat). Upload is Brian-only. |
| Privacy policy only if external links or analytics are added | Meets | No external links, analytics, or account systems in the game, so no privacy policy is required for the current build. |
| Developer account, Poki Inspector testing, upload, and submission | Gap - Brian only | Must be done in Brian's Poki account. This pack does not submit anything. |
| Real-device QA: desktop, phone, tablet, portrait and landscape | Gap - Brian only | Test touch placement, pinch/scroll behavior, audio unlock on first tap, and performance on a real phone and tablet. |
| Review Poki developer Terms & Conditions (revenue share, exclusivity if any) | Gap - Brian only | Read and accept the current Terms & Conditions PDF linked at the top and on the Poki requirements page before submitting. |

## Both portals - work that is ready now

- [x] Portal SDK wrapper (`src/portal/portal.ts`): detects CrazyGames or Poki from the host or query parameters, loads only that portal SDK script, and no-ops when no SDK is present. Local play, GitHub Pages and plain iframes make no SDK requests and show no console errors.
- [x] CrazyGames Full Launch: `init`, `gameplayStart` / `gameplayStop` around real play, SDK mute setting and ad mute state wired to game sound, direct-to-gameplay via `?direct=1`, and a `midgame` ad on resume from pause and Replay.
- [x] Poki: `init`, `gameLoadingFinished` on the first ready screen, paired `gameplayStart` / `gameplayStop`, and `commercialBreak` with pause, mute and resume.
- [x] Portal build command `npm run build:portal` (relative paths, 27 files, about 0.81 MB).

- [x] Sound kit vendored: 14 MP3 files from `fullstackslife/sound-kit` at commit `0d8087c1e97714d8474e6c4f593a26ff4f8ed71d`, plus `public/sounds/LICENSE.md`.
- [x] All generated gameplay and UI sound effects replaced by kit playback. Music stays procedural and keeps its own slider.
- [x] Separate Music and Sound sliders and mute still work. Sound effects use a shared gain bus and preload without blocking the menu.
- [x] Missing, blocked, or failed audio files are skipped silently; the game stays playable without audio.
- [x] Self-hosted fonts; no external runtime requests in the portal build.
- [x] Portal build command documented (`npm run build:portal`; `VITE_BASE=./ npm run build` also works); relative paths verified.
- [x] Submission copy pack: short and long description, controls, feature bullets, genre, tags, and screenshot list.
- [x] Build size and file count are far below both portals' limits.
- [x] Portal art in `store/`: CrazyGames covers (1920×1080, 800×1200, 800×800), Poki static thumbnail (628×628, no text), 512×512 app icon, 1200×630 Open Graph image, and 5 real-play 1920×1080 screenshots. Made from real gameplay plus the game's fonts, palette, and sprites; no third-party art.
- [x] Results card text baseline fixed (`drawResults()` sets an alphabetic baseline) so the title and mode rows no longer overlap; the results screenshot shows the fixed layout.
- [x] Store videos recorded in real time from the production build with scripted input (headless Chrome, production preview server), encoded at 30 fps CFR (previews) or 50 fps CFR (thumbnail) from the real-time capture: `store/crazygames-preview-basic-1920x1080.mp4` (18.27 s, silent, opens on static cover), `store/crazygames-preview-portrait-1080x1920.mp4` (17.90 s, silent, 1080×1920 portrait art frame with live gameplay window, cover → menu → build → wave → VICTORY card), `store/preview-daily-continue-sound-1920x1080.mp4` (19.20 s, AAC stereo, Daily/Continue/mute/pause/Settings), and `store/poki-animated-thumbnail-1080x1080.mp4` (5.78 s, 50 fps, no audio, three-scene clean loop). FFprobe checks passed; preview 2 mute window measured silent. Store total: 15 files, about 22.1 MB (11 PNGs about 8.0 MB, 4 MP4s about 14.1 MB).

## Both portals - still needs work

- [ ] Verify the SDK events, SDK mute setting, ad break pause/mute/resume, and direct entry inside each real portal iframe or Inspector (CrazyGames Inspector, Poki Inspector).
- [ ] Verify 16:9 full-canvas presentation and 800×450 readability inside each portal iframe or Inspector.
- [ ] Verify audio unlock and sound playback in each portal iframe, including blocked-audio and missing-file paths.
- [ ] Add `?direct=1` to the portal game URL if the portal asks for direct-to-gameplay entry.

## Still needs Brian (account, art, device, or submission)

- [ ] CrazyGames: upload the 3 cover images, `store/crazygames-preview-basic-1920x1080.mp4`, and `store/crazygames-preview-portrait-1080x1920.mp4` from `store/`. The portrait file is 1080×1920 (9:16) as requested; CrazyGames documents the portrait preview as 2:3 (1080×1620), so check the upload slot before submitting.
- [ ] Poki: upload `store/poki-thumbnail-628x628.png` and `store/poki-animated-thumbnail-1080x1080.mp4` from `store/`.
- [ ] Review or upload the 5 real-play screenshots in `store/screenshots/` and optionally `store/preview-daily-continue-sound-1920x1080.mp4` for pages that allow sound; capture any optional extra shots from the wider list in [README.md](./README.md#screenshot-list).
- [ ] Test on a real phone and a real tablet: touch placement, drag-paint, HUD scrolling, audio unlock, and performance.
- [ ] Test in a real desktop browser session at portal embed sizes.
- [ ] Confirm the ElevenLabs Creator plan is active. If it lapses to the free plan, add the required elevenlabs.io attribution; see `public/sounds/LICENSE.md`.
- [ ] Upload the `npm run build:portal` build, fill in metadata, and submit in Brian's CrazyGames and/or Poki developer account.
- [ ] Test on a real device and in the portal iframe/Inspector with Brian's own accounts.
- [ ] Review portal contracts and terms (revenue share, exclusivity, QA feedback) before and after submission.
