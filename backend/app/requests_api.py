from fastapi import APIRouter, Depends, HTTPException

from . import auth
from .db import connect, invalidate
from .models import Occupancy
from .service import insert_slot, lock_room

router = APIRouter()
Actor = Depends(auth.actor)
FIELDS = 'id,owner,room_id,title,start_min AS start,end_min AS "end",status'


def validate_window(conn, data):
    room = lock_room(conn, data.room_id)
    if not room["opens"] <= data.start < data.end <= room["closes"]:
        raise HTTPException(422, "申请时段超出教室开放时间")


@router.get("/requests")
def requests(user=Actor):
    if user["role"] not in {"admin", "club"}:
        raise HTTPException(403, "请使用借用人或管理员账号")
    with connect() as conn:
        if user["role"] == "club":
            return conn.execute(
                f"SELECT {FIELDS} FROM borrow_requests WHERE owner=%s ORDER BY id DESC",
                (user["username"],),
            ).fetchall()
        return conn.execute(
            f"SELECT {FIELDS} FROM borrow_requests ORDER BY id DESC"
        ).fetchall()


@router.post("/requests", status_code=201)
def submit(data: Occupancy, user=Actor):
    auth.require(user, "club")
    with connect() as conn:
        validate_window(conn, data)
        row = conn.execute(
            "INSERT INTO borrow_requests(owner,room_id,title,start_min,end_min) VALUES (%s,%s,%s,%s,%s) "
            f"RETURNING {FIELDS}",
            (user["username"], data.room_id, data.title, data.start, data.end),
        ).fetchone()
        invalidate(conn)
        return row


@router.patch("/requests/{request_id}")
def revise(request_id: int, data: Occupancy, user=Actor):
    auth.require(user, "club")
    with connect() as conn:
        row = conn.execute(
            "SELECT status FROM borrow_requests WHERE id=%s AND owner=%s FOR UPDATE",
            (request_id, user["username"]),
        ).fetchone()
        if not row:
            raise HTTPException(404, "借用申请不存在")
        if row["status"] != "pending":
            raise HTTPException(409, "只有待审批申请可改期")
        validate_window(conn, data)
        updated = conn.execute(
            "UPDATE borrow_requests SET room_id=%s,title=%s,start_min=%s,end_min=%s WHERE id=%s "
            f"RETURNING {FIELDS}",
            (data.room_id, data.title, data.start, data.end, request_id),
        ).fetchone()
        invalidate(conn)
        return updated


@router.post("/requests/{request_id}/approve")
def approve(request_id: int, user=Actor):
    auth.require(user, "admin")
    with connect() as conn:
        row = conn.execute(
            f"SELECT {FIELDS} FROM borrow_requests WHERE id=%s FOR UPDATE",
            (request_id,),
        ).fetchone()
        if not row:
            raise HTTPException(404, "借用申请不存在")
        if row["status"] == "approved":
            return row
        if row["status"] != "pending":
            raise HTTPException(409, "已撤销的申请无法批准")
        slot = insert_slot(conn, Occupancy.model_validate(row))
        return conn.execute(
            f"UPDATE borrow_requests SET status='approved',slot_id=%s WHERE id=%s RETURNING {FIELDS}",
            (slot["id"], request_id),
        ).fetchone()
