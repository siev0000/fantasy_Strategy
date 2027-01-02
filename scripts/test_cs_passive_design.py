import unittest
from decimal import Decimal
from cs_passive_design import BASE, CONDITION_INCLUDED, calculate_passive_design, condition_multiplier
from cs_skill_json_converter import parse_data_field, row_to_skill, partial_row_to_skill, convert
from pathlib import Path
from tempfile import TemporaryDirectory


class ScoutKeyTests(unittest.TestCase):
    def test_scout_aliases(self):
        for alias in ("感知", "知覚"):
            values, _, _ = parse_data_field(f"{alias}+25 判定:{alias} 追加威力:最大_看破/{alias} 効果:生命感知")
            self.assertEqual(values, {"索敵":25, "判定":"索敵", "追加威力":"最大_看破/索敵", "効果":"生命感知"})
            self.assertEqual(parse_data_field(f"{alias}+25 索敵+50")[0], {"索敵":50})
            self.assertEqual(parse_data_field(f"{alias}-10%")[0], {"索敵":"-10%"})


class DemonicShifterTests(unittest.TestCase):
    wing = "Tier:2 対象:自身 攻撃手段:翼 翼+50 飛行+50 貫通+50 APP-100 効果時間:3t"

    def make_row(self, name, detail):
        return {2: name, 4: "変身", 5: "A", 7: 40, 8: detail, 16: 10}

    def test_fixed_app_does_not_change_budget_or_amplify_wing(self):
        row = self.make_row("悪魔の翼", self.wing)
        record, info = partial_row_to_skill(3923, row, {}, {}, None)
        self.assertNotIn("未完成", record)
        self.assertEqual((record["翼"], record["APP"]), (50, -100))
        audit = info["active_buff_design"]
        self.assertEqual(audit["fixed_body"], {"翼": 50})
        self.assertEqual(audit["fixed_modifiers"], {"APP": -100})
        self.assertEqual(audit["allocation"], {"飛行": 50, "貫通": 50})
        self.assertEqual(audit["penalty_total"], 0)
        self.assertEqual(audit["positive_budget"], 100)
        self.assertEqual(audit["drawback_multiplier"], "1")
        preview, _ = row_to_skill(3923, row, {}, {}, None, allow_unresolved_buff_scope=True)
        self.assertEqual(preview["APP"], -100)
        self.assertEqual(preview["詳細"].count("APP-100"), 1)
        old = {**row, 8: self.wing.replace(" APP-100", "")}
        _, previous = partial_row_to_skill(3923, old, {}, {}, None)
        self.assertEqual(audit["values"], previous["active_buff_design"]["values"])

    def test_other_app_penalties_still_count(self):
        for name, detail in [("別の翼", self.wing), ("悪魔の翼", self.wing.replace("翼", "尾")),
                             ("悪魔の翼", self.wing.replace("APP-100", "APP-90"))]:
            _, info = partial_row_to_skill(2, self.make_row(name, detail), {}, {}, None)
            self.assertNotIn("held_active_buff_design", info)
            self.assertIn("配分", info["partial_hold"])

    def test_skin_is_timed_not_preparation(self):
        row = self.make_row("異形の外皮", "Tier:2 対象:自身 物理軽減+30 魔法軽減+30 炎耐性+20 毒耐性+20 闇耐性+20 光耐性-20 効果時間:3t")
        record, info = partial_row_to_skill(3918, row, {}, {}, None)
        self.assertEqual(record["行動"], "A")
        self.assertEqual(record["効果時間"], "3t")
        self.assertFalse(record.get("準備") or record.get("効果"))
        self.assertEqual(info["active_buff_design"]["penalty_total"], 20)
        self.assertEqual(info["active_buff_design"]["values"], {
            "物理軽減": 25, "魔法軽減": 25, "炎耐性": 16, "毒耐性": 16, "闇耐性": 16, "光耐性": -9})


