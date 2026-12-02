def free_until(room, start):
    """End of the free half-open interval containing start, or None if occupied."""
    if not room["opens"] <= start < room["closes"]:
        return None
    for slot in room["slots"]:
        if slot["start"] <= start < slot["end"]:
            return None
        if slot["start"] > start:
            return slot["start"]
    return room["closes"]


def covers(room, start, end):
    until = free_until(room, start)
    return until is not None and until >= end


def describe_plan(plan, rooms):
    room = next(r for r in rooms if r["id"] == plan["room_id"])
    until = free_until(room, plan["start"])
    switch_at = plan["start"] if until is None else until
    affected = switch_at < plan["end"]
    alternatives = sorted(
        (r for r in rooms if affected and r["id"] != room["id"] and covers(r, switch_at, plan["end"])),
        key=lambda r: (abs(r["floor"] - room["floor"]), r["id"]),
    )
    return {**plan, "status": "affected" if affected else "following",
            "switch_at": switch_at if affected else None,
            "alternatives": [r["id"] for r in alternatives]}


def clock_text(minute):
    return f"{minute // 60:02d}:{minute % 60:02d}"
