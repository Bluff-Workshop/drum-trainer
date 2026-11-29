#!/usr/bin/env python3
"""Build song_outlines.json (drum view) from source/song_facts.json plus DRUM_NOTES.
Usage: python3 build_song_outlines.py [outdir]. Run build_catalog.py first.
Facts only: no lyrics, melodies, signature parts or transcribed recorded drum parts.
"""
import json, sys, pathlib

here = pathlib.Path(__file__).parent

# Practice suggestions per song id, in our own words. These are arranging ideas,
# NOT transcriptions of a recording.
#   {"MS_x": {"sections": {"Verse": {"groove": "GR_floor_build", "energy": 3}}, "practice_for": ["G.06"]}}
DRUM_NOTES = {}

def default_lessons(meter, bpm):
    if meter in ("6/8", "3/4"): return ["T.06", "G.09"]
    if bpm is None: return ["G.01"]
    if bpm >= 105: return ["G.03", "D.02"]
    if bpm < 70: return ["T.03", "G.06"]
    return ["G.02", "D.02"]

# Starting suggestions by section name, from our own dynamics map (05-worship-drumming.md). Generic arranging
# ideas, the same for every song; nothing is taken from a recording. First matching word wins.
DEFAULTS = [("pre-chorus", 5, "GR_eighth_rock"), ("verse/chorus", 5, "GR_eighth_rock"), ("chorus", 8, "GR_ride_chorus"),
            ("refrain", 7, "GR_ride_chorus"), ("bridge", 5, "GR_tom_groove"), ("channel", 5, "GR_eighth_rock"),
            ("instrumental", 5, "GR_eighth_rock"), ("intro", 2, None), ("verse", 3, "GR_floor_build")]

def default_section(name, meter):
    for word, energy, groove in DEFAULTS:
        if word in name.lower():
            if groove and meter in ("6/8", "3/4"): groove = "GR_six_eight" if meter == "6/8" else "GR_three_four"
            if word == "verse" and name.lower() != "verse" and "(a)" not in name.lower(): energy = 4
            return {"energy": energy, **({"groove": groove} if groove else {})}
    return {}

def main():
    out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ".")
    facts = json.loads((here / "source" / "song_facts.json").read_text())
    lessons = {l["id"] for l in json.loads((out / "lessons.json").read_text())}
    grooves = {g["id"] for g in json.loads((out / "grooves.json").read_text())}
    errors, ids = [], [s["id"] for s in facts]
    if len(ids) != len(set(ids)): errors.append("duplicate song id")
    for k in DRUM_NOTES:
        if k not in ids: errors.append(f"DRUM_NOTES: unknown song {k}")
    songs = []
    for s in facts:
        n = DRUM_NOTES.get(s["id"], {})
        secs = []
        for name, v in n.get("sections", {}).items():
            if name not in s["sections"]: errors.append(f"{s['id']}: unknown section {name}")
            if v.get("groove") not in grooves | {None}: errors.append(f"{s['id']}: unknown groove {v.get('groove')}")
            if not 0 <= v.get("energy", 0) <= 10: errors.append(f"{s['id']}: energy out of range")
        for name in s["sections"]:
            secs.append({"name": name, **default_section(name, s["meter"]), **n.get("sections", {}).get(name, {})})
        practice = n.get("practice_for") or default_lessons(s["meter"], s["bpm"])
        errors += [f"{s['id']}: unknown lesson {p}" for p in practice if p not in lessons]
        songs.append({**s, "sections": secs, "practice_for": practice, "reviewed": s["id"] in DRUM_NOTES})
    if errors:
        print("\n".join(errors)); sys.exit(1)
    (out / "song_outlines.json").write_text(json.dumps(songs, indent=1, ensure_ascii=False) + "\n")
    print(f"OK: {len(songs)} songs ({sum(s['weekly_pool'] for s in songs)} in weekly pool, "
          f"{sum(s['reviewed'] for s in songs)} with drum notes)")

if __name__ == "__main__":
    main()
