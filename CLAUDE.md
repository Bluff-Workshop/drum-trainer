# Drum Trainer (personal web app)

Installable web app for worship drumming. One player who already plays in a church band and wants to fill gaps. Practices on an **electronic kit (Alesis Strike Pro, USB MIDI)** and a **practice pad (phone mic)**. Single user, offline, no backend. Target device: **OnePlus Open** (foldable) in Chrome, added to the home screen. Hosted on GitHub Pages at `bluff-workshop.github.io/drum-trainer/`.

Sibling project: `Bluff-Workshop/guitar-trainer`. Reuse its proven patterns (db wrapper, progress rules, service worker, foldable layouts, theme) by porting code, not by sharing storage.

**Shared origin:** every Pages site in the org shares one browser origin. This app only touches `dt-*` caches, `dt_*` localStorage keys and the `drum-trainer` IndexedDB database. Never delete or overwrite anything else.

## Read first
1. `drum-kb/06-app-spec.md`: build spec and milestones
2. `drum-kb/07-games.md`: the Arcade
3. `drum-kb/catalog/SCHEMA.md`: catalog format
4. `drum-kb/01-curriculum.md` to `05-worship-drumming.md`: teaching content

## Current state
- Knowledge base, catalog (39 lessons), lesson text and song facts: first draft, not yet reviewed by the player.
- M0 test page (`m0/index.html`): built, not yet run on the phone or kit.
- **M1:** app shell, catalog loader, offline service worker, themes, foldable layout.
- **M2:** audio engine (click, gap click, drum synth, pad onset worklet), MIDI engine with learned pad map, calibration. Tried only with a simulated kit.
- **M3:** lesson text for all 39 lessons, grids, sticking, playback, quizzes, progress rules and on-device storage.
- **M4, M6, M7:** attempt runner, tempo ladder, timing, groove, dynamics and gap-click graders; groove player. Verified with synthetic and simulated hits only.
- **M5, M8:** Today queue with 10 / 20 / pad-only routines, reviews, song of the week, Progress, backup and restore, song views with an editable form and a cued play-along click. Section energy and grooves are generic suggestions.
- **G1, G2:** Arcade with all seven games; levels are data in `games.json`.
- **Not done:** M0 has never been run on the phone or kit, so latency, pad-mic accuracy, kit mapping, the headphone path, tabletop layout and every grading threshold are unproven. No song has hand-written drum notes (`DRUM_NOTES` is empty).
- **Next:** real-device testing, then tuning.

## Build and test
`cd web && npm ci && npm test && npm run typecheck && npm run build`, then `npm run test:e2e` (every `web/test/*_e2e.py`, Python Playwright; not run in CI). A push to `main` deploys `web/dist` to Pages; the M0 page stays at `/m0/`.

## Hard rules
- **Catalog is generated.** Edit the Python build scripts, never the JSON. A failing check is a real error: fix the data, not the check.
- **IDs are stable and never reused.** Progress is keyed by them.
- **Public repo and site:** no lyrics, melodies, transcribed drum parts from recordings, copied lessons or method-book pages, personal names, church identifiers, or secrets. Song data is facts only.
- **Timing:** clicks are scheduled on the AudioContext clock, never by timers. MIDI and mic hits are converted to that same clock before grading.
- **Never fake a grade.** If the input can't measure something (hand sticking on one pad, drum identity through the mic), say so and use self-check or assisted.
- **No session links:** never put `Claude-Session:` trailers or `claude.ai/code/session_...` URLs in commit messages, pull request descriptions, comments or files.
- **Kits differ:** never hard-code a MIDI note map; defaults come from `voices.json`, the player's learned map wins.
- **Foldable:** a fold is a resize. The audio and MIDI engines live outside UI components.

## Conventions
TypeScript, Preact, Vite, Vitest. Calendar days are local (America/Chicago), `YYYY-MM-DD`.
