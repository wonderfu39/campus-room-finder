"""Durable notification delivery. Run python -m app.worker alongside the API."""

import logging
import time

import psycopg

from .db import connect, initialize, invalidate

log = logging.getLogger(__name__)


def deliver_next(conn):
    """Process one event inside the caller's transaction; a crashed connection rolls back."""
    event = conn.execute(
        "SELECT id,room_id,message,recipients FROM outbox WHERE delivered_at IS NULL "
        "ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED"
    ).fetchone()
    if not event:
        return False
    for recipient in event["recipients"]:
        conn.execute(
            "INSERT INTO notifications(owner,room_id,plan_id,message,event_id) "
            "VALUES (%s,%s,(SELECT id FROM plans WHERE id=%s AND owner=%s),%s,%s) "
            "ON CONFLICT(event_id,owner) DO NOTHING",
            (
                recipient["owner"],
                event["room_id"],
                recipient["plan_id"],
                recipient["owner"],
                event["message"],
                event["id"],
            ),
        )
    conn.execute("UPDATE outbox SET delivered_at=now() WHERE id=%s", (event["id"],))
    if event["recipients"]:
        invalidate(conn)
    return True


def main():
    logging.basicConfig(level=logging.INFO)
    initialize()
    while True:
        try:
            with connect() as conn:
                processed = deliver_next(conn)
        except psycopg.OperationalError:
            log.exception("Notification database unavailable; retrying")
            time.sleep(2)
            continue
        if not processed:
            time.sleep(0.4)


if __name__ == "__main__":
    main()
