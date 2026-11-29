# Arcade (draft)

Short rounds (1–3 minutes). Our own names, art and rules; nothing copied from other apps.

| Game | Idea | Unlock pointer | Input |
|---|---|---|---|
| In the Pocket | Stay on the click. The meter shows early or late. | T.01 | midi, mic |
| Vanishing Click | The click drops out for longer each round. Land on one. | T.04 | midi, mic |
| Pad Echo | Hear a rhythm, play it back. | F.04 | midi, mic, tap |
| Groove Lock | Hold a groove while the scoring gets tighter. | G.01 | midi |
| Fill and Land | Play the fill and hit the crash on one. | D.02 | midi |
| Soft to Loud | Match the dynamic curve. | R.08 | midi |
| Song Run | Play a whole song's form at tempo. | W.03 | midi |

## Rules
- First level of every game is open; the next opens at ★★. `unlock_lesson` is a "Taught in" pointer, not a lock.
- Score per correct hit = 100 per beat × closeness bonus (1.0–2.0) × combo (×1 to ×4, up every 8, reset on miss).
- Stars: ★ finish, ★★ 85%, ★★★ 95% plus target score.
- MIDI and mic scores are kept apart. Personal bests only.
- Levels are data (tempo, window, gap bars, pattern), added to `games.json` in G1.

Built (provisional until played on the kit): each beat is worth 100, shared by its notes; closeness runs from 2.0 dead on to 1.0 at the edge of the level's window; a miss or an extra hit resets the combo; the three-star target is every note at 1.5 closeness. Tap windows are 1.5× wider. Song Run plays the generic groove suggested for each section of the form saved on the song page.

## Milestones
G1: Pocket, Vanishing Click, Pad Echo (after M5). G2: Groove Lock, Fill and Land, Soft to Loud, Song Run (after M8).
