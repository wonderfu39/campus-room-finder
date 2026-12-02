from hashlib import sha256
from hmac import compare_digest
from secrets import token_urlsafe

from fastapi import APIRouter, Cookie, HTTPException, Response
from pydantic import BaseModel, Field

from .db import connect

router = APIRouter()
ROLES = {
    "student": "student",
    "admin": "admin",
    "admin2": "admin",
    "club": "club",
    "club2": "club",
}
ROLES.update({f"student{i}": "student" for i in range(1, 31)})


class Login(BaseModel):
    username: str = Field(max_length=80)
    password: str = Field(max_length=128)


def fingerprint(token):
    return sha256(token.encode()).hexdigest()


def actor(room_session: str = Cookie(default="")):
    with connect() as conn:
        row = conn.execute(
            "SELECT username FROM sessions WHERE token_hash=%s AND expires_at > now()",
            (fingerprint(room_session),),
        ).fetchone()
    if not row or row["username"] not in ROLES:
        raise HTTPException(401, "请先登录演示账号")
    return {**row, "role": ROLES[row["username"]]}


def require(user, role):
    if user["role"] != role:
        raise HTTPException(403, "当前角色没有此操作权限")


@router.post("/session")
def login(data: Login, response: Response, room_session: str = Cookie(default="")):
    if data.username not in ROLES or not compare_digest(
        data.password.encode(), b"roomdemo"
    ):
        raise HTTPException(401, "演示账号或密码错误")
    token = token_urlsafe(32)
    with connect() as conn:
        conn.execute(
            "DELETE FROM sessions WHERE expires_at<=now() OR token_hash=%s",
            (fingerprint(room_session),),
        )
        conn.execute(
            "INSERT INTO sessions(token_hash,username) VALUES (%s,%s)",
            (fingerprint(token), data.username),
        )
    response.set_cookie(
        "room_session", token, max_age=86400, httponly=True, samesite="strict", path="/"
    )
    return {"username": data.username, "role": ROLES[data.username]}


@router.get("/session")
def session(room_session: str = Cookie(default="")):
    return actor(room_session)


@router.delete("/session")
def logout(response: Response, room_session: str = Cookie(default="")):
    with connect() as conn:
        conn.execute(
            "DELETE FROM sessions WHERE token_hash=%s", (fingerprint(room_session),)
        )
    response.delete_cookie("room_session", path="/")
    return {"ok": True}