class DefensePreparationTests(unittest.TestCase):
    skin = ("Tier:2 対象:自身 準備:防御 装甲+40 炎耐性+20 氷耐性+20 "
            "毒耐性+20 闇耐性+20 光耐性-20 効果:反射_炎_20")

    def convert_row(self, detail, action="Q", ap=30):
        row = {2: "検証", 4: "変身", 5: action, 7: ap, 8: detail}
        return partial_row_to_skill(2, row, {}, {}, None, known_effects={"反射_炎_20"})

    def test_defense_budget_and_hold(self):
        record, info = self.convert_row(self.skin)
        self.assertEqual(record["行動"], "未完成")
        self.assertFalse({"効果", "装甲", "詳細", "準備"}.intersection(record))
        audit = info["held_preparation_design"]
        self.assertEqual(audit["values"], {"装甲": 40, "炎耐性": 10, "氷耐性": 10,
                                           "毒耐性": 10, "闇耐性": 10, "光耐性": -6})
        self.assertEqual(audit["効果"], "反射_炎_20")
        self.assertEqual(audit["準備"], "防御")
        self.assertEqual(sum(audit["allocation"].values()), 100)

    def test_defense_only_and_rate_limits(self):
        for field in ("防御", "物理軽減", "魔法軽減", "遠隔軽減", "炎耐性"):
            for effect in ("", " 効果:反射_炎_1", " 効果:反射_炎_100"):
                _, info = self.convert_row(f"Tier:2 対象:自身 準備:防御 {field}+100{effect}", ap=40)
                self.assertEqual(info["held_preparation_design"]["values"], {field: 40})

    def test_invalid_preparation_is_never_attack_q(self):
        for detail in ("対象:自身 準備:防御 防御+100", self.skin.replace("自身", "敵"),
                       self.skin.replace("装甲+40", "攻撃+40"), self.skin.replace("炎_20", "炎_0"),
                       self.skin.replace("炎_20", "炎_101"), self.skin.replace("炎_20", "未知_5"),
                       self.skin.replace("光耐性-20", ""), self.skin.replace("準備:防御", "準備:不明"),
                       self.skin + " 効果時間:1t", self.skin + " 準備:防御"):
            record, info = self.convert_row(detail)
            self.assertTrue(record["未完成"])
            self.assertNotIn("held_preparation_design", info)
        for action, ap in (("Q", 0), ("P", 30), ("A", 30)):
            self.assertNotIn("held_preparation_design", self.convert_row(self.skin, action, ap)[1])

    def test_attack_q_body_filter(self):
        record, _ = self.convert_row("Tier:2 対象:自身 攻撃手段:肉体 攻撃+40 魔力+40 怯み+20")
        self.assertEqual(record["攻撃手段"], "肉体")
        self.assertEqual((record["攻撃"], record["魔力"], record["怯み"]), (16, 16, 8))
        self.assertNotIn("準備", record)

    def test_body_values_remain_held(self):
        for part, shares in (("尾", "毒+100 効果:速度ダメージ"), ("翼", "飛行+50 貫通+50")):
            record, info = self.convert_row(
                f"Tier:2 対象:自身 攻撃手段:{part} {part}+50 {shares} 効果時間:3t", "A", 40)
            self.assertTrue(record["未完成"])
            audit = info["held_active_buff_design"]
            self.assertEqual(audit["fixed_body"], {part: 50})
            self.assertEqual(sum(audit["allocation"].values()), 100)

    def test_petrification_requires_curse_power(self):
        detail = "攻撃タイプ:独立 Tier:2 攻撃手段:眼 呪い+100 判定:魔力 効果:石化"
        record, info = self.convert_row(detail, "A", 40)
        self.assertNotIn("未完成", record)
        self.assertEqual((record["行動"], record["効果"], record["呪い"]), ("A", "石化", 50))
        self.assertEqual(info["design_power"]["allocation"], {"呪い": 100})
        self.assertNotIn("partial_removed_effects", info)

        held, info = self.convert_row(detail.replace("呪い+100", "魔法+100"), "A", 40)
        self.assertTrue(held["未完成"])
        self.assertIn("石化", info["partial_hold"])


