import unittest
from game_data_converter import CellValue, convert_sheet

class Reader:
    def __init__(self, tables):
        self.tables = tables
        self.sheet_targets = dict.fromkeys(tables)
    def sheet_rows(self, name):
        yield from self.tables[name]

def cells(values):
    return {i: CellValue(value=value) for i, value in values.items()}

class DictionaryBoundaryTests(unittest.TestCase):
    def test_adjacent_dictionary_tables_keep_independent_columns(self):
        reader = Reader({'用語辞書': [
            (1, cells({0:'追加効果',1:'説明',2:'威力補正倍率',3:'技能名',4:'説明',5:'関連ステータス',7:'範囲タイプ',8:'説明',9:'処理タイプ',11:'ゴーレム名',12:'必要地形',13:'基礎素材費'})),
            (2, cells({0:'連鎖',1:'効果説明',2:1.2,3:'交渉',4:'技能説明',5:'精神',7:'単体',8:'範囲説明',9:'single',11:'マッドゴーレム',12:'湿地',13:'石材:10'}))]})
        expected = {'効果': {'追加効果':'連鎖','説明':'効果説明','威力補正倍率':1.2},
                    '説明': {'技能名':'交渉','説明':'技能説明','関連ステータス':'精神'},
                    '範囲': {'範囲タイプ':'単体','説明':'範囲説明','処理タイプ':'single'}}
        for name, record in expected.items():
            with self.subTest(name=name):
                result=convert_sheet(reader,name,name+'.json')
                self.assertFalse(result.errors)
                self.assertFalse(result.warnings)
                self.assertEqual(result.records,[record])

    def test_duplicate_headers_inside_same_table_still_error(self):
        reader = Reader({'用語辞書': [(1,cells({0:'追加効果',1:'説明',2:'説明',3:'技能名'})), (2,cells({0:'連鎖',1:'a',2:'b',3:'交渉'}))]})
        result=convert_sheet(reader,'効果','効果.json')
        self.assertTrue(any(e['type']=='duplicate_header_conflict' for e in result.errors))

if __name__ == '__main__':
    unittest.main()
