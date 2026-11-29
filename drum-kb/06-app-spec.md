# App Build Spec (v1, draft)

## 1. Ground rules
Single user, offline, no backend or analytics. Website installed to the home screen from GitHub Pages. Catalog is read-only. Progress stays in IndexedDB on the phone.

## 2. Stack
TypeScript, Preact, Vite, hand-written service worker and IndexedDB wrapper (port from guitar-trainer), Web MIDI, Web Audio with an AudioWorklet.
Layout: `drum-kb/`, `web/src/{audio,midi,grading,games,ui}`, `web/test/`, `m0/`, `.github/workflows/`.

## 3. Screens
| Screen | Does |
|---|---|
| Today | Queue and 10 / 20 min / pad-only routines; song of the week |
| Path | Tracks F, T, R, G, D, W with lesson states and test-out |
| Lesson | Text, groove grid, rudiment sticking, hear-it playback, attempt |
| Attempt runner | Count-in, live early/late and per-voice feedback, result |
| Tools | Metronome (meter, subdivision, accents, tap tempo, gap click), groove player, pad map, calibration |
| Songs | Outlines: BPM, meter, sections, groove and energy suggestions, play-along click with section cues |
| Arcade, Progress, Settings | As in guitar-trainer |

Foldable: under 600 px single pane with bottom nav; 600 px and up two panes with nav rail; tabletop puts the grid on top and controls below. Folding never restarts audio, MIDI or an attempt. Hold a wake lock while practicing.

## 4. Inputs
**MIDI (primary).** `requestMIDIAccess()` on a user tap (Chrome asks permission). Note-on with velocity > 0 is a hit. Ignore double triggers on the same voice within 30 ms (tune per kit; never apply it across voices, so flams between pads survive). Handle unplug and replug. The player's learned map overrides defaults.

**Mic (practice pad).** Echo cancellation, noise suppression and auto gain off. Onset times only, plus relative level (unproven). Headphones required so the click isn't heard as a hit. Bluetooth output blocks graded attempts.

**Clock.** MIDI timestamps use the performance clock; convert with `AudioContext.getOutputTimestamp()`. Mic onsets use the frame count.

**Calibration.** 16 hits on the click per input route and posture; the median offset is subtracted. Required before timed grading.

**Monitoring.** The player hears the kit from its module (Alesis Strike Pro). The phone click must reach the same headphones through the module's 3.5 mm Aux In; calibration covers that path.

**Wiring (to confirm in M0).** The kit's USB cable takes the phone's only USB-C port and the phone has no headphone jack, so expect to need a USB-C hub or adapter that gives USB for the kit and a 3.5 mm audio out for the click. Pad mapping is learned; no Strike note map is assumed.

## 5. Progress rules
Same as guitar-trainer unless noted:
- States locked → available → in_progress → passed. Unlock when every prereq is passed or passed once.
- Pass = criterion met at target tempo on 2 different days. Reviews after 1, 3, 7, 14, 30 days; a missed review restarts the schedule.
- Tempo ladder: start at 65% of target; 3 clean = +4; great = +8; 2 sloppy = −8 (floor 50%).
- **Test-out (new, proposed):** a great attempt at target tempo on a lesson's first ever attempt passes it outright and schedules a review in 7 days. Offered for any lesson whose prereqs are met.
- Great = mean error ≤ half the limit and ≥ 97% right. Sloppy = mean error > 1.5× limit or < 80% of expected notes.

## 6. Grading
| Type | MIDI | Pad mic |
|---|---|---|
| `timing` | any hand voice, nearest slot | onsets, nearest slot |
| `groove` | per voice: matched / expected ≥ `note_accuracy`, mean abs error ≤ `max_err_ms`; extra hits count against | not available |
| `dynamics` | each hit in its velocity band ≥ `level_accuracy` | not in v1 |
| `gap_click` | click mutes for `bars_off`; error measured on all bars, including silent ones | same |
| `quiz`, `self_check` | no input | no input |

Slots match within half a slot. Expected notes with no hit are misses. Graders only compare against the expected pattern.

Built (figures marked provisional until tried on the kit):
- `timing` and `gap_click` also need 90% of notes, counting extra hits against (provisional). Gap-click lessons are played as quarter notes.
- `groove`: each voice and the whole pattern must reach `note_accuracy`. A hi-hat foot is ignored when the pattern has no hat-pedal part.
- Lessons with several grooves grade the last one that shares the first one's meter. Fill lessons play groove bars into the fill in a four-bar phrase; beat 1 after a fill may land on the crash. `dynamics` fill lessons loop the fill alone.
- `dynamics` grades only the voices whose part uses accents or ghosts.
- Pad-mic results are assisted: the player chooses whether to count them, and they never test out a lesson.

## 7. Audio engine
One AudioContext created on the first tap; look-ahead click scheduler; synthesized click and drum voices; capture worklet with frame stamps. Module-level singletons for audio and MIDI.

Song play-along: section lengths aren't known, so each starts at 8 bars and the player edits the form. Energy and groove per section are generic suggestions by section name.

## 8. Lesson content
Markdown in `content/{lesson}.md` with one token per line: `{{groove:ID}}`, `{{fill:ID}}`, `{{rudiment:ID}}`, `{{song:ID}}`, `{{quiz:ID}}`, `{{tool:metronome:bpm=N}}`.

## 9. Feasibility test (M0)
| Check | Pass bar | Result |
|---|---|---|
| Chrome on the phone lists the e-kit over USB | yes | |
| Every pad and zone sends a distinct, learnable note | yes | |
| MIDI timing spread after offset removal | player's own; machine jitter ≤ 5 ms | |
| Offset repeatability across 3 runs | within ±5 ms | |
| Click to headphones through the module works | yes | |
| Pad mic: hits matched at 80 BPM sixteenths | ≥ 95%, no doubles | |
| Pad mic offset repeatability | within ±8 ms | |

If MIDI isn't listed, check the cable, the module's USB mode and its driver setting before changing the design.

## 10. Milestones
Status: M1–M8 and G1–G2 are built and tested in headless Chrome with a simulated kit, pad and screen tap. M0 is still open, so nothing is proven on hardware. Also unproven: Bluetooth detection (Android Chrome may not name audio outputs), hi-hat pedal position (CC 4 is ignored) and the tabletop layout.

| # | Milestone | Done when |
|---|---|---|
| M0 | Feasibility page | §9 filled from the real phone and kit |
| M1 | App skeleton, deploy, catalog loader, navigation | Installs and lists all lessons on both screens |
| M2 | Audio and MIDI engines, metronome, pad map, calibration | Usable for practice |
| M3 | Lessons, grids, playback, progress, quizzes | F lessons work end to end |
| M4 | Timing grader and tempo ladder | `timing` lessons gradable on kit and pad |
| M5 | Today queue and reviews | Daily loop works |
| M6 | Groove and fill grader | `groove` lessons gradable |
| M7 | Dynamics and gap click | All graded types work |
| M8 | Songs and song view | Practice any song's form |
| G1–G2 | Arcade (see 07) | |

Tests: Vitest for rules and graders with synthetic hit streams; headless Chrome end to end with a `?sim` MIDI and mic source.