class PassiveDesignTests(unittest.TestCase):
    def test_regeneration_allocations(self):
        for tier, expected in enumerate((15, 30, 45, 60), 1):
            result, _ = self.calculate(f"Tier:{tier} 再生+100")
            self.assertEqual(result["再生"], expected)
        result, _ = self.calculate("Tier:2 HP+40 再生+60")
        self.assertEqual(result["再生"], 22)
        with self.assertRaisesRegex(ValueError, "配分合計"):
            self.calculate("Tier:2 再生+30")

    def test_regeneration_batch(self):
        for threshold, expected in ((75, 36), (50, 60), (30, 75), (10, 75)):
            condition = f"HP{threshold}%以下"
            row = {2: "異常再生", 5: "P", 8: f"Tier:2 条件:{condition} 再生+100"}
            record, info = partial_row_to_skill(4, row, {}, {}, {})
            self.assertNotIn("partial_hold", info)
            self.assertEqual((record["条件"], record["再生"]), (condition, expected))
        row = {2: "再生強化", 5: "A", 7: 50, 8: "Tier:2 条件:HP50%以下 対象:自身 効果時間:3t 再生+100"}
        record, info = partial_row_to_skill(4, row, {}, {}, {})
        self.assertEqual(record["再生"], 135)

    def test_regeneration_legacy(self):
        row = {2: "旧再生", 5: "P", 8: "再生+20"}
        record, _ = partial_row_to_skill(4, row, {}, {}, {})
        self.assertEqual(record["再生"], 20)
        row.update({2: "不滅の肉体", 8: "Tier:3 再生+20"})
        _, info = partial_row_to_skill(4, row, {}, {}, {})
        self.assertIn("partial_hold", info)

    def test_hp_threshold_bands(self):
        for threshold, passive, active in (
            ("100", "1", "1"), ("75.1", "1", "1"), ("75", "1.2", "1.1"),
            ("50.1", "1.2", "1.1"), ("50", "2", "1.5"), ("30.1", "2", "1.5"),
            ("30", "2.5", "1.75"), ("10", "2.5", "1.75"),
        ):
            for action, expected in (("P", passive), ("A", active)):
                with self.subTest(threshold=threshold, action=action):
                    condition = {"条件": f"HP{threshold}%以下"}
                    self.assertEqual(condition_multiplier(condition, action=action), Decimal(expected))
        self.assertEqual(condition_multiplier({"条件": "HP75%以下/ガード時"}), Decimal(2))

    def calculate(self, detail, conditions=(), terrains=()):
        parsed, _, _ = parse_data_field(detail)
        return calculate_passive_design(parsed, conditions, known_terrains=terrains)

    def test_healing_mastery_and_rooting_allocations(self):
        cases = (
            ("治癒強化", "Tier:1 条件系統:回復 魔力+100", {"魔力": 20}),
            ("根張り", "Tier:1 防御+40 体幹耐性+60", {"防御": 5, "体幹耐性": 7}),
        )
        for name, detail, expected in cases:
            with self.subTest(name=name):
                result, audit = self.calculate(detail)
                self.assertEqual(audit["values"], expected)
                record, _ = row_to_skill(4, {2: name, 5: "P", 8: detail}, {}, passive_design_preview=True)
                for field, value in expected.items():
                    self.assertEqual(result[field], value)
                    self.assertEqual(record[field], value)
                    self.assertEqual(parse_data_field(record["詳細"])[0][field], value)
        detail = "攻撃手段:素手 全威力-35% 攻撃回数:2 判定:攻撃"
        record, audit = row_to_skill(4, {2: "連打", 5: "A", 7: 60, 8: detail}, {},
                                     active_buff_design_preview=True)
        self.assertEqual(record["全威力"], "-35%")
        self.assertEqual(record["攻撃回数"], 2)
        self.assertEqual(record["詳細"], detail)
        self.assertNotIn("Tier", record)
        self.assertNotIn("design_power", audit)
        self.assertNotIn("active_buff_design", audit)

    def test_active_cooldown_and_hp_bonus(self):
        cases = (
            ("影纏い", "Tier:1 光耐性+40 命中+20 隠密+40 効果時間:3t CT:5t", 0, {"光耐性": 25, "命中": 14, "隠密": 55}, "5t"),
            ("血流感知", "Tier:1 命中+50 索敵+50 効果時間:2t CT:4t", 0, {"命中": 35, "索敵": 70}, "4t"),
            ("血活性", "Tier:1 攻撃+50 速度+50 効果時間:6t", 10, {"攻撃": 16, "速度": 14}, None),
            ("紅の刻印", "Tier:1 攻撃+25 防御+25 速度+25 命中+25 効果時間:3t", 20, {"攻撃": 16, "防御": 16, "速度": 14, "命中": 14}, None),
            ("単一強化", "Tier:1 攻撃+100 効果時間:4t", 20, {"攻撃": 35}, None),
        )
        for name, detail, hp, expected, ct in cases:
            with self.subTest(name=name):
                record, info = row_to_skill(4, {2: name, 5: "A", 6: hp, 7: 40, 8: detail}, {}, active_buff_design_preview=True)
                audit = info["active_buff_design"]
                self.assertEqual(audit["values"], expected)
                self.assertEqual(sum(audit["hp_bonus"].values()), hp / 2)
                self.assertEqual(record.get("CT"), ct)
                for key, value in expected.items():
                    self.assertEqual(record[key], value)
                    self.assertEqual(parse_data_field(record["詳細"])[0][key], value)
                if ct:
                    self.assertEqual(parse_data_field(record["詳細"])[0]["CT"], ct)
        parsed, _, _ = parse_data_field("Tier:1 攻撃+50 速度+50 効果時間:4t")
        _, audit = calculate_passive_design(parsed, action="A", hp_cost=3)
        self.assertEqual(audit["hp_bonus"], {"攻撃": 1, "速度": 0.5})
        for detail, action in (("Tier:1 攻撃+100 CT:5t", "P"), ("Tier:1 攻撃+100 効果時間:4t CT:-1t", "A")):
            with self.assertRaises(ValueError):
                calculate_passive_design(parse_data_field(detail)[0], action=action)

    def test_single_and_mixed(self):
        out, audit = self.calculate("Tier:3 攻撃+100")
        self.assertEqual(out["攻撃"], 20)
        self.assertEqual(audit["multi_effect_multiplier"], "1.00")
        out, audit = self.calculate("Tier:3 条件系統:骨 攻撃+50 精神+50")
        self.assertEqual((out["攻撃"], out["精神"]), (25, 25))
        self.assertEqual(Decimal(audit["unrounded"]["攻撃"]), Decimal(24))
        self.assertEqual(audit["multi_effect_multiplier"], "1.20")

    def test_unmodified_specialization_preserves_base(self):
        for field, values in BASE.items():
            for tier, base in enumerate(values, 1):
                with self.subTest(field=field, tier=tier):
                    parsed = {"Tier": tier, field: 100}
                    if field in CONDITION_INCLUDED:
                        parsed["攻撃手段"] = "剣"
                    if field == "威力":
                        # BASE の威力列は判定を指定した場合の基準。
                        parsed["判定"] = "攻撃"
                    result, _ = calculate_passive_design(parsed)
                    self.assertEqual(result[field], base)
        result, _ = self.calculate("Tier:3 攻撃手段:弓 射程+100")
        self.assertEqual(result["射程補正"], 20)

    def test_passive_power_reference_modes(self):
        # 11.1の基準を変換器とは独立に検証する。判定と追加威力の併記は最後に丸める。
        for reference, bases in (
            ("", (6, 9, 12, 15)),
            ("追加威力:早業", (4, 6, 8, 10)),
            ("判定:攻撃", (2, 3, 4, 5)),
            ("判定:攻撃 追加威力:早業", ("1.6", "2.4", "3.2", "4")),
            ("判定:攻撃 追加威力:Lv", ("1.4", "2.1", "2.8", "3.5")),
        ):
            for tier, base in enumerate(bases, 1):
                with self.subTest(reference=reference, tier=tier):
                    _, audit = self.calculate(f"Tier:{tier} 攻撃手段:剣 威力+100 {reference}")
                    self.assertEqual(Decimal(audit["unrounded"]["威力"]), Decimal(base))

    def test_weapon_and_damage_type_mastery_allocations(self):
        cases = [
            ("剣使い", "Tier:2 攻撃手段:剣 威力+50 ガード+50 追加威力:早業",
             {"威力": 4, "ガード": 2}),
            ("剣聖", "Tier:3 攻撃手段:剣 威力+40 ガード+40 命中+20 追加威力:早業",
             {"威力": 4, "ガード": 2, "命中": 12}),
            ("極斬", "Tier:4 条件系統:切断 切断+50 耐性貫通+50 追加威力:早業",
             {"切断": 6, "耐性貫通": 10}),
            ("剣神", "Tier:4 攻撃手段:剣 威力+40 ガード+40 Cr率+20 追加威力:早業",
             {"威力": 6, "ガード": 3, "Cr率": 6}),
            ("槍使い", "Tier:2 攻撃手段:槍 威力+50 ガード+50 追加威力:早業",
             {"威力": 4, "ガード": 2}),
            ("槍聖", "Tier:3 攻撃手段:槍 威力+40 ガード+40 命中+20 追加威力:早業",
             {"威力": 4, "ガード": 2, "命中": 12}),
            ("槍神", "Tier:4 攻撃手段:槍 威力+40 ガード+40 Cr率+20 追加威力:早業",
             {"威力": 6, "ガード": 3, "Cr率": 6}),
            ("極刺", "Tier:4 条件系統:貫通 貫通+50 耐性貫通+50 追加威力:早業",
             {"貫通": 6, "耐性貫通": 10}),
            ("打撃武器の扱い", "Tier:2 攻撃手段:鈍器 威力+50 ガード+50 追加威力:早業",
             {"威力": 4, "ガード": 2}),
            ("打撃の極み", "Tier:2 条件系統:打撃 打撃+50 耐性貫通+50 追加威力:早業",
             {"打撃": 4, "耐性貫通": 5}),
            ("極打", "Tier:4 条件系統:打撃 打撃+50 耐性貫通+50 追加威力:早業",
             {"打撃": 6, "耐性貫通": 10}),
        ]
        for name, detail, expected in cases:
            with self.subTest(name=name):
                result, audit = self.calculate(detail)
                self.assertEqual(audit["values"], expected)
                self.assertIsNone(audit["grant_scope"])
                self.assertEqual(result["追加威力"], "早業")
                if "攻撃手段" in result:
                    self.assertNotIn("切断", result)
                    self.assertIn("ガード", result)
                else:
                    self.assertNotIn("威力", result)
                    self.assertIn(result["条件系統"], expected)
                row = {2: name, 5: "P", 8: detail}
                record, _ = row_to_skill(4, row, {}, passive_design_preview=True)
                fields = parse_data_field(record["詳細"])[0]
                for field, value in expected.items():
                    self.assertEqual(record[field], value)
                    self.assertEqual(fields[field], value)
                self.assertEqual(fields["追加威力"], "早業")

    def test_sword_line_fixed_cutting_power(self):
        # 旧形式の剣条件付き切断と現行の武器熟練は別の入力。
        result, audit = self.calculate("Tier:2 攻撃手段:剣 切断+50 命中+50")
        self.assertEqual(audit["values"], {"切断": 5, "命中": 18})
        self.assertNotIn("威力", result)
        for method, expected in (("牙", 25), ("肉体", 15)):
            result, audit = self.calculate(f"Tier:2 攻撃手段:{method} 条件系統:切断 切断+100")
            self.assertEqual(result["切断"], expected)
            self.assertIsNotNone(audit["grant_scope"])
        for detail in ("Tier:2 切断+100", "Tier:2 攻撃手段:剣 炎+100",
                       "Tier:2 攻撃手段:剣 切断+100%", "Tier:2 攻撃手段:剣 切断+63 命中+37",
                       "Tier:2 攻撃手段:剣 切断-20 命中+120"):
            with self.subTest(detail=detail), self.assertRaises(ValueError):
                self.calculate(detail)
        row = {2: "神眼", 5: "A", 8: "Tier:4 命中+25 速度+25 索敵+25 看破+25 効果時間:3t"}
        record, audit = row_to_skill(4, row, {}, active_buff_design_preview=True)
        self.assertEqual(audit["active_buff_design"]["values"],
                         {"命中": 30, "速度": 30, "索敵": 60, "看破": 60})
        self.assertEqual(record["索敵"], 60)

    def test_spear_and_blow_grant_scope(self):
        for system in ("貫通", "打撃"):
            for method, expected in (("牙", 25), ("肉体", 15)):
                result, audit = self.calculate(f"Tier:2 攻撃手段:{method} 条件系統:{system} {system}+100")
                self.assertEqual(result[system], expected)
                self.assertIsNotNone(audit["grant_scope"])
        for detail in ("Tier:2 貫通+100", "Tier:2 条件系統:打撃 貫通+100",
                       "Tier:2 条件系統:貫通 炎+100", "Tier:2 攻撃手段:鈍器 打撃+100",
                       "Tier:2 条件系統:貫通 貫通+100%", "Tier:2 条件系統:打撃 打撃-20 耐性貫通+120"):
            with self.subTest(detail=detail), self.assertRaises(ValueError):
                self.calculate(detail)

    def test_attribute_grant(self):
        for method, values in (("牙", (20, 25, 30, 40)), ("肉体", (10, 15, 20, 25))):
            for tier, expected in enumerate(values, 1):
                with self.subTest(method=method, tier=tier):
                    result, audit = self.calculate(f"Tier:{tier} 攻撃手段:{method} 毒+100")
                    self.assertEqual(result["毒"], expected)
                    self.assertEqual(audit["grant_scope"], "body" if method == "肉体" else "part")
        for method in ("牙", "尾", "爪", "糸", "角"):
            result, _ = self.calculate(f"Tier:1 攻撃手段:{method} 毒+100")
            self.assertEqual(result["毒"], 20)
        result, _ = self.calculate("Tier:1 攻撃手段:牙 炎+50 毒+50")
        self.assertEqual((result["炎"], result["毒"]), (12, 12))
        result, _ = self.calculate("Tier:1 攻撃手段:牙 条件系統:炎 毒+100")
        self.assertEqual(result["毒"], 20)
        row = {2: "毒牙", 5: "P", 8: "Tier:1 攻撃手段:牙 毒+100"}
        record, _ = row_to_skill(4, row, {}, passive_design_preview=True)
        self.assertEqual(record["毒"], 20)
        self.assertEqual(parse_data_field(record["詳細"])[0]["毒"], 20)
        for detail in ("Tier:1 毒+100", "Tier:1 攻撃手段:魔法 毒+100",
                       "Tier:1 攻撃手段:牙 毒+100%",
                       "Tier:1 攻撃手段:牙 攻撃+150 毒-50"):
            with self.subTest(detail=detail), self.assertRaises(ValueError):
                self.calculate(detail)
        parsed, _, _ = parse_data_field("Tier:1 攻撃手段:牙 毒+100 効果時間:3t")
        with self.assertRaises(ValueError):
            calculate_passive_design(parsed, action="A")

    def test_critical_and_penetration_bases(self):
        expected = {"Cr率": (4, 6, 8, 10), "Cr威力": (10, 15, 20, 25),
                    "耐性貫通": (2, 4, 6, 8)}
        for field, values in expected.items():
            for tier, base in enumerate(values, 1):
                with self.subTest(field=field, tier=tier):
                    result, _ = self.calculate(f"Tier:{tier} {field}+100")
                    self.assertEqual(result[field], base)
        result, _ = self.calculate("Tier:2 条件系統:切断 Cr率+60 早業+40")
        self.assertEqual((result["Cr率"], result["早業"]), (9, 30))
        result, _ = self.calculate("Tier:3 条件系統:切断 Cr率+32 耐性貫通+32 早業+36")
        self.assertEqual((result["Cr率"], result["耐性貫通"], result["早業"]), (7, 5, 40))

    def test_additional_buff_bases(self):
        for field, values in {
            "移動": (4, 6, 8, 10), "Cr率耐性": (4, 6, 8, 10),
            "Cr威力耐性": (10, 15, 20, 25), "支配耐性": (10, 15, 20, 25),
            "疲労耐性": (10, 15, 20, 25),
        }.items():
            for tier, base in enumerate(values, 1):
                with self.subTest(field=field, tier=tier):
                    result, _ = self.calculate(f"Tier:{tier} {field}+100")
                    self.assertEqual(result[field], base)
        result, _ = self.calculate("Tier:1 速度+38 移動+62")
        self.assertEqual((result["速度"], result["移動"]), (5, 3))
        result, _ = self.calculate("Tier:1 条件:砂漠 移動+100", terrains={"砂漠"})
        self.assertEqual(result["移動"], 10)
        result, _ = self.calculate("Tier:2 防御+44 Cr率耐性+56")
        self.assertEqual((result["防御"], result["Cr率耐性"]), (8, 4))
        result, _ = self.calculate("Tier:3 Cr威力耐性+50 精神+50")
        self.assertEqual((result["Cr威力耐性"], result["精神"]), (12, 12))

    def test_signed_allocation(self):
        out, audit = self.calculate("Tier:1 攻撃+150 速度-50")
        self.assertEqual((out["攻撃"], out["速度"]), (15, -5))
        self.assertEqual((audit["positive_budget"], audit["penalty_total"], audit["counted_fields"]), (150, 50, 1))
        self.assertEqual(Decimal(audit["multi_effect_multiplier"]), 1)
        out, audit = self.calculate("Tier:1 攻撃+75 命中+75 防御-50")
        self.assertEqual((out["攻撃"], out["命中"], out["防御"]), (9, 9, -5))
        self.assertEqual(Decimal(audit["caps"]["攻撃"]), Decimal("11.25"))
        out, _ = self.calculate("Tier:4 攻撃+150 速度-50")
        self.assertEqual((out["攻撃"], out["速度"]), (40, -12))
        out, _ = self.calculate("Tier:1 攻撃+140 速度-20 防御-20")
        self.assertEqual((out["攻撃"], out["速度"], out["防御"]), (14, -2, -2))

    def test_signed_allocation_must_have_a_real_cost(self):
        # Tier1の耐性貫通は基準2。20配分では0.4が丸めで消え、ペナルティにならない。
        with self.assertRaisesRegex(ValueError, "ペナルティが丸めで消失: 耐性貫通"):
            self.calculate("Tier:1 攻撃+120 耐性貫通-20")
        result, _ = self.calculate("Tier:1 攻撃+120 攻撃手段:剣 速度-20")
        self.assertEqual((result["攻撃"], result["速度"]), (25, -4))

    def test_signed_invalid(self):
        for detail in (
            "Tier:1 攻撃+151 速度-51",
            "Tier:1 攻撃+119 速度-19",
            "Tier:1 攻撃+100 速度-20",
            "Tier:1 攻撃+100 命中+50 速度-50",
            "Tier:1 攻撃+130 命中+10 速度-40",
            "Tier:1 攻撃+150 速度-10 防御-40",
        ):
            with self.subTest(detail=detail), self.assertRaises(ValueError):
                self.calculate(detail)

    def test_signed_converter(self):
        row = {2: "test", 5: "P", 8: "Tier:1 攻撃+150 速度-50"}
        record, _ = row_to_skill(4, row, {}, passive_design_preview=True)
        self.assertEqual((record["攻撃"], record["速度"]), (15, -5))
        self.assertEqual(parse_data_field(record["詳細"])[0]["速度"], -5)
        self.assertIn("速度-5", record["詳細"])
        row = {2: "test", 5: "A", 8: "Tier:1 攻撃+150 速度-50 効果時間:3t"}
        record, _ = row_to_skill(4, row, {}, active_buff_design_preview=True)
        self.assertEqual((record["攻撃"], record["速度"]), (45, -16))
        self.assertEqual(parse_data_field(record["詳細"])[0]["速度"], -16)
        parsed, _, _ = parse_data_field(row[8])
        with self.assertRaises(ValueError):
            calculate_passive_design(parsed, action="A", drawback=1.5)

    def test_count_threshold_and_cap(self):
        for allocations, expected in [
            ("攻撃+62 精神+38", 2),
            ("攻撃+53 精神+27 防御+20", 3),
            ("攻撃+40 精神+20 命中+20 速度+20", 4),
            ("攻撃+20 精神+20 命中+20 速度+20 防御+20", 5),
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
        self.assertEqual(out["威力"], 12)
        out, _ = self.calculate("Tier:3 攻撃手段:剣 攻撃+100")
        self.assertEqual(out["攻撃"], 40)
        out, _ = self.calculate("Tier:3 条件:骨武装生成/浮遊骨武装 攻撃+50 精神+50",
                                {"骨武装生成", "浮遊骨武装"})
        self.assertEqual((out["攻撃"], out["精神"]), (30, 30))

    def test_condition_scope_multipliers(self):
        cases = [
            ({}, "1"),
            ({"攻撃手段": "武器"}, "1.5"),
            ({"攻撃手段": "肉体"}, "1.5"),
            ({"攻撃手段": "遠距離攻撃"}, "1.5"),
            ({"攻撃手段": "剣"}, "2"),
            ({"攻撃手段": "牙"}, "2"),
            ({"条件系統": "炎"}, "2"),
            ({"条件": "骨武装生成"}, "2.5"),
            ({"条件": "森"}, "2.5"),
            ({"条件": "HP50%以下"}, "2"),
            ({"条件": "ガード時"}, "2"),
            ({"条件": "爪"}, "2"),
            ({"攻撃手段": "武器|肉体"}, "1.5"),
            ({"攻撃手段": "剣", "条件系統": "炎", "条件": "森"}, "2.5"),
        ]
        for metadata, factor in cases:
            with self.subTest(metadata=metadata):
                self.assertEqual(condition_multiplier(metadata, {"骨武装生成", "爪"}, known_terrains={"森"}), Decimal(factor))
                self.assertEqual(condition_multiplier(metadata, {"骨武装生成", "爪"}, known_terrains={"森"}, action="A"), Decimal(1) + (Decimal(factor) - 1) / 2)
        with self.assertRaises(ValueError):
            condition_multiplier({"条件": "未確認の地形"}, known_terrains={"森"})

    def test_terrain_and_active_scope(self):
        row = {2: "森林の力", 5: "P", 8: "Tier:1 条件:森 攻撃+100"}
        record, audit = row_to_skill(4, row, {}, passive_design_preview=True, known_passive_terrains={"森"})
        self.assertEqual(record["攻撃"], 25)
        self.assertEqual(Decimal(audit["passive_design"]["condition_multiplier"]), Decimal("2.5"))
        row = {2: "森林の力", 5: "A", 8: "Tier:1 条件:森 攻撃+100 効果時間:3t"}
        record, audit = row_to_skill(4, row, {}, active_buff_design_preview=True, known_passive_terrains={"森"})
        self.assertEqual(record["攻撃"], 55)
        self.assertEqual(Decimal(audit["active_buff_design"]["condition_multiplier"]), Decimal("1.75"))

    def test_invalid(self):
        for detail in (
            "Tier:0 攻撃+100", "Tier:5 攻撃+100", "Tier:3 攻撃+99",
            "Tier:3 攻撃+101", "Tier:3 攻撃+110 精神-10", "Tier:3 攻撃+100 精神+0",
            "Tier:3 攻撃+100%", "Tier:3 未知+100", "Tier:3 威力+100",
            "Tier:3 条件:未確認 攻撃+100", "Tier:3 対象:味方 攻撃+100",
            "Tier:3 精神+50 魔防+50",
            "Tier:3 攻撃+63 精神+37", "Tier:3 攻撃+81 精神+19",
            "Tier:3 攻撃+54 精神+26 防御+20", "Tier:3 攻撃+19 精神+19 命中+19 速度+19 防御+19 魔力+5",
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
        self.assertEqual(result["射程補正"], 20)
        self.assertEqual(parse_data_field(result["詳細"])[0]["射程補正"], 20)
        invalid = {2: "test", 5: "P", 8: "Tier:3 攻撃+100 攻撃+100"}
        with self.assertRaises(ValueError):
            row_to_skill(4, invalid, {}, passive_design_preview=True)
        a = {2: "test", 5: "A", 8: "Tier:3 攻撃+20"}
        old, _ = row_to_skill(4, a, {})
        new, info = row_to_skill(4, a, {}, passive_design_preview=True)
        self.assertEqual(old, new)
        self.assertNotIn("passive_design", info)

    def test_cap_after_rounding(self):
        out, audit = self.calculate("Tier:3 攻撃+62 精神+38")
        self.assertEqual(out["攻撃"], 14)
        self.assertEqual(Decimal(audit["caps"]["攻撃"]), 15)
        out, _ = self.calculate("Tier:2 攻撃+62 精神+38")
        self.assertLessEqual(out["攻撃"], 0.75 * 15)

    def test_active_buff(self):
        row = {2: "buff", 5: "A", 8: "Tier:3 攻撃+50 炎耐性+50 効果時間:3t"}
        record, audit = row_to_skill(4, row, {}, active_buff_design_preview=True)
        self.assertEqual((record["攻撃"], record["炎耐性"]), (35, 35))
        self.assertEqual(Decimal(audit["active_buff_design"]["duration_multiplier"]), 3)
        self.assertEqual(row_to_skill(4, row, {})[0]["攻撃"], 50)
        parsed, _, _ = parse_data_field("Tier:2 防御+100 効果時間:3t")
        self.assertEqual(calculate_passive_design(parsed, action="A", drawback=1.5)[0]["防御"], 70)
        for detail, expected in [("1t", 100), ("2t", 80), ("4t", 50), ("5t", 40), ("持続", 50)]:
            parsed, _, _ = parse_data_field("Tier:3 攻撃+100 効果時間:" + detail)
            self.assertEqual(calculate_passive_design(parsed, action="A")[0]["攻撃"], expected)
        for detail in ("Tier:3 威力+100 効果時間:3t", "Tier:3 攻撃+100 効果時間:0t", "Tier:3 攻撃+100 効果:盾 効果時間:3t"):
            parsed, _, _ = parse_data_field(detail)
            with self.assertRaises(ValueError):
                calculate_passive_design(parsed, action="A")

    def test_sustained_elemental_buff(self):
        cases = [
            ("Tier:2 条件系統:炎 命中+100 効果時間:持続", "命中", 55, "56.25"),
            ("Tier:3 条件系統:炎 耐性貫通+100 効果時間:持続", "耐性貫通", 23, "22.5"),
        ]
        for detail, field, expected, raw in cases:
            with self.subTest(detail=detail):
                parsed, _, _ = parse_data_field(detail)
                result, audit = calculate_passive_design(parsed, action="A")
                self.assertEqual(result[field], expected)
                self.assertEqual(Decimal(audit["unrounded"][field]), Decimal(raw))
                self.assertEqual(Decimal(audit["condition_multiplier"]), Decimal("1.5"))
                self.assertEqual(Decimal(audit["duration_multiplier"]), Decimal("2.5"))
        fixed = {2: "炎の念動力", 5: "A", 8: "対象:自身 条件系統:炎 命中+30 効果時間:持続"}
        old, _ = row_to_skill(4, fixed, {})
        new, audit = row_to_skill(4, fixed, {}, active_buff_design_preview=True)
        self.assertEqual(old, new)
        self.assertNotIn("active_buff_design", audit)

    def test_publish_guard(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            dest = root / "data/source/export/json/スキル一覧.json"
            with self.assertRaises(ValueError):
                convert(root / "missing.xlsx", dest, passive_design_preview=True)
            with self.assertRaises(ValueError):
                convert(root / "missing.xlsx", root / "stage.json",
                        passive_design_preview=True, publish_design=True)
            with self.assertRaises(ValueError):
                convert(root / "missing.xlsx", dest, active_buff_design_preview=True)
            self.assertFalse(dest.exists())


class CounterDesignTests(unittest.TestCase):
    def result(self, detail, trigger=None, action="P"):
        row = {2: "憎悪の蓄積", 5: action, 8: "Tier:2 " + detail}
        record, info = partial_row_to_skill(4, row, {}, {}, {}, trigger=trigger)
        self.assertTrue(record["未完成"])
        self.assertNotIn("攻撃", record)
        return info

    def test_damage_percentage_gate(self):
        import json
        detail = "Tier:2 条件:被ダメージ_4 カウンター:3 攻撃+100"
        fixture = json.loads((Path(__file__).resolve().parents[1] / "config/v39-skill-trigger-test.json").read_text(encoding="utf-8"))
        test_row = next(r for r in fixture["passives"] if r["名前"] == "憎悪の蓄積（検証）")
        for trigger in ("被弾", None):
            row = {2: "憎悪の蓄積", 5: "P", 8: detail if trigger else detail.replace("条件:", "発動:被弾 条件:")}
            record, info = partial_row_to_skill(4185, row, {}, {}, {}, trigger=trigger)
            self.assertEqual(info["counter_design"]["counter"]["damage_percent"], 4)
            self.assertNotIn("攻撃", record)
            for key in ("発動", "条件", "カウンター", "段階補正"):
                self.assertEqual(record[key], test_row[key])
            self.assertEqual([s["攻撃"] for s in record["段階補正"]], [0, 8, 16, 24])

    def test_invalid_damage_percentage(self):
        for number in ("0", "101", "-1", "4.5", "4%", "4/HP50%以下", ""):
            self.assertNotIn("counter_design", self.result(f"条件:被ダメージ_{number} カウンター:3 攻撃+100", "被弾"))
        self.assertNotIn("counter_design", self.result("条件:被ダメージ_4 カウンター:3 攻撃+100", "撃破"))

    def test_limits_and_direct_rounding(self):
        for n, expected in enumerate(([0, 18], [0, 11, 21], [0, 8, 16, 24],
                                      [0, 7, 14, 20, 27], [0, 6, 12, 18, 24, 30]), 1):
            info = self.result(f"発動:被弾 カウンター:{n} 攻撃+100")
            self.assertEqual([s["攻撃"] for s in info["counter_design"]["counter"]["stages"]], expected)

    def test_stronger_condition_only(self):
        for threshold, expected in ((50, 30), (75, 24)):
            info = self.result(f"条件:HP{threshold}%以下 カウンター:3 攻撃+100", "被弾")
            self.assertEqual(info["counter_design"]["values"]["攻撃"], expected)

    def test_mixed(self):
        info = self.result("発動:撃破 カウンター:5 攻撃+60 防御+40")
        self.assertEqual(info["counter_design"]["counter"]["stages"][-1], {"攻撃": 22, "防御": 14})

    def test_invalid(self):
        for detail in ("カウンター:0 攻撃+100", "カウンター:6 攻撃+100", "カウンター:2 攻撃+99",
                       "カウンター:2 発動:撃破 攻撃+100", "カウンター:3 カウンター:2 攻撃+100"):
            self.assertNotIn("counter_design", self.result(detail, "被弾"))
        for event in (None, "未定義"):
            self.assertNotIn("counter_design", self.result("カウンター:3 攻撃+100", event))
        self.assertNotIn("counter_design", self.result("カウンター:3 攻撃+100", "被弾", "A"))


if __name__ == "__main__":
    unittest.main()
