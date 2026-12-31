"""Regression checks for CS Q allocation and special-effect holds."""
import unittest

from cs_skill_json_converter import partial_row_to_skill, row_to_skill


class PreparationMigrationTests(unittest.TestCase):
    def convert(self, data, ap=30):
        row = {2: "試験", 5: "Q", 7: ap, 8: data}
        record, info = row_to_skill(1, row, {})
        self.assertEqual(sum(info["preparation_design"]["allocation"].values()), 100)
        return record

    def test_undead(self):
        for tier, method, effect, data, expected in [
            (1, "肉体", "腐敗促進/防御ダメージ", "毒+50 呪い+50", {"毒": 12, "呪い": 12}),
            (2, "素手", "凍える指先/速度ダメージ", "氷+100", {"氷": 30}),
            (3, "爪", "壊死の傷痕", "回復量低下+100", {"回復量低下": 75}),
        ]:
            record = self.convert(f"Tier:{tier} 攻撃手段:{method} 効果:{effect} {data}")
            self.assertEqual(record["効果"], effect)
            self.assertEqual(record["攻撃手段"], method)
            for k, v in expected.items():
                self.assertEqual(record[k], v)
                self.assertIn(f"{k}+{v}", record["詳細"])

    def test_stats(self):
        self.assertEqual(self.convert("Tier:2 攻撃手段:声 精神+100", 20)["精神"], 18)
        self.assertEqual(self.convert("Tier:2 攻撃手段:魔法 魔力+100", 25)["魔力"], 25)
        self.assertEqual(self.convert("Tier:1 精神+40 精神接続+60")["精神接続"], 25)
        self.assertEqual(self.convert("Tier:2 精神+60 耐性貫通+40")["耐性貫通"], 4)

    def test_modifiers(self):
        r = self.convert("Tier:2 攻撃手段:眼 全威力+100 射程+10", 20)
        self.assertEqual((r["全威力"], r["射程補正"]), (11, 10))
        r = self.convert("Tier:2 威力+100 攻撃回数:2倍", 30)
        self.assertEqual((r["威力"], r["攻撃回数"], r["攻撃回数方式"]), (17, "2倍", "倍率"))
        r = self.convert("Tier:2 攻撃手段:武器 攻撃回数:2倍加 全威力-50% 威力+100 追加威力:早業 判定:攻撃", 40)
        self.assertEqual((r["攻撃回数"], r["全威力"], r["威力"]), ("2倍加", "-50%", 6))

    def test_held(self):
        row = {2: "毒血付与", 5: "Q", 7: 30, 8: "Tier:2 効果:毒血付与/防御ダメージ 毒+50 呪い+50"}
        record, info = partial_row_to_skill(1, row, {}, {}, {}, known_effects=set())
        self.assertTrue(record["未完成"])
        self.assertNotIn("毒", record)
        self.assertEqual(info["held_preparation_design"]["values"], {"毒": 16, "呪い": 16})

    def test_invalid(self):
        for data in ["精神+25", "精神+100 射程+100",
                     "精神+100 効果:不明", "速度ダメージ+100 効果:凍える指先 攻撃手段:武器"]:
            with self.subTest(data=data), self.assertRaises(ValueError):
                self.convert("Tier:2 " + data)

    def test_blood_uses_bleeding_once(self):
        r = self.convert("Tier:1 条件効果:吸血 出血+100", 20)
        self.assertEqual((r["条件効果"], r["出血"]), ("吸血", 12))
        self.assertFalse({"回復", "効果", "追加効果"}.intersection(r))

    def test_enemy_aura_and_self_penalty(self):
        for fields in ("命中-50 速度-50", "命中ダメージ+50 速度ダメージ+50"):
            row = {2: "腐臭", 5: "P", 8: f"Tier:3 対象:敵 範囲:周囲 {fields} 効果:腐臭"}
            with self.assertRaises(ValueError):
                row_to_skill(1, row, {})
        row[8] = "Tier:3 対象:敵 範囲:周囲 威力+100 効果:腐臭/命中ダメージ/速度ダメージ"
        r, _ = row_to_skill(1, row, {})
        self.assertEqual(r["威力"], 12)
        self.assertNotIn("命中ダメージ", r)
        r, _ = row_to_skill(1, {2: "試験", 5: "P", 8: "対象:自身 命中-15"}, {})
        self.assertEqual(r["命中"], -15)

    def test_curse_keeps_target(self):
        row = {2: "朽ちる力", 5: "P", 8: "Tier:3 条件:限界無視 呪い+100 効果:朽ちる力/防御ダメージ"}
        r, _ = row_to_skill(1, row, {})
        self.assertEqual((r["呪い"], r["効果"]), (20, "朽ちる力/防御ダメージ"))
        self.assertNotIn("防御ダメージ", r)

    def test_petrifying_gaze(self):
        detail = "攻撃タイプ:独立 Tier:3 攻撃手段:眼 呪い+100 効果:石化 射程:15 判定:Lv 追加威力:魔力"
        row = {2: "石化の魔眼", 5: "A", 7: 30, 8: detail}
        record, audit = partial_row_to_skill(1, row, {}, {"石化": "-"}, None, known_effects=set())
        self.assertEqual(audit["design_power"]["allocation"], {"呪い": 100})
        self.assertEqual((record["呪い"], record["効果"], record["射程"]), (48, "石化", 15))
        self.assertNotIn("未完成", record)
        for invalid in ("石化+100", "精神攻撃+100"):
            row[8] = detail.replace("呪い+100", invalid)
            held, _ = partial_row_to_skill(1, row, {}, {}, None, known_effects=set())
            self.assertTrue(held["未完成"])

    def test_riddle_uses_only_illusion_budget(self):
        detail = "攻撃タイプ:魔法 Tier:3 Rank:4 攻撃手段:魔法 対象:敵単体 幻覚+100 射程:20 判定:魔力"
        row = {2: "謎掛けの呪縛", 5: "A", 7: 70, 8: detail, 15: 13}
        old, _ = partial_row_to_skill(1112, row, {}, {}, None, known_effects=set())
        row[8] += " 効果:謎掛け"
        record, info = partial_row_to_skill(1112, row, {}, {}, None, known_effects=set())
        self.assertEqual(info["design_power"]["allocation"], {"幻覚": 100})
        self.assertEqual(record["幻覚"], old["幻覚"])
        self.assertEqual(record["効果"], "謎掛け")
        self.assertEqual(record["対象"], "敵単体")
        self.assertNotIn("拘束", record)
        self.assertNotIn("未完成", record)
        for invalid in ("拘束+100", "幻覚+50 拘束+50", "幻覚+0"):
            bad = {**row, 8: row[8].replace("幻覚+100", invalid)}
            held, _ = partial_row_to_skill(1112, bad, {}, {}, None, known_effects=set())
            self.assertTrue(held["未完成"])
        for bad in ({**row, 8: detail, 9: "謎掛け"}, {**row, 9: "組み付き"},
                    {**row, 8: row[8].replace("判定:魔力", "判定:攻撃")}):
            held, _ = partial_row_to_skill(1112, bad, {}, {}, None, known_effects=set())
            self.assertTrue(held["未完成"])

    def test_status_power_hold(self):
        row = {2: "死蝕", 5: "A", 8: "攻撃タイプ:魔法 Rank:2 死霊+70 呪い+30 効果:死蝕/防御ダメージ"}
        r, audit = partial_row_to_skill(1, row, {}, {}, None, known_effects=set())
        self.assertTrue(r["未完成"])
        self.assertEqual(audit["held_design_power"]["allocation"], {"死霊": 70, "呪い": 30})

    def test_mixed_loss(self):
        row = {2: "生命枯渇", 5: "A", 8: "Tier:2 対象:敵単体 呪い+100 効果時間:2t 効果:回復阻害/再生ダメージ"}
        r, _ = row_to_skill(1, row, {})
        self.assertEqual((r["呪い"], r["効果"]), (15, "回復阻害/再生ダメージ"))

    def test_heal_is_not_stat_damage(self):
        row = {2: "試験", 5: "A", 8: "Tier:2 回復+100"}
        r, info = row_to_skill(1, row, {}, {}, None)
        self.assertGreater(r["回復"], 0)
        self.assertEqual(info["design_power"]["allocation"], {"回復": 100})

    def test_status_shares_not_self_buff(self):
        row = {2: "断罪の印", 5: "A", 8: "Tier:4 対象:敵単体 Cr率耐性ダメージ+50 Cr威力耐性ダメージ+50 効果時間:3t 効果:断罪の印"}
        r, info = partial_row_to_skill(1, row, {}, {}, None, known_effects=set())
        self.assertTrue(r["未完成"])
        self.assertIn("効果:", info["partial_hold"])

    def test_direct_damage_rejected(self):
        for action in "APQ":
            for field in ("防御低下", "攻撃ダメージ", "速度ダメージ"):
                row = {2: "試験", 5: action, 8: f"Tier:2 {field}+100"}
                with self.assertRaisesRegex(ValueError, "効果:"):
                    row_to_skill(1, row, {})
                r, info = partial_row_to_skill(1, row, {}, {}, None, known_effects=set())
                self.assertTrue(r["未完成"])

    def test_stat_tags_do_not_split_power(self):
        row = {2: "断罪の印", 5: "A", 8: "Tier:4 対象:敵単体 射程:30 呪い+100 効果時間:3t 効果:Cr率耐性ダメージ/Cr威力耐性ダメージ"}
        r, info = partial_row_to_skill(1, row, {}, {}, None, known_effects=set())
        self.assertEqual(r["呪い"], 25)
        self.assertEqual(info["status_design"]["allocation"], {"呪い": 100})
        self.assertEqual(r["効果"], "Cr率耐性ダメージ/Cr威力耐性ダメージ")

    def test_timed_stat_damage_effects(self):
        from cs_passive_design import STAT_DAMAGE_EFFECTS
        for tag in STAT_DAMAGE_EFFECTS:
            with self.subTest(tag=tag):
                detail = f"攻撃タイプ:独立 Tier:2 対象:敵単体 威力+100 効果:{tag}_1T"
                row = {2: "試験", 5: "A", 8: detail}
                rec, audit = row_to_skill(1, row, {}, {}, None)
                self.assertEqual(rec["効果"], tag + "_1T")
                self.assertEqual(audit["design_power"]["allocation"], {"威力": 100})
                held, info = partial_row_to_skill(1, row, {}, {}, None, known_effects=set())
                self.assertTrue(held["未完成"])
                self.assertEqual(info["held_timed_stat_damage"]["effects"], [tag + "_1T"])
                with self.assertRaisesRegex(ValueError, "効果:"):
                    row_to_skill(1, {2: "試験", 5: "A", 8: f"Tier:2 {tag}_1T+100"}, {})

    def test_timed_stat_damage_q_and_mixed(self):
        row = {2: "試験", 5: "Q", 7: 30, 8: "Tier:2 攻撃手段:武器 呪い+100 効果:防御ダメージ_1T/精神ダメージ"}
        rec, audit = row_to_skill(1, row, {}, {}, None)
        self.assertEqual(rec["効果"], "防御ダメージ_1T/精神ダメージ")
        self.assertEqual(audit["preparation_design"]["allocation"], {"呪い": 100})
        held, info = partial_row_to_skill(1, row, {}, {}, None, known_effects=set())
        self.assertTrue(held["未完成"])
        self.assertIn("ターン終了", info["partial_hold"])
        row[8] = row[8].replace("_1T", "_2T")
        held, info = partial_row_to_skill(1, row, {}, {}, None, known_effects=set())
        self.assertTrue(held["未完成"])
        self.assertNotIn("held_timed_stat_damage", info)
