"""Start an isolated database/API and exercise the portfolio release over actual HTTP."""

import argparse
import http.client
import json
import math
import os
import platform
import socket
import subprocess
import sys
import tempfile
import threading
import time
import uuid
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack, contextmanager
from http.cookies import SimpleCookie
from pathlib import Path

import fastapi
import psycopg
from psycopg import sql
from psycopg.conninfo import make_conninfo

BACKEND = Path(__file__).resolve().parents[1]


def check(condition, message):
    if not condition:
        raise AssertionError(message)


@contextmanager
def temporary_db():
    base = os.environ["DATABASE_URL"]
    name = "roomfinder_test_" + uuid.uuid4().hex
    with psycopg.connect(base, autocommit=True) as admin:
        admin.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(name)))
        try:
            yield make_conninfo(base, dbname=name)
        finally:
            admin.execute(
                sql.SQL("DROP DATABASE {} WITH (FORCE)").format(sql.Identifier(name))
            )


def stop(process):
    if process.poll() is None:
        process.terminate()
        try:
            process.wait(timeout=8)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait()


def wait_until(predicate, timeout=18):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if predicate():
            return
        time.sleep(0.12)
    raise TimeoutError("Timed out waiting for test service")


class Client:
    def __init__(self, port):
        self.port = port

    def request(self, method, path, body=None, cookie="", expected=200):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=60)
        started = time.perf_counter()
        try:
            conn.request(
                method,
                "/api" + path,
                None if body is None else json.dumps(body).encode(),
                {"Content-Type": "application/json", "Cookie": cookie},
            )
            response = conn.getresponse()
            result = json.loads(response.read())
            elapsed = (time.perf_counter() - started) * 1000
            if expected is not None:
                check(
                    response.status == expected,
                    f"{method} {path} → {response.status}: {result}",
                )
            return response.status, result, elapsed, response.getheader("Set-Cookie")
        finally:
            conn.close()

    def login(self, username):
        *_, header = self.request(
            "POST", "/session", {"username": username, "password": "roomdemo"}
        )
        session = SimpleCookie(header)["room_session"]
        return "room_session=" + session.value

    def json(self, method, path, cookie, body=None, status=200):
        return self.request(method, path, body, cookie, status)[1]

    def latest_event(self, cookie, last_id=None):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=12)
        try:
            headers = {"Cookie": cookie}
            if last_id is not None:
                headers["Last-Event-ID"] = str(last_id)
            conn.request("GET", "/api/events", headers=headers)
            response = conn.getresponse()
            check(response.status == 200, "SSE connection failed")
            while line := response.readline():
                if line.startswith(b"data: "):
                    return json.loads(line[6:])["revision"]
            raise AssertionError("SSE ended before invalidation")
        finally:
            conn.close()


def batch(count, run):
    gate = threading.Barrier(count, timeout=30)

    def synchronized(index):
        gate.wait()
        return run(index)

    with ThreadPoolExecutor(max_workers=count) as pool:
        return list(pool.map(synchronized, range(count)))


def summary(results):
    times = sorted(row[2] for row in results)
    return {
        "attempts": len(times),
        "statuses": dict(sorted(Counter(row[0] for row in results).items())),
        "p50_ms": round(times[math.ceil(len(times) * 0.5) - 1], 2),
        "p95_ms": round(times[math.ceil(len(times) * 0.95) - 1], 2),
    }


def payload(room, start, end, title="社团活动"):
    return {"room_id": room, "start": start, "end": end, "title": title}


