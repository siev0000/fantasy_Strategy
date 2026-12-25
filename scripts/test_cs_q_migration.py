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
            (1, "肉体", "腐敗促進", "毒+50 防御低下+50", {"毒": 12, "防御低下": 12}),
            (2, "素手", "凍える指先", "速度低下+100", {"速度低下": 30}),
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
        r = self.convert("Tier:2 攻撃手段:武器 攻撃回数:2倍加 全威力-50% 威力+100 追加威力:早業 判定:攻撃", 40)
        self.assertEqual((r["攻撃回数"], r["全威力"], r["威力"]), ("2倍加", "-50%", 6))

    def test_held(self):
        row = {2: "毒血付与", 5: "Q", 7: 30, 8: "Tier:2 効果:毒血付与 毒+50 防御ダメージ+50"}
        record, info = partial_row_to_skill(1, row, {}, {}, {}, known_effects=set())
        self.assertTrue(record["未完成"])
        self.assertNotIn("毒", record)
        self.assertEqual(info["held_preparation_design"]["values"], {"毒": 16, "防御ダメージ": 16})

    def test_invalid(self):
        for data in ["精神+25", "精神+100 射程+100", "威力+100 攻撃回数:2倍",
                     "精神+100 効果:不明", "速度低下+100 効果:凍える指先 攻撃手段:武器"]:
            with self.subTest(data=data), self.assertRaises(ValueError):
                self.convert("Tier:2 " + data)
