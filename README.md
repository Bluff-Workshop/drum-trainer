# Drum Trainer

A personal, installable web app for practicing worship drumming on an electronic kit (USB MIDI) and a practice pad (phone mic). Offline, single user, no backend.

- Start with `CLAUDE.md`, then `drum-kb/06-app-spec.md`.
- Rebuild the catalog: `cd drum-kb/catalog && python3 build_catalog.py . && python3 build_song_outlines.py .`
- Run the app: `cd web && npm ci && npm run dev`
- Kit and pad test: `m0/index.html` (needs HTTPS, so use the GitHub Pages copy).
- Tests: `cd web && npm test && npm run typecheck && npm run build && npm run test:e2e`

Nothing here has been proven on a real phone or kit yet: see "Not done" in `CLAUDE.md`.
