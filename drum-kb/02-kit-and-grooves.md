# Kit, Notation and Grooves

## Voices
Logical voices and default MIDI notes are in `catalog/voices.json`. The player remaps by hitting each pad (hi-hat openness may also arrive as a controller message, often CC 4).

## Grid notation
One row per voice, one character per slot: `x` hit, `X` accent, `g` ghost, `.` rest. `subdivision` is the note value of a slot (8 = eighths). In 4/4 eighths a bar reads `1 & 2 & 3 & 4 &`.

## Velocity bands (starting guesses, calibrate per kit)
| Level | MIDI velocity |
|---|---|
| Ghost | 1–45 |
| Normal | 46–100 |
| Accent | 101–127 |

Calibration records the player's own soft, medium and hard hits per pad and sets the bands from those.

## Groove library
See `catalog/grooves.json` and `catalog/fills.json`. Working order: steady hats and backbeat, then kick placement, then moving the right hand (ride, floor tom), then subdividing.

## Common fixes
| Problem | Fix |
|---|---|
| Kick and hat flam | Slow down; listen for one sound |
| Snare creeps loud on ghosts | Lower stick height for ghost notes |
| Rushing into the chorus | Count the last verse bar out loud |
| Late after fills | Shorten the fill before speeding it up |
