from unittest import TestCase

from app.availability import covers, describe_plan, free_until


class AvailabilityTest(TestCase):
    def setUp(self):
        self.room = {"id":"305","floor":3,"opens":480,"closes":1320,
                     "slots":[{"start":910,"end":990}]}
        self.other = {"id":"308","floor":3,"opens":900,"closes":1050,"slots":[]}

    def test_boundary(self):
        self.assertTrue(covers(self.room,840,910))
        self.assertFalse(covers(self.room,840,911))
        self.assertIsNone(free_until(self.room,910))
        self.assertEqual(free_until(self.room,990),1320)

    def test_relocation_keeps_original_end(self):
        plan = dict(id=1,room_id="305",start=840,end=960)
        result = describe_plan(plan,[self.room,self.other])
        self.assertEqual((result["switch_at"],result["alternatives"]),(910,["308"]))
        self.assertEqual(result["end"],960)

    def test_already_occupied_at_start(self):
        plan = dict(id=1,room_id="305",start=920,end=960)
        self.assertEqual(describe_plan(plan,[self.room,self.other])["switch_at"],920)
