"""Export static timeline states using the same availability rules as FastAPI.

Run from web/ with python3 scripts/export_demo.py after editing the sample timetable.
The interactive browser version starts from these rooms. Run the golden checks with
node scripts/check-preview.mjs to compare its live calculations with Python.
"""
from copy import deepcopy
import json
from pathlib import Path
import re
import sys

web = Path(__file__).resolve().parents[1]
backend = web.parent / "backend"
sys.path.insert(0, str(backend))
from app.availability import covers, free_until, split_routes  # noqa: E402

rooms = {str(n): dict(id=str(n), floor=3, opens=480, closes=1320, slots=[]) for n in range(301, 309)}
courses = re.findall(r"\('([0-9]+)','([^']+)',(\d+),(\d+),'course'\)", (backend / "app/seed.sql").read_text())
if not courses:
    raise ValueError("The demonstration schedule is empty")
for number, (room, title, start, end) in enumerate(courses, 1):
    rooms[room]["slots"].append(dict(id=number, title=title, start=int(start), end=int(end), kind="course"))

initial = list(rooms.values())
changed = deepcopy(initial)
r305 = next(room for room in changed if room["id"] == "305")
r305["slots"].insert(0, dict(id=len(courses)+1, title="临时答辩", start=910, end=970, kind="temporary"))

def snapshot(schedule, ends=(960, 1050)):
    timetable = {}
    for minute in range(840, 956, 5):
        for end in ends:
            timetable[f"{minute}-{end}"] = {
                "until": [free_until(room, minute) for room in schedule],
                "eligible": [room["id"] for room in schedule if covers(room, minute, end)],
                "routes": split_routes(schedule, minute, end),
            }
    return {"rooms": schedule, "timetable": timetable}

if __name__ == "__main__":
    # Extended checks include the first 305 class boundary and the next 308 class.
    extended = "--golden" in sys.argv
    ends = (960, 990, 1020, 1050) if extended else (960, 1050)
    samples = [snapshot(initial, ends), snapshot(changed, ends)]
    content = json.dumps(samples, ensure_ascii=False, separators=(",", ":"))
    if extended:
        print(content)
    else:
        (web / "src/demo-day.json").write_text(content + "\n")
