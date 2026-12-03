import unittest
from decimal import Decimal
from cs_skill_json_converter import calculate_design_power, parse_data_field, design_blast_multiplier


class DesignPowerTests(unittest.TestCase):
    def calculate(self, detail):
        parsed, _, _ = parse_data_field(detail)
        result, rewritten, audit = calculate_design_power(parsed, detail, '', {})
        return result, rewritten, audit

    def test_confirmed_design_examples(self):
        cases = [
            ('攻撃タイプ:独立 Tier:3 打撃+100', '打撃', 70),
            ('攻撃タイプ:独立 Tier:3 打撃+100 条件:HP25%以下', '打撃', 105),
            ('攻撃タイプ:独立 Tier:3 打撃+100 使用制約:あり', '打撃', 81),
            ('攻撃タイプ:独立 Tier:3 打撃+100 条件:森 使用制約:TRUE', '打撃', 97),
            ('攻撃タイプ:独立 Tier:3 打撃+100 条件:HP50%以下/HP25%以下', '打撃', 105),
            ('攻撃タイプ:独立 Tier:3 打撃+100 条件:炎の武器', '打撃', 70),
            ('攻撃タイプ:魔法 Rank:5 炎+100 射程:30 炸裂:1', '炎', 72),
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

    def test_invalid_allocation(self):
        for detail in ('打撃+90', '打撃+100 炎-10'):
            with self.subTest(detail=detail), self.assertRaises(ValueError):
                self.calculate('攻撃タイプ:独立 Tier:3 ' + detail)

    def test_unknown_not_guessed(self):
        result, _, audit = self.calculate('攻撃タイプ:独立 Tier:3 打撃+100 条件:不意打ち')
        self.assertEqual(result['打撃'], 70)
        self.assertTrue(audit['warnings'])
        result, _, audit = self.calculate('攻撃タイプ:独立 Tier:3 打撃+100 炸裂:10 範囲:周囲')
        self.assertEqual(result['打撃'], 70)
        self.assertTrue(audit['warnings'])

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
        self.assertEqual(design_blast_multiplier('三角形', 1), Decimal('0.95'))
        self.assertEqual(design_blast_multiplier('周囲', 1), Decimal('0.90'))
        with self.assertRaises(ValueError):
            design_blast_multiplier('周囲', 10)


if __name__ == '__main__':
    unittest.main()
