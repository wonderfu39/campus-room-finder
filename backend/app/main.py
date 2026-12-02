from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException, Query
from pydantic import BaseModel, Field, field_validator, model_validator

from . import auth
from .availability import covers, describe_plan, free_until
from .db import connect, initialize, rooms_with_slots
from .service import insert_slot, lock_room


@asynccontextmanager
async def lifespan(app):
    initialize()
    yield


app = FastAPI(title="哪间空", version="1.0.0", lifespan=lifespan)
app.include_router(auth.router, prefix="/api")
Actor = Depends(auth.actor)
PLAN_COLS = 'id,room_id,start_min AS start,end_min AS "end"'


class RoomChoice(BaseModel):
    room_id: str = Field(min_length=1, max_length=32)


class Period(RoomChoice):
    start: int = Field(ge=0, lt=1440)
    end: int = Field(gt=0, le=1440)

    @model_validator(mode="after")
    def valid_bounds(self):
        if self.start >= self.end:
            raise ValueError("结束时间须晚于开始时间")
        return self


class Occupancy(Period):
    title: str = Field(min_length=1, max_length=100)

    @field_validator("title")
    @classmethod
    def valid_title(cls, value):
        if not value.strip():
            raise ValueError("请填写用途")
        return value.strip()


@app.get("/api/health")
def health():
    with connect() as conn:
        conn.execute("SELECT 1")
    return {"ok": True, "version": app.version}


@app.get("/api/board")
def board(start: int = Query(840, ge=0, lt=1440), end: int = Query(960, gt=0, le=1440), user=Actor):
    if start >= end:
        raise HTTPException(422, "结束时间须晚于开始时间")
    with connect() as conn:
        conn.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
        rooms = rooms_with_slots(conn)
        plans = conn.execute(f"SELECT {PLAN_COLS} FROM plans WHERE owner=%s", (user["username"],)).fetchall()
        messages = conn.execute(
            "SELECT id,room_id,plan_id,message FROM notifications WHERE owner=%s ORDER BY id DESC",
            (user["username"],),
        ).fetchall()
    for room in rooms:
        room.update(available_until=free_until(room, start), eligible=covers(room, start, end))
    return {"start": start, "end": end, "rooms": rooms, "plans": [describe_plan(p, rooms) for p in plans],
            "notifications": messages, "routes": []}


@app.post("/api/plans", status_code=201)
def follow(data: Period, user=Actor):
    auth.require(user, "student")
    with connect() as conn:
        lock_room(conn, data.room_id)
        rooms = rooms_with_slots(conn)
        room = next(r for r in rooms if r["id"] == data.room_id)
        if not covers(room, data.start, data.end):
            raise HTTPException(409, "该教室不能覆盖完整时段")
        result = conn.execute(
            "INSERT INTO plans(owner,room_id,start_min,end_min) VALUES (%s,%s,%s,%s) "
            "ON CONFLICT(owner) DO UPDATE SET room_id=excluded.room_id,start_min=excluded.start_min,"
            "end_min=excluded.end_min RETURNING id", (user["username"],data.room_id,data.start,data.end)
        ).fetchone()
        return result


@app.post("/api/plans/{plan_id}/switch")
def switch(plan_id: int, data: RoomChoice, user=Actor):
    auth.require(user, "student")
    with connect() as conn:
        lock_room(conn, data.room_id)
        plan = conn.execute(f"SELECT {PLAN_COLS} FROM plans WHERE id=%s AND owner=%s FOR UPDATE",
                            (plan_id,user["username"])).fetchone()
        if not plan:
            raise HTTPException(404, "自习计划不存在")
        details = describe_plan(plan, rooms_with_slots(conn))
        if data.room_id not in details["alternatives"]:
            raise HTTPException(409, "备选安排已变化，请刷新后重试")
        conn.execute("UPDATE plans SET room_id=%s,start_min=%s WHERE id=%s",
                     (data.room_id,details["switch_at"],plan_id))
        return {"id": plan_id}


@app.delete("/api/plans/{plan_id}")
def unfollow(plan_id: int, user=Actor):
    with connect() as conn:
        row = conn.execute("DELETE FROM plans WHERE id=%s AND owner=%s RETURNING id",
                           (plan_id,user["username"])).fetchone()
        if not row:
            raise HTTPException(404, "自习计划不存在")
        return row


@app.post("/api/occupancies", status_code=201)
def book(data: Occupancy, user=Actor):
    auth.require(user,"admin")
    with connect() as conn:
        return insert_slot(conn,data)


@app.delete("/api/occupancies/{slot_id}")
def cancel(slot_id: int, user=Actor):
    auth.require(user,"admin")
    with connect() as conn:
        slot = conn.execute("DELETE FROM occupancies WHERE id=%s AND kind='temporary' RETURNING id",
                            (slot_id,)).fetchone()
        if not slot:
            raise HTTPException(404, "可撤销的临时安排不存在")
        return slot
