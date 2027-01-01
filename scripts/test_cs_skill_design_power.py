import unittest
from decimal import Decimal
from cs_skill_json_converter import calculate_design_power, parse_data_field, design_blast_multiplier, attack_count_notation, row_to_skill


class DesignPowerTests(unittest.TestCase):
    def calculate(self, detail):
        parsed, _, _ = parse_data_field(detail)
        result, rewritten, audit = calculate_design_power(parsed, detail, '', {})
        return result, rewritten, audit

    def test_ongoing_magic_duration_before_rounding(self):

        table = {"魔法": (90, 120, 140, 165, 185, 210, 230), "対応Tier": (1, 2, 2, 3, 3, 4, 4)}
        for duration, percent, expected in (
            ("1t", 100, (98, 74, 74)), ("2T", 65, (64, 48, 48)), ("3t", 45, (44, 33, 33)),
            ("4t", 35, (34, 26, 26)), ("5t", 31, (31, 23, 23)), ("6t", 25, (25, 18, 18)),
        ):
            with self.subTest(duration=duration):
                detail = ("攻撃タイプ:魔法 Rank:7 攻撃手段:魔法 貫通+40 切断+30 光+30 "
                          f"射程:50 炸裂:50 範囲:柱 高さ:5 方向:上昇 対象:地点 効果時間:{duration} CT:10t 判定:魔力")
                record, info = row_to_skill(1098, {2: "白銀の嵐", 5: "A", 7: 100, 8: detail}, {}, {}, table)
                self.assertEqual(tuple(record[k] for k in ("貫通", "切断", "光")), expected)
                self.assertNotIn("攻撃回数", record)
                self.assertEqual(record["CT"], "10t")
                self.assertIn(f"貫通+{expected[0]}", record["詳細"])
                factors = dict(info["design_power"]["factors"])
                self.assertNotIn("多段", factors)
                self.assertEqual(Decimal(factors["持続攻撃"]), Decimal(percent) / 100)

    def test_duration_of_secondary_effect_does_not_scale_attack(self):
        detail = "攻撃タイプ:魔法 Rank:3 攻撃手段:魔法 炎+100 効果:燃焼 効果時間:3t"
        rec, info = row_to_skill(10, {2: "単発", 5: "A", 8: detail}, {}, {})
        self.assertEqual(rec["炎"], 85)
        self.assertNotIn("持続攻撃", dict(info["design_power"]["factors"]))

    def test_ongoing_magic_batch(self):
        from cs_skill_json_converter import partial_row_to_skill
        for name, data, expected in (
            ("雷雲", "雷+20 対象:敵 範囲:単体", {"雷": 9}),
            ("雷雨", "雷+45 打撃+20 範囲:全体 効果:天候_雷雨/感電", {"雷": 20, "打撃": 9}),
            ("暈", "光+35 盲目+45 範囲:全体 効果:閃光", {"光": 16, "盲目": 20}),
            ("氷霧", "氷+30 盲目+70 範囲:全体 効果:霧", {"氷": 21, "盲目": 49}),
            ("巨大積乱雲", "攻撃タイプ:魔法 雷+100 対象:地点 炸裂:20 範囲:炸裂 効果:感電", {"雷": 63}),
        ):
            with self.subTest(name=name):
                detail = f"Rank:3 攻撃手段:魔法 効果時間:3t {data} 判定:魔力"
                row = {2: name, 5: "A", 7: 60, 8: detail}
                record, info = partial_row_to_skill(1, row, {}, {}, {"魔法": (90, 120, 140), "対応Tier": (1, 2, 2)})
                self.assertNotIn("active_buff_design", info)
                self.assertEqual(record["効果時間"], "3t")
                self.assertNotIn("攻撃回数", record)
                for key, power in expected.items():
                    self.assertEqual(record[key], power)
                    self.assertIn(f"{key}+{power}", record["詳細"])

    def test_ongoing_magic_does_not_change_instant_multihit_or_buffs(self):
        from cs_passive_design import duration_multiplier
        self.assertEqual(duration_multiplier("5t"), 2)
        immediate, _, _ = self.calculate("攻撃タイプ:魔法 Rank:4 雷+100 攻撃回数:5")
        self.assertEqual(immediate["雷"], 30)

    def test_multiple_methods(self):
        for method in ("魔法/声", "声/魔法", "魔法／声／魔法"):
            normalized = "声/魔法" if method.startswith("声") else "魔法/声"
            for name, rank, data in (
                ("命", 2, "対象:味方単体 効果時間:3t 攻撃+50 命中+50"),
                ("縛", 4, "攻撃タイプ:魔法 拘束+100 判定:精神"),
                ("黙", 3, "攻撃タイプ:魔法 魔法+100 効果:沈黙 判定:精神"),
                ("退", 5, "攻撃タイプ:魔法 体幹+100 効果:吹き飛ばし 判定:精神"),
            ):
                with self.subTest(name=name, method=method):
                    # Synthetic Rank examples for checking conversion, independent of source edits.
                    mp = {2: 8, 3: 10, 4: 13, 5: 15}[rank]
                    def convert(value):
                        row = {2: "言霊・" + name, 4: "言霊", 5: "A", 7: 60, 15: mp,
                               8: f"Rank:{rank} 攻撃手段:{value} 射程:10 {data}"}
                        return row_to_skill(1, row, {}, design_effects={}, active_buff_design_preview=True)[0]
                    result = convert(method)
                    self.assertEqual(result["MP消費"], mp)
                    expected = convert("魔法")
                    expected["攻撃手段"] = normalized
                    expected["詳細"] = expected["詳細"].replace("攻撃手段:魔法", f"攻撃手段:{normalized}")
                    self.assertEqual(result, expected)

    def test_invalid_multiple_methods(self):
        for spec in ("攻撃手段:魔法//声", "攻撃手段:魔法/", "攻撃手段:魔法 攻撃手段:声",
                     "攻撃タイプ:魔法/独立", "攻撃タイプ:魔法 攻撃タイプ:独立"):
            with self.subTest(spec=spec), self.assertRaisesRegex(ValueError, "攻撃タイプ|攻撃手段"):
                row_to_skill(1, {2: "test", 5: "A", 8: spec}, {}, design_effects={})

    def test_confirmed_design_examples(self):
        cases = [
            ('攻撃タイプ:独立 Tier:3 打撃+100', '打撃', 70),
            ('攻撃タイプ:独立 Tier:3 打撃+100 条件:HP25%以下', '打撃', 105),
            ('攻撃タイプ:独立 Tier:3 打撃+100 使用制約:あり', '打撃', 81),
            ('攻撃タイプ:独立 Tier:3 打撃+100 条件:森 使用制約:TRUE', '打撃', 97),
            ('攻撃タイプ:独立 Tier:3 打撃+100 条件:HP50%以下/HP25%以下', '打撃', 105),
            ('攻撃タイプ:独立 Tier:3 打撃+100 条件:炎の武器', '打撃', 70),
            ('攻撃タイプ:魔法 Rank:5 炎+100 射程:30 炸裂:10', '炎', 86),
            ('攻撃タイプ:独立 Tier:3 打撃100', '打撃', 70),
            ('攻撃タイプ:加算 Tier:2 威力+100 射程+10 命中-20% 追加威力:変装', '威力', 15),
            ('攻撃タイプ:加算 Tier:3 威力+100 射程+10 待機時間1t 追加威力:変装', '威力', 29),
            ('攻撃タイプ:独立 Tier:3 打撃+100 攻撃回数:2', '打撃', 42),
        ]
        for detail, key, expected in cases:
            with self.subTest(detail=detail):
                result, rewritten, audit = self.calculate(detail)
                self.assertEqual(result[key], expected)
                self.assertEqual(parse_data_field(rewritten)[0][key], expected)
                self.assertEqual(audit['warnings'], [])

    def test_complex_and_equipment(self):
        result, _, _ = self.calculate('攻撃タイプ:独立 Tier:3 炎+60 打撃+40')
        self.assertEqual((result['炎'], result['打撃']), (46, 31))
        result, _, _ = self.calculate('攻撃タイプ:加算 Tier:3 威力+100 攻撃回数:2')
        self.assertEqual((result['威力'], result['全威力']), (35, '-40%'))

    def test_attack_count_notation_preserved(self):
        for detail, kind, value in (
            ("攻撃回数:4", "固定", 4),
            ("攻撃回数+2", "加算", 2),
            ("攻撃回数:2倍", "倍率", "2倍"),
            ("攻撃回数:3倍加", "倍率", "3倍加"),
        ):
            with self.subTest(detail=detail):
                self.assertEqual(attack_count_notation(detail), kind)
                result, _ = row_to_skill(2, {2:"テスト",5:"A",8:detail}, {})
                self.assertEqual(result["攻撃回数"], value)
                self.assertEqual(result["攻撃回数方式"], kind)
        for detail in ("攻撃回数+2", "攻撃回数:3倍"):
            result, _, _ = self.calculate("攻撃タイプ:加算 Tier:3 威力+100 " + detail + " 全威力-40%")
            self.assertEqual(result["威力"], 35)
            self.assertEqual(result["全威力"], "-40%")

    def test_invalid_allocation(self):
        for detail in ('打撃+90', '打撃+100 炎-10'):
            with self.subTest(detail=detail), self.assertRaises(ValueError):
                self.calculate('攻撃タイプ:独立 Tier:3 ' + detail)

    def test_unknown_not_guessed(self):
        result, _, audit = self.calculate('攻撃タイプ:独立 Tier:3 打撃+100 条件:不意打ち')
        self.assertEqual(result['打撃'], 70)
        self.assertTrue(audit['warnings'])
        result, _, audit = self.calculate('攻撃タイプ:独立 Tier:3 打撃+100 炸裂:10 範囲:周囲')
        self.assertEqual(result['打撃'], 63)
        self.assertEqual(audit['warnings'], [])
        result, _, audit = self.calculate('攻撃タイプ:独立 Tier:3 打撃+100 炸裂:100 範囲:周囲')
        self.assertEqual(result['打撃'], 70)
        self.assertTrue(audit['warnings'])

    def test_magic_range_deduction(self):
        table = {"魔法": [90], "対応Tier": [1]}
        for distance, expected in [(0, 90), (5, 88), (10, 85), (20, 80), (200, 0)]:
            with self.subTest(distance=distance):
                detail = f"攻撃タイプ:魔法 Rank:1 炎+100 射程:{distance}"
                parsed, _, _ = parse_data_field(detail)
                result, _, _ = calculate_design_power(parsed, detail, '', {}, power_table=table)
                self.assertEqual((result["炎"], result["射程"]), (expected, distance))

    def test_dec03_range_and_breath(self):
        cases = [
            ("攻撃タイプ:独立 Tier:2 打撃+100 射程:20", None, "打撃", 40),
            ("攻撃タイプ:牽制 Tier:1 攻撃手段:吐息 炎+100 射程:10 範囲:単体 CT:3t", 30, "炎", 20),
            ("攻撃タイプ:独立 Tier:2 攻撃手段:吐息 炎+100 射程:20 範囲:放射 CT:3t", 60, "炎", 47),
            ("攻撃タイプ:独立 Tier:3 攻撃手段:吐息 炎+100 射程:30 範囲:放射 CT:3t", 80, "炎", 64),
            ("攻撃タイプ:独立 Tier:3 攻撃手段:吐息 炎+100 射程:40 範囲:直線 CT:3t 効果:貫通", 80, "炎", 78),
        ]
        for detail, ap, key, expected in cases:
            with self.subTest(detail=detail):
                parsed, _, _ = parse_data_field(detail)
                result, _, audit = calculate_design_power(parsed, detail, '', {'貫通': 0.8}, ap=ap)
                self.assertEqual(result[key], expected)
                self.assertEqual(audit['warnings'], [])
        detail = "攻撃タイプ:独立 Tier:3 打撃+100 CT:3t"
        parsed, _, _ = parse_data_field(detail)
        result, _, audit = calculate_design_power(parsed, detail, '', {})
        self.assertEqual(result['打撃'], 70)
        self.assertTrue(audit['warnings'])

    def test_blast_geometry(self):
        for value, around, triangle in [(0, '1', '1'), (5, '0.95', '0.975'), (10, '0.90', '0.95'), (15, '0.85', '0.925'), (20, '0.80', '0.90'), (30, '0.70', '0.85')]:
            with self.subTest(value=value):
                self.assertEqual(design_blast_multiplier('周囲', value), Decimal(around))
                self.assertEqual(design_blast_multiplier('三角形', value), Decimal(triangle))
        for value in (-1, True, float('inf'), 100):
            with self.subTest(value=value), self.assertRaises(ValueError):
                design_blast_multiplier('周囲', value)


