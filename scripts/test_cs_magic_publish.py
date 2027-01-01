import unittest

from cs_skill_json_converter import partial_row_to_skill


TABLE = {"魔法": (90, 120, 140, 165, 185, 210, 230), "対応Tier": (1, 2, 2, 3, 3, 4, 4)}


class MagicPublishTests(unittest.TestCase):
    def convert(self, name, detail, *, held=False):
        row = {2: name, 5: "A", 7: 60, 8: detail, 15: 10}
        record, info = partial_row_to_skill(1, row, {}, {"麻痺": "-"}, TABLE,
                                            known_effects={"麻痺", "凍結", "命中ダメージ"})
        self.assertEqual(bool(record.get("未完成")), held, info)
        if not held:
            self.assertEqual(record["行動"], "A")
            self.assertNotIn("partial_removed_effects", info)
        return record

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

    def test_fixed_magic_is_not_rank_buff(self):
        for name, values in (
            ("炎の壁", "炎+30 範囲:ライン 射程:20"), ("地吹雪", "氷+55 盲目+60 体幹+70"),
            ("極渦", "氷+75 効果:吹雪/凍結"), ("乱流", "速度+35 移動回避+25"),
            ("流水の足", "速度+50 移動回避+45"), ("影の膜", "隠密+75 騙す+25 光耐性-10 効果:影"),
            ("夜の衣", "魔法軽減+35 光軽減+35 隠密+65"), ("天使の祝福", "攻撃+9.375 防御+9.375 精神+9.375"),
            ("幻惑", "幻覚+30 呪い+15 効果:命中ダメージ"), ("言霊・命", "攻撃+15 命中+15"),
        ):
            with self.subTest(name=name):
                method = "魔法/声" if name == "言霊・命" else "魔法"
                detail = f"Rank:3 攻撃手段:{method} 効果時間:3t {values}"
                self.assertEqual(self.convert(name, detail)["詳細"], detail)
        self.convert("乱流", "Rank:2 攻撃手段:魔法 効果時間:6t 速度+35 移動回避+5", held=True)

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
        prefix = "攻撃タイプ:魔法 攻撃手段:魔法 射程:40 雷+80 効果:麻痺 "
        for name, scope, power in (("神雷", "Rank:7 範囲:単体", 185),
                                   ("雷円環", "Rank:6 範囲:炸裂 炸裂:30 高度:空中", 117)):
            r = self.convert(name, prefix + scope)
            self.assertEqual((r["雷"], r["効果"]), (power, "麻痺"))
            self.assertNotIn("麻痺", r)
            self.assertNotIn("麻痺+", r["詳細"])
        self.convert("他の魔法", prefix + "Rank:7", held=True)
        self.convert("神雷", prefix.replace("雷+80", "雷+75") + "Rank:7", held=True)
