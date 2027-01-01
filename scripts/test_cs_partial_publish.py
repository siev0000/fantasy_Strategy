import unittest
from contextlib import redirect_stdout
from io import StringIO
from cs_skill_json_converter import (
    DESIGN_BASE, MAGIC_BASE, MAGIC_TIER, parse_data_field, partial_row_to_skill,
    row_to_skill, print_partial_effects,
)


class PartialPublishTests(unittest.TestCase):
    def convert(self, detail, *, name="試験", action="P", **kwargs):
        row = {2: name, 5: action, 8: detail, 7: 60}
        return partial_row_to_skill(4, row, {}, {},
            {**DESIGN_BASE, "魔法": MAGIC_BASE, "対応Tier": MAGIC_TIER},
            **kwargs)

    def assert_placeholder(self, record, action):
        self.assertTrue(record["未完成"])
        self.assertEqual(record["行動"], "未完成")
        self.assertEqual(record["元行動"], action)
        self.assertTrue(set(record) <= {"名前", "ルビ", "系統", "Lv", "取得条件", "行動", "元行動", "未完成"})

    def test_numeric_passive_converted(self):
        record, _ = self.convert("Tier:3 攻撃+100")
        self.assertEqual(record["攻撃"], 20)
        self.assertEqual(parse_data_field(record["詳細"])[0]["攻撃"], 20)

    def test_bad_allocation_is_non_executable(self):
        record, info = self.convert("Tier:3 攻撃+70")
        self.assert_placeholder(record, "P")
        self.assertIn("配分合計", info["partial_hold"])

    def test_bad_attack_does_not_retain_legacy(self):
        detail = "攻撃タイプ:独立 Tier:1 炎+70 判定:攻撃"
        record, _ = self.convert(detail, action="A", legacy_details={("試験", "A", detail)})
        self.assert_placeholder(record, "A")

    def test_empty_active_has_no_payload(self):
        record, _ = self.convert("", action="A", trigger="攻撃")
        self.assert_placeholder(record, "A")

    def test_fixed_legacy_only_if_exactly_unchanged(self):
        detail = "Tier:2 攻撃+15"
        record, info = self.convert(detail, legacy_details={("試験", "P", detail)})
        self.assertEqual(record["攻撃"], 15)
        self.assertIn("partial_legacy_fixed", info)
        changed, _ = self.convert("Tier:2 攻撃+16", legacy_details={("試験", "P", detail)})
        self.assert_placeholder(changed, "P")

    def test_known_pending_definition_revalidated_when_changed(self):
        record, _ = self.convert("Tier:3 光耐性+20", name="光晶屈折")
        self.assert_placeholder(record, "P")
        record, _ = self.convert("Tier:3 光耐性+100", name="光晶屈折")
        self.assertEqual(record["光耐性"], 20)

    def test_unknown_independent_effect_removed_from_detail_and_fields(self):
        record, info = self.convert("攻撃タイプ:独立 Tier:1 炎+100 効果:未対応新効果 判定:攻撃", action="A", known_effects=set())
        self.assertGreater(record["炎"], 0)
        self.assertNotIn("効果", record)
        self.assertNotIn("未対応新効果", record["詳細"])
        self.assertEqual(info["partial_removed_effects"], ["未対応新効果"])
        output = StringIO()
        with redirect_stdout(output):
            print_partial_effects({"partial": {"removed_effects": [info], "unsupported_hold_count": 3}}, "CS")
        self.assertIn("効果のみ除外 1行 / スキル保留 3行", output.getvalue())
        self.assertIn("CS 4行 試験 / 未対応新効果", output.getvalue())

    def test_unknown_special_only_is_non_executable(self):
        record, _ = self.convert("効果:未対応新効果", action="A", known_effects=set())
        self.assert_placeholder(record, "A")

    def test_old_reference_heading_and_invalid_action_skipped(self):
        self.assertIsNone(self.convert("", name="旧参照：見出し")[0])
        self.assertIsNone(self.convert("攻撃+10", action="")[0])

    def test_strict_row_conversion_unchanged(self):
        record, _ = row_to_skill(4, {2:"試験", 5:"P", 8:"Tier:3 攻撃+100"}, {})
        self.assertEqual(record["攻撃"], 100)


if __name__ == "__main__":
    unittest.main()
