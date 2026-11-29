#!/usr/bin/env python3
"""Build and check the drum catalog. Usage: python3 build_catalog.py [outdir]

This file is the source of truth. Never hand-edit the generated JSON.
Nothing is written unless every check passes.
"""
import json, sys, pathlib

errors = []
def check(ok, msg):
    if not ok:
        errors.append(msg)

# Logical voices and their default notes (General MIDI plus common e-kit extras).
# Kits differ, so the app lets the player remap by hitting each pad.
VOICES = {
    "kick":      {"limb": "foot", "notes": [36, 35]},
    "snare":     {"limb": "hand", "notes": [38, 40]},
    "rim":       {"limb": "hand", "notes": [37]},
    "hh_closed": {"limb": "hand", "notes": [42, 22]},
    "hh_open":   {"limb": "hand", "notes": [46, 26]},
    "hh_pedal":  {"limb": "foot", "notes": [44]},
    "tom_high":  {"limb": "hand", "notes": [48, 50]},
    "tom_mid":   {"limb": "hand", "notes": [45, 47]},
    "tom_floor": {"limb": "hand", "notes": [43, 58, 41]},
    "crash":     {"limb": "hand", "notes": [49, 55, 57, 52]},
    "ride":      {"limb": "hand", "notes": [51, 59]},
    "ride_bell": {"limb": "hand", "notes": [53]},
}

TRACKS = [
    {"id": "F", "name": "Setup & Reading", "order": 1},
    {"id": "T", "name": "Time", "order": 2},
    {"id": "R", "name": "Rudiments & Hands", "order": 3},
    {"id": "G", "name": "Grooves", "order": 4},
    {"id": "D", "name": "Fills & Dynamics", "order": 5},
    {"id": "W", "name": "Worship Application", "order": 6},
]

# ---- Rudiments: R/L strokes; lowercase = grace note before the next stroke.
# '>' before a stroke = accent. Spaces separate beats for reading only.
def rud(i, name, sticking, subdivision, notes=None):
    d = {"id": i, "name": name, "sticking": sticking, "subdivision": subdivision}
    if notes: d["notes"] = notes
    return d

RUDIMENTS = [
    rud("RU_single_stroke", "Single stroke roll", "RLRL RLRL", 16),
    rud("RU_double_stroke", "Double stroke open roll", "RRLL RRLL", 16),
    rud("RU_paradiddle", "Single paradiddle", ">RLRR >LRLL", 16),
    rud("RU_double_paradiddle", "Double paradiddle", ">RLRLRR >LRLRLL", 12),
    rud("RU_paradiddle_diddle", "Paradiddle-diddle", ">RLRRLL >RLRRLL", 12),
    rud("RU_five_stroke", "Five stroke roll", "RRLL>R LLRR>L", 16),
    rud("RU_six_stroke", "Six stroke roll", ">RLLRR>L >RLLRR>L", 12),
    rud("RU_seven_stroke", "Seven stroke roll", "RRLLRR>L LLRRLL>R", 16),
    rud("RU_flam", "Flam", "lR rL lR rL", 4),
    rud("RU_flam_tap", "Flam tap", "lRR rLL lRR rLL", 8),
    rud("RU_flam_accent", "Flam accent", "lRLR rLRL", 12),
    rud("RU_flam_paradiddle", "Flam paradiddle", "lRLRR rLRLL", 16),
    rud("RU_drag", "Drag", "llR rrL llR rrL", 4),
    rud("RU_single_drag_tap", "Single drag tap", "llR>L rrL>R", 8),
]

# ---- Grooves and fills: one string per voice, one character per grid slot.
# x hit, X accent, g ghost, . rest
def pat(i, name, meter, subdivision, bpm, lanes, bars=1, notes=None):
    d = {"id": i, "name": name, "meter": meter, "subdivision": subdivision, "bars": bars,
         "bpm": bpm, "lanes": {k: v.replace(" ", "") for k, v in lanes.items()}}
    if notes: d["notes"] = notes
    return d

