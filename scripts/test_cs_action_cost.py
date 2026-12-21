import unittest
from decimal import Decimal

from cs_passive_design import action_cost_adjustment, calculate_passive_design
from cs_skill_json_converter import row_to_skill, partial_row_to_skill


class ActionCostTests(unittest.TestCase):
    def skill(self, detail, hp=0, ap=30):
        row = {2: "検証", 5: "A", 6: hp, 7: ap, 8: detail}
        result, _ = row_to_skill(4, row, {}, {}, active_buff_design_preview=True)
        partial, _ = partial_row_to_skill(4, row, {}, {}, None)
        self.assertEqual(partial, result)
        return result

    def test_cost_matrix(self):
        for ct, percent in zip([None, 0, "1t", 2, "3t", 4, 5, 6, 29, 30, 99], [100,100,100,115,130,145,160,160,160,200,200]):
            for hp in (0, 5, 10, 20, 50):
                rate, bonus = action_cost_adjustment(ct, hp)
                self.assertEqual(rate * 100, percent)
                self.assertEqual(bonus * 2, hp)
                self.assertEqual(action_cost_adjustment(ct, hp, recovery=True), (rate, 0))
        self.assertEqual(action_cost_adjustment(3, 5)[1], Decimal("2.5"))
        for ct in (-1, "1.5t", "無制限"):
            with self.assertRaises(ValueError):
                action_cost_adjustment(ct)

    def test_base_and_cost(self):
        base = "攻撃タイプ:独立 Tier:2 炎+100 CT:3t"
        self.assertEqual(self.skill(base, 20)["炎"], 75)
        self.assertEqual(self.skill(base.replace("3t", "30t"), 50)["炎"], 125)
        self.assertEqual(self.skill(base + " 攻撃回数:2", 20)["炎"], 45)
        self.assertEqual(self.skill(base + " 範囲:周囲 炸裂:20", 20)["炎"], 60)
        self.assertEqual(self.skill("攻撃タイプ:加算 Tier:2 打撃+100 CT:3t", 5)["打撃"], 35)

    def test_breath_and_recovery(self):
        breath = "攻撃タイプ:牽制 Tier:1 攻撃手段:吐息 炎+100 射程:10 範囲:単体 CT:3t"
        self.assertEqual(self.skill(breath)["炎"], 20)
        self.assertEqual(self.skill("Tier:3 回復+100 CT:5t", 50)["回復"], 160)
        self.assertEqual(self.skill("攻撃+30 効果時間:3t CT:5t", 20)["攻撃"], 30)

    def test_buff_budget(self):
        self.assertEqual(self.skill("Tier:1 攻撃+100 効果時間:4t CT:5t", 20)["攻撃"], 50)
        x = self.skill("Tier:1 攻撃+50 速度+50 効果時間:6t", 10)
        self.assertEqual((x["攻撃"], x["速度"]), (15, 14))
        self.assertEqual(calculate_passive_design({"Tier":1, "攻撃":100})[0]["攻撃"], 10)

    def test_named_form(self):
        row = {2:"試験", 4:"変身", 5:"A", 8:"効果:変身_ブラッドバット 効果時間:3t"}
        skill, _ = partial_row_to_skill(4, row, {}, {}, None, known_effects=set())
        self.assertEqual(skill["効果"], "変身_ブラッドバット")
        held, _ = partial_row_to_skill(4, {**row, 4:"火"}, {}, {}, None, known_effects=set())
        self.assertTrue(held["未完成"])

    def test_long_ct_is_an_ordinary_cooldown(self):
        row = self.skill("Tier:1 攻撃+100 効果時間:4t CT:30t", 10)
        self.assertEqual(row["攻撃"], 55)
        self.assertEqual(row["CT"], "30t")
        self.assertNotIn("戦闘回数", row)

    def test_cost_substitution(self):
        row = {2: "血の代償", 5: "P", 8: "消費代替:血_HP_5"}
        skill, _ = partial_row_to_skill(4, row, {}, {}, None)
        self.assertEqual(skill["消費代替"], "血_HP_5")
        for detail in ["血_AP_10", "血_HP_0", "HP_血_5", "血_HP_1.5"]:
            held, _ = partial_row_to_skill(4, {**row, 8: "消費代替:" + detail}, {}, {}, None)
            self.assertTrue(held["未完成"])
        held, _ = partial_row_to_skill(4, {**row, 5: "A"}, {}, {}, None)
        self.assertTrue(held["未完成"])
