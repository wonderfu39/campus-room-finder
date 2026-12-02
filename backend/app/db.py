import os
from pathlib import Path

import psycopg
from psycopg.rows import dict_row

HERE = Path(__file__).parent


def connect():
    return psycopg.connect(
        os.environ["DATABASE_URL"], row_factory=dict_row, connect_timeout=8
    )


def initialize():
    with connect() as conn:
        conn.execute("SELECT pg_advisory_xact_lock(8165305)")
        conn.execute((HERE / "schema.sql").read_text())
        seeded = conn.execute(
            "INSERT INTO seed_versions VALUES ('demo-1') ON CONFLICT DO NOTHING RETURNING version"
        ).fetchone()
        if seeded:
            conn.execute((HERE / "seed.sql").read_text())


def rooms_with_slots(conn):
    rooms = conn.execute("SELECT * FROM rooms ORDER BY id").fetchall()
    indexed = {room["id"]: room for room in rooms}
    for room in rooms:
        room["slots"] = []
    slots = conn.execute(
        'SELECT id,room_id,title,start_min AS start,end_min AS "end",kind '
        "FROM occupancies ORDER BY room_id,start_min"
    ).fetchall()
    for slot in slots:
        indexed[slot.pop("room_id")]["slots"].append(slot)
    return rooms


def invalidate(conn):
    # The row lock ensures revision order follows commit order across writers.
    conn.execute("UPDATE board_revision SET revision=revision+1 WHERE singleton")