GROOVES = [
    pat("GR_quarter_rock", "Quarter-note hat rock beat", "4/4", 8, 90,
        {"hh_closed": "x.x. x.x.", "snare": "..X. ..X.", "kick": "x... x..."}),
    pat("GR_eighth_rock", "Eighth-note rock beat", "4/4", 8, 90,
        {"hh_closed": "xxxx xxxx", "snare": "..X. ..X.", "kick": "x... x..."}),
    pat("GR_push_kick", "Eighth rock with the 'and of 3' kick", "4/4", 8, 76,
        {"hh_closed": "xxxx xxxx", "snare": "..X. ..X.", "kick": "x... xx.."}),
    pat("GR_four_floor", "Four on the floor", "4/4", 8, 120,
        {"hh_closed": ".x.x .x.x", "snare": "..X. ..X.", "kick": "x.x. x.x."}),
    pat("GR_floor_build", "Floor tom verse pulse", "4/4", 8, 72,
        {"tom_floor": "xxxx xxxx", "rim": "..x. ..x.", "kick": "x... x..."}),
    pat("GR_tom_groove", "Ambient tom groove", "4/4", 16, 72,
        {"tom_floor": "x.x. .x.x x.x. .x..", "tom_mid": ".... x... .... x.x.",
         "kick": "x... .... x... ...."}),
    pat("GR_ride_chorus", "Ride chorus", "4/4", 8, 76,
        {"ride": "xxxx xxxx", "snare": "..X. ..X.", "kick": "x..x x..."}),
    pat("GR_halftime", "Half-time feel", "4/4", 8, 72,
        {"hh_closed": "xxxx xxxx", "snare": ".... X...", "kick": "x... ...x"}),
    pat("GR_sixteenth", "Sixteenth-note hat groove", "4/4", 16, 72,
        {"hh_closed": "XxXx XxXx XxXx XxXx", "snare": ".... X... .... X...",
         "kick": "x... .... x.x. ...."}),
    pat("GR_ghost", "Backbeat with ghost notes", "4/4", 16, 80,
        {"hh_closed": "x.x. x.x. x.x. x.x.", "snare": ".... X..g .g.. X..g",
         "kick": "x... .... ..x. ...."}),
    pat("GR_six_eight", "6/8 worship beat", "6/8", 8, 58,
        {"hh_closed": "xxx xxx", "snare": "... X..", "kick": "x.. ..."},
        notes="BPM counts the dotted quarter."),
    pat("GR_three_four", "3/4 hymn beat", "3/4", 8, 90,
        {"hh_closed": "xx xx xx", "snare": ".. x. x.", "kick": "x. .. .."}),
]

FILLS = [
    pat("FL_beat4_snare", "One-beat snare fill", "4/4", 16, 80,
        {"hh_closed": "x.x. x.x. x.x. ....", "snare": ".... X... .... xxxx",
         "kick": "x... .... x... ...."}),
    pat("FL_two_beat_toms", "Two-beat tom fill", "4/4", 16, 76,
        {"hh_closed": "x.x. x.x. .... ....", "snare": ".... X... xxxx ....",
         "tom_high": ".... .... .... xx..", "tom_floor": ".... .... .... ..xx",
         "kick": "x... .... .... ...."}),
    pat("FL_full_bar", "One-bar descending fill", "4/4", 16, 72,
        {"snare": "xxxx .... .... ....", "tom_high": ".... xxxx .... ....",
         "tom_mid": ".... .... xxxx ....", "tom_floor": ".... .... .... xxxx",
         "kick": "x... x... x... x..."}),
    pat("FL_floor_build", "Two-bar snare and floor build", "4/4", 8, 72,
        {"snare": "x.x. x.x. xxxx XXXX", "tom_floor": "x.x. x.x. xxxx XXXX",
         "kick": "x.x. x.x. x.x. x.x."}, bars=2,
        notes="Start soft; velocity should rise across both bars."),
    pat("FL_six_eight", "6/8 turnaround fill", "6/8", 8, 58,
        {"hh_closed": "xxx ...", "snare": "... xx.", "tom_floor": "... ..x", "kick": "x.. ..."}),
]

def timing(bpm, sub=8, err=30, bars=8):
    return {"type": "timing", "bpm": bpm, "subdivision": sub, "max_err_ms": err, "bars": bars}
def groove(bpm, err=30, ratio=0.9, bars=8):
    return {"type": "groove", "bpm": bpm, "max_err_ms": err, "note_accuracy": ratio, "bars": bars}
