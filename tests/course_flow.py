"""Run against a local demo with the original timetable. Cleans up its own booking."""
import argparse
from http.cookiejar import CookieJar
import json
from urllib.error import HTTPError
from urllib.request import Request, build_opener, HTTPCookieProcessor, ProxyHandler


class Session:
    def __init__(self, url, username):
        self.url = url.rstrip("/") + "/api"
        self.http = build_opener(ProxyHandler({}), HTTPCookieProcessor(CookieJar()))
        self.send("POST", "/session", {"username": username, "password": "roomdemo"})

    def send(self, method, path, body=None, expected=None):
        raw = None if body is None else json.dumps(body).encode()
        req = Request(self.url + path, data=raw, method=method, headers={"Content-Type": "application/json"})
        try:
            with self.http.open(req, timeout=45) as res:
                status, data = res.status, json.load(res)
        except HTTPError as error:
            status, data = error.code, json.load(error)
        if expected is not None:
            assert status == expected, (method, path, status, data)
        elif not 200 <= status < 300:
            raise AssertionError((method, path, status, data))
        return data


def run(base_url):
    student = Session(base_url, "student30")
    admin = Session(base_url, "admin")
    payload = {"room_id": "305", "start": 910, "end": 960, "title": "验收答辩"}
    board = student.send("GET", "/board?start=840&end=960")
    assert [r["id"] for r in board["rooms"] if r["eligible"]] == ["305"]
    student.send("POST", "/occupancies", payload, expected=403)
    initial = student.send("POST", "/plans", {"room_id": "305", "start": 840, "end": 960})
    slot = None
    try:
        slot = admin.send("POST", "/occupancies", payload)
        from time import monotonic, sleep
        deadline = monotonic() + 10
        while True:
            board = student.send("GET", "/board")
            if any(n["plan_id"] == initial["id"] for n in board["notifications"]):
                break
            assert monotonic() < deadline, "missing inbox notification"
            sleep(0.1)
        plan = board["plans"][0]
        assert plan["switch_at"] == 910 and plan["alternatives"] == ["308"], plan
        student.send("POST", f"/plans/{initial['id']}/switch", {"room_id": "308"})
        moved = student.send("GET", "/board")["plans"][0]
        assert (moved["room_id"], moved["start"], moved["end"]) == ("308", 910, 960)
    finally:
        if slot:
            admin.send("DELETE", f"/occupancies/{slot['id']}")
        student.send("DELETE", f"/plans/{initial['id']}")
    print("PASS: availability, role boundary, affected plan, notification, switch, cancellation")


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--url", default="http://localhost:8080")
    run(p.parse_args().url)