class DesignPowerTableTests(unittest.TestCase):
    class Table:
        sheet_targets = {'ティア威力表': 'fixture'}

        def __init__(self):
            self.rows = {1: dict(zip((1, 2, 3, 4, 6, 7, 8), ('Tier', '独立', '加算', '牽制', 'Rank', '対応Tier', '魔法')))}
            for i, (a, b) in enumerate(zip((40, 50, 70, 90), (20, 25, 35, 45)), 1):
                self.rows[i + 1] = {1: i, 2: a, 3: b, 4: b}
            for i, (tier, base) in enumerate(zip((1, 2, 2, 3, 3, 4, 4), (50, 75, 85, 100, 110, 125, 135)), 1):
                self.rows.setdefault(i + 1, {}).update({6: i, 7: tier, 8: base})

        def sheet_rows(self, name):
            return self.rows.items()

    def test_all_default_keys_match(self):
        from cs_skill_json_converter import load_design_power_table
        table = load_design_power_table(self.Table())
        for mode, key, count in [('独立', 'Tier', 4), ('加算', 'Tier', 4), ('牽制', 'Tier', 4), ('魔法', 'Rank', 7)]:
            for i in range(1, count + 1):
                detail = f'攻撃タイプ:{mode} {key}:{i} 打撃+100'
                parsed, _, _ = parse_data_field(detail)
                self.assertEqual(calculate_design_power(parsed, detail, '', {}, power_table=table),
                                 calculate_design_power(parsed, detail, '', {}))

    def test_only_selected_base_changes(self):
        from cs_skill_json_converter import load_design_power_table, row_to_skill
        xlsx = self.Table()
        before = load_design_power_table(xlsx)
        xlsx.rows[3][2] = 60
        after = load_design_power_table(xlsx)
        for detail, expected in [('攻撃タイプ:独立 Tier:2 打撃+100 射程:20', (40, 50)),
                                 ('攻撃タイプ:独立 Tier:1 打撃+100', (40, 40)),
                                 ('攻撃タイプ:加算 Tier:2 打撃+100', (25, 25)),
                                 ('攻撃タイプ:魔法 Rank:2 打撃+100', (75, 75)),
                                 ('Tier:2 打撃+17', (17, 17))]:
            row = {2: 'test', 5: 'A', 8: detail}
            a, _ = row_to_skill(4, row, {}, {}, before)
            b, _ = row_to_skill(4, row, {}, {}, after)
            self.assertEqual((a['打撃'], b['打撃']), expected)
        with self.assertRaises(ValueError):
            row_to_skill(4, {2: 'test', 5: 'A', 8: '攻撃タイプ:独立 Tier:2 打撃+100'}, {})

    def test_reject_invalid_table(self):
        from cs_skill_json_converter import load_design_power_table
        for row, col, value in [(1, 2, 'wrong'), (3, 1, 1), (3, 6, 1), (3, 2, None),
                                (3, 2, 0), (3, 2, -5), (3, 2, 1.5), (3, 2, True),
                                (3, 2, '50'), (3, 7, 5), (6, 1, 5), (9, 6, 8)]:
            with self.subTest(row=row, col=col, value=value):
                xlsx = self.Table()
                xlsx.rows.setdefault(row, {})[col] = value
                with self.assertRaises(ValueError):
                    load_design_power_table(xlsx)
        xlsx = self.Table()
        xlsx.sheet_targets = {}
        with self.assertRaises(ValueError):
            load_design_power_table(xlsx)