def dyn(bpm, ratio=0.85, bars=8):
    return {"type": "dynamics", "bpm": bpm, "level_accuracy": ratio, "bars": bars}
def gap(bpm, err=25, on=2, off=2, bars=16):
    return {"type": "gap_click", "bpm": bpm, "max_err_ms": err, "bars_on": on, "bars_off": off, "bars": bars}
QUIZ = {"type": "quiz", "score": 0.9}
SELF = {"type": "self_check"}

def L(i, title, prereqs, pc, rudiments=(), grooves=(), fills=(), quizzes=()):
    assets = {k: list(v) for k, v in [("rudiments", rudiments), ("grooves", grooves),
              ("fills", fills), ("quizzes", quizzes)] if v}
    return {"id": i, "track": i.split(".")[0], "title": title, "prereqs": list(prereqs),
            "pass_criteria": pc, "assets": assets, "content": f"content/{i}.md",
            "review_days": [1, 3, 7, 14, 30]}

LESSONS = [
    L("F.01", "Kit setup, grip and posture", [], SELF),
    L("F.02", "Pad mapping and latency calibration", ["F.01"], SELF),
    L("F.03", "Reading drum notation and grids", [], QUIZ, quizzes=["Q_voices"]),
    L("F.04", "Counting 8ths, 16ths, triplets and 6/8", ["F.03"], QUIZ, quizzes=["Q_counting"]),

    L("T.01", "Locking quarters and eighths to the click", ["F.02"], timing(80, 8, 30)),
    L("T.02", "Sixteenth accuracy", ["T.01"], timing(80, 16, 25)),
    L("T.03", "Slow-tempo control", ["T.01"], timing(60, 8, 25)),
    L("T.04", "Gap click: two bars on, two off", ["T.02"], gap(76)),
    L("T.05", "Gap click: one bar on, three off", ["T.04"], gap(76, 25, 1, 3)),
    L("T.06", "6/8 and 3/4 time", ["F.04", "T.01"], groove(58), grooves=["GR_six_eight"]),

    L("R.01", "Single strokes: evenness and endurance", ["T.01"], timing(90, 16, 25), rudiments=["RU_single_stroke"]),
    L("R.02", "Double strokes", ["R.01"], timing(80, 16, 25), rudiments=["RU_double_stroke"]),
    L("R.03", "Paradiddles", ["R.02"], timing(80, 16, 25), rudiments=["RU_paradiddle"]),
    L("R.04", "Five, six and seven stroke rolls", ["R.02"], timing(76, 16, 30),
      rudiments=["RU_five_stroke", "RU_six_stroke", "RU_seven_stroke"]),
    L("R.05", "Flams", ["R.01"], SELF, rudiments=["RU_flam", "RU_flam_tap", "RU_flam_accent"]),
    L("R.06", "Drags", ["R.05"], SELF, rudiments=["RU_drag", "RU_single_drag_tap"]),
    L("R.07", "Paradiddle family", ["R.03", "R.05"], timing(76, 12, 30),
      rudiments=["RU_double_paradiddle", "RU_paradiddle_diddle", "RU_flam_paradiddle"]),
    L("R.08", "Accents and taps", ["R.01"], dyn(80), rudiments=["RU_paradiddle"]),

    L("G.01", "Money beat, cleaned up", ["T.01"], groove(90, 25, 0.95), grooves=["GR_quarter_rock", "GR_eighth_rock"]),
    L("G.02", "Kick placement: the push", ["G.01"], groove(76), grooves=["GR_push_kick"]),
    L("G.03", "Four on the floor", ["G.01"], groove(120), grooves=["GR_four_floor"]),
    L("G.04", "Ride and crash choruses", ["G.02"], groove(76), grooves=["GR_ride_chorus"]),
    L("G.05", "Half-time", ["G.02"], groove(72), grooves=["GR_halftime"]),
    L("G.06", "Floor tom and rim verses", ["G.01"], groove(72), grooves=["GR_floor_build"]),
    L("G.07", "Ambient tom grooves", ["G.06", "T.02"], groove(72), grooves=["GR_tom_groove"]),
    L("G.08", "Sixteenth-note hats", ["G.02", "T.02"], groove(72, 25), grooves=["GR_sixteenth"]),
    L("G.09", "6/8 and 3/4 grooves", ["T.06", "G.01"], groove(90), grooves=["GR_three_four", "GR_six_eight"]),

    L("D.01", "Ghost notes and backbeat contrast", ["G.08", "R.08"], dyn(80), grooves=["GR_ghost"]),
    L("D.02", "Short fills that land on one", ["G.01"], groove(80, 30, 0.9), fills=["FL_beat4_snare"]),
    L("D.03", "Two-beat fills", ["D.02", "T.02"], groove(76), fills=["FL_two_beat_toms"]),
    L("D.04", "Full-bar fills", ["D.03"], groove(72), fills=["FL_full_bar"]),
    L("D.05", "Builds", ["D.02", "G.06"], dyn(72, 0.85, 8), fills=["FL_floor_build"]),
    L("D.06", "6/8 fills", ["G.09", "D.02"], groove(58), fills=["FL_six_eight"]),
    L("D.07", "Cymbal swells and quiet playing", ["F.01"], SELF),

    L("W.01", "Song dynamics map", ["G.01"], QUIZ, quizzes=["Q_dynamics"]),
    L("W.02", "Playing with tracks, click and cues", ["T.04"], SELF),
    L("W.03", "Verse to chorus transitions", ["D.02", "G.04", "W.01"], SELF),
    L("W.04", "Leading a build through the bridge", ["D.05", "W.03"], dyn(72, 0.85, 16), fills=["FL_floor_build"]),
    L("W.05", "Playing less: space under a quiet set", ["G.06", "W.01"], SELF),
]

