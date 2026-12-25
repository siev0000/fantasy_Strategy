import unittest

from cs_passive_design import calculate_passive_design
from cs_skill_json_converter import parse_data_field, partial_row_to_skill, row_to_skill


class TargetedMagicBuffTests(unittest.TestCase):
    def row(self, detail, action="A"):
        return {2:"fixture", 5:action, 7:60, 8:detail}

    def partial(self, detail, effects=None):
        return partial_row_to_skill(4, self.row(detail), {}, effects or {}, None, known_effects=set())

    def test_single_ally_preserves_range_and_numeric_design(self):
        text = "Tier:2 攻撃手段:魔法 対象:味方単体 射程:20 命中+50 索敵+50 効果時間:3t"
        record, report = self.partial(text)
        self.assertEqual(record["行動"], "A")
        self.assertEqual((record["対象"], record["射程"]), ("味方単体", 20))
        self.assertEqual((record["命中"], record["索敵"]), (25, 55))
        self.assertEqual(report["active_buff_design"]["condition_multiplier"], "1")
        self.assertEqual(report["active_buff_design"]["magic_buff_scope"], "single")
        self.assertEqual(parse_data_field(record["詳細"])[0]["命中"], 25)

    def test_area_retains_reference_calculation_but_no_runtime(self):
        text = "Tier:4 攻撃手段:魔法 対象:味方 射程:40 範囲:単体 炸裂:10 隠密+100 効果時間:4t"
        record, info = self.partial(text)
        self.assertTrue(record["未完成"])
        self.assertNotIn("隠密", record)
        audit = info["held_active_buff_design"]
        self.assertEqual(audit["values"]["隠密"], 125)
        self.assertTrue(audit["values_are_single_target_reference"])
        with self.assertRaises(ValueError):
            row_to_skill(4, self.row(text), {}, active_buff_design_preview=True)

    def test_conditional_ally_buff_is_held(self):
        text = "Tier:2 攻撃手段:魔法 対象:味方単体 射程:20 命中+100 条件系統:雷 効果時間:3t"
        record, info = self.partial(text)
        self.assertTrue(record["未完成"])
        self.assertNotIn("命中", record)
        self.assertEqual(info["held_active_buff_design"]["condition_multiplier"], "1.5")
        self.assertEqual(info["held_active_buff_design"]["values"]["命中"], 70)

    def test_invalid_target_range_and_splits_are_not_activated(self):
        for detail in (
            "Tier:2 攻撃手段:魔法 対象:味方単体 射程:0 命中+100 効果時間:3t",
            "Tier:2 攻撃手段:魔法 対象:味方単体 射程:20 炸裂:10 命中+100 効果時間:3t",
            "Tier:2 攻撃手段:魔法 対象:味方 射程:20 範囲:周囲 炸裂:10 命中+100 効果時間:3t",
            "Tier:2 攻撃手段:魔法 対象:味方 射程:20 範囲:単体 炸裂:10 音耐性+70 精神耐性+30 効果時間:4t",
            "Tier:2 攻撃手段:魔法 対象:味方単体 射程:20 移動+100 効果:浮遊 効果時間:3t",
        ):
            with self.subTest(detail=detail):
                record, info = self.partial(detail)
                self.assertTrue(record["未完成"], info)

    def test_passive_target_restriction_unchanged(self):
        parsed, _, _ = parse_data_field("Tier:2 攻撃手段:魔法 対象:味方単体 射程:20 命中+100")
        with self.assertRaises(ValueError):
            calculate_passive_design(parsed, action="P")

    def test_barrier_direction_flag_preserved(self):
        text = "攻撃タイプ:魔法 Rank:7 攻撃手段:魔法 対象:地点 射程:40 範囲:周囲 炸裂:20 ガード+100 効果:結界/外向攻撃不可 効果時間:4t 判定:魔力"
        record, info = self.partial(text, {"結界":"-"})
        self.assertEqual(record["行動"], "A")
        self.assertEqual(record["効果"], "結界/外向攻撃不可")
        self.assertNotIn("partial_removed_effects", info)
        self.assertAlmostEqual(float(dict(info["design_power"]["factors"])["着弾範囲:周囲"]), 0.8)
        self.assertEqual(info["warnings"], [])

    def test_explicit_hold_is_not_a_runtime_action(self):
        record, info = self.partial("Rank:4 攻撃手段:魔法 対象:地点 射程:30 未確定")
        self.assertTrue(record["未完成"])
        self.assertEqual(info["partial_hold"], "実行記法未確定")
        self.assertNotIn("射程", record)


if __name__ == "__main__":
    unittest.main()
