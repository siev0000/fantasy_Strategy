import unittest
from game_data_converter import (CellValue, SheetResult, convert_sheet,
    filter_partial_classes, summon_partial_reasons, fusion_partial_reasons,
    class_has_base_stats, apply_partial_publication)
from pathlib import Path
from tempfile import TemporaryDirectory
import json

class Reader:
    def __init__(self, rows): self.rows=rows
    def sheet_rows(self, name):
        for i,row in enumerate(self.rows,1):
            yield i, {j: v if isinstance(v, CellValue) else CellValue(v) for j,v in enumerate(row) if v is not None}

class PartialTests(unittest.TestCase):
    def test_class_skill_error_only_omits_field(self):
        reader=Reader([["名前","Skill1","Skill2"],["A",CellValue({"__xlsx_error__":"#N/A"}),"B"]])
        result=convert_sheet(reader,"クラス","クラス.json",partial=True)
        self.assertFalse(result.errors)
        self.assertEqual(result.records,[{"名前":"A","Skill2":"B"}])
        self.assertEqual(result.warnings[0]["type"],"partial_skill_omitted")
        self.assertTrue(convert_sheet(reader,"クラス","クラス.json").errors)
    def test_incomplete_row_isolated(self):
        reader=Reader([["名称","分類","総Lv","クラス構成"],["bad","X",CellValue({"__xlsx_error__":"#REF!"}),"A_1"],["good","X",1,"A_1"]])
        result=convert_sheet(reader,"召喚モンスターリスト","召喚モンスターリスト.json",partial=True)
        self.assertFalse(result.errors)
        self.assertEqual([r["名称"] for r in result.records],["good"])
        self.assertEqual(result.skipped_partial_rows,1)
    def test_missing_header_fatal(self):
        result=convert_sheet(Reader([["名称","総Lv"],["A",1]]),"召喚モンスターリスト","test.json",partial=True)
        self.assertEqual(result.errors[0]["type"],"missing_required_headers")
    def test_duplicate_fusion_fatal(self):
        row=["A_1,B_1","C",1,"確定"]
        result=convert_sheet(Reader([["素材","合成結果","Tier","状態"],row,row]),"モンスター合成","test.json",partial=True)
        self.assertIn("duplicate_key",[e["type"] for e in result.errors])
    def test_class_metadata(self):
        base={k:0 for k in ("HP","攻撃","防御","魔力","精神","速度","命中")}
        r=SheetResult("クラス","test.json",records=[{"名前":"A",**base,"Skill1":"#N/A","Skill2":"未完成"},{"名前":"B"},{"名前":"C"}])
        filter_partial_classes(r,[{"名前":"B"}],set())
        self.assertEqual([v["名前"] for v in r.records],["A","B"])
        self.assertNotIn("Skill1",r.records[0]); self.assertEqual(r.records[0]["Skill2"],"未完成")
        self.assertTrue(class_has_base_stats(r.records[0]))
    def test_summon_validation(self):
        rec={"名称":"X","分類":"Y","総Lv":3,"クラス構成":"A_1 B_2"}
        self.assertFalse(summon_partial_reasons(rec,{"A","B"}))
        self.assertTrue(summon_partial_reasons(rec,{"A"}))
        self.assertTrue(summon_partial_reasons({**rec,"総Lv":4},{"A","B"}))
        self.assertTrue(summon_partial_reasons({**rec,"クラス構成":""},{"A","B"}))
        self.assertTrue(summon_partial_reasons({**rec,"総Lv":True},{"A","B"}))
    def test_fusion_candidates_and_special(self):
        defaults={"materialGroups":{"鳥系":["B"]},"specialRecipes":[{"合成結果":"特例"}]}
        rec={"合成結果":"C","素材":"A_1,鳥系_1[総合Lv>=15]","Tier":2,"状態":"候補","ボーナスクラス":"B"}
        self.assertFalse(fusion_partial_reasons(rec,{"A","B"},defaults))
        self.assertTrue(fusion_partial_reasons({**rec,"状態":"未定"},{"A","B"},defaults))
        self.assertTrue(fusion_partial_reasons({**rec,"素材":"A_1,素養:炎_1"},{"A","B"},defaults))
        self.assertTrue(fusion_partial_reasons({**rec,"素材":"A_1"},{"A","B"},defaults))
        self.assertTrue(fusion_partial_reasons({**rec,"ボーナスクラス":"Z"},{"A","B"},defaults))
        self.assertFalse(fusion_partial_reasons({**rec,"合成結果":"特例","素材":"専用定義"},{"A","B"},defaults))
    def test_existing_class_regression_stops(self):
        base={k:1 for k in ("HP","攻撃","防御","魔力","精神","速度","命中")}
        r=SheetResult("クラス","test.json",records=[{"名前":"A"}])
        filter_partial_classes(r,[{"名前":"A",**base}],set())
        self.assertIn("partial_existing_class_regression",[e["type"] for e in r.errors])
    def test_removed_class_reference_stops(self):
        base={k:1 for k in ("HP","攻撃","防御","魔力","精神","速度","命中")}
        with TemporaryDirectory() as d:
            root=Path(d)
            for name,rows in {"クラス":[{"名前":"A",**base},{"名前":"B",**base}], "スキル一覧":[],"説明":[],"テストスキル":[],"出現敵":[{"ID":"enemy","種族":"A_1~5"}],"種族":[],"召喚モンスターリスト":[]}.items():
                (root/(name+".json")).write_text(json.dumps(rows,ensure_ascii=False),encoding="utf-8")
            result=SheetResult("クラス","クラス.json",records=[{"名前":"B",**base}])
            apply_partial_publication([result],root)
            self.assertIn("partial_class_reference_regression",[e["type"] for e in result.errors])
            self.assertEqual(result.errors[0]["name"],"A")
    def test_removed_class_and_enemy_joint_update(self):
        base={k:1 for k in ("HP","攻撃","防御","魔力","精神","速度","命中")}
        with TemporaryDirectory() as d:
            root=Path(d)
            for name,rows in {"クラス":[{"名前":"A",**base},{"名前":"B",**base}], "スキル一覧":[],"説明":[],"テストスキル":[],"種族":[],"召喚モンスターリスト":[]}.items():
                (root/(name+".json")).write_text(json.dumps(rows,ensure_ascii=False),encoding="utf-8")
            classes=SheetResult("クラス","クラス.json",records=[{"名前":"B",**base}])
            enemies=convert_sheet(Reader([["出現地形","種族名","種族","サブクラス","通常出現"],
                ["森","base","A_1~5"],["森","sub","B_2","A_1〜3","OFF"],["森","keep","B_2"]]),
                "出現敵","出現敵.json",partial=True)
            apply_partial_publication([classes,enemies],root)
            self.assertFalse(classes.errors or enemies.errors)
            self.assertEqual([r["種族名"] for r in enemies.records],["sub","keep"])
            self.assertNotIn("サブクラス",enemies.records[0])
            self.assertEqual(enemies.records[0]["通常出現"],"OFF")
            self.assertEqual(enemies.skipped_partial_rows,1)
            self.assertEqual([(w["name"],w["cell"]) for w in enemies.warnings],[("base","C2"),("sub","D3")])
    def test_enemy_only_update_does_not_restore_missing_class(self):
        with TemporaryDirectory() as d:
            root=Path(d)
            (root/"クラス.json").write_text(json.dumps([{"名前":"B"}],ensure_ascii=False),encoding="utf-8")
            header=["出現地形","種族名","種族","通常出現"]
            bad=["森","bad","A_1","OFF"]
            enemies=convert_sheet(Reader([header,bad,["森","good","B_1"]]),"出現敵","出現敵.json",partial=True)
            apply_partial_publication([enemies],root)
            self.assertEqual([r["種族名"] for r in enemies.records],["good"])
            all_bad=convert_sheet(Reader([header,bad]),"出現敵","出現敵.json",partial=True)
            apply_partial_publication([all_bad],root)
            self.assertEqual(all_bad.errors[0]["type"],"partial_no_valid_records")
    def test_enemy_formula_errors_remain_fatal(self):
        r=convert_sheet(Reader([["出現地形","種族名","種族","通常出現"],["森","A","B_1",CellValue({"__xlsx_error__":"#REF!"})]]),"出現敵","test.json",partial=True)
        self.assertEqual(r.errors[0]["type"],"xlsx_formula_error")
    def test_other_table_still_strict(self):
        r=convert_sheet(Reader([["名前","値"],["A",CellValue({"__xlsx_error__":"#REF!"})]]),"道具","test.json",partial=True)
        self.assertTrue(r.errors)

if __name__=="__main__": unittest.main()