QUIZZES = [
    {"id": "Q_voices", "lesson": "F.03", "type": "generated", "prompt": "Which drum or cymbal is this?", "params": {"voices": list(VOICES)}},
    {"id": "Q_counting", "lesson": "F.04", "type": "generated", "prompt": "Where in the count does this hit land?", "params": {"subdivisions": [8, 12, 16], "meters": ["4/4", "3/4", "6/8"]}},
    {"id": "Q_dynamics", "lesson": "W.01", "type": "generated", "prompt": "What should the kit be doing in this section?", "params": {"sections": ["Intro", "Verse", "Pre-Chorus", "Chorus", "Bridge", "Tag"]}},
]

GAMES = [
    {"id": "G_pocket", "name": "In the Pocket", "blurb": "Stay on the click. The meter shows early or late.", "unlock_lesson": "T.01", "input": ["midi", "mic"]},
    {"id": "G_vanishing_click", "name": "Vanishing Click", "blurb": "The click drops out for longer each round. Land on one.", "unlock_lesson": "T.04", "input": ["midi", "mic"]},
    {"id": "G_pad_echo", "name": "Pad Echo", "blurb": "Hear a rhythm, play it back.", "unlock_lesson": "F.04", "input": ["midi", "mic", "tap"]},
    {"id": "G_groove_lock", "name": "Groove Lock", "blurb": "Hold a groove while the scoring gets tighter.", "unlock_lesson": "G.01", "input": ["midi"]},
    {"id": "G_fill_and_land", "name": "Fill and Land", "blurb": "Play the fill and hit the crash on one.", "unlock_lesson": "D.02", "input": ["midi"]},
    {"id": "G_velocity", "name": "Soft to Loud", "blurb": "Match the dynamic curve.", "unlock_lesson": "R.08", "input": ["midi"]},
    {"id": "G_song_run", "name": "Song Run", "blurb": "Play a whole song's form at tempo.", "unlock_lesson": "W.03", "input": ["midi"]},
]

# ---------------- checks ----------------
SYMBOLS = set("xXg.")
def beats(meter):
    n, d = map(int, meter.split("/")); return n, d