def exercise(api, dsn, env, log, stack):
    admin = [api.login("admin"), api.login("admin2")]
    club = api.login("club")
    students = [api.login(f"student{i}") for i in range(1, 31)]
    outsider = api.login("student")

    def board(cookie):
        return api.json("GET", "/board?start=840&end=960", cookie)

    def apply(data):
        return api.json("POST", "/requests", club, data, 201)["id"]

    def approve(i, cookie=admin[0]):
        return api.request(
            "POST", f"/requests/{i}/approve", cookie=cookie, expected=None
        )

    initial = board(students[0])
    check(
        [r["id"] for r in initial["rooms"] if r["eligible"]] == ["305"],
        "initial recommendation",
    )
    routes = api.json("GET", "/board?start=840&end=1050", outsider)["routes"]
    check(
        routes and all(r["arrival_at"] == r["switch_at"] + 5 for r in routes),
        "two-room route",
    )
    version = api.latest_event(students[0])
    follows = batch(
        30,
        lambda j: api.request(
            "POST", "/plans", payload("305", 840, 960), students[j], 201
        ),
    )
    plan_id = follows[0][1]["id"]
    request_id = apply(payload("305", 910, 960, "临时答辩"))
    check(approve(request_id)[0] == 200, "approval")
    affected = board(students[0])["plans"][0]
    check(
        affected["switch_at"] == 910 and affected["alternatives"] == ["308"],
        "relocation suggestion",
    )

    # Kill a real worker after database writes, before the transaction commits.
    crash = (
        "import os\nfrom app.db import connect\nfrom app.worker import deliver_next\n"
        "with connect() as c:\n assert deliver_next(c)\n os._exit(77)\n"
    )
    run = subprocess.run(
        [sys.executable, "-c", crash],
        check=False,
        cwd=BACKEND,
        env=env,
        stdout=log,
        stderr=log,
    )
    check(run.returncode == 77, "worker fault injection did not execute")
    with psycopg.connect(dsn) as conn:
        check(
            conn.execute("SELECT count(*) FROM notifications").fetchone()[0] == 0,
            "partial worker commit",
        )
    worker = subprocess.Popen(
        [sys.executable, "-m", "app.worker"],
        cwd=BACKEND,
        env=env,
        stdout=log,
        stderr=log,
    )
    stack.callback(stop, worker)
    wait_until(lambda: len(board(students[0])["notifications"]) == 1)
    # Simulate redelivery after a committed attempt, not just retry after rollback.
    with psycopg.connect(dsn) as conn:
        conn.execute(
            "UPDATE outbox SET delivered_at=NULL WHERE delivered_at IS NOT NULL"
        )

    def all_events_delivered():
        with psycopg.connect(dsn) as conn:
            return (
                conn.execute(
                    "SELECT count(*) FROM outbox WHERE delivered_at IS NULL"
                ).fetchone()[0]
                == 0
            )

    wait_until(all_events_delivered)
    check(
        all(len(board(s)["notifications"]) == 1 for s in students),
        "duplicate or missing inbox item",
    )
    check(not board(outsider)["notifications"], "unaffected student received message")
    check(
        api.latest_event(students[0], version) > version,
        "SSE reconnect has no newer revision",
    )
    api.json("POST", f"/plans/{plan_id}/switch", students[0], {"room_id": "308"})
    switched = board(students[0])["plans"][0]
    check(
        (switched["room_id"], switched["start"], switched["end"]) == ("308", 910, 960),
        "plan end changed",
    )

    # Distinct requests whose intervals only partially overlap.
    a, b = [apply(payload("304", s, e)) for s, e in [(600, 690), (660, 720)]]
    pair = batch(2, lambda j: approve([a, b][j], admin[j]))
    loser = next(j for j, result in enumerate(pair) if result[0] == 409)
    conflict = pair[loser][1]["detail"]
    check(
        sorted(row[0] for row in pair) == [200, 409]
        and (conflict["start"], conflict["end"]) == (660, 690),
        "partial intersection arbitration",
    )
    retry = [a, b][loser]
    api.json("PATCH", f"/requests/{retry}", club, payload("306", 600, 690))
    check(
        approve(retry)[0] == 200 and approve(retry)[0] == 200,
        "edit / idempotent approval",
    )

    ids = [apply(payload("305", 480, 540, f"并发申请 {i}")) for i in range(100)]
    approvals = batch(100, lambda j: approve(ids[j], admin[j % 2]))
    with psycopg.connect(dsn) as conn:
        accepted = conn.execute(
            "SELECT count(*) FROM occupancies WHERE room_id='305' AND start_min=480 AND end_min=540"
        ).fetchone()[0]
        pg_version = conn.execute("SHOW server_version").fetchone()[0]
    check(
        accepted == 1 and Counter(r[0] for r in approvals) == {200: 1, 409: 99},
        "exactly one approval",
    )
    adjacent = apply(payload("305", 540, 600))
    check(approve(adjacent)[0] == 200, "adjacent intervals blocked")
    separate = [apply(payload(room, 480, 540)) for room in ["301", "308"]]
    check(
        all(r[0] == 200 for r in batch(2, lambda j: approve(separate[j], admin[j]))),
        "independent rooms",
    )
    reads = batch(
        100,
        lambda j: api.request(
            "GET", "/board?start=840&end=960", cookie=students[j % 30]
        ),
    )
    return {
        "environment": {
            "system": platform.system(),
            "os_release": platform.release(),
            "machine": platform.machine(),
            "logical_cpus": os.cpu_count(),
            "python": platform.python_version(),
            "postgresql": pg_version,
            "fastapi": fastapi.__version__,
            "psycopg": psycopg.__version__,
            "api_processes": 1,
            "notification_workers": 1,
        },
        "fixture": {
            "rooms": 8,
            "seed_slots": 9,
            "student_followers": 30,
            "test_day": "synthetic",
        },
        "follow": summary(follows),
        "approval": summary(approvals),
        "board": summary(reads),
        "checks": {
            "approved_overlaps": accepted,
            "partial_overlap": [660, 690],
            "adjacent": True,
            "different_rooms": 2,
            "recovered_inboxes": 30,
            "unaffected_inbox": 0,
            "replay_duplicates": 0,
            "sse_reconnect": True,
            "kept_end": switched["end"],
        },
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--json", type=Path, help="also save the measurements here")
    args = parser.parse_args()
    with temporary_db() as dsn, ExitStack() as stack:
        env = {**os.environ, "DATABASE_URL": dsn}
        log = stack.enter_context(tempfile.TemporaryFile())
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        process = subprocess.Popen(
            [
                sys.executable,
                "-m",
                "uvicorn",
                "app.main:app",
                "--host",
                "127.0.0.1",
                "--port",
                str(port),
                "--no-access-log",
            ],
            cwd=BACKEND,
            env=env,
            stdout=log,
            stderr=log,
        )
        stack.callback(stop, process)
        api = Client(port)

        def healthy():
            if process.poll() is not None:
                raise RuntimeError("test API exited during startup")
            try:
                return api.request("GET", "/health", expected=None)[0] == 200
            except OSError:
                return False

        try:
            wait_until(healthy)
            result = exercise(api, dsn, env, log, stack)
        except Exception:
            log.seek(0)
            print(log.read().decode(errors="replace")[-4500:], file=sys.stderr)
            raise
        report = json.dumps(result, ensure_ascii=False, indent=2)
        print(report)
        if args.json:
            args.json.write_text(report + "\n", encoding="utf8")


if __name__ == "__main__":
    main()
