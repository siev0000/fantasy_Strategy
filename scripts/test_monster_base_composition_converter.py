import unittest
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from game_data_converter import (CellValue, SheetResult, convert_sheet,
    expand_selected_tables, validate_monster_base_composition_references,
    CLASS_BASE_FIELDS)


class Reader:
    def __init__(self, rows):
        self.rows = rows

    def sheet_rows(self, name):
        assert name == "出現敵"
        for i, row in enumerate(self.rows, 1):
            yield i, {j: v if isinstance(v, CellValue) else CellValue(v)
                      for j, v in enumerate(row) if v is not None}


class BaseCompositionTests(unittest.TestCase):
    header = ["種族名", "種族", "サブクラス", "ID", "画像ファイル", "画像番号", "画像サイズ連動", "反転表示", "Lv_Min", "Lv_Max"]

    def convert(self, rows, partial=True):
        return convert_sheet(Reader([self.header, *rows]), "モンスター共通データ",
                             "モンスター共通データ.json", partial=partial)

    def test_image_and_id_independent(self):
        r = self.convert([[2,5,6,23,24,7,8], ["A","B_1~10","C_1"], ["D","E_2",None,"enemy","image",2,False,True],
                          ["F",None,None,None,"image",3], ["G",None,None]])
        self.assertFalse(r.errors)
        self.assertEqual(r.records,[{"種族名":"A","種族":"B","サブクラス":"C"},{"種族名":"D","種族":"E","画像ファイル":"image","画像番号":2,"画像サイズ連動":False,"反転表示":True},{"種族名":"F","画像ファイル":"image","画像番号":3}])

    def test_duplicate_encounter_levels_collapse(self):
        r = self.convert([["A","B_1~10","C_1"],["A","B_3","C_5","enemy",None,8,8]])
        self.assertFalse(r.errors)
        self.assertEqual(len(r.records),1)

    def test_conflict_and_invalid_are_held(self):
        r = self.convert([["A","B"],["A","C"],["D","B_0"],["E","B","B"],["F","B_1","C_?"],["G","B"]])
        self.assertFalse(r.errors)
        self.assertEqual(r.records,[{"種族名":"G","種族":"B"}])
        self.assertEqual(r.skipped_partial_rows,4)

    def test_malformed_duplicate_does_not_select_other_row(self):
        r = self.convert([["A","B"],["A",CellValue({"__xlsx_error__":"#REF!"})],["G","B"]])
        self.assertEqual([x["種族名"] for x in r.records],["G"])

    def test_artwork_conflict_does_not_erase_composition(self):
        r = self.convert([["A","B",None,None,"a",1],["A","B",None,None,"b",2]])
        self.assertFalse(r.errors)
        self.assertEqual(r.records,[{"種族名":"A","種族":"B"}])
        self.assertEqual(r.warnings[0]["type"],"ambiguous_common_artwork")

    def test_incomplete_composition_retains_image(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root/"クラス.json").write_text("[]",encoding="utf-8")
            r = self.convert([["A","B",None,None,"a",1]])
            validate_monster_base_composition_references([r],root,partial=True)
            self.assertFalse(r.errors)
            self.assertEqual(r.records,[{"種族名":"A","画像ファイル":"a","画像番号":1}])

    def test_strict_conflict(self):
        r = self.convert([["A","B"],["A","C"],["G","B"]],partial=False)
        self.assertTrue(r.errors)

    def test_missing_header_and_empty_output(self):
        self.assertTrue(convert_sheet(Reader([["種族名","種族"]]),"モンスター共通データ","test.json").errors)
        self.assertTrue(self.convert([["A",None,None]]).errors)

    def test_class_reference_and_staged_class_precedence(self):
        stats = {k:1 for k in CLASS_BASE_FIELDS}
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root/"クラス.json").write_text(json.dumps([{"名前":"B",**stats},{"名前":"C"}]),encoding="utf-8")
            r = self.convert([["A","B"],["D","C"],["F","X"]])
            validate_monster_base_composition_references([r],root,partial=True)
            self.assertEqual([x["種族名"] for x in r.records],["A"])
            self.assertEqual(r.skipped_partial_rows,2)
            staged = SheetResult("クラス","クラス.json",records=[{"名前":"B",**stats},{"名前":"C",**stats}])
            r = self.convert([["D","C"]])
            validate_monster_base_composition_references([staged,r],root,partial=True)
            self.assertEqual(len(r.records),1)
            self.assertFalse(r.errors)

    def test_class_only_update_protects_published_reference(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root/"モンスター共通データ.json").write_text(json.dumps([{"種族名":"A","種族":"B"}]),encoding="utf-8")
            staged = SheetResult("クラス","クラス.json",records=[])
            validate_monster_base_composition_references([staged],root,partial=True)
            self.assertEqual(staged.errors[0]["type"],"base_composition_reference_regression")

    def test_existing_spawn_and_artwork_selection_unchanged(self):
        self.assertEqual(expand_selected_tables(["出現敵"]),["出現敵","モンスター画像参照"])
        self.assertEqual(expand_selected_tables(["モンスター共通データ"]),["モンスター共通データ"])


if __name__ == "__main__":
    unittest.main()