def check_pattern(p):
    n, d = beats(p["meter"])
    sub = p["subdivision"]          # note value of one grid slot
    check(n * sub % d == 0, f"{p['id']}: grid doesn't fit meter")
    slots = n * sub // d * p["bars"]
    for v, s in p["lanes"].items():
        check(v in VOICES, f"{p['id']}: unknown voice {v}")
        check(len(s) == slots, f"{p['id']}: {v} has {len(s)} slots, expected {slots}")
        check(set(s) <= SYMBOLS, f"{p['id']}: bad symbol in {v}")
    check(any(set(s) - {"."} for s in p["lanes"].values()), f"{p['id']}: empty")
    for i in range(slots):
        hands = [v for v, s in p["lanes"].items() if i < len(s) and s[i] != "." and VOICES.get(v, {}).get("limb") == "hand"]
        check(len(hands) <= 2, f"{p['id']}: {len(hands)} hand voices at slot {i}: {hands}")
        check(not ({"hh_closed", "hh_open"} <= set(hands)), f"{p['id']}: hi-hat open and closed at slot {i}")

def check_all():
    for name, items in [("lesson", LESSONS), ("rudiment", RUDIMENTS), ("pattern", GROOVES + FILLS), ("quiz", QUIZZES), ("game", GAMES)]:
        ids = [x["id"] for x in items]
        check(len(ids) == len(set(ids)), f"duplicate {name} id")
    notes = [n for v in VOICES.values() for n in v["notes"]]
    check(len(notes) == len(set(notes)), "a MIDI note maps to two voices")
    for r in RUDIMENTS:
        s = r["sticking"]
        check(set(s) <= set("RLrl> "), f"{r['id']}: bad sticking")
        check(r["subdivision"] in (4, 8, 12, 16), f"{r['id']}: bad subdivision")
    for p in GROOVES + FILLS:
        check_pattern(p)
    by_id = {l["id"]: l for l in LESSONS}
    tracks = {t["id"] for t in TRACKS}
    refs = {"rudiments": {x["id"] for x in RUDIMENTS}, "grooves": {x["id"] for x in GROOVES},
            "fills": {x["id"] for x in FILLS}, "quizzes": {x["id"] for x in QUIZZES}}
    patterns = {p["id"]: p for p in GROOVES + FILLS}
    for l in LESSONS:
        check(l["track"] in tracks, f"{l['id']}: unknown track")
        for p in l["prereqs"]:
            check(p in by_id, f"{l['id']}: unknown prereq {p}")
        for k, v in l["assets"].items():
            for a in v:
                check(a in refs[k], f"{l['id']}: unknown {k} {a}")
        pc = l["pass_criteria"]
        if pc["type"] == "quiz":
            check(bool(l["assets"].get("quizzes")), f"{l['id']}: quiz lesson without quiz")
        if pc["type"] in ("groove", "dynamics"):
            ids = l["assets"].get("grooves", []) + l["assets"].get("fills", []) + l["assets"].get("rudiments", [])
            check(bool(ids), f"{l['id']}: nothing to grade")
            # at least one asset must carry the pass tempo (or the lesson grades a rudiment)
            bpms = [patterns[a]["bpm"] for a in ids if a in patterns]
            check(not bpms or pc["bpm"] in bpms, f"{l['id']}: pass bpm {pc['bpm']} matches no pattern {bpms}")
        if pc["type"] == "gap_click":
            check(pc["bars"] % (pc["bars_on"] + pc["bars_off"]) == 0, f"{l['id']}: bars don't divide into gap cycles")
    state = {}
    def visit(i):
        if state.get(i) == 1: errors.append(f"prerequisite cycle at {i}"); return
        if state.get(i) == 2 or i not in by_id: return
        state[i] = 1
        for p in by_id[i]["prereqs"]: visit(p)
        state[i] = 2
    for i in by_id: visit(i)
    for q in QUIZZES:
        check(q["lesson"] in by_id, f"{q['id']}: unknown lesson")
    for g in GAMES:
        check(g["unlock_lesson"] in by_id, f"{g['id']}: unknown lesson")

def main():
    out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ".")
    check_all()
    if errors:
        print("\n".join(errors)); sys.exit(1)
    files = {"voices": VOICES, "tracks": TRACKS, "lessons": LESSONS, "rudiments": RUDIMENTS,
             "grooves": GROOVES, "fills": FILLS, "quizzes": QUIZZES, "games": GAMES}
    for name, data in files.items():
        (out / f"{name}.json").write_text(json.dumps(data, indent=1) + "\n")
    print("OK:", ", ".join(f"{len(v)} {k}" for k, v in files.items()))

if __name__ == "__main__":
    main()
