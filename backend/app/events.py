"""SSE invalidates views; the database inbox and board are the authoritative snapshots."""

import asyncio
import logging
from contextlib import suppress

import psycopg
from fastapi import APIRouter, Depends, Request
from fastapi.responses import StreamingResponse

from .auth import actor
from .db import connect

router = APIRouter()
Actor = Depends(actor)
log = logging.getLogger(__name__)


def read_revision():
    with connect() as conn:
        return conn.execute(
            "SELECT revision FROM board_revision WHERE singleton"
        ).fetchone()["revision"]


class RevisionFeed:
    def __init__(self):
        self.revision = read_revision()
        self.condition = asyncio.Condition()
        self.task = asyncio.create_task(self.watch())

    async def watch(self):
        while True:
            await asyncio.sleep(0.5)
            try:
                revision = await asyncio.to_thread(read_revision)
            except psycopg.OperationalError:
                log.warning("Waiting for database to recover")
                continue
            if revision != self.revision:
                async with self.condition:
                    self.revision = revision
                    self.condition.notify_all()

    async def close(self):
        self.task.cancel()
        with suppress(asyncio.CancelledError):
            await self.task

    async def stream(self, last_seen):
        while True:
            try:
                async with self.condition:
                    await asyncio.wait_for(
                        self.condition.wait_for(
                            lambda seen=last_seen: str(self.revision) != seen
                        ),
                        12,
                    )
                    last_seen = str(self.revision)
            except TimeoutError:
                yield ": keepalive\n\n"
                continue
            yield f'id: {last_seen}\nevent: change\ndata: {{"revision":{last_seen}}}\n\n'


@router.get("/events")
async def events(request: Request, user=Actor):
    feed = request.app.state.feed
    return StreamingResponse(
        feed.stream(request.headers.get("last-event-id")),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"},
    )
