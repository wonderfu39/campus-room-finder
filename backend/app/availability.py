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
        (
            r
            for r in rooms
            if affected and r["id"] != room["id"] and covers(r, switch_at, plan["end"])
        ),
        key=lambda r: (abs(r["floor"] - room["floor"]), r["id"]),
    )
    return {
        **plan,
        "status": "affected" if affected else "following",
        "switch_at": switch_at if affected else None,
        "alternatives": [r["id"] for r in alternatives],
    }


def clock_text(minute):
    return f"{minute // 60:02d}:{minute % 60:02d}"


def split_routes(rooms, start, end, walk=5):
    """Rank one-switch routes. The five-minute walk is shown separately from study time."""
    if any(covers(room, start, end) for room in rooms):
        return []
    routes = []
    for first in rooms:
        until = free_until(first, start)
        if until is None:
            continue
        # Leave early enough to walk and study at least one minute in the second room.
        departure = min(until, end - walk - 1)
        if departure <= start:
            continue
        arrival = departure + walk
        for second in rooms:
            if first["id"] == second["id"] or not covers(second, arrival, end):
                continue
            routes.append(
                {
                    "first": first["id"],
                    "second": second["id"],
                    "switch_at": departure,
                    "arrival_at": arrival,
                    "start": start,
                    "end": end,
                    "walk_minutes": walk,
                    "floor_distance": abs(first["floor"] - second["floor"]),
                }
            )
    return sorted(
        routes,
        key=lambda r: (r["floor_distance"], -r["switch_at"], r["first"], r["second"]),
    )
