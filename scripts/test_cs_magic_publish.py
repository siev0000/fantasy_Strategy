import unittest

from cs_skill_json_converter import partial_row_to_skill


TABLE = {"魔法": (90, 120, 140, 165, 185, 210, 230), "対応Tier": (1, 2, 2, 3, 3, 4, 4)}


class MagicPublishTests(unittest.TestCase):
    def test_crown_charm_and_hallucination_placement(self):
        magic = "攻撃タイプ:魔法 攻撃手段:魔法 判定:魔力 "
        crown = self.convert("水晶の冠", magic + "Rank:6 対象:自身 切断+50 貫通+50 効果:自動攻撃 効果時間:6t")
        self.assertEqual((crown["効果"], crown["切断"], crown["貫通"]), ("自動攻撃", 29, 29))
        charm = self.convert("月の魅惑", magic + "Rank:3 対象:敵単体 射程:20 精神攻撃+100 効果:魅了")
        self.assertEqual(charm["効果"], "魅了")
        area = magic + "Rank:3 対象:地点 射程:20 範囲:炸裂 炸裂:15 幻覚+100 効果:設置"
        row = self.convert("虹の幻影", area + " 効果時間:3t")
        self.assertEqual((row["効果"], row["効果時間"], row["幻覚"]), ("設置", "3t", 130))
        self.convert("虹の幻影", area, held=True)

    def test_period_blast_keeps_first_hit_and_duration(self):
        for period, element in (("昼", "炎"), ("夜", "氷")):
            tag = "時間帯_" + period
            detail = ("攻撃タイプ:魔法 Rank:7 攻撃手段:魔法 対象:地点 射程:100 範囲:炸裂 炸裂:50 "
                      f"{element}+20 光+13 盲目+67 効果:{tag} 効果時間:6t 判定:魔力")
            record = self.convert("試験", detail)
            self.assertEqual((record["効果"], record["効果時間"]), (tag, "6t"))
            self.assertNotIn("回復", record)
            self.assertGreater(record["盲目"], 0)
            single = self.convert("試験", detail.replace("6t", "1t"))
            self.assertEqual(record[element], single[element])
            row = {2: "時刻条件", 5: "P", 8: f"Tier:1 条件:{tag} 攻撃+100"}
            passive, info = partial_row_to_skill(1, row, {}, {}, TABLE, known_effects=set())
            self.assertEqual(passive["行動"], "P", info)
            self.assertEqual(passive["条件"], tag)
            # 一度公開しても、月相など別の効果まで解禁しない。
            held, info = partial_row_to_skill(2, {2: "試験", 5: "A", 8: f"効果:{tag} 効果時間:2t"},
                                              {}, {}, TABLE, known_effects={tag})
            self.assertTrue(held["未完成"], info)

    def test_elemental_weapon_buff_does_not_require_an_effect(self):
        for element in ("炎", "氷"):
            detail = ("Rank:6 攻撃手段:武器 対象:味方単体 射程:40 "
                      f"{element}+50 光+50 効果時間:4t 判定:魔力")
            record = self.convert("試験", detail)
            self.assertNotIn("効果", record)
            self.assertEqual(record["対象"], "味方単体")
            self.assertEqual(record["攻撃手段"], "武器")
            self.convert("試験", detail.replace("手段:武器", "手段:魔法"), held=True)
            self.assertEqual((record[element], record["光"]), (14, 14))
            shorter = self.convert("試験", detail.replace("4t", "2t"))
            self.assertLess(record["光"], shorter["光"])
            self.convert("試験", detail.replace("味方単体", "味方").replace("射程:40", "射程:40 炸裂:10 範囲:単体"), held=True)

    def test_arc_and_instant_tornado_keep_their_effects_across_exports(self):
        for name, detail, effect in (
            ("月弓", "Rank:4 対象:敵単体 射程:30 貫通+55 光+45 効果:曲射", "曲射"),
            ("砂竜巻", "Rank:5 対象:敵 射程:30 範囲:柱 打撃+45 盲目+55 効果:竜巻 炸裂:15 高さ:5 方向:上昇", "竜巻"),
        ):
            detail = "攻撃タイプ:魔法 攻撃手段:魔法 " + detail + " 判定:魔力"
            first = self.convert(name, detail)
            self.assertEqual(first["効果"], effect)
            self.assertIn("効果:" + effect, first["詳細"])
            again, _ = partial_row_to_skill(1, {2: name, 5: "A", 7: 60, 8: detail, 15: 10},
                                            {}, {}, TABLE, known_effects={"曲射", "竜巻"})
            self.assertEqual(first, again)

    def test_column_does_not_unlock_a_tornado_buff(self):
        row = {2: "試験", 5: "P", 8: "効果:竜巻"}
        record, info = partial_row_to_skill(1, row, {}, {}, TABLE, known_effects={"竜巻"})
        self.assertTrue(record["未完成"])
        self.assertIn("竜巻", info["partial_hold"])

    def convert(self, name, detail, *, held=False):
        row = {2: name, 5: "A", 7: 60, 8: detail, 15: 10}
        record, info = partial_row_to_skill(1, row, {}, {"麻痺": "-"}, TABLE,
                                            known_effects={"麻痺", "凍結", "命中ダメージ"})
        self.assertEqual(bool(record.get("未完成")), held, info)
        if not held:
            self.assertEqual(record["行動"], "A")
            self.assertNotIn("partial_removed_effects", info)
        return record

    def test_discharge_power_is_separate_from_shield(self):
        detail = "Rank:2 攻撃手段:魔法 対象:自身 雷+30 射程:0 効果:盾 ガード+70 判定:魔力 効果時間:3t"
        row = self.convert("放電の盾", detail)
        self.assertEqual((row["ガード"], row["雷"], row["効果"]), (84, 36, "盾"))
        self.convert("盾", detail, held=True)
        self.convert("放電の盾", detail.replace("自身", "敵"), held=True)

    def test_spring_thunder_keeps_all_three_effects(self):
        detail = "攻撃タイプ:魔法 Rank:7 攻撃手段:魔法 雷+80 打撃+20 射程:50 炸裂:50 効果:森_変換/天候_雷雨/感電 対象:地点 範囲:炸裂 効果時間:3t CT:10t 判定:魔力"
        record, _ = partial_row_to_skill(1095, {2: "春雷", 5: "A", 7: 100, 8: detail, 15: 30},
                                         {}, {}, TABLE, known_effects={"森_変換", "天候_雷雨", "感電"})
        self.assertFalse(record.get("未完成"))
        self.assertEqual(record["効果"], "森_変換/天候_雷雨/感電")
        self.assertEqual((record["雷"], record["打撃"], record["炸裂"]), (81, 20, 50))

    def test_defense_scales_only_guard_and_rounds_last(self):
        for rank, shield, barrier in ((1, 63, 126), (4, 116, 231)):
            detail = f"Rank:{rank} 攻撃手段:魔法 効果時間:3t ガード+70 光耐性+30 効果:"
            a = self.convert("聖盾", detail + "盾")
            b = self.convert("吸収の帯", detail + "障壁")
            self.assertEqual((a["ガード"], b["ガード"]), (shield, barrier))
            self.assertEqual(a["光耐性"], b["光耐性"])
            self.assertIn(f"ガード+{barrier}", b["詳細"])

    def test_defense_fixed_and_multi_resist(self):
        prefix = "Rank:4 攻撃手段:魔法 効果時間:3t "
        self.assertEqual(self.convert("命の泡", prefix + "効果:障壁 ガード+100")["ガード"], 100)
        self.assertEqual(self.convert("魔法の守り", prefix + "効果:盾 ガード+100")["ガード"], 165)
        self.convert("命の泡", prefix + "効果:盾 ガード+100", held=True)
        shell = "Rank:5 攻撃手段:魔法 効果時間:3t 効果:盾 ガード+70 炎耐性+10 雷耐性+10 酸耐性+10"
        r = self.convert("海の外套", shell)
        self.assertEqual([r[k] for k in ("ガード", "炎耐性", "雷耐性", "酸耐性")], [130, 8, 8, 8])
        self.convert("海の外套", shell.replace("酸耐性+10", "酸耐性+5"), held=True)
        self.convert("海の外套", shell + " 魔法ガード+100", held=True)
        self.convert("別の盾", shell, held=True)

    def test_rank_spells_use_allocations(self):
        cases = (
            ("炎の壁", "攻撃タイプ:魔法 Rank:3 攻撃手段:魔法 対象:地点 射程:20 範囲:ライン 効果時間:2t 炎+100 判定:魔力",
             {"炎": 85}),
            ("地吹雪", "攻撃タイプ:魔法 Rank:5 攻撃手段:魔法 対象:敵 射程:20 範囲:全体 効果時間:4t 氷+30 盲目+30 体幹+40 判定:魔力",
             {"氷": 22, "盲目": 22, "体幹": 29}),
            ("極渦", "攻撃タイプ:魔法 Rank:7 攻撃手段:魔法 対象:敵 射程:20 範囲:全体 待機時間:1t 効果時間:6t 氷+100 効果:天候_吹雪/凍結 判定:魔力",
             {"氷": 55, "効果": "天候_吹雪/凍結"}),
            ("乱流", "Rank:2 攻撃手段:魔法 対象:自身 射程:0 効果時間:6t 条件:水 速度+60 移動回避+40",
             {"速度": 45, "移動回避": 30}),
            ("流水の足", "Rank:4 攻撃手段:魔法 対象:自身 射程:0 効果時間:6t 条件:水 速度+55 移動回避+45",
             {"速度": 55, "移動回避": 45}),
            ("影の膜", "Rank:1 攻撃手段:魔法 対象:自身 射程:0 効果時間:6t 隠密+75 騙す+45 光耐性-20 効果:影",
             {"隠密": 40, "騙す": 25, "光耐性": -5, "効果": "影"}),
            ("夜の衣", "Rank:4 攻撃手段:魔法 対象:味方 射程:20 範囲:周囲 効果時間:5t 魔法軽減+25 光耐性+25 隠密+50",
             {"魔法軽減": 5, "光耐性": 5, "隠密": 20, "範囲": "周囲"}),
            ("天使の祝福", "Rank:3 攻撃手段:魔法 対象:味方単体 射程:10 効果時間:3t 攻撃+34 防御+33 精神+33",
             {"攻撃": 30, "防御": 30, "精神": 30}),
            ("幻惑", "攻撃タイプ:魔法 Rank:3 攻撃手段:魔法 対象:敵 範囲:単体 射程:15 幻覚+65 呪い+35 効果:命中ダメージ 効果時間:3t 判定:精神",
             {"幻覚": 95, "呪い": 51, "効果": "命中ダメージ"}),
            ("言霊・命", "Rank:2 攻撃手段:魔法/声 対象:味方単体 射程:10 効果時間:3t 攻撃+50 命中+50",
             {"攻撃": 30, "命中": 30, "攻撃手段": "魔法/声"}),
            ("聖盾", "Rank:3 攻撃手段:魔法 対象:味方単体 射程:20 効果時間:3t 光耐性+30 効果:盾 ガード+70",
             {"ガード": 98, "光耐性": 18, "対象": "味方単体", "射程": 20}),
            ("白銀要塞", "Rank:6 攻撃手段:魔法 対象:味方 射程:30 範囲:全体 効果時間:3t 遠隔軽減+30 効果:盾 ガード+70",
             {"ガード": 147, "遠隔軽減": 25, "対象": "味方", "射程": 30, "範囲": "全体"}),
        )
        for name, detail, expected in cases:
            with self.subTest(name=name):
                record = self.convert(name, detail)
                for key, value in expected.items():
                    self.assertEqual(record[key], value)
                if name in ("白銀要塞", "夜の衣"):
                    self.assertNotIn("炸裂", record)
                if name == "影の膜":
                    self.assertIn("光耐性-5", record["詳細"])

    def test_invalid_rank_buff_is_not_published_as_a_fixed_value(self):
        self.convert("乱流", "Rank:2 攻撃手段:魔法 対象:自身 効果時間:6t 条件:水 速度+35 移動回避+25", held=True)
        self.convert("流水の足", "Rank:4 攻撃手段:魔法 対象:自身 効果時間:6t 速度+55 移動回避+45", held=True)
        self.convert("影の膜", "Rank:1 攻撃手段:魔法 対象:自身 効果時間:6t 隠密+75 騙す+45 光耐性-20", held=True)
        self.convert("夜の衣", "Rank:4 攻撃手段:魔法 対象:味方 射程:20 範囲:周囲 炸裂:20 効果時間:5t 隠密+100", held=True)

    def test_heavenly_fire_and_legacy_penetration(self):
        detail = ("攻撃タイプ:魔法 Rank:7 攻撃手段:魔法 射程:40 範囲:柱 炸裂:20 高さ:5 "
                  "炎+80 耐性貫通+20 効果:ドレイン_40 CT:10t")
        r = self.convert("天火", detail)
        self.assertEqual((r["炎"], r["耐性貫通"], r["効果"]), (215, 5, "ドレイン_40"))
        self.assertIn("炎+215 耐性貫通+5", r["詳細"])
        self.convert("天火", detail.replace("炎+80", "炎+70"), held=True)
        r = self.convert("水晶槍", "攻撃タイプ:魔法 Rank:2 攻撃手段:魔法 貫通+100 耐性貫通+15")
        self.assertEqual(r["耐性貫通"], 15)

    def test_lightning_paralysis_is_derived_only_at_runtime(self):
        prefix = "攻撃タイプ:魔法 攻撃手段:魔法 射程:40 雷+100 効果:麻痺 "
        for name, scope, power in (("神雷", "Rank:7 範囲:単体", 210),
                                   ("雷円環", "Rank:6 範囲:炸裂 炸裂:30 高度:空中", 133)):
            r = self.convert(name, prefix + scope)
            self.assertEqual((r["雷"], r["効果"]), (power, "麻痺"))
            self.assertNotIn("麻痺", r)
            self.assertNotIn("麻痺+", r["詳細"])
            self.convert(name, prefix.replace("雷+100", "雷+80") + scope, held=True)