class CSPublishTests(unittest.TestCase):
    def test_optional_cost_columns(self):
        from cs_skill_json_converter import CS_LEGACY_COLUMNS, project_cs_row, row_to_skill
        headers = dict(CS_LEGACY_COLUMNS)
        headers[15] = 'MP消費'
        headers[16] = 'ST消費'
        row = {2: 'cost test', 5: 'A', 7: 40, 8: 'Tier:1 打撃+4', 15: 0, 16: 5}
        record, _ = row_to_skill(4, project_cs_row(row, headers), {})
        self.assertEqual((record['AP消費'], record['MP消費'], record['ST消費']), (40, 0, 5))
        legacy, _ = row_to_skill(4, project_cs_row(row, CS_LEGACY_COLUMNS), {})
        self.assertNotIn('MP消費', legacy)
        self.assertNotIn('ST消費', legacy)

    def test_publish_mode_guards(self):
        from pathlib import Path
        from tempfile import TemporaryDirectory
        from cs_skill_json_converter import convert
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            dest = root / 'data/source/export/json/スキル一覧.json'
            with self.assertRaises(ValueError):
                convert(root / 'missing.xlsx', dest, design_preview=True)
            with self.assertRaises(ValueError):
                convert(root / 'missing.xlsx', dest, design_preview=True, publish_design=True)
            self.assertFalse(dest.exists())


    def test_guided_lightning_passes_units_only_for_direct_attacks(self):
        from cs_skill_json_converter import partial_row_to_skill
        detail = "攻撃タイプ:魔法 Rank:3 攻撃手段:魔法 特殊:攻撃 対象:敵 範囲:単体 雷+100 射程:30 効果:すり抜け 判定:魔力"
        row = {1: 3, 2: "雷誘導", 5: "A", 7: 70, 8: detail, 15: 10}
        record, audit = partial_row_to_skill(317, row, {}, {}, None, known_effects=set())
        self.assertEqual((record["行動"], record["効果"], record["射程"]), ("A", "すり抜け", 30))
        self.assertEqual((record["雷"], record["MP消費"], record["AP消費"]), (70, 10, 70))
        self.assertEqual(audit["design_power"]["allocation"], {"雷": 100})
        for invalid in ("射程:0", "範囲:周囲", "対象:自身"):
            key = invalid.split(":")[0]
            other = " ".join(invalid if t.startswith(key + ":") else t for t in detail.split())
            held, _ = partial_row_to_skill(317, {**row, 8: other}, {}, {}, None, known_effects={"すり抜け"})
            self.assertNotEqual(held.get("効果"), "すり抜け")

    def test_direct_independent_spear_passes_units_with_another_effect(self):
        from cs_skill_json_converter import partial_row_to_skill
        detail = "攻撃タイプ:独立 Tier:1 貫通+50 闇+50 射程:20 効果:すり抜け/不意打ち 判定:魔力 追加威力:-APP 対象:相手 CT:3t"
        row = {2: "悪魔の槍", 5: "A", 7: 60, 8: detail}
        for extra in ("", " 範囲:単体", " 範囲:直線", " 炸裂:10"):
            record, _ = partial_row_to_skill(3879, {**row, 8: detail + extra}, {}, {}, None,
                                             known_effects=set())
            self.assertEqual(record.get("効果"), "不意打ち" if extra in (" 範囲:直線", " 炸裂:10") else "すり抜け/不意打ち")

    def test_surprise_and_immunity_do_not_depend_on_previous_export(self):
        from cs_skill_json_converter import partial_row_to_skill
        for action, tag, detail in (("A", "不意打ち", "幻覚+25 効果:不意打ち 追加威力:騙す 判定:命中"),
                                    ("P", "不意打ち無効", "効果:不意打ち無効")):
            row = {2: "テスト", 5: action, 8: detail}
            record, info = partial_row_to_skill(1, row, {}, {}, None, known_effects=set())
            self.assertEqual(record.get("効果"), tag, info)
            held, _ = partial_row_to_skill(1, {**row, 5: "P" if action == "A" else "A"},
                                           {}, {}, None, known_effects={tag})
            self.assertTrue(held["未完成"])

    def test_petrification_primary_effect_is_not_stripped(self):
        from unittest.mock import patch
        from cs_skill_json_converter import PARTIAL_HELD_EFFECTS, partial_row_to_skill
        detail = "攻撃タイプ:独立 Tier:3 攻撃手段:眼 呪い+100 効果:石化 射程:15 判定:Lv 追加威力:魔力"
        row = {2: "石化の魔眼", 5: "A", 7: 30, 8: detail}
        for known in (set(), {"石化"}):
            with self.subTest(known_effects=known):
                rec, audit = partial_row_to_skill(1113, row, {}, {}, None, known_effects=known)
                self.assertEqual((rec["行動"], rec["効果"], rec["呪い"]), ("A", "石化", 48))
                self.assertEqual(audit["design_power"]["allocation"], {"呪い": 100})
                self.assertNotIn("未完成", rec)
                self.assertNotIn("partial_removed_effects", audit)

        # A known effect explicitly put on hold must not become a curse-only attack.
        with patch("cs_skill_json_converter.PARTIAL_HELD_EFFECTS", PARTIAL_HELD_EFFECTS | {"石化"}):
            rec, audit = partial_row_to_skill(1113, row, {}, {}, None, known_effects={"石化"})
        self.assertTrue(rec["未完成"])
        self.assertEqual(rec["行動"], "未完成")
        self.assertNotIn("呪い", rec)
        self.assertEqual(audit["held_design_power"]["allocation"], {"呪い": 100})
        self.assertIn("石化", audit["partial_hold"])
        self.assertNotIn("partial_removed_effects", audit)


if __name__ == '__main__':
    unittest.main()
