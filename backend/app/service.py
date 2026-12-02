from fastapi import HTTPException
from psycopg.errors import ExclusionViolation

from .availability import clock_text
from .db import invalidate


def lock_room(conn, room_id, exclusive=False):
    mode = "UPDATE" if exclusive else "SHARE"
    room = conn.execute(
        f"SELECT * FROM rooms WHERE id=%s FOR {mode}", (room_id,)
    ).fetchone()
    if not room:
        raise HTTPException(404, "教室不存在")
    return room


def conflicts(conn, room_id, start, end):
    return conn.execute(
        'SELECT room_id,title,greatest(start_min,%s) AS start,least(end_min,%s) AS "end" '
        "FROM occupancies WHERE room_id=%s AND start_min<%s AND end_min>%s ORDER BY start_min LIMIT 1",
        (start, end, room_id, end, start),
    ).fetchone()


def insert_slot(conn, data):
    room = lock_room(conn, data.room_id, exclusive=True)
    if not room["opens"] <= data.start < data.end <= room["closes"]:
        raise HTTPException(422, "时段超出教室开放时间")
    try:
        # A savepoint leaves the outer transaction usable for inspecting the conflicting range.
        with conn.transaction():
            slot = conn.execute(
                "INSERT INTO occupancies(room_id,title,start_min,end_min,kind) "
                "VALUES (%s,%s,%s,%s,'temporary') RETURNING id",
                (data.room_id, data.title, data.start, data.end),
            ).fetchone()
    except ExclusionViolation:
        collision = conflicts(conn, data.room_id, data.start, data.end)
        raise HTTPException(
            409, {"message": "同一教室已有重叠安排", **(collision or {})}
        ) from None
    message = f"{data.room_id} 将于 {clock_text(data.start)} 开始「{data.title}」，请查看换室建议。"
    # Snapshot recipients when the schedule changes. A delayed worker must not notify later followers.
    conn.execute(
        "INSERT INTO outbox(room_id,message,recipients) "
        "SELECT %s,%s,COALESCE(jsonb_agg(jsonb_build_object('owner',owner,'plan_id',id)),'[]'::jsonb) "
        "FROM plans WHERE room_id=%s AND start_min<%s AND end_min>%s",
        (data.room_id, message, data.room_id, data.end, data.start),
    )
    invalidate(conn)
    return slot
