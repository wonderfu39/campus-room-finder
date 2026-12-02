from unittest import TestCase

from app.availability import covers, describe_plan, free_until


class AvailabilityTest(TestCase):
    def setUp(self):
        self.room = {
            "id": "305",
            "floor": 3,
            "opens": 480,
            "closes": 1320,
            "slots": [{"start": 910, "end": 990}],
        }
        self.other = {
            "id": "308",
            "floor": 3,
            "opens": 900,
            "closes": 1050,
            "slots": [],
        }

    def test_boundary(self):
        self.assertTrue(covers(self.room, 840, 910))
        self.assertFalse(covers(self.room, 840, 911))
        self.assertIsNone(free_until(self.room, 910))
        self.assertEqual(free_until(self.room, 990), 1320)

    def test_relocation_keeps_original_end(self):
        plan = {"id": 1, "room_id": "305", "start": 840, "end": 960}
        result = describe_plan(plan, [self.room, self.other])
        self.assertEqual((result["switch_at"], result["alternatives"]), (910, ["308"]))
        self.assertEqual(result["end"], 960)

    def test_already_occupied_at_start(self):
        plan = {"id": 1, "room_id": "305", "start": 920, "end": 960}
        self.assertEqual(describe_plan(plan, [self.room, self.other])["switch_at"], 920)


class RouteTest(TestCase):
    def test_prefers_whole_period_and_accounts_for_walking(self):
        from app.availability import split_routes

        first = {"id": "305", "floor": 3, "opens": 480, "closes": 915, "slots": []}
        second = {"id": "308", "floor": 3, "opens": 920, "closes": 990, "slots": []}
        (route,) = split_routes([first, second], 840, 960)
        self.assertEqual((route["switch_at"], route["arrival_at"]), (915, 920))
        self.assertEqual(split_routes([first, second], 840, 900), [])
        second["opens"] = 921
        self.assertEqual(split_routes([first, second], 840, 960), [])

    def test_can_leave_a_nearly_full_length_room_early(self):
        from app.availability import split_routes

        a = {"id": "305", "floor": 3, "opens": 840, "closes": 958, "slots": []}
        b = {"id": "308", "floor": 3, "opens": 920, "closes": 1020, "slots": []}
        (route,) = split_routes([a, b], 840, 960)
        self.assertEqual((route["switch_at"], route["arrival_at"]), (954, 959))
