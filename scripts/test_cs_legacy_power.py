import unittest

from cs_skill_json_converter import parse_data_field, partial_row_to_skill, row_to_skill


class LegacyPowerTest(unittest.TestCase):
    def convert(self, detail, name="試験"):
        row = {2: name, 5: "A", 8: detail}
        record, info = row_to_skill(4, row, {})
        partial, _ = partial_row_to_skill(4, row, {}, {}, {})
        self.assertEqual(record, partial)
        self.assertNotIn("スタン", record)
        self.assertNotIn("ノックバック", record)
        self.assertEqual(row[8], detail)
        return record, info

    def test_numeric_notations(self):
        for detail in ("スタン+20 ノックバック+15", "スタン:20 ノックバック:15", "スタン20 ノックバック15"):
            record, _ = self.convert(detail)
            self.assertEqual((record["怯み"], record["体幹"]), (20, 15))
            self.assertNotIn("効果", record)
            self.assertEqual(parse_data_field(record["詳細"])[0], {"怯み": 20, "体幹": 15})

    def test_new_value_wins_even_when_zero(self):
        for raw in ("体幹+25 ノックバック+20", "ノックバック+20 体幹+25"):
            record, info = self.convert(raw + " スタン+15 怯み:0")
            self.assertEqual(record["詳細"], "体幹+25 怯み:0")
            self.assertEqual((record["体幹"], record["怯み"]), (25, 0))
            self.assertTrue(info["warnings"])

    def test_percent_and_metadata(self):
        record, info = self.convert("条件:スタン スタン+35% スタン耐性+5 (ノックバック+10)")
        self.assertEqual(record["怯み"], "+35%")
        self.assertEqual(record["詳細"], "条件:スタン 怯み+35% スタン耐性+5 (ノックバック+10)")
        self.assertIn("legacy_power_review", info["warnings"][0])

    def test_legacy_push(self):
        for name in ("守りの去なし", "打ち倒す一撃"):
            record, _ = self.convert("ノックバック+15 効果:転倒", name)
            self.assertEqual(record["効果"], "転倒/吹き飛ばし")
            self.assertEqual(self.convert(record["詳細"], name)[0], record)
            for effect in ("吹き飛ばし", "押し出し", "引き寄せ"):
                self.assertEqual(self.convert("ノックバック+15 効果:" + effect, name)[0]["効果"], effect)
            for detail in ("体幹+15", "ノックバック+15 体幹:0"):
                self.assertNotIn("効果", self.convert(detail, name)[0])

    def test_real_duplicates_still_held(self):
        record, _ = partial_row_to_skill(4, {2: "試験", 5: "A", 8: "スタン+10 スタン+20"}, {}, {}, {})
        self.assertTrue(record["未完成"])


if __name__ == "__main__":
    unittest.main()
