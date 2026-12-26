import unittest
from decimal import Decimal
from cs_passive_design import BASE, calculate_passive_design, rank_buff_base
from cs_skill_json_converter import parse_data_field, row_to_skill, partial_row_to_skill, looks_like_allocation

def calc(detail, **kwargs):
    return calculate_passive_design(parse_data_field(detail)[0], action="A", **kwargs)

class RankBuffTests(unittest.TestCase):
    def test_tables(self):
        # All numeric stat fields; known representative published baselines.
        expected = {
            "攻撃": (30,45,60,75,35,55,65,70,80,90,100),
            "再生": (45,90,135,180,54,108,135,162,189,216,243),
            "装甲": (60,90,120,150,70,110,125,145,160,180,200),
            "Cr率": (12,18,24,30,14,22,25,29,32,36,40),
            "射程補正": (16,16,30,30,18,18,25,35,35,35,35),
            "移動": (12,18,25,30,14,20,25,30,30,35,40),
        }
        for field, base in BASE.items():
            if field in ("威力","ガード","回復"):
                continue
            values = []
            for tier in range(1,5):
                out,_ = calc(f"Tier:{tier} {field}+100 効果時間:3t")
                values.append(out[field])
            for rank in range(1,8):
                out,audit = calc(f"Rank:{rank} 攻撃手段:魔法 {field}+100 効果時間:3t")
                self.assertEqual(Decimal(audit["unrounded"][field]), rank_buff_base(base,rank)*3)
                values.append(out[field])
            if field in expected:
                self.assertEqual(tuple(values),expected[field])
        self.assertEqual(BASE["再生"],(15,30,45,60))
        self.assertEqual(BASE["装甲"],(20,30,40,50))

    def test_route_and_hold(self):
        row={2:"魔法強化",5:"A",8:"Rank:3 攻撃手段:魔法 対象:味方単体 射程:20 攻撃+100 効果時間:3t"}
        detail=row[8]
        self.assertTrue(looks_like_allocation("A",parse_data_field(detail)[0],detail))
        out, audit = row_to_skill(1,row,{},active_buff_design_preview=True)
        self.assertEqual(out["攻撃"],65)
        self.assertEqual(out["Rank"],3)
        self.assertNotIn("Tier",out)
        self.assertEqual(audit["active_buff_design"]["rank"],3)
        row[8]="Rank:3 攻撃手段:魔法 対象:味方 射程:20 範囲:単体 炸裂:10 攻撃+100 効果時間:3t"
        out,info=partial_row_to_skill(1,row,{}, {}, None)
        self.assertTrue(out["未完成"])
        self.assertIn("held_active_buff_design",info)
        self.assertEqual(info["held_active_buff_design"]["target_multiplier"], "0.4")
        self.assertEqual(info["held_active_buff_design"]["values"], {"攻撃": 25})
        self.assertFalse(info["held_active_buff_design"]["values_are_single_target_reference"])
        self.assertNotIn("攻撃",out)
        row[8]="Rank:2 攻撃手段:魔法 威力+100 効果時間:3t"
        out,info=partial_row_to_skill(1,row,{}, {}, None)
        self.assertTrue(out["未完成"])
        self.assertEqual(info["held_active_buff_design"]["values"],{"威力":32})
        for d in ("Rank:0 攻撃手段:魔法 攻撃+100 効果時間:3t",
                  "Rank:8 攻撃手段:魔法 攻撃+100 効果時間:3t",
                  "Rank:2 Tier:2 攻撃手段:魔法 攻撃+100 効果時間:3t",
                  "Rank:2 攻撃+100 効果時間:3t",
                  "Rank:2 攻撃手段:魔法 善耐性+100 効果時間:3t",
                  "Rank:2 攻撃手段:魔法 悪耐性+100 効果時間:3t",
                  "Rank:2 攻撃手段:魔法 燃焼+100 効果時間:3t"):
            with self.subTest(detail=d),self.assertRaises(ValueError):
                calc(d,allow_unresolved_buff_scope=True)

    def test_ct_and_cost(self):
        for t, val in [(0,30),(1,30),(2,35),(3,40),(4,45),(5,50),(30,50)]:
            out,_=calc(f"Tier:1 攻撃+100 効果時間:3t CT:{t}t")
            self.assertEqual(out["攻撃"],val)
        out,a=calc("Tier:1 攻撃+100 効果時間:3t CT:3t",hp_cost=10)
        self.assertEqual(out["攻撃"],45)
        self.assertEqual(a["hp_bonus"],{"攻撃":5})
        out,a=calc("Tier:1 攻撃+100 効果時間:3t CT:3t 効果:戦闘中1回",hp_cost=5)
        self.assertEqual(Decimal(a["unrounded"]["攻撃"]),Decimal("62.5"))
        self.assertEqual(out["攻撃"],65)

    def test_area_preview_and_cap(self):
        stem="Rank:5 攻撃手段:魔法 対象:味方 射程:30 範囲:単体 炸裂:10 効果時間:4t "
        with self.assertRaises(ValueError):
            calc(stem+"音耐性+70 精神耐性+30",allow_unresolved_buff_scope=True,preview_area_rate=".4")
        out,a=calc(stem+"音耐性+60 精神耐性+40",allow_unresolved_buff_scope=True)
        self.assertEqual(a["target_multiplier"], "0.4")
        self.assertEqual(a["values"], {"音耐性": 18, "精神耐性": 12})
        self.assertIn("scope_review",a)
        self.assertFalse(a["values_are_single_target_reference"])
        for key,cap in a["caps"].items():
            self.assertLessEqual(out[key],Decimal(cap))
        with self.assertRaises(ValueError):
            calc(stem+"音耐性+60 精神耐性+40",preview_area_rate=".4")

    def test_approved_area_rates_and_unsupported_radius(self):
        samples = [
            ("Rank:6 射程:40 炸裂:10 隠密+100 効果時間:4t", {"隠密":60}, "0.4"),
            ("Rank:6 射程:40 炸裂:10 再生+100 効果時間:4t", {"再生":72}, "0.4"),
            ("Rank:7 射程:40 炸裂:20 再生+50 魔法軽減+25 精神+25 効果時間:5t", {"再生":34,"魔法軽減":7,"精神":7}, "0.3"),
            ("Rank:5 射程:30 炸裂:10 音耐性+60 精神耐性+40 効果時間:4t", {"音耐性":18,"精神耐性":12}, "0.4"),
            ("Rank:7 射程:40 炸裂:20 精神+40 命中+30 再生+30 効果時間:4t", {"精神":14,"命中":10,"再生":26}, "0.3"),
            ("Rank:6 射程:40 炸裂:10 精神耐性+50 魔法軽減+50 効果時間:4t", {"精神耐性":18,"魔法軽減":18}, "0.4"),
            ("Rank:6 射程:40 炸裂:20 索敵+60 看破+40 効果時間:4t", {"索敵":30,"看破":20}, "0.3"),
            ("Rank:3 射程:20 炸裂:10 魔法軽減+100 効果時間:4t", {"魔法軽減":20}, "0.4"),
        ]
        for detail, expected, rate in samples:
            with self.subTest(detail=detail):
                detail += " 攻撃手段:魔法 対象:味方 範囲:単体"
                _, audit = calc(detail, allow_unresolved_buff_scope=True)
                self.assertEqual(audit["target_multiplier"], rate)
                self.assertEqual(audit["values"], expected)
                self.assertFalse(audit["values_are_single_target_reference"])
                self.assertIn("倍率確定済み", audit["scope_review"])
        stem = "Rank:6 攻撃手段:魔法 対象:味方 射程:40 範囲:単体 隠密+100 効果時間:4t "
        with self.assertRaisesRegex(ValueError, "倍率未確定"):
            calc(stem+"炸裂:30", allow_unresolved_buff_scope=True)
        with self.assertRaisesRegex(ValueError, "承認済み"):
            calc(stem+"炸裂:10", allow_unresolved_buff_scope=True, preview_area_rate=".3")
        _, legacy = calc(stem.replace("Rank:6", "Tier:4")+"炸裂:10", allow_unresolved_buff_scope=True)
        self.assertTrue(legacy["values_are_single_target_reference"])

    def test_power_reference_and_fixed_defense(self):
        for detail,expected in [
            ("Tier:2 攻撃手段:武器 威力+100 効果時間:3t",27),
            ("Tier:2 攻撃手段:武器 威力+100 判定:攻撃 効果時間:3t",9),
            ("Rank:4 攻撃手段:魔法 炎+100 効果時間:3t",70),
            ("Rank:4 攻撃手段:魔法 炎+100 判定:魔力 追加威力:魔術 効果時間:3t",20),
        ]:
            with self.subTest(detail=detail):
                out,a=calc(detail,allow_unresolved_buff_scope=True)
                self.assertEqual(next(iter(a["values"].values())),expected)
                self.assertIn("scope_review",a)
        for detail in ("Rank:7 攻撃手段:魔法 ガード+135 効果:結界 効果時間:5t",
                       "Rank:2 攻撃手段:魔法 対象:味方単体 効果:空中歩行 効果時間:3t"):
            row={2:"固定",5:"A",8:detail}
            a,_=row_to_skill(1,row,{},active_buff_design_preview=True)
            b,_=row_to_skill(1,row,{})
            self.assertEqual(a,b)

if __name__ == "__main__":
    unittest.main()
