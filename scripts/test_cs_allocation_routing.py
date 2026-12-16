import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import cs_skill_json_converter as cs


class AllocationRoutingTests(unittest.TestCase):
    TABLE = {**cs.DESIGN_BASE, "魔法": cs.MAGIC_BASE, "対応Tier": cs.MAGIC_TIER}
    HEADERS = {**cs.CS_LEGACY_COLUMNS, 12: "出力確認", 13: "発動"}

    def fixture(self, rows, mode, partial=False, baseline=()):
        class Reader:
            sheet_targets = {"CS": "test"}

            def __init__(self, path):
                pass

            def __enter__(self):
                return self

            def __exit__(self, *args):
                pass

            def sheet_rows(self, name):
                yield 1, AllocationRoutingTests.HEADERS
                yield from enumerate(rows, 4)

        with tempfile.TemporaryDirectory() as root:
            path = Path(root)
            reference = path / "baseline.json"
            reference.write_text(json.dumps(baseline, ensure_ascii=False), encoding="utf-8")
            output = path / "out.json"
            flags = {mode: True} if mode else {}
            with patch.object(cs, "XlsxReader", Reader), \
                 patch.object(cs, "load_effect_descriptions", return_value={}), \
                 patch.object(cs, "load_design_effects", return_value={}), \
                 patch.object(cs, "load_design_power_table", return_value=self.TABLE):
                report = cs.convert(path / "test.xlsx", output, partial=partial,
                                    legacy_reference=reference, **flags)
            return json.loads(output.read_text(encoding="utf-8")), report

    @staticmethod
    def row(name, action, detail, trigger=None):
        return {2: name, 5: action, 7: 60, 8: detail, 12: True, 13: trigger}

    def test_design_modes_agree(self):
        rows = [self.row("P", "P", "Tier:3 攻撃+100"),
                self.row("A", "A", "Tier:2 攻撃+100 効果時間:3t"),
                self.row("攻撃", "A", "攻撃タイプ:独立 Tier:1 炎+100 判定:攻撃"),
                self.row("負配分", "P", "Tier:1 攻撃+150 速度-50"),
                self.row("固定", "P", "攻撃+100"),
                self.row("割合", "P", "威力+10%")]
        results = []
        for mode in ("design_preview", "publish_design"):
            for partial in (False, True):
                records, report = self.fixture(rows, mode, partial)
                results.append(records)
                self.assertEqual(report["allocation_summary"]["passive"], 2)
                self.assertEqual(report["allocation_summary"]["active_buff"], 1)
                self.assertEqual(report["allocation_summary"]["attack"], 1)
        self.assertTrue(all(r == results[0] for r in results))
        r = {x["名前"]: x for x in results[0]}
        self.assertEqual(r["P"]["攻撃"], 20)
        self.assertEqual(r["A"]["攻撃"], 45)
        self.assertEqual(r["攻撃"]["炎"], 40)
        self.assertEqual((r["負配分"]["攻撃"], r["負配分"]["速度"]), (15, -5))
        self.assertEqual(r["固定"]["攻撃"], 100)
        self.assertEqual(r["割合"]["威力"], "+10%")

    def test_unclassified_new_allocation_cannot_run(self):
        rows = [self.row("新規", "A", "Tier:1 攻撃手段:声 精神攻撃+100 射程:20 判定:Lv"),
                self.row("新規2", "A", "Tier:1 炎+70 氷+30")]
        for mode in ("design_preview", "publish_design"):
            records, report = self.fixture(rows, mode, True)
            self.assertTrue(all(r["行動"] == "未完成" and "詳細" not in r for r in records))
            self.assertEqual(report["allocation_summary"]["holds"], 2)
            with self.assertRaisesRegex(ValueError, "分類を確認"):
                self.fixture(rows, mode)

    def test_exact_legacy_fixed_retained_with_review(self):
        detail = "Tier:1 攻撃手段:声 精神攻撃+100 射程:20 追加威力:-APP 判定:Lv"
        baseline = [{"名前": "恐怖の囁き", "行動": "A", "詳細": detail}]
        records, report = self.fixture([self.row("恐怖の囁き", "A", detail)], "publish_design", True, baseline)
        self.assertEqual(records[0]["精神攻撃"], 100)
        self.assertEqual(report["allocation_summary"]["legacy_allocation_review"], 1)
        changed = self.row("恐怖の囁き", "A", detail.replace("射程:20", "射程:30"))
        self.assertEqual(self.fixture([changed], "publish_design", True, baseline)[0][0]["行動"], "未完成")

    def test_legacy_mode_rejects_unconverted_allocation(self):
        for action, detail in [("P", "Tier:3 攻撃+100"), ("A", "Tier:2 攻撃+100 効果時間:3t")]:
            with self.assertRaisesRegex(ValueError, "allocation requires"):
                self.fixture([self.row("試験", action, detail)], None)
        r, _ = self.fixture([self.row("固定", "P", "Tier:2 攻撃+15")], None)
        self.assertEqual(r[0]["攻撃"], 15)

    def test_trigger_and_wrong_action_are_not_activated(self):
        rows = [self.row("発動付きA", "A", "Tier:2 攻撃+100 効果時間:3t", "攻撃"),
                self.row("非A攻撃", "Q", "攻撃タイプ:独立 Tier:1 炎+100")]
        r, _ = self.fixture(rows, "publish_design", True)
        self.assertTrue(all(x["行動"] == "未完成" for x in r))

    def test_incomplete_strict_design_stops(self):
        for mode in ("design_preview", "publish_design"):
            with self.assertRaisesRegex(ValueError, "配分合計"):
                self.fixture([self.row("不正", "P", "Tier:3 攻撃+70")], mode)


if __name__ == "__main__":
    unittest.main()
