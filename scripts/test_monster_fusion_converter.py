import unittest

from game_data_converter import CellValue, convert_sheet


class Reader:
    def __init__(self, rows):
        self.rows = rows

    def sheet_rows(self, name):
        for number, row in enumerate(self.rows, 1):
            yield number, {column: CellValue(value) for column, value in enumerate(row) if value is not None}


class FusionConverterTests(unittest.TestCase):
    header = ["素材", "合成結果", "ボーナスクラス", "獲得スキル", "状態", "備考", None, None,
              "元種", "派生クラス", "派生結果", "状態", "備考"]

    def convert(self, rows):
        return convert_sheet(Reader([self.header, *rows]), "モンスター合成", "モンスター合成.json")

    def test_separate_tables_do_not_merge_duplicate_headers(self):
        result = self.convert([["ホース_1,デヴィル_1", "バイコーン", "幻獣", None, "確定", "合成側", None, None,
                                "ウルフ", "ムーンアニマル", "月ウルフ", "候補", "派生側"]])
        self.assertFalse(result.errors)
        self.assertFalse(result.warnings)
        self.assertEqual(result.records, [{"素材": "ホース_1,デヴィル_1", "合成結果": "バイコーン",
                                           "ボーナスクラス": "幻獣", "状態": "確定", "備考": "合成側"}])

    def test_material_category_and_level_notation_survives_export(self):
        materials = "ショゴス_1,デヴィル_1[総合Lv>=15],分類:魔獣_1[総合Lv>=15]"
        result = self.convert([[materials, "ニョグタ", None, None, "確定"]])
        self.assertFalse(result.errors)
        self.assertEqual(result.records[0]["素材"], materials)

    def test_side_only_rows_are_not_recipes(self):
        result = self.convert([[None] * 8 + ["ウルフ", "ムーンアニマル", "月ウルフ", "確定", "派生のみ"]])
        self.assertFalse(result.records)
        self.assertFalse(result.errors)

    def test_draft_status_is_preserved_not_promoted(self):
        result = self.convert([["ホース_1,エンジェル_1", "ユニコーン", None, None, "候補"]])
        self.assertEqual(result.records[0]["状態"], "候補")

    def test_duplicate_recipe_rejected(self):
        row = ["ホース_1,デヴィル_1", "バイコーン", None, None, "確定"]
        result = self.convert([row, row])
        self.assertIn("duplicate_key", [error["type"] for error in result.errors])

    def test_missing_result_is_not_exported(self):
        result = self.convert([["ホース_1", None, None, None, "未定"]])
        self.assertFalse(result.records)
        self.assertEqual(result.skipped_missing_key_rows, 1)

    def test_encounters_combine_spawns_compositions_and_artwork(self):
        header = ["種族名","種族","サブクラス","出現地形","画像ファイル","画像番号","反転表示"]
        rows = [[2,5,6,1,None,None,None],
                ["A","B_1~10","C_1",None,None,None,False],
                ["D","E_2",None,"森","image",1,True],
                ["F",None,None,None,"image",2,False],
                ["G",None,None,None,None,None,None]]
        result = convert_sheet(Reader([header,*rows]),"出現敵","test.json")
        self.assertFalse(result.errors)
        self.assertEqual(result.records,[{"種族名":"A","種族":"B_1~10","サブクラス":"C_1"},
                                        {"種族名":"D","種族":"E_2","出現地形":"森","ID":"出現敵:森:D::",
                                         "画像ファイル":"image","画像番号":1,"反転表示":True},
                                        {"種族名":"F","画像ファイル":"image","画像番号":2,"反転表示":False}])

    def test_normal_spawn_off_keeps_gacha_definition(self):
        header = ["種族名", "種族", "出現地形", "通常出現"]
        rows = [["A", "B_1", "森", " off "], ["C", "D_2", "森", None],
                ["E", "F_3", None, "OFF"]]
        result = convert_sheet(Reader([header, *rows]), "出現敵", "test.json")
        self.assertFalse(result.errors)
        off, common, catalog = result.records
        self.assertEqual(off["通常出現"], "OFF")
        self.assertEqual(off["ID"], "出現敵:森:A::")
        self.assertNotIn("通常出現", common)
        self.assertIn("ID", common)
        self.assertNotIn("ID", catalog)
        bad = convert_sheet(Reader([header, ["A", "B_1", "森", "OF"]]), "出現敵", "test.json")
        self.assertEqual(bad.errors[0]["type"], "invalid_normal_spawn")
        self.assertEqual((bad.errors[0]["row"], bad.errors[0]["column"]), (2, 4))

    def test_faction_membership_does_not_create_terrain_spawns(self):
        header = ["種族名", "種族", "出現地形", "出現勢力", "通常出現", "出現数"]
        rows = [["A", "B_1", None, "アンデッド、ヴァンパイア", "OFF", 0],
                ["C", "D_2", "森", "悪魔"]]
        result = convert_sheet(Reader([header, *rows]), "出現敵", "test.json")
        self.assertFalse(result.errors)
        special, shared = result.records
        self.assertEqual(special["出現勢力"], "アンデッド/ヴァンパイア")
        self.assertEqual(special["通常出現"], "OFF")
        self.assertEqual(special["出現数"], 0)
        self.assertNotIn("ID", special)
        self.assertEqual(shared["出現勢力"], "悪魔")
        self.assertEqual(shared["ID"], "出現敵:森:C::")

    def test_equipment_survives_without_spawn_terrain(self):
        gear = {"武器": "剣_C / 槍_C", "副武器": "盾_U", "胴": "鎧_R", "頭": "兜_U",
                "足": "重靴_C", "装飾1": "腕輪_R", "装飾2": "首飾り_E"}
        header = ["種族名", "種族", "出現地形", "出現数", *gear]
        rows = [["A", "B_1", None, 3, *gear.values()],
                ["C", "D_2", "森", 2, "弓_C"],
                ["E", None, None, None, "杖_C"]]
        result = convert_sheet(Reader([header, *rows]), "出現敵", "test.json")
        self.assertFalse(result.errors)
        self.assertEqual(len(result.records), 2)
        self.assertEqual(result.records[0], {"種族名": "A", "種族": "B_1", **gear})
        self.assertEqual(result.records[1]["武器"], "弓_C")
        self.assertIn("ID", result.records[1])

    def test_composition_only_rows_still_reject_bad_levels(self):
        result = convert_sheet(Reader([["種族名","種族","サブクラス","出現地形","画像ファイル","画像番号"],
                                       ["A","B_0",None,None,None,None]]),"出現敵","test.json")
        self.assertIn("invalid_monster_composition",[e["type"] for e in result.errors])

    def test_other_sheets_still_detect_conflicts(self):
        result = convert_sheet(Reader([["名前", "状態", "状態"], ["検査", "確定", "候補"]]), "別の表", "test.json")
        self.assertIn("duplicate_header_conflict", [error["type"] for error in result.errors])


if __name__ == "__main__":
    unittest.main()
