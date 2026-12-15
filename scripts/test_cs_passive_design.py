import unittest
from decimal import Decimal
from cs_passive_design import calculate_passive_design
from cs_skill_json_converter import parse_data_field, row_to_skill, convert
from pathlib import Path
from tempfile import TemporaryDirectory


class PassiveDesignTests(unittest.TestCase):
    def calculate(self, detail, conditions=()):
        parsed, _, _ = parse_data_field(detail)
        return calculate_passive_design(parsed, conditions)

    def test_single_and_mixed(self):
        out, audit = self.calculate("Tier:3 攻撃+100")
        self.assertEqual(out["攻撃"], 20)
        self.assertEqual(audit["multi_effect_multiplier"], "1.00")
        out, audit = self.calculate("Tier:3 条件系統:骨 攻撃+50 精神+50")
        self.assertEqual((out["攻撃"], out["精神"]), (25, 25))
        self.assertEqual(Decimal(audit["unrounded"]["攻撃"]), Decimal(24))
        self.assertEqual(audit["multi_effect_multiplier"], "1.20")

    def test_count_threshold_and_cap(self):
        for allocations, expected in [
            ("攻撃+81 精神+19", 1),
            ("攻撃+80 精神+20", 2),
            ("攻撃+40 精神+20 命中+20 速度+20", 4),
            ("攻撃+20 精神+20 命中+20 速度+20 防御+20", 5),
            ("攻撃+20 精神+20 命中+20 速度+20 防御+19 魔力+1", 4),
            ("攻撃+19 精神+19 命中+19 速度+19 防御+19 魔力+5", 0),
        ]:
            with self.subTest(allocations=allocations):
                _, audit = self.calculate("Tier:3 " + allocations)
                self.assertEqual(audit["counted_fields"], expected)
                self.assertEqual(Decimal(audit["multi_effect_multiplier"]),
                                 Decimal(1) + Decimal("0.2") * max(0, expected - 1))

    def test_condition_and_skill(self):
        out, audit = self.calculate("Tier:3 攻撃手段:剣 条件系統:骨 変装+100")
        self.assertEqual(out["変装"], 80)
        self.assertEqual(Decimal(audit["condition_multiplier"]), 2)
        out, _ = self.calculate("Tier:3 攻撃手段:剣 威力+100")
        self.assertEqual(out["威力"], 4)
        out, _ = self.calculate("Tier:3 攻撃手段:剣 攻撃+100")
        self.assertEqual(out["攻撃"], 30)
        out, _ = self.calculate("Tier:3 条件:骨武装生成/浮遊骨武装 攻撃+50 精神+50",
                                {"骨武装生成", "浮遊骨武装"})
        self.assertEqual((out["攻撃"], out["精神"]), (25, 25))

    def test_invalid(self):
        for detail in (
            "Tier:0 攻撃+100", "Tier:5 攻撃+100", "Tier:3 攻撃+99",
            "Tier:3 攻撃+101", "Tier:3 攻撃+110 精神-10", "Tier:3 攻撃+100 精神+0",
            "Tier:3 攻撃+100%", "Tier:3 未知+100", "Tier:3 威力+100",
            "Tier:3 条件:未確認 攻撃+100", "Tier:3 対象:味方 攻撃+100",
            "Tier:3 精神+50 魔防+50",
        ):
            with self.subTest(detail=detail), self.assertRaises(ValueError):
                self.calculate(detail)

    def test_converter_routing_and_detail(self):
        row = {2: "test", 5: "P", 8: "Tier:3 条件系統:骨 攻撃+50 精神+50"}
        legacy, _ = row_to_skill(4, row, {})
        self.assertEqual(legacy["攻撃"], 50)
        result, info = row_to_skill(4, row, {}, passive_design_preview=True)
        self.assertEqual((result["攻撃"], result["精神"]), (25, 25))
        self.assertEqual(parse_data_field(result["詳細"])[0]["攻撃"], 25)
        self.assertIn("passive_design", info)
        fixed = {2: "test", 5: "P", 8: "攻撃+20 精神+20 炎+5%"}
        old, _ = row_to_skill(4, fixed, {})
        new, info = row_to_skill(4, fixed, {}, passive_design_preview=True)
        self.assertEqual(old, new)
        self.assertNotIn("passive_design", info)
        ranged = {2: "test", 5: "P", 8: "Tier:3 攻撃手段:弓 射程+100"}
        result, _ = row_to_skill(4, ranged, {}, passive_design_preview=True)
        self.assertEqual(result["射程補正"], 16)
        self.assertEqual(parse_data_field(result["詳細"])[0]["射程補正"], 16)
        invalid = {2: "test", 5: "P", 8: "Tier:3 攻撃+100 攻撃+100"}
        with self.assertRaises(ValueError):
            row_to_skill(4, invalid, {}, passive_design_preview=True)
        a = {2: "test", 5: "A", 8: "Tier:3 攻撃+20"}
        old, _ = row_to_skill(4, a, {})
        new, info = row_to_skill(4, a, {}, passive_design_preview=True)
        self.assertEqual(old, new)
        self.assertNotIn("passive_design", info)

    def test_publish_guard(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            dest = root / "data/source/export/json/スキル一覧.json"
            with self.assertRaises(ValueError):
                convert(root / "missing.xlsx", dest, passive_design_preview=True)
            with self.assertRaises(ValueError):
                convert(root / "missing.xlsx", root / "stage.json",
                        passive_design_preview=True, publish_design=True)
            self.assertFalse(dest.exists())


if __name__ == "__main__":
    unittest.main()
