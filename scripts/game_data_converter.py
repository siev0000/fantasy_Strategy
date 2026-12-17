#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""@game_data の XLSX エクスポートをゲーム用 JSON へ変換する。

既存 JSON はマージしない。現在のスプレッドシート列だけから毎回再生成する。
空セルは省略し、0 / False は保持する。数式は XLSX 内の計算済み値を使用する。

例:
  python scripts/game_data_converter.py --input path/to/game_data.xlsx --dry-run
  python scripts/game_data_converter.py --input path/to/game_data.xlsx
  python scripts/game_data_converter.py --input path/to/game_data.xlsx --sheet 種族 --sheet クラス
  python scripts/game_data_converter.py --input path/to/game_data.xlsx --list
"""

from __future__ import annotations

import argparse
import json
import math
import os
import re
import sys
import tempfile
import zipfile
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from pathlib import Path, PurePosixPath
from typing import Any, Iterable
import xml.etree.ElementTree as ET

VERSION = "1.2.1"
MAIN_NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
DOC_REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
DEFAULT_OUTPUT_DIR = Path("data/source/export/json")
DEFAULT_REPORT = Path("artifacts/game-data-converter-report.json")

# 通常変換するシートだけを明示する。CS / 画面は対象外。スキル一覧はCS専用変換器で生成する。
SHEET_TO_JSON = {
    "画像反転": "画像反転.json",
    "召喚モンスターリスト": "召喚モンスターリスト.json",
    "モンスター合成": "モンスター合成.json",
    "ゴーレム作成レシピ": "ゴーレム作成レシピ.json",
    "道具": "道具.json",
    "クラス": "クラス.json",
    "種族": "種族.json",
    "命名辞書": "命名辞書.json",
    "勢力": "勢力.json",
    "説明": "説明.json",
    "技能": "技能.json",
    "範囲": "範囲.json",
    "効果": "効果.json",
    "地形": "地形.json",
    "出現敵": "出現敵.json",
    "モンスター画像参照": "モンスター画像参照.json",
    "モンスター共通データ": "モンスター共通データ.json",
    "災害": "災害.json",
    "都市基本データ": "都市基本データ.json",
    "都市": "都市.json",
    "外交姿勢": "外交姿勢.json",
    "組織": "組織.json",
    "体制": "体制.json",
    "施設": "施設.json",
    "研究": "研究.json",
    "付与": "付与.json",
    "消費量": "消費量.json",
    "装備": "装備.json",
    "ネームド武器": "ネームド武器.json",
    "ネームドユニット": "ネームドユニット.json",
    "勝利対象土地": "勝利対象土地.json",
    "特産品": "特産品.json",
    "性格会話": "性格会話.json",
}

# Logical tables keep their runtime names even when the editing tabs are combined.
# Column bounds are zero-based and end-exclusive; each table starts on row 1.
MERGED_SHEET_TABLES = {
    "効果": ("用語辞書", 0, 2),
    "説明": ("用語辞書", 3, 5),
    "範囲": ("用語辞書", 6, 9),
    "ゴーレム作成レシピ": ("用語辞書", 11, 14),
    "体制": ("国家設定", 0, 25),
    "外交姿勢": ("国家設定", 26, 35),
    "組織": ("国家設定", 36, 40),
}

RACE_TABLE_COLUMNS = {
    "key":"種族", "name":"種族", "className":"能力クラス", "icon":"画像", "summary":"概要",
    "detail":"詳細", "traits":"特徴", "使用可":"使用可", "旧名称":"旧名称", "設定メモ":"設定メモ",
    "推奨クラス":"推奨クラス", "推奨都市特化":"推奨都市特化",
    "男性名候補":"男性名候補", "女性名候補":"女性名候補",
    **{key:key for key in ("マーカー文字", "マーカー色", "初期人数", "高さ", "ヒーロー", "軍隊", "土地")},
}
FACTION_TABLE_COLUMNS = {
    "種族":"種族", "カナ":"能力クラス", "使用可":"使用可", "旧名称":"旧名称",
    "推奨クラス":"推奨クラス", "推奨都市特化":"推奨都市特化",
    **{key:key for key in ("マーカー文字", "マーカー色", "初期人数", "高さ", "ヒーロー", "軍隊", "土地")},
}


def has_unified_race_table(reader):
    if "種族" not in getattr(reader, "sheet_targets", {}):
        return False
    first = next(iter(reader.sheet_rows("種族")), (0, {}))[1]
    return {"種族", "能力クラス", "使用可"}.issubset({cell.value for cell in first.values() if isinstance(cell.value, str)})


def projected_race_rows(reader, table_name):
    rows = iter(reader.sheet_rows("種族"))
    number, header = next(rows)
    source_columns = {str(cell.value).strip():col for col,cell in header.items() if isinstance(cell.value,str)}
    fields = RACE_TABLE_COLUMNS if table_name == "種族" else FACTION_TABLE_COLUMNS
    yield number, {i:CellValue(value=field) for i,field in enumerate(fields)}
    for number, cells in rows:
        yield number, {i:cells.get(source_columns.get(source),CellValue()) for i,source in enumerate(fields.values())}


def validate_unified_race_table(reader):
    if not has_unified_race_table(reader):
        return
    rows = iter(reader.sheet_rows("種族"))
    _, header = next(rows)
    columns = {str(cell.value).strip():col for col,cell in header.items() if isinstance(cell.value,str)}
    required = set(RACE_TABLE_COLUMNS.values()) - {"旧名称", "設定メモ", "推奨クラス", "推奨都市特化", "男性名候補", "女性名候補"}
    if not required.issubset(columns):
        raise ValueError(f"種族: 統合表の列が不足しています: {', '.join(sorted(required-columns.keys()))}")
    class_rows = {}
    if "クラス" in reader.sheet_targets:
        class_rows = {row.get("名前"):row for row in convert_sheet(reader,"クラス","クラス.json").records}
    city_names = {row.get("項目名") for row in convert_sheet(reader,"都市","都市.json").records
                  if row.get("レア度") == "通常" and row.get("影響タイプ") == "都市補正"} if "都市" in reader.sheet_targets else set()
    used = {}
    for number,cells in rows:
        record = {key:normalize_value(cells.get(col,CellValue()).value) for key,col in columns.items()}
        name = record.get("種族")
        if not name:
            if record.get("使用可") is True:
                raise ValueError(f"種族!行{number}: 使用可TRUEですが種族名がありません")
            continue
        if not isinstance(name,str) or name in used:
            raise ValueError(f"種族!行{number}: 種族名が不正または重複しています: {name}")
        aliases = record.get("旧名称")
        if is_blank(aliases):
            aliases = []
        if not isinstance(aliases,list) or any(not isinstance(value,str) or not value.strip() for value in aliases):
            raise ValueError(f"種族!行{number}: 旧名称は文字列のJSON配列で指定してください")
        for alias in {name,*aliases}:
            if alias in used:
                raise ValueError(f"種族!行{number}: 名称/旧名称が別種族と重複しています: {alias}")
            used[alias]=name
        if not isinstance(record.get("使用可"),bool):
            raise ValueError(f"種族!行{number}: 使用可はTRUE/FALSEで指定してください")
        for key, known in (("推奨クラス", class_rows), ("推奨都市特化", city_names)):
            value = record.get(key)
            if is_blank(value):
                continue
            if not isinstance(value, str):
                raise ValueError(f"種族!行{number}: {key}は/区切りの文字列で指定してください")
            names = [item.strip() for item in value.split("/")]
            if any(not item or item not in known for item in names) or len(set(names)) != len(names):
                raise ValueError(f"種族!行{number}: {key}に未登録名・空項目・重複があります: {value}")
        if not record["使用可"]:
            continue
        missing = [key for key in required if is_blank(record.get(key))]
        if missing:
            raise ValueError(f"種族!行{number}: 使用可TRUEですが未設定: {', '.join(sorted(missing))}")
        if record["能力クラス"] not in class_rows:
            raise ValueError(f"種族!行{number}: 未登録の能力クラス: {record['能力クラス']}")
        ability = class_rows[record["能力クラス"]]
        for key in ("HP","攻撃","防御","魔力","精神","命中","速度","SIZ"):
            value=ability.get(key)
            if isinstance(value,bool) or not isinstance(value,(int,float)) or not math.isfinite(value) or value<0 or key=="HP" and value<=0:
                raise ValueError(f"種族!行{number}: 能力クラスの{key}が未設定または不正です")
        if not isinstance(record["特徴"],list) or not record["特徴"] or any(not isinstance(value,str) or not value.strip() for value in record["特徴"]):
            raise ValueError(f"種族!行{number}: 特徴は空でないJSON配列が必要です")
        for key in ("初期人数","高さ","ヒーロー","軍隊"):
            value=record[key]
            if isinstance(value,bool) or not isinstance(value,(int,float)) or not math.isfinite(value) or value<0 or key=="初期人数" and value<=0:
                raise ValueError(f"種族!行{number}: {key}の数値が不正です")
        if any(not float(record[key]).is_integer() for key in ("初期人数","高さ")):
            raise ValueError(f"種族!行{number}: 初期人数/高さは整数が必要です")
        if not re.fullmatch(r"#[0-9a-fA-F]{6}",str(record["マーカー色"])):
            raise ValueError(f"種族!行{number}: マーカー色は#RRGGBBで指定してください")


def source_sheet_name(reader, table_name):
    if table_name in ("モンスター画像参照", "モンスター共通データ"):
        return "出現敵"
    if table_name == "勢力" and has_unified_race_table(reader):
        return "種族"
    merged = MERGED_SHEET_TABLES.get(table_name)
    return merged[0] if merged and merged[0] in getattr(reader, "sheet_targets", {}) else table_name


def logical_table_rows(reader, table_name):
    if table_name in {"種族","勢力"} and has_unified_race_table(reader):
        yield from projected_race_rows(reader,table_name)
        return
    source = source_sheet_name(reader, table_name)
    if table_name == "モンスター画像参照":
        rows = iter(reader.sheet_rows(source))
        row_no, header = next(rows, (0, {}))
        included = {"種族名", "種族", "サブクラス", "画像ファイル", "画像番号", "画像サイズ連動", "反転表示"}
        image_header = {col: cell for col, cell in header.items() if cell.value in included}
        if not image_header:
            return
        yield row_no, image_header
        id_cols = [col for col, cell in header.items() if cell.value == "ID"]
        file_cols = [col for col, cell in header.items() if cell.value == "画像ファイル"]
        for row_no, cells in rows:
            if any(not is_blank(cells.get(col, CellValue()).value) for col in id_cols):
                continue
            if any(not is_blank(cells.get(col, CellValue()).value) for col in file_cols):
                yield row_no, {col: cell for col, cell in cells.items() if col in image_header}
        return
    if source == table_name:
        yield from reader.sheet_rows(table_name)
        return
    _, first, end = MERGED_SHEET_TABLES[table_name]
    if source == "用語辞書":
        # Locate each independent table by its key header; added columns must not shift a neighbour into the wrong table.
        header = next(iter(reader.sheet_rows(source)), (0, {}))[1]
        key = UNIQUE_KEYS[table_name][0]
        first = next((col for col, cell in header.items() if cell.value == key), first)
        # Adjacent tables may have no blank separator. Never consume another table's key.
        other_keys = {UNIQUE_KEYS[name][0] for name, spec in MERGED_SHEET_TABLES.items()
                      if spec[0] == source and name != table_name}
        end = first
        while end in header and not is_blank(header[end].value):
            if end > first and header[end].value in other_keys:
                break
            end += 1
    for number, cells in reader.sheet_rows(source):
        selected = {col-first: cell for col, cell in cells.items() if first <= col < end}
        if number == 1:
            headers = {str(cell.value).strip() for cell in selected.values() if cell.value is not None}
            if not set(UNIQUE_KEYS[table_name]).issubset(headers):
                raise ValueError(f"{source}: {table_name}表の必須ヘッダーがありません。統合表の列範囲を確認してください")
        if number == 1 or any(not is_blank(cell.value) or cell.formula for cell in selected.values()):
            yield number, selected


def expand_selected_tables(names):
    selected = []
    for name in names:
        tables = [table for table, spec in MERGED_SHEET_TABLES.items() if spec[0] == name]
        if name == "出現敵":
            tables = ["出現敵", "モンスター画像参照"]
        for table in tables or [name]:
            if table not in selected:
                selected.append(table)
    return selected

# すべてのキー項目が入っている行だけ重複検査する。
UNIQUE_KEYS = {
    "画像反転": ("画像ファイル", "画像番号"),
    "施設": ("施設名",),
    "召喚モンスターリスト": ("名称",),
    "性格会話": ("性格",),
    "モンスター合成": ("素材", "合成結果"),
    "ゴーレム作成レシピ": ("ゴーレム名",),
    "道具": ("名前",),
    "特産品": ("名前",),
    "種族": ("key",),
    "命名辞書": ("種族", "語", "区分", "性別傾向"),
    "クラス": ("名前",),
    "勢力": ("種族",),
    "説明": ("技能名",),
    "技能": ("技能参照キー",),
    "範囲": ("範囲タイプ",),
    "効果": ("追加効果",),
    "地形": ("地形",),
    "出現敵": ("ID",),
    "モンスター画像参照": ("種族名",),
    "モンスター共通データ": ("種族名",),
    "災害": ("表示名",),
    "都市": ("項目名",),
    "外交姿勢": ("項目カテゴリ", "項目名"),
    "組織": ("項目名",),
    "体制": ("項目カテゴリ", "項目名"),
    "研究": ("ID",),
    "付与": ("付与能力", "Lv"),
    "消費量": ("Lv", "種別"),
    "装備": ("装備名",),
    "ネームド武器": ("武器名",),
    "ネームドユニット": ("ユニット名",),
    "勝利対象土地": ("ID",),
}

@dataclass
class CellValue:
    value: Any = None
    formula: str | None = None
    has_cached_value: bool = True


@dataclass
class SheetResult:
    sheet: str
    output: str
    records: list[dict[str, Any]] = field(default_factory=list)
    warnings: list[dict[str, Any]] = field(default_factory=list)
    errors: list[dict[str, Any]] = field(default_factory=list)
    input_rows: int = 0
    skipped_blank_rows: int = 0
    skipped_repeated_header_rows: int = 0
    skipped_missing_key_rows: int = 0
    skipped_partial_rows: int = 0
    source_rows: dict[int, int] = field(default_factory=dict)


class XlsxReader:
    def __init__(self, path: Path):
        self._zip = zipfile.ZipFile(path)
        self.shared_strings = self._read_shared_strings()
        self.sheet_targets = self._read_sheet_targets()

    def close(self):
        self._zip.close()

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, tb):
        self.close()

    def _read_shared_strings(self):
        name = "xl/sharedStrings.xml"
        if name not in self._zip.namelist():
            return []
        root = ET.fromstring(self._zip.read(name))
        return [
            "".join((t.text or "") for t in si.iter(f"{{{MAIN_NS}}}t"))
            for si in root.findall(f"{{{MAIN_NS}}}si")
        ]

    def _read_sheet_targets(self):
        wb = ET.fromstring(self._zip.read("xl/workbook.xml"))
        rel_xml = ET.fromstring(self._zip.read("xl/_rels/workbook.xml.rels"))
        rels = {rel.attrib["Id"]: rel.attrib["Target"] for rel in rel_xml}
        sheets = wb.find(f"{{{MAIN_NS}}}sheets")
        out = {}
        if sheets is None:
            return out
        for sheet in sheets:
            rid = sheet.attrib[f"{{{DOC_REL_NS}}}id"]
            target = rels[rid]
            path = str(PurePosixPath("xl") / target)
            while "/../" in path:
                path = re.sub(r"[^/]+/\.\./", "", path, count=1)
            out[sheet.attrib["name"]] = path.lstrip("/")
        return out

    @staticmethod
    def _column_index(cell_ref: str):
        m = re.match(r"([A-Z]+)", cell_ref)
        if not m:
            raise ValueError(f"不正なセル参照: {cell_ref}")
        n = 0
        for ch in m.group(1):
            n = n * 26 + ord(ch) - 64
        return n - 1

    @staticmethod
    def _parse_number(raw: str):
        value = float(raw)
        if not math.isfinite(value):
            raise ValueError(f"有限値ではありません: {raw}")
        return int(value) if value.is_integer() else value

    def _decode_cell(self, cell):
        typ = cell.attrib.get("t")
        formula_node = cell.find(f"{{{MAIN_NS}}}f")
        value_node = cell.find(f"{{{MAIN_NS}}}v")
        inline_node = cell.find(f"{{{MAIN_NS}}}is")
        formula = formula_node.text if formula_node is not None else None
        has_cached = value_node is not None or inline_node is not None

        if inline_node is not None:
            value = "".join((t.text or "") for t in inline_node.iter(f"{{{MAIN_NS}}}t"))
            return CellValue(value, formula, has_cached)

        raw = value_node.text if value_node is not None else None
        if raw is None:
            return CellValue(None, formula, has_cached)
        if typ == "s":
            try:
                value = self.shared_strings[int(raw)]
            except (ValueError, IndexError) as exc:
                raise ValueError(f"sharedStrings参照が不正です: {raw}") from exc
        elif typ == "b":
            value = raw == "1"
        elif typ in ("str", "inlineStr"):
            value = raw
        elif typ == "e":
            value = {"__xlsx_error__": raw}
        else:
            value = self._parse_number(raw)
        return CellValue(value, formula, has_cached)

    def sheet_rows(self, sheet_name: str) -> Iterable[tuple[int, dict[int, CellValue]]]:
        target = self.sheet_targets.get(sheet_name)
        if target is None:
            raise KeyError(f"シートがありません: {sheet_name}")
        root = ET.fromstring(self._zip.read(target))
        data = root.find(f".//{{{MAIN_NS}}}sheetData")
        if data is None:
            return
        for row in data.findall(f"{{{MAIN_NS}}}row"):
            row_no = int(row.attrib.get("r", "0") or 0)
            cells = {}
            for cell in row.findall(f"{{{MAIN_NS}}}c"):
                cells[self._column_index(cell.attrib.get("r", ""))] = self._decode_cell(cell)
            yield row_no, cells


def is_blank(value):
    return value is None or (isinstance(value, str) and not value.strip())


def normalize_value(value):
    if not isinstance(value, str):
        return value
    text = value.strip()
    if not text:
        return None
    if (text.startswith("[") and text.endswith("]")) or (
        text.startswith("{") and text.endswith("}")
    ):
        try:
            parsed = json.loads(text)
            if isinstance(parsed, (list, dict)):
                return parsed
        except json.JSONDecodeError:
            pass
    return text


def header_text(value):
    if value is None:
        return None
    text = str(value).strip()
    return text or None


def is_repeated_header_row(pairs):
    nonempty = [(h, v) for h, v in pairs if not is_blank(v)]
    return len(nonempty) >= 2 and all(str(v).strip() == h for h, v in nonempty)


def expand_enchantment_stages(record):
    from cs_skill_json_converter import parse_data_field

    if not any(key in record for key in ("最大段階", "Lv上昇間隔", "初期効果", "段階上昇量")):
        return [record]
    name = record["付与能力"]
    level = record.get("Lv")
    maximum = record.get("最大段階", 1)
    interval = record.get("Lv上昇間隔", 0)
    for key, value, minimum in (("Lv", level, 1), ("最大段階", maximum, 1), ("Lv上昇間隔", interval, 0)):
        if type(value) not in (int, float) or not math.isfinite(value) or int(value) != value or value < minimum:
            raise ValueError(f"{key}は{minimum}以上の整数で指定してください")
    maximum = int(maximum)
    labels = ("Ⅰ", "Ⅱ", "Ⅲ", "Ⅳ", "Ⅴ", "Ⅵ", "Ⅶ", "Ⅷ", "Ⅸ", "Ⅹ", "Ⅺ", "Ⅻ")
    if maximum > 100:
        raise ValueError("最大段階は100以下で指定してください")
    metadata = ("付与能力", "ルビ", "装備名接頭辞", "対象装備", "獲得スキル", "Lv", "必要道具",
                "効果案・備考", "鍛冶Lv", "魔法Lv", "信仰Lv", "軍事Lv", "経済Lv")
    initial_text = record.get("初期効果", "")
    step_text = record.get("段階上昇量", "")
    def effects(value, field):
        initial, duplicates, unparsed = parse_data_field(str(value))
        if duplicates or unparsed:
            raise ValueError(f"{field}に重複または未解釈の記法があります: {value}")
        if set(initial) & ((set(metadata) - {"獲得スキル"}) | {"付与系統", "段階", "効果未設定"}):
            raise ValueError(f"{field}に管理項目を指定できません")
        if "獲得スキル" in initial and not isinstance(initial["獲得スキル"], str):
            raise ValueError(f"{field}の獲得スキルにはスキル名を指定してください")
        return initial
    initial = effects(initial_text, "初期効果")
    step = effects(step_text, "段階上昇量") if step_text else {
        key: value for key, value in initial.items() if type(value) in (int, float)
    }
    if any(key not in initial or type(value) not in (int, float)
           or type(initial[key]) not in (int, float) for key, value in step.items()):
        raise ValueError("段階上昇量は初期効果にある数値項目だけ指定できます")
    stages = []
    for index in range(maximum):
        stage = {key: record[key] for key in metadata if key in record}
        suffix = labels[index] if index < len(labels) else f" 段階{index + 1}"
        stage.update({"付与能力": name + suffix if maximum > 1 else name,
                      "付与系統": name, "段階": index + 1, "Lv": int(level + interval * index)})
        stage.update({key: value + index * step[key] if key in step else value for key, value in initial.items()})
        if not initial and not record.get("獲得スキル"):
            stage["効果未設定"] = True
        stages.append(stage)
    return stages


NAMED_WEAPON_TEXT_COLUMNS = {
    "武器名": "name",
    "元武器": "baseWeapon",
    "最低品質": "minimumQuality",
    "必要施設": "requiredFacility",
    "必要クラス": "requiredClass",
    "固有効果": "uniqueEffect",
}
NAMED_WEAPON_COLUMNS = (*NAMED_WEAPON_TEXT_COLUMNS, "最低制作", "必要付与", "消費素材", "品質倍率加算")
NAMED_UNIT_COLUMNS = ("ユニット名", "必要武器", "必要クラス", "必要種族", "Lv")
NAMED_UNIT_STATUS_FIELDS = {
    "HP", "MP", "ST", "攻撃", "防御", "魔力", "精神", "速度", "命中", "SIZ", "APP",
    "Cr率", "Cr威力", "耐性貫通", "移動",
}
NAMED_WEAPON_NAME_AND_NUMBER = re.compile(r"([^_/]+)_([1-9][0-9]*)")


def named_weapon_recipe(record):
    recipe = {"requiredAffixes": [], "materials": {}, "uniqueEffect": ""}
    for header, key in NAMED_WEAPON_TEXT_COLUMNS.items():
        value = record.get(header)
        if value is None and header not in ("武器名", "元武器"):
            continue
        if not isinstance(value, str) or not value:
            raise ValueError(f"{header}は名前を入力してください")
        recipe[key] = value

    for header, key in (("最低制作", "minimumCraftSkill"), ("品質倍率加算", "qualityMultiplierBonus")):
        if header not in record:
            continue
        value = record[header]
        if type(value) not in (int, float) or not math.isfinite(value) or value < 0:
            raise ValueError(f"{header}は0以上の数値を入力してください")
        recipe[key] = value

    affixes = record.get("必要付与")
    if affixes is not None:
        error = "必要付与は「雷付与_1 氷付与_2」のように付与名_最低段階を空白で区切ってください"
        if not isinstance(affixes, str):
            raise ValueError(error)
        for part in affixes.split():
            match = NAMED_WEAPON_NAME_AND_NUMBER.fullmatch(part)
            if not match:
                raise ValueError(error)
            recipe["requiredAffixes"].append({"family": match[1], "minimumStage": int(match[2])})

    materials = record.get("消費素材")
    if materials is not None:
        if not isinstance(materials, str):
            raise ValueError("消費素材は「赤黒鋼_3」のように入力してください")
        for part in materials.split("/"):
            match = NAMED_WEAPON_NAME_AND_NUMBER.fullmatch(part.strip())
            if not match or not match[1].strip():
                raise ValueError("消費素材は「赤黒鋼_3/宝石_4」のように素材名_個数を / で区切ってください")
            material = match[1].strip()
            if material in recipe["materials"]:
                raise ValueError(f"消費素材が重複しています: {material}")
            recipe["materials"][material] = int(match[2])
    return recipe


def normalize_named_unit_image_file(value):
    if not isinstance(value, str):
        return None
    file_name = value.strip()
    if re.fullmatch(r"[^/\\\r\n]+\.(?:png|jpe?g|webp|avif|gif)", file_name, re.IGNORECASE):
        return file_name
    if re.fullmatch(r"[^./\\\r\n]+", file_name):
        return f"{file_name}.webp"
    return None


def named_unit_definition(record):
    definition = {}
    for header, key in (("ユニット名", "name"), ("必要武器", "requiredWeapon"),
                        ("必要クラス", "requiredClasses"), ("必要種族", "requiredRace")):
        value = record.get(header)
        if value is None and header != "ユニット名":
            continue
        if not isinstance(value, str) or not value:
            raise ValueError(f"{header}は名前を入力してください")
        if header != "必要クラス":
            definition[key] = value
            continue
        classes = []
        class_levels = {}
        for token in value.split():
            match = re.fullmatch(r"(.+?)Lv([0-9]+)", token, re.IGNORECASE)
            name = match[1] if match else token
            if match and int(match[2]) < 1:
                raise ValueError("必要クラスのLvは1以上の整数を入力してください")
            if name not in classes:
                classes.append(name)
            if match:
                class_levels[name] = max(class_levels.get(name, 0), int(match[2]))
        definition[key] = classes
        if class_levels:
            definition["requiredClassLevels"] = class_levels
    level = record.get("Lv")
    if level is not None:
        if type(level) not in (int, float) or not math.isfinite(level) or not float(level).is_integer() or level < 1:
            raise ValueError("Lvは1以上の整数を入力してください")
        definition["minimumLevel"] = int(level)
    granted_skills = record.get("獲得スキル")
    if granted_skills is not None:
        if not isinstance(granted_skills, str):
            raise ValueError("獲得スキルにはスキル一覧の名前を入力してください")
        names = [name.strip() for name in re.split(r"[/／、\n]+", granted_skills) if name.strip()]
        if names:
            definition["grantedSkills"] = list(dict.fromkeys(names))
    status_bonus = record.get("ステータスボーナス")
    if status_bonus is not None:
        if not isinstance(status_bonus, str):
            raise ValueError("ステータスボーナスは「HP+30 攻撃+10」のように入力してください")
        bonuses = {}
        for token in re.split(r"[\s/／、]+", status_bonus.strip()):
            if not token:
                continue
            match = re.fullmatch(r"([^+＋]+)[+＋]([0-9]+(?:\.[0-9]+)?)", token)
            if not match or match[1] not in NAMED_UNIT_STATUS_FIELDS:
                raise ValueError(f"ステータスボーナスの項目または書式が不正です: {token}")
            key, raw = match.groups()
            amount = float(raw)
            if key in bonuses or not math.isfinite(amount) or amount <= 0:
                raise ValueError(f"ステータスボーナスは各項目に正の値を一つ指定してください: {token}")
            bonuses[key] = int(amount) if amount.is_integer() else amount
        if bonuses:
            definition["statusBonus"] = bonuses
    special_conditions = []
    for slot in (1, 2, 3):
        condition = record.get(f"特殊{slot}")
        if condition is not None:
            if not isinstance(condition, str):
                raise ValueError(f"特殊{slot}は動作条件を入力してください")
            prefix, separator, value = condition.partition(":")
            if separator and (prefix not in ("攻撃手段", "条件系統") or not value.strip()):
                raise ValueError(f"特殊{slot}はスキル名・回避・攻撃手段:○○・条件系統:○○のいずれかを入力してください")
        special_conditions.append(condition)
    if any(special_conditions):
        definition["specialConditions"] = special_conditions
    image_format = record.get("画像形式")
    if image_format is not None:
        formats = {"3×3": "sheet", "3x3": "sheet", "３ｘ３": "sheet", "単体": "single"}
        format_key = formats.get(str(image_format).strip().lower())
        if not format_key:
            raise ValueError("画像形式は「3×3」または「単体」を入力してください")
        definition["imageFormat"] = format_key
    image_file = record.get("画像ファイル")
    if image_file is not None:
        file_name = normalize_named_unit_image_file(image_file)
        if not file_name:
            raise ValueError("画像ファイルは「悪魔_ネームド」または「悪魔_ネームド.webp」のように入力してください")
        definition["imageFile"] = file_name
    image_number = record.get("画像番号")
    if image_number is not None:
        if definition.get("imageFormat") != "single":
            raise ValueError("画像番号は画像形式が「単体」の場合だけ入力してください")
        if type(image_number) not in (int, float) or not float(image_number).is_integer() or not 1 <= image_number <= 9:
            raise ValueError("画像番号は1〜9の整数を入力してください")
        definition["imageNumber"] = int(image_number)
    image_rules = record.get("変身画像")
    if image_rules is not None:
        if not isinstance(image_rules, str):
            raise ValueError("変身画像は「スキル名=画像ファイル名」で入力してください")
        transformations = {}
        for line in image_rules.splitlines():
            if not line.strip():
                continue
            skill, _, file_name = (part.strip() for part in line.partition("="))
            file_name = normalize_named_unit_image_file(file_name)
            if not skill or not file_name:
                raise ValueError("変身画像は「竜化=死神_竜化」のように1行ずつ入力してください")
            if skill in transformations:
                raise ValueError(f"変身画像のスキル名が重複しています: {skill}")
            transformations[skill] = file_name
        if transformations:
            definition["transformationImages"] = transformations
    return definition


NAMED_TABLES = {
    "ネームド武器": (NAMED_WEAPON_COLUMNS, named_weapon_recipe),
    "ネームドユニット": (NAMED_UNIT_COLUMNS, named_unit_definition),
}


def enemy_class_composition_error(record):
    columns = [str(record.get(field, "") or "").strip() for field in ("種族", "サブクラス")]
    if not columns[0]:
        return None
    tokens_by_column = [[part.strip() for part in re.split(r"[,、，]", column)] if column else [] for column in columns]
    ranges = []
    for token in tokens_by_column[0] + tokens_by_column[1]:
        match = re.fullmatch(r"(.*?)\s*_(\d+)(?:\s*[~〜～]\s*(\d+))?", token)
        if not match:
            if not token or "_" in token:
                return "クラス名、クラス名_Lv、またはクラス名_最小~最大で指定してください"
            ranges.append((token, None, None))
            continue
        name, low, high = match.groups()
        minimum, maximum = int(low), int(high or low)
        if not name.strip() or not 1 <= minimum <= maximum:
            return "クラスLvは1以上で、下限は上限以下にしてください"
        ranges.append((name.strip(), minimum, maximum))
    if not any(low is not None for _, low, _ in ranges) and all(len(tokens) <= 1 for tokens in tokens_by_column):
        return None
    if len({name for name, _, _ in ranges}) != len(ranges):
        return "同じクラスを重複指定できません"
    low, high = record.get("Lv_Min"), record.get("Lv_Max")
    if not all(type(value) in (int, float) and math.isfinite(value) and int(value) == value for value in (low, high)) or not 1 <= low <= high:
        return "総合Lvの有効な下限・上限を指定してください"
    if max(low, sum(a if a is not None else 1 for _, a, _ in ranges)) > min(high, sum(b if b is not None else high for _, _, b in ranges)):
        return "個別クラスLvの合計が総合Lv範囲に収まりません"
    return None


PARTIAL_TABLES = {"クラス", "召喚モンスターリスト", "モンスター合成", "出現敵"}
CLASS_SKILL_FIELD = re.compile(r"(?:Skill|スキル)[1-9]\d*$")
PARTIAL_ROW_ERRORS = {"formula_without_cached_value", "xlsx_formula_error", "invalid_class_aptitudes"}


# A separate logical table: never treat an ID-less composition as a spawn.
def monster_composition_names(value):
    if is_blank(value):
        return ()
    if not isinstance(value, str):
        raise ValueError("クラス構成は文字列で指定してください")
    names = []
    for token in re.split(r"[,、，]", value):
        token = token.strip()
        match = re.fullmatch(r"(.*?)\s*_(\d+)(?:\s*[~〜～]\s*(\d+))?", token)
        if match:
            name, low, high = match.groups()
            if not name.strip() or not 1 <= int(low) <= int(high or low):
                raise ValueError("クラスLv表記が不正です")
            names.append(name.strip())
        elif token and "_" not in token and not token.startswith("#"):
            names.append(token)
        else:
            raise ValueError("クラス名またはクラスLv表記が不正です")
    return tuple(names)


def convert_monster_common_data(reader, output_name, *, partial=False):
    result = SheetResult("モンスター共通データ", output_name)
    rows = iter(reader.sheet_rows("出現敵"))
    _, header = next(rows, (0, {}))
    fields = ("種族名", "種族", "サブクラス")
    columns = {name: [i for i, cell in header.items() if cell.value == name] for name in fields}
    if any(len(indices) != 1 for indices in columns.values()):
        result.errors.append({"type": "missing_or_duplicate_composition_header", "fields": list(fields)})
        return result
    indices = [columns[name][0] for name in fields]
    art_fields = ("画像ファイル", "画像番号", "画像サイズ連動", "反転表示")
    art_columns = {name: [i for i, cell in header.items() if cell.value == name] for name in art_fields}
    if any(len(indices) > 1 for indices in art_columns.values()):
        result.errors.append({"type": "duplicate_common_artwork_header"})
        return result
    signatures = defaultdict(dict)
    invalid = defaultdict(list)
    artwork = defaultdict(dict)
    invalid_artwork = defaultdict(list)
    source_names = {}
    for row_no, cells in rows:
        result.input_rows += 1
        name_cell, main_cell, sub_cell = [cells.get(i, CellValue()) for i in indices]
        name = normalize_value(name_cell.value)
        if is_blank(name) or not isinstance(name, str):
            result.skipped_missing_key_rows += 1
            continue
        source_names.setdefault(name, row_no)
        # Image data is independent of the readiness of class composition.
        art_cells = {key: cells.get(indices[0], CellValue()) for key, indices in art_columns.items() if indices}
        art = {key: normalize_value(cell.value) for key, cell in art_cells.items() if not is_blank(cell.value)}
        if art:
            file_name, slot = art.get("画像ファイル"), art.get("画像番号")
            if (any(cell.formula and not cell.has_cached_value or isinstance(cell.value, dict) for cell in art_cells.values())
                    or not isinstance(file_name, str) or type(slot) is not int or not 1 <= slot <= 12
                    or any(type(art[key]) is not bool for key in ("画像サイズ連動", "反転表示") if key in art)):
                invalid_artwork[name].append(row_no)
            else:
                key = tuple(art.get(field) for field in art_fields)
                artwork[name].setdefault(key, row_no)
        # Blank/unknown composition is not an eligible representative row.
        if all(is_blank(cell.value) and not cell.formula for cell in (main_cell, sub_cell)):
            result.skipped_blank_rows += 1
            continue
        try:
            for cell in (name_cell, main_cell, sub_cell):
                if cell.formula and not cell.has_cached_value or isinstance(cell.value, dict):
                    raise ValueError("構成セルの数式キャッシュまたは値が不正です")
            main = monster_composition_names(normalize_value(main_cell.value))
            sub = monster_composition_names(normalize_value(sub_cell.value))
            if not main or len(set(main + sub)) != len(main + sub):
                raise ValueError("主種族なし、またはクラス名重複")
            signatures[name].setdefault((main, sub), row_no)
        except ValueError:
            invalid[name].append(row_no)

    def hold(name, reason, rows):
        issue = {"type": reason, "name": name, "rows": rows}
        if partial:
            result.skipped_partial_rows += 1
            result.warnings.append(issue)
        else:
            result.errors.append(issue)

    for name, row_no in source_names.items():
        record = {"種族名": name}
        choices = signatures[name]
        if invalid[name]:
            hold(name, "invalid_base_composition", invalid[name])
        elif len(choices) > 1:
            hold(name, "ambiguous_base_composition", list(choices.values()))
        elif choices:
            main, sub = next(iter(choices))
            record["種族"] = ",".join(main)
            if sub:
                record["サブクラス"] = ",".join(sub)
        images = artwork[name]
        if invalid_artwork[name]:
            hold(name, "invalid_common_artwork", invalid_artwork[name])
        elif len(images) > 1:
            hold(name, "ambiguous_common_artwork", list(images.values()))
        elif images:
            record.update({field: value for field, value in zip(art_fields, next(iter(images))) if value is not None})
        if len(record) > 1:
            result.records.append(record)
            result.source_rows[id(record)] = row_no
    if not result.records:
        result.errors.append({"type": "no_valid_monster_common_data"})
    return result


def convert_sheet(reader, sheet_name, output_name, allow_missing_formula_cache=False, *, partial=False):
    if sheet_name == "モンスター共通データ":
        return convert_monster_common_data(reader, output_name, partial=partial)
    result = SheetResult(sheet_name, output_name)
    rows = list(logical_table_rows(reader, sheet_name))
    if not rows:
        result.errors.append({"type": "empty_sheet", "message": "シートにデータがありません"})
        return result

    header_row_no, header_cells = rows[0]
    # This sheet has three independent tables separated by blank columns.
    # Only the left recipe table is runtime fusion data.
    if sheet_name == "モンスター合成":
        primary = {}
        for col in sorted(header_cells):
            if header_text(header_cells[col].value) is None:
                break
            if primary and col != max(primary) + 1:
                break
            primary[col] = header_cells[col]
        header_cells = primary
    headers = {
        col: h
        for col, cell in header_cells.items()
        if (h := header_text(cell.value)) is not None
    }
    # Class design status is authoring metadata, never a runtime availability flag.
    if sheet_name == "クラス":
        headers = {col: h for col, h in headers.items() if h != "設計完成"}
    if sheet_name == "ネームドユニット" and "Lv" not in headers.values():
        headers = {col: "Lv" if header == "最低ユニットLv" else header for col, header in headers.items()}
    partial = partial and sheet_name in PARTIAL_TABLES
    enemy_partial = partial and sheet_name == "出現敵"
    if partial:
        required = set(UNIQUE_KEYS[sheet_name]) | ({"クラス構成", "総Lv", "分類"} if sheet_name == "召喚モンスターリスト" else {"状態", "Tier"} if sheet_name == "モンスター合成" else set())
        missing = sorted(required - set(headers.values()))
        if missing:
            result.errors.append({"type": "missing_required_headers", "headers": missing})
            return result
    if not headers:
        result.errors.append(
            {"type": "missing_header", "row": header_row_no, "message": "1行目にヘッダーがありません"}
        )
        return result

    dup_headers = {k: v for k, v in Counter(headers.values()).items() if v > 1}
    if sheet_name in NAMED_TABLES:
        columns, _ = NAMED_TABLES[sheet_name]
        invalid = [key for key in columns if list(headers.values()).count(key) != 1]
        if invalid:
            result.errors.append({"type": "invalid_named_headers", "headers": invalid,
                                  "message": f"{sheet_name}の各見出しを1列ずつ指定してください"})
            return result
    if dup_headers:
        result.warnings.append(
            {
                "type": "duplicate_headers",
                "headers": dup_headers,
                "message": "同名列は行ごとに衝突検査して1項目へ統合します",
            }
        )

    for row_no, cells in rows[1:]:
        result.input_rows += 1
        row_error_start = len(result.errors)
        grouped = defaultdict(list)
        for col, h in headers.items():
            grouped[h].append((col, cells.get(col, CellValue())))

        record = {}
        pairs = []
        for h, entries in grouped.items():
            values = []
            for col, cell in entries:
                if cell.formula and not cell.has_cached_value:
                    issue = {
                        "type": "formula_without_cached_value",
                        "row": row_no,
                        "column": col + 1,
                        "header": h,
                        "formula": cell.formula,
                    }
                    if partial and sheet_name == "クラス" and CLASS_SKILL_FIELD.fullmatch(h):
                        result.warnings.append({**issue, "type": "partial_skill_omitted", "reason": "数式キャッシュなし"})
                        continue
                    (result.warnings if allow_missing_formula_cache else result.errors).append(issue)

                raw = cell.value
                if isinstance(raw, dict) and "__xlsx_error__" in raw:
                    if partial and sheet_name == "クラス" and CLASS_SKILL_FIELD.fullmatch(h):
                        result.warnings.append({"type": "partial_skill_omitted", "row": row_no, "header": h, "reason": raw["__xlsx_error__"]})
                        continue
                    result.errors.append(
                        {
                            "type": "xlsx_formula_error",
                            "row": row_no,
                            "column": col + 1,
                            "header": h,
                            "error": raw["__xlsx_error__"],
                        }
                    )
                    continue

                value = normalize_value(raw)
                if not is_blank(value):
                    values.append((col, value))

            if not values:
                pairs.append((h, None))
                continue

            unique = []
            for _, value in values:
                if value not in unique:
                    unique.append(value)
            if len(unique) > 1:
                result.errors.append(
                    {
                        "type": "duplicate_header_conflict",
                        "row": row_no,
                        "header": h,
                        "values": [{"column": c + 1, "value": v} for c, v in values],
                        "message": "同名ヘッダーの複数列に異なる値があります",
                    }
                )
                continue

            record[h] = unique[0]
            pairs.append((h, unique[0]))

        if partial and not enemy_partial and len(result.errors) > row_error_start and all(e["type"] in PARTIAL_ROW_ERRORS for e in result.errors[row_error_start:]):
            issues = result.errors[row_error_start:]
            del result.errors[row_error_start:]
            result.skipped_partial_rows += 1
            result.warnings.append({"type": "partial_record_skipped", "row": row_no, "name": record.get(UNIQUE_KEYS[sheet_name][0]), "reasons": issues})
            continue
        if not record:
            result.skipped_blank_rows += 1
            continue
        if is_repeated_header_row(pairs):
            result.skipped_repeated_header_rows += 1
            continue
        if sheet_name == "災害" and record.get("表示名") == "災害種別":
            result.skipped_repeated_header_rows += 1
            continue
        # 一意キーがない行は、同じシート内の説明表・集計・区切りとしてJSONへ出力しない。
        if sheet_name == "画像反転":
            file_name, slot, flip = (record.get(key) for key in ("画像ファイル", "画像番号", "反転表示"))
            if is_blank(file_name) and slot is None and flip in (None, False):
                continue
            if not isinstance(file_name, str) or not file_name.strip() or type(slot) is not int or not 0 <= slot <= 12 or (flip is not None and type(flip) is not bool):
                result.errors.append({"type": "invalid_artwork_flip", "row": row_no,
                                      "message": "画像ファイル・画像番号0〜12・反転表示TRUE/FALSEを指定してください"})
                continue
            record = {"画像ファイル": file_name, "画像番号": slot, "反転表示": flip is True}
        required_keys = UNIQUE_KEYS.get(sheet_name, ())
        if required_keys and not all(key in record and not is_blank(record[key]) for key in required_keys):
            if sheet_name in NAMED_TABLES:
                result.errors.append({"type": "invalid_named_record", "row": row_no,
                                      "message": f"{required_keys[0]}を入力してください"})
            result.skipped_missing_key_rows += 1
            continue
        if sheet_name == "クラス" and "素養" in record:
            raw = record["素養"]
            if isinstance(raw, str) and raw.startswith("[") and raw.endswith("]"):
                raw = [part.strip() for part in raw[1:-1].split(",")] if raw[1:-1].strip() else []
            if not isinstance(raw, list) or any(not isinstance(v, str) or not v.strip() or any(c in v for c in '[],"') for v in raw):
                result.errors.append({"type": "invalid_class_aptitudes", "row": row_no,
                                      "message": "素養は [炎,金属] 形式の文字列リストで指定してください"})
            else:
                record["素養"] = list(dict.fromkeys(v.strip() for v in raw))
        if sheet_name == "命名辞書":
            required_name_fields = ("種族", "語", "意味", "区分", "性別傾向", "使用可", "出典区分")
            missing_fields = [key for key in required_name_fields if is_blank(record.get(key))]
            if missing_fields:
                result.errors.append({"type": "invalid_name_dictionary", "row": row_no, "missing": missing_fields})
            if not isinstance(record.get("使用可"), bool):
                result.errors.append({"type": "invalid_name_enabled", "row": row_no, "value": record.get("使用可")})
            if record.get("区分") not in ("接頭語", "接尾語", "両用"):
                result.errors.append({"type": "invalid_name_position", "row": row_no, "value": record.get("区分")})
            if record.get("性別傾向") not in ("共通", "男性系", "女性系"):
                result.errors.append({"type": "invalid_name_gender", "row": row_no, "value": record.get("性別傾向")})
            if not isinstance(record.get("語"), str) or not re.fullmatch(r"[ァ-ヴー・]+", record["語"]):
                result.errors.append({"type": "invalid_name_katakana", "row": row_no, "value": record.get("語")})
        if sheet_name in ("出現敵", "モンスター画像参照") and "反転表示" in record:
            if type(record["反転表示"]) is not bool:
                result.errors.append({"type": "invalid_artwork_flip", "row": row_no,
                                      "message": "反転表示はTRUE/FALSEまたは空欄で指定してください"})
        if sheet_name == "モンスター画像参照":
            slot = record.get("画像番号")
            if not isinstance(record.get("画像ファイル"), str) or type(slot) is not int or not 1 <= slot <= 12:
                result.errors.append({"type": "invalid_monster_artwork", "row": row_no,
                                      "message": "画像ファイルと1〜12の画像番号を指定してください"})
                continue
        if sheet_name == "出現敵" and "編成人数" in record:
            count = record["編成人数"]
            if isinstance(count, bool) or not isinstance(count, (int, float)) or not float(count).is_integer() or not 1 <= count <= 99:
                result.errors.append({"type": "invalid_member_count", "row": row_no,
                                      "header": "編成人数", "value": count,
                                      "message": "編成人数は1〜99の整数で指定してください"})
        if sheet_name == "出現敵":
            composition_error = enemy_class_composition_error(record)
            if composition_error:
                result.errors.append({"type": "invalid_enemy_class_composition", "row": row_no,
                                      "message": composition_error})
        if sheet_name in ("出現敵", "特産品"):
            for header in ("最低気温", "最高気温", "最低湿潤度", "最高湿潤度"):
                if header in record and (isinstance(record[header], bool)
                        or not isinstance(record[header], (int, float)) or not math.isfinite(record[header])):
                    result.errors.append({"type": "invalid_spawn_temperature", "row": row_no,
                                          "header": header, "value": record[header], "message": "気候条件は数値または空欄で指定してください"})
            for low_key, high_key in (("最低気温", "最高気温"), ("最低湿潤度", "最高湿潤度")):
                low, high = record.get(low_key), record.get(high_key)
                if type(low) in (int, float) and type(high) in (int, float) and low > high:
                    result.errors.append({"type": "invalid_spawn_temperature_range", "row": row_no,
                                          "message": f"{low_key}は{high_key}以下にしてください"})
            for header in ("最低湿潤度", "最高湿潤度"):
                value = record.get(header)
                if type(value) in (int, float) and not 0 <= value <= 100:
                    result.errors.append({"type": "invalid_climate_humidity", "row": row_no, "header": header,
                                          "message": "湿潤度は0〜100にしてください"})
        if partial and not enemy_partial and len(result.errors) > row_error_start and all(e["type"] in PARTIAL_ROW_ERRORS for e in result.errors[row_error_start:]):
            issues = result.errors[row_error_start:]
            del result.errors[row_error_start:]
            result.skipped_partial_rows += 1
            result.warnings.append({"type": "partial_record_skipped", "row": row_no, "name": record.get(UNIQUE_KEYS[sheet_name][0]), "reasons": issues})
            continue
        if sheet_name == "付与":
            try:
                result.records.extend(expand_enchantment_stages(record))
            except ValueError as error:
                result.errors.append({"type": "invalid_enchantment_stage", "row": row_no, "message": str(error)})
        else:
            result.records.append(record)
            if partial:
                result.source_rows[id(record)] = row_no

    key_fields = UNIQUE_KEYS.get(sheet_name)
    if sheet_name == "クラス" and key_fields:
        # Class duplicates are intentional during editing: keep the first row.
        kept = []
        first_indices = {}
        for index, record in enumerate(result.records, start=1):
            key = tuple(record.get(k) for k in key_fields)
            if all(not is_blank(v) for v in key):
                if key in first_indices:
                    result.warnings.append({"type": "duplicate_key_first_kept", "key_fields": list(key_fields),
                                            "key": list(key), "record_index": index,
                                            "first_record_index": first_indices[key]})
                    continue
                first_indices[key] = index
            kept.append(record)
        result.records = kept
    if key_fields:
        seen = {}
        for index, record in enumerate(result.records, start=1):
            if not all(k in record and not is_blank(record[k]) for k in key_fields):
                continue
            key = tuple(record[k] for k in key_fields)
            if key in seen:
                result.errors.append(
                    {
                        "type": "duplicate_key",
                        "key_fields": list(key_fields),
                        "key": list(key),
                        "record_index": index,
                        "first_record_index": seen[key],
                    }
                )
            else:
                seen[key] = index

    if sheet_name == "災害":
        validate_terrain_disasters(result)
        validate_dynamic_disasters(result)
    if sheet_name == "都市基本データ":
        for record in result.records:
            if "維持食料" in record and type(record["維持食料"]) is not bool:
                result.errors.append({"type": "invalid_maintenance_food_flag", "name": record.get("データ分類")})
    if sheet_name == "施設":
        validate_facility_references(result)
        if any(record.get("固定産出資源") for record in result.records):
            resources = convert_sheet(reader, "都市基本データ", "都市基本データ.json")
            skills = {row.get("データ分類"): row.get("対応技能") for row in resources.records}
            for record in result.records:
                targets = [part.strip() for part in str(record.get("固定産出資源", "")).split("/") if part.strip()]
                for target in targets:
                    skill = skills.get(target)
                    value = record.get(skill) if skill else None
                    if skill not in ("農業", "林業", "漁業", "工業") or type(value) not in (int, float) or not math.isfinite(value) or value <= 0:
                        result.errors.append({"type": "invalid_facility_fixed_resource", "name": record.get("施設名"), "resource": target})
    if sheet_name == "特産品":
        for record in result.records:
            for key in ("収穫量加算", "固定収入"):
                value = record.get(key)
                if value is not None and (type(value) not in (int, float) or not math.isfinite(value) or value < 0):
                    result.errors.append({"type": "invalid_specialty_food_bonus", "name": record.get("名前"), "field": key})
            if (record.get("収穫量加算") or record.get("固定収入")) and record.get("収穫資源") not in ("穀物", "野菜", "肉", "魚"):
                result.errors.append({"type": "invalid_specialty_food_resource", "name": record.get("名前")})
    if sheet_name == "ゴーレム作成レシピ":
        parse_golem_recipes(reader, result)
    if sheet_name == "勝利対象土地":
        validate_guardian_landmarks(reader, result)
    if sheet_name in NAMED_TABLES:
        _, convert_named_record = NAMED_TABLES[sheet_name]
        converted_records = []
        for record in result.records:
            try:
                converted_records.append(convert_named_record(record))
            except ValueError as error:
                result.errors.append({"type": "invalid_named_record", "name": record.get(UNIQUE_KEYS[sheet_name][0]),
                                      "message": str(error)})
        result.records = converted_records
    return result


# Partial publication is opt-in. References use the data that will actually be
# published together, or the current runtime tables; never copy old record data.
CLASS_BASE_FIELDS = ("HP", "攻撃", "防御", "魔力", "精神", "速度", "命中")


def class_has_base_stats(row):
    return all(type(row.get(k)) in (int, float) and math.isfinite(row[k]) for k in CLASS_BASE_FIELDS)


def partial_skip(result, record, reasons):
    result.skipped_partial_rows += 1
    result.warnings.append({"type": "partial_record_skipped", "row": result.source_rows.get(id(record)),
                            "name": record.get("名称", record.get("合成結果", record.get("名前", record.get("ID")))), "reasons": reasons})


def load_reference_json(path):
    data = json.loads(path.read_text(encoding="utf-8-sig"))
    if not isinstance(data, list) or any(not isinstance(row, dict) for row in data):
        raise ValueError(f"参照JSONの形式が不正です: {path}")
    return data


def filter_partial_classes(result, previous_classes, known_skills):
    previous_names = {row.get("名前") for row in previous_classes}
    previous_complete = {row.get("名前") for row in previous_classes if class_has_base_stats(row)}
    kept = []
    for record in result.records:
        name = record.get("名前")
        if not class_has_base_stats(record):
            if name in previous_complete:
                result.errors.append({"type": "partial_existing_class_regression", "row": result.source_rows.get(id(record)), "name": name, "message": "公開済みクラスの基礎能力が欠落しています"})
                continue
            if name not in previous_names:
                partial_skip(result, record, ["基礎能力未設定の新規クラス"])
                continue
            result.warnings.append({"type": "partial_legacy_class", "row": result.source_rows.get(id(record)),
                                    "name": name, "reason": "既存参照維持。新規召喚・合成の有効クラスには含めない"})
        # A named but not yet defined skill is safe: the current derived-character
        # code gives it a name-only technique (source=null). Preserve the schedule.
        for field, value in list(record.items()):
            if not CLASS_SKILL_FIELD.fullmatch(field):
                continue
            token = str(value).strip()
            if token.startswith("#"):
                del record[field]
                result.warnings.append({"type": "partial_skill_omitted", "row": result.source_rows.get(id(record)), "name": name, "header": field, "value": token})
            elif token and token not in known_skills and token not in ("0", "-", "－", "なし", "null"):
                result.warnings.append({"type": "partial_skill_name_only", "row": result.source_rows.get(id(record)), "name": name, "header": field, "value": token})
        kept.append(record)
    result.records = kept
    skipped_names = {w.get("name") for w in result.warnings if w["type"] == "partial_record_skipped"}
    for name in sorted(previous_complete & skipped_names):
        result.errors.append({"type": "partial_existing_class_regression", "name": name, "message": "公開済みクラスが個別エラーで除外されます"})


def summon_partial_reasons(record, classes):
    reasons = []
    if is_blank(record.get("分類")):
        reasons.append("分類未設定")
    level = record.get("総Lv")
    if type(level) not in (int, float) or not math.isfinite(level) or level < 1 or int(level) != level:
        reasons.append("総Lv不正")
    tokens = re.split(r"[\s,、/]+", str(record.get("クラス構成", "")).strip())
    pairs = [re.fullmatch(r"(.+)_([1-9]\d*)", token) for token in tokens]
    if not all(pairs):
        return reasons + ["クラス構成未設定または書式不正"]
    missing = sorted({m[1] for m in pairs if m[1] not in classes})
    if missing:
        reasons.append("未定義・未完成クラス: " + "、".join(missing))
    if sum(int(m[2]) for m in pairs) != level:
        reasons.append("クラスLv合計と総Lv不一致")
    return reasons


def fusion_partial_reasons(record, classes, defaults):
    reasons = []
    status = record.get("状態")
    name = record.get("合成結果")
    if status not in ("確定", "候補"):
        reasons.append("レシピ状態未定")
    tier = record.get("Tier")
    if type(tier) not in (int, float) or not math.isfinite(tier) or tier < 1 or int(tier) != tier:
        reasons.append("Tier不正")
    # The special recipes have their own authoritative material definition.
    if name not in {r.get("合成結果") for r in defaults.get("specialRecipes", [])}:
        material = re.sub(r"<br\s*/?>(?:\s*)$", "", str(record.get("素材", "")), flags=re.I)
        tokens = [t.strip() for t in re.split(r"[,、\n]", material) if t.strip()]
        parsed = [re.fullmatch(r"(分類[:：])?([^\[\]]+?)_([1-9]\d*)(?:\[総合Lv\s*>=\s*([1-9]\d*)\])?", t) for t in tokens]
        if not parsed or not all(parsed):
            reasons.append("未対応の素材書式")
        else:
            slots = sum(int(m[3]) for m in parsed)
            if not 2 <= slots <= 12:
                reasons.append("素材数は2〜12体")
            groups = defaults.get("materialGroups", {})
            for m in parsed:
                prefix, material_name = m[1], m[2].strip()
                if prefix:
                    if material_name not in ("動物", "蟲", "魔獣", "魔蟲"):
                        reasons.append("未対応素材分類: " + material_name)
                elif not any(c in classes for c in groups.get(material_name, [material_name])):
                    reasons.append("未定義・未完成素材クラス: " + material_name)
    bonuses = [part.strip() for part in re.split(r"[,、\n]", str(record.get("ボーナスクラス", ""))) if part.strip()]
    missing = sorted(set(bonuses) - classes)
    if missing:
        reasons.append("未定義・未完成ボーナスクラス: " + "、".join(missing))
    return reasons


def enemy_referenced_classes(record):
    return {re.sub(r"\s*_\d+(?:\s*[~〜～]\s*\d+)?$", "", token.strip()).strip()
            for field in ("種族", "サブクラス")
            for token in re.split(r"[,、，]", str(record.get(field, "") or "")) if token.strip()}


def filter_partial_enemies(result, class_names):
    # Do not guess replacement classes or redistribute the total level.
    # Existing incomplete class definitions remain governed by the existing runtime.
    kept = []
    for record in result.records:
        missing = sorted(enemy_referenced_classes(record) - class_names)
        if missing:
            partial_skip(result, record, ["未登録クラス: " + "、".join(missing)])
        else:
            kept.append(record)
    result.records = kept
    if not kept and result.skipped_partial_rows:
        result.errors.append({"type": "partial_no_valid_records", "message": "全行保留。空のJSONへの上書きを中止"})


def apply_partial_publication(results, reference_dir, skill_catalog=None, fusion_config=None):
    by_sheet = {r.sheet: r for r in results}
    affected = PARTIAL_TABLES.intersection(by_sheet)
    if not affected or any(r.errors for r in results):
        return
    previous_classes = load_reference_json(reference_dir / "クラス.json")
    if "クラス" in affected:
        skills = load_reference_json(skill_catalog or reference_dir / "スキル一覧.json")
        known = {r.get("名前") for r in skills}
        for filename, key in (("説明.json", "技能名"), ("テストスキル.json", "名前")):
            sheet = filename.removesuffix(".json")
            rows = by_sheet[sheet].records if sheet in by_sheet else load_reference_json(reference_dir / filename)
            known.update(r.get(key) for r in rows)
        known.update(r.get("名前") for r in by_sheet["クラス"].records)
        filter_partial_classes(by_sheet["クラス"], previous_classes, known)
    class_rows = by_sheet["クラス"].records if "クラス" in by_sheet else previous_classes
    classes = {r["名前"] for r in class_rows if class_has_base_stats(r)}
    if "出現敵" in affected:
        filter_partial_enemies(by_sheet["出現敵"], {r["名前"] for r in class_rows})
    if "クラス" in by_sheet:
        # Never publish a newly broken hard reference from an existing enemy or race.
        # Check the staged companion table when selected, otherwise the published one.
        removed = {r["名前"] for r in previous_classes} - {r["名前"] for r in class_rows}
        if removed:
            dependencies = [("出現敵", ("種族", "サブクラス"), "ID"), ("種族", ("className",), "key")]
            if "召喚モンスターリスト" not in by_sheet:
                dependencies.append(("召喚モンスターリスト", ("クラス構成",), "名称"))
            for table, fields, identity in dependencies:
                source = by_sheet[table].records if table in by_sheet else load_reference_json(reference_dir / SHEET_TO_JSON[table])
                for row in source:
                    for field in fields:
                        value = row.get(field)
                        if not isinstance(value, str):
                            continue
                        names = [re.sub(r"_\d+(?:\s*[~〜～]\s*\d+)?$", "", token.strip()) for token in re.split(r"[\s,、/]+" if table == "召喚モンスターリスト" else r"[,、，]", value)]
                        for name in sorted(removed.intersection(names)):
                            by_sheet["クラス"].errors.append({"type": "partial_class_reference_regression", "table": table, "record": row.get(identity), "field": field, "name": name})
    for sheet in ("召喚モンスターリスト", "モンスター合成"):
        if sheet not in affected:
            continue
        result = by_sheet[sheet]
        if sheet == "モンスター合成":
            defaults = json.loads((fusion_config or Path(__file__).resolve().parents[1] / "config/v39-fusion-defaults.json").read_text(encoding="utf-8-sig"))
            if not isinstance(defaults, dict) or not isinstance(defaults.get("materialGroups"), dict) or not isinstance(defaults.get("specialRecipes"), list):
                raise ValueError("合成設定ファイルが不正です")
        kept = []
        for record in result.records:
            reasons = summon_partial_reasons(record, classes) if sheet == "召喚モンスターリスト" else fusion_partial_reasons(record, classes, defaults)
            if reasons:
                partial_skip(result, record, reasons)
            else:
                kept.append(record)
        result.records = kept
        if not kept and result.skipped_partial_rows:
            result.errors.append({"type": "partial_no_valid_records", "message": "全行保留。空のJSONへの上書きを中止"})


def validate_monster_base_composition_references(results, reference_dir, *, partial=False):
    by_sheet = {r.sheet: r for r in results}
    composition = by_sheet.get("モンスター共通データ")
    if composition is None:
        # Protect an already-published composition table on later class-only updates.
        path = reference_dir / "モンスター共通データ.json"
        if "クラス" not in by_sheet or not path.exists():
            return
        names = {r["名前"] for r in by_sheet["クラス"].records if class_has_base_stats(r)}
        for row in load_reference_json(path):
            missing = sorted(enemy_referenced_classes(row) - names)
            if missing:
                by_sheet["クラス"].errors.append({"type": "base_composition_reference_regression",
                    "name": row.get("種族名"), "classes": missing})
        return
    if any(r.errors for r in results):
        return
    class_rows = by_sheet["クラス"].records if "クラス" in by_sheet else load_reference_json(reference_dir / "クラス.json")
    names = {r["名前"] for r in class_rows if class_has_base_stats(r)}
    kept = []
    for row in composition.records:
        missing = sorted(enemy_referenced_classes(row) - names)
        if missing:
            issue = {"type": "incomplete_base_composition_class", "name": row["種族名"],
                     "row": composition.source_rows.get(id(row)), "classes": missing}
            if partial:
                composition.skipped_partial_rows += 1
                composition.warnings.append(issue)
                # Do not publish an incomplete class composition, but retain valid artwork.
                if row.get("画像ファイル"):
                    kept.append({key: value for key, value in row.items() if key not in ("種族", "サブクラス")})
            else:
                composition.errors.append(issue)
        else:
            kept.append(row)
    composition.records = kept
    if not kept:
        composition.errors.append({"type": "no_valid_monster_common_data"})


def parse_golem_recipes(reader, result):
    terrains = {row.get("地形") for row in convert_sheet(reader, "地形", "地形.json").records}
    resources = {row.get("データ分類") for row in convert_sheet(reader, "都市基本データ", "都市基本データ.json").records
                 if row.get("分類") in {"食料", "特殊資源", "木材", "石材", "金属", "貴金属", "宝石"}}
    for record in result.records:
        name = record["ゴーレム名"]
        required = [part.strip() for part in str(record.get("必要地形", "")).split("/") if part.strip()]
        if any(terrain not in terrains for terrain in required):
            result.errors.append({"type":"invalid_golem_terrain", "name":name, "terrains":required})
        cost = {}
        for part in str(record.get("基礎素材費", "")).split("/"):
            match = re.fullmatch(r"([^:]+):([1-9][0-9]*)", part.strip())
            if not match or match[1] not in resources or match[1] in cost:
                result.errors.append({"type":"invalid_golem_base_cost", "name":name, "cost":part})
                continue
            cost[match[1]] = int(match[2])
        record["必要地形"] = required
        record["基礎素材費"] = cost


def validate_dynamic_disasters(result):
    for record in result.records:
        if "地形被害ON" in record and type(record["地形被害ON"]) is not bool:
            result.errors.append({"type": "invalid_ground_damage_flag", "id": record.get("ID")})
        steps = record.get("1ターンあたりの移動マス数")
        if steps is not None and (type(steps) not in (int, float) or not math.isfinite(steps) or not float(steps).is_integer() or not 0 <= steps <= 10):
            result.errors.append({"type": "invalid_disaster_movement_steps", "name": record.get("表示名")})
        detail = record.get("災害詳細設定")
        if detail is None:
            continue
        def error(message):
            result.errors.append({"type": "invalid_disaster_details", "id": record.get("ID"), "message": message})
        if not isinstance(detail, dict):
            error("災害詳細設定はJSONオブジェクトで指定してください")
            continue
        numeric = ("stepsPerTurn", "minimumHeight", "maximumHeight", "rubbleDurability", "rubblePowerReduction", "triggerRadius", "visionPenalty", "scoutPenalty", "weatherHumidity", "rangedAccuracyMultiplier", "maximumRadius", "radiusGrowthPerTurn", "radiusDecayPerTurn", "windTurnSteps", "magicPower", "facilityDamageMultiplier")
        allowed = set(numeric) | {"movement", "minimumClimateTemperature", "weather", "triggerDisaster", "powerRange", "randomPowerRange", "damageComponents", "knockback", "fogPenalty", "movementImpediment", "followWind", "conditionEvent"}
        if set(detail) - allowed:
            error(f"未対応の災害詳細設定: {sorted(set(detail) - allowed)}")
        condition_event = detail.get("conditionEvent")
        if condition_event is not None:
            effect_types = {"populationLoss", "combatMultiplier", "spawnRebels"}
            expression = str(record.get("発生条件", ""))
            match = re.fullmatch(r"([0-9]+)/([0-9]+)\s*:\s*(.+)", expression)
            conditions = []
            terms = {
                "食料不足段階>=1": "foodShortage",
                "人口過密ペナルティ<0": "overcrowding",
                "(領土内瘴気|領土1マス以内死体>=100)": "corpsesOrMiasma",
            }
            if match:
                for term in re.sub(r"\s+", "", match[3]).split(","):
                    threshold = re.fullmatch(r"(幸福度|治安)<=([0-9]+)", term)
                    if term in terms:
                        conditions.append({"type": terms[term]})
                    elif threshold and int(threshold[2]) <= 100:
                        conditions.append({"type": "happinessAtMost" if threshold[1] == "幸福度" else "securityAtMost", "value": int(threshold[2])})
                    else:
                        break
                if (len(conditions) != len(match[3].split(",")) or len(conditions) != int(match[2])
                    or not 1 <= int(match[1]) <= len(conditions)
                    or len({condition["type"] for condition in conditions}) != len(conditions)):
                    match = None
            if not match:
                error("発生条件は成立数/条件数: 条件, 条件 の形式で、対応する条件を指定してください")
            if (not isinstance(condition_event, dict) or set(condition_event) != {"effects"}
                or not isinstance(condition_event.get("effects"), list) or not condition_event["effects"]):
                error("conditionEventにはeffectsを指定してください")
            else:
                if match:
                    condition_event.update(conditions=conditions, minimumMatches=int(match[1]))
                for effect in condition_event["effects"]:
                    kind = effect.get("type") if isinstance(effect, dict) else None
                    field = {"populationLoss": "rate", "combatMultiplier": "multiplier", "spawnRebels": "populationRate"}.get(kind)
                    if kind not in effect_types or set(effect) != {"type", field} or type(effect[field]) not in (int, float) or not math.isfinite(effect[field]) or not 0 <= effect[field] <= 1:
                        error("conditionEventに未対応または範囲外の効果があります")
        if "randomPowerRange" in detail:
            power_range = detail["randomPowerRange"]
            if not isinstance(power_range, dict) or set(power_range) != {"minimum", "maximum"} or any(type(power_range.get(key)) is not int for key in ("minimum", "maximum")) or power_range["minimum"] < 0 or power_range["maximum"] < power_range["minimum"]:
                error("randomPowerRangeは0以上の整数minimum/maximumを昇順で指定してください")
        if "fogPenalty" in detail and type(detail["fogPenalty"]) is not bool:
            error("fogPenaltyは真偽値で指定してください")
        if "followWind" in detail and type(detail["followWind"]) is not bool:
            error("followWindは真偽値で指定してください")
        if "windTurnSteps" in detail and (type(detail["windTurnSteps"]) is not int or not 0 <= detail["windTurnSteps"] <= 3):
            error("windTurnStepsは0〜3の整数で指定してください")
        if "movementImpediment" in detail:
            effect = detail["movementImpediment"]
            keys = {"power", "reductionPerPower", "edgeMultiplier", "flightMultiplier", "maximumReduction"}
            if not isinstance(effect, dict) or set(effect) != keys or any(type(effect.get(key)) not in (int, float) or not math.isfinite(effect[key]) for key in keys):
                error("movementImpedimentは威力・換算率・外縁倍率・飛行倍率・最大低下率の5項目を持つ数値オブジェクトで指定してください")
            elif effect["power"] < 0 or effect["reductionPerPower"] < 0 or not 0 <= effect["edgeMultiplier"] <= 1 or effect["flightMultiplier"] < 1 or not 0 <= effect["maximumReduction"] < 1:
                error("movementImpedimentの値が範囲外です")
        for key in (*numeric, "minimumClimateTemperature"):
            if key not in detail:
                continue
            value = detail[key]
            if type(value) not in (int, float) or not math.isfinite(value) or key != "minimumClimateTemperature" and value < 0:
                error(f"{key}は有限の数値で指定してください")
            elif key == "rangedAccuracyMultiplier" and value > 1 or key == "weatherHumidity" and value > 100:
                error(f"{key}の値が範囲外です")
            elif key == "stepsPerTurn" and (not float(value).is_integer() or value > 10):
                error("stepsPerTurnは0〜10の整数で指定してください")
        if detail.get("movement") not in (None, "drift", "downhill", "coast"):
            error("movementはdrift/downhill/coastから指定してください")
        for key in ("maximumRadius", "radiusGrowthPerTurn", "radiusDecayPerTurn"):
            value = detail.get(key)
            if value is not None and (type(value) not in (int, float) or not float(value).is_integer() or not 0 <= value <= 10):
                error(f"{key}は0〜10の整数で指定してください")
        power_range = detail.get("powerRange")
        if power_range is not None:
            keys = {"minimum", "maximum", "humidityMinimum", "humidityMaximum"}
            if not isinstance(power_range, dict) or set(power_range) != keys or any(type(power_range.get(key)) not in (int, float) or not math.isfinite(power_range[key]) for key in keys):
                error("powerRangeは威力/湿度の上下限4項目を持つ数値オブジェクトで指定してください")
            elif not (0 <= power_range["minimum"] <= power_range["maximum"] and 0 <= power_range["humidityMinimum"] < power_range["humidityMaximum"] <= 100):
                error("powerRangeの威力または湿度の上下限が不正です")
        components = detail.get("damageComponents")
        if components is not None:
            if not isinstance(components, list) or not 1 <= len(components) <= 4:
                error("damageComponentsは1〜4件の属性/配分オブジェクト配列で指定してください")
            else:
                for component in components:
                    if (not isinstance(component, dict) or set(component) != {"element", "weight"}
                        or not isinstance(component.get("element"), str) or not component["element"].strip()
                        or type(component.get("weight")) not in (int, float)
                        or not math.isfinite(component["weight"]) or component["weight"] <= 0):
                        error("damageComponentsはelement文字列と正のweightを指定してください")
        knockback = detail.get("knockback")
        if knockback is not None:
            if (not isinstance(knockback, dict) or not {"resistanceKey", "powerPerTile", "maximumDistance"}.issubset(knockback)
                or set(knockback) - {"resistanceKey", "powerPerTile", "maximumDistance", "direction"}
                or knockback.get("direction", "away") not in ("away", "toward", "random")
                or not isinstance(knockback.get("resistanceKey"), str) or not knockback["resistanceKey"].endswith("耐性")
                or type(knockback.get("powerPerTile")) not in (int, float)
                or not math.isfinite(knockback["powerPerTile"]) or knockback["powerPerTile"] <= 0
                or type(knockback.get("maximumDistance")) is not int or not 0 <= knockback["maximumDistance"] <= 10):
                error("knockbackはresistanceKey耐性名・正のpowerPerTile・0〜10のmaximumDistanceを指定してください")
        for key in ("weather", "triggerDisaster"):
            if key in detail and not isinstance(detail[key], str):
                error(f"{key}は文字列で指定してください")


def validate_terrain_disasters(result):
    seen_terrain = set()
    seen_special = set()
    requirements = {
        "地形破壊": { "地形被害倍率": 0, "高度低下": 0},
        "落石": {"ダメージ威力": 0, "発生猶予ターン": 1},
        "瓦礫": { "地形被害倍率": 0, "撤去AP": 0},
    }
    for record in result.records:
        kind = record.get("地形災害処理")
        if not kind:
            continue
        def error(message):
            result.errors.append({"type": "invalid_terrain_disaster", "id": record.get("ID"), "message": message})
        if kind not in requirements:
            error("地形災害処理は地形破壊/落石/瓦礫から指定してください")
            continue
        if "攻撃" not in re.split(r"[、,，|/]", str(record.get("発生方法", ""))):
            error("地形災害の発生方法には攻撃が必要です")
        for header, minimum in requirements[kind].items():
            value = record.get(header)
            if type(value) not in (int, float) or not math.isfinite(value) or value < minimum:
                error(f"{header}は{minimum}以上の数値が必要です")
            elif header in ("高度低下", "発生猶予ターン") and not float(value).is_integer():
                error(f"{header}は整数が必要です")
        if kind == "瓦礫":
            details = record.get("災害詳細設定")
            for key, minimum in (("rubbleDurability", 1), ("rubblePowerReduction", 0)):
                value = details.get(key) if isinstance(details, dict) else None
                if type(value) not in (int, float) or not math.isfinite(value) or value < minimum:
                    error(f"瓦礫の災害詳細設定には{minimum}以上の{key}が必要です")
        if kind != "落石" and not record.get("攻撃発生属性"):
            error("攻撃発生属性が必要です")
        if kind == "落石" and not record.get("ダメージ属性"):
            error("落石のダメージ属性が必要です")
        if record.get("有効") is False:
            continue
        if kind == "地形破壊":
            terrains = [name.strip() for name in re.split(r"[、,，|/]", str(record.get("対象地形", ""))) if name.strip()]
            if not terrains:
                error("地形破壊には対象地形が必要です")
            for terrain in terrains:
                if terrain in seen_terrain:
                    error(f"有効な地形破壊の対象地形が重複しています: {terrain}")
                seen_terrain.add(terrain)
        else:
            if kind in seen_special:
                error(f"有効な{kind}は1行のみ指定できます")
            seen_special.add(kind)


def validate_guardian_landmarks(reader, result):
    fields = ("守護者候補", "配下候補", "守護者Lv", "配下数", "配下Lv差", "配下Lv幅", "試練ID", "守護範囲")
    if not any(any(field in row for field in fields) for row in result.records):
        return
    classes = {row.get("名前") for row in convert_sheet(reader, "クラス", "クラス.json").records}
    event_rows = list(reader.sheet_rows("イベント"))
    names = {col:cell.value for col,cell in event_rows[0][1].items()}
    events = {row.get("ID") for _, cells in event_rows[1:] if (row := {names.get(col):cell.value for col,cell in cells.items()}).get("分類") == "守護者" and row.get("状態") == "有効"}
    for row in result.records:
        errors = []
        for key in fields:
            if key not in row:
                errors.append(f"未設定: {key}")
        for key in ("守護者候補", "配下候補"):
            candidates = row.get(key)
            if not isinstance(candidates, list) or key == "守護者候補" and not candidates:
                errors.append(f"{key}はJSON配列で指定")
                continue
            seen = set()
            for candidate in candidates:
                if not isinstance(candidate, dict) or candidate.get("race") not in classes or candidate.get("className") not in classes:
                    errors.append(f"{key}の種族/能力クラスが未登録")
                    continue
                identity = candidate.get("name") if key == "守護者候補" else (candidate["race"], candidate["className"])
                if not identity or identity in seen:
                    errors.append(f"{key}の識別名が空欄/重複")
                seen.add(identity)
                if key == "守護者候補" and not isinstance(candidate.get("unique"), bool):
                    errors.append("守護者候補のuniqueは真偽値で指定")
                if "trialIds" in candidate:
                    value = candidate["trialIds"]
                    if not isinstance(value, list) or len(value) != 3 or any(not isinstance(name, str) for name in value) or len(set(value)) != 3 or any(name not in events for name in value):
                        errors.append("候補固有trialIdsは有効な試練3件で指定")
        for key in fields[2:]:
            value = row.get(key)
            if key == "試練ID":
                if not isinstance(value, list) or len(value) != 3 or any(not isinstance(name, str) for name in value) or len(set(value)) != 3 or any(name not in events for name in value):
                    errors.append("試練IDは有効な守護者依頼3件を重複せず指定")
            elif isinstance(value, bool) or not isinstance(value, int) or value < (1 if key == "守護者Lv" else 0):
                errors.append(f"{key}は有効な整数で指定")
        result.errors.extend({"type":"guardian_definition", "ID":row.get("ID"), "message":message} for message in errors)


def validate_facility_references(result):
    """Facility names are keys; reject dangling references before replacing runtime data."""
    by_name = {row["施設名"]: row for row in result.records}
    edges = {}
    for row in result.records:
        name = row["施設名"]
        for field in ("味方通行AP増加率", "内壁幸福度低下", "内壁幸福度低下上限"):
            value = row.get(field)
            if value is not None and (isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or value < 0):
                result.errors.append({"type": "invalid_wall_effect", "name": name, "header": field, "value": value})
        if "/" in str(name):
            result.errors.append({"type": "invalid_facility_name", "name": name,
                                  "message": "施設名に条件区切りの / は使えません"})
        edges[name] = []
        for field in ("前提施設", "改築元", "召喚補正前提施設"):
            for target in (part.strip() for part in str(row.get(field, "")).split("/")):
                if not target:
                    continue
                if target not in by_name:
                    result.errors.append({"type": "unknown_facility_reference", "name": name,
                                          "header": field, "value": target})
                elif field != "召喚補正前提施設":
                    edges[name].append(target)
    visited, visiting = set(), set()

    def visit(name):
        if name in visiting:
            result.errors.append({"type": "facility_dependency_cycle", "name": name})
            return
        if name in visited:
            return
        visiting.add(name)
        for target in edges.get(name, []):
            visit(target)
        visiting.remove(name)
        visited.add(name)

    for name in edges:
        visit(name)


def atomic_write_json(path: Path, data, compact=False):
    path.parent.mkdir(parents=True, exist_ok=True)
    body = (
        json.dumps(data, ensure_ascii=False, separators=(",", ":"))
        if compact
        else json.dumps(data, ensure_ascii=False, indent=2) + "\n"
    )
    fd, tmp = tempfile.mkstemp(prefix=path.name + ".", suffix=".tmp", dir=str(path.parent))
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as f:
            f.write(body)
        os.replace(tmp, path)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)


def parse_args():
    p = argparse.ArgumentParser(description="@game_data XLSX をゲーム用 JSON へ変換します")
    p.add_argument("--input", type=Path, required=True, help="@game_data の .xlsx エクスポート")
    p.add_argument("--output-dir", type=Path, default=DEFAULT_OUTPUT_DIR)
    p.add_argument("--report", type=Path, default=DEFAULT_REPORT)
    p.add_argument("--sheet", action="append", default=[], help="変換するシート。複数指定可")
    p.add_argument("--dry-run", action="store_true", help="検証だけ行い JSON を更新しない")
    p.add_argument("--partial", action="store_true", help="クラス・召喚・合成の未完成行と出現敵の未登録クラス参照を個別保留（構造エラーは厳格）")
    p.add_argument("--reference-dir", type=Path, default=DEFAULT_OUTPUT_DIR, help="変更しない実行用参照JSONの場所")
    p.add_argument("--skill-catalog", type=Path, help="同時にCS更新する際の検証済みスキル一覧JSON")
    p.add_argument("--fusion-config", type=Path, help="合成設定の参照先（検証用）")
    p.add_argument(
        "--allow-missing-formula-cache",
        action="store_true",
        help="診断用途のみ: 計算済み値がない数式セルをエラーではなく警告にする",
    )
    p.add_argument("--compact", action="store_true", help="JSON を1行形式で出力")
    p.add_argument("--list", action="store_true", help="シートと変換対象を表示")
    p.add_argument("--version", action="version", version=VERSION)
    return p.parse_args()


def main():
    args = parse_args()
    if args.partial and args.allow_missing_formula_cache and not args.dry_run:
        print("ERROR: 数式キャッシュの緩和は診断専用です", file=sys.stderr)
        return 2
    if not args.input.exists():
        print(f"ERROR: 入力ファイルがありません: {args.input}", file=sys.stderr)
        return 2
    if args.input.suffix.lower() != ".xlsx":
        print("ERROR: 入力は .xlsx を指定してください", file=sys.stderr)
        return 2

    try:
        with XlsxReader(args.input) as reader:
            workbook_sheets = list(reader.sheet_targets)
            if args.list:
                for name in workbook_sheets:
                    tables = [table for table, spec in MERGED_SHEET_TABLES.items() if spec[0] == name]
                    if name == "種族" and has_unified_race_table(reader):
                        tables = ["種族","勢力"]
                    if name == "出現敵":
                        tables = ["出現敵", "モンスター画像参照", "モンスター共通データ"]
                    if tables:
                        mark = "-> " + ", ".join(SHEET_TO_JSON[table] for table in tables)
                    else:
                        mark = f"-> {SHEET_TO_JSON[name]}" if name in SHEET_TO_JSON else "(対象外)"
                    print(f"{name}: {mark}")
                return 0

            # The new non-spawn table is explicitly selected during staged migration.
            selected = expand_selected_tables(args.sheet or [s for s in SHEET_TO_JSON if s != "モンスター共通データ"])
            if not args.sheet:
                selected = [sheet for sheet in selected if (sheet not in NAMED_TABLES and sheet not in ("命名辞書", "画像反転")) or sheet in reader.sheet_targets]
            # Older workbooks can still synchronize the original dictionary tables.
            if "ゴーレム作成レシピ" in selected and "ゴーレム作成レシピ" not in (args.sheet or []):
                source = source_sheet_name(reader, "ゴーレム作成レシピ")
                header = next(iter(reader.sheet_rows(source)), (0, {}))[1] if source in reader.sheet_targets else {}
                if not any(cell.value == "ゴーレム名" for cell in header.values()):
                    selected.remove("ゴーレム作成レシピ")
            if has_unified_race_table(reader) and any(name in selected for name in ("種族","勢力")):
                selected = list(dict.fromkeys([*selected,"種族","勢力"]))
                validate_unified_race_table(reader)
            unknown = [s for s in selected if s not in SHEET_TO_JSON]
            if unknown:
                raise ValueError(f"変換対象に定義されていないシート: {', '.join(unknown)}")
            missing = [s for s in selected if source_sheet_name(reader, s) not in reader.sheet_targets]
            if missing:
                raise ValueError(f"XLSXに存在しないシート: {', '.join(missing)}")

            results = [
                convert_sheet(reader, s, SHEET_TO_JSON[s], args.allow_missing_formula_cache, partial=args.partial)
                for s in selected
            ]
            source_sheets = {s: source_sheet_name(reader, s) for s in selected}
            recognized_sources = {source_sheet_name(reader, table) for table in SHEET_TO_JSON}

        if args.partial:
            apply_partial_publication(results, args.reference_dir, args.skill_catalog, args.fusion_config)
        validate_monster_base_composition_references(results, args.reference_dir, partial=args.partial)

        report = {
            "version": VERSION,
            "partial": bool(args.partial),
            "input": str(args.input),
            "output_dir": str(args.output_dir),
            "dry_run": bool(args.dry_run),
            "allow_missing_formula_cache": bool(args.allow_missing_formula_cache),
            "converted_sheets": selected,
            "source_sheets": source_sheets,
            "excluded_workbook_sheets": [s for s in workbook_sheets if s not in recognized_sources],
            "summary": {
                "sheets": len(results),
                "records": sum(len(r.records) for r in results),
                "warnings": sum(len(r.warnings) for r in results),
                "errors": sum(len(r.errors) for r in results),
                "skipped_partial_rows": sum(r.skipped_partial_rows for r in results),
            },
            "sheets": [
                {
                    "sheet": r.sheet,
                    "output": r.output,
                    "input_rows": r.input_rows,
                    "records": len(r.records),
                    "skipped_blank_rows": r.skipped_blank_rows,
                    "skipped_repeated_header_rows": r.skipped_repeated_header_rows,
                    "skipped_missing_key_rows": r.skipped_missing_key_rows,
                    "skipped_partial_rows": r.skipped_partial_rows,
                    "warnings": r.warnings,
                    "errors": r.errors,
                }
                for r in results
            ],
        }

        args.report.parent.mkdir(parents=True, exist_ok=True)
        atomic_write_json(args.report, report)

        if report["summary"]["errors"]:
            print(
                f"ERROR: 検証エラー {report['summary']['errors']}件。JSONは更新していません。",
                file=sys.stderr,
            )
            print(f"レポート: {args.report}", file=sys.stderr)
            return 2

        if not args.dry_run:
            for result in results:
                atomic_write_json(
                    args.output_dir / result.output,
                    result.records,
                    args.compact,
                )

        mode = "検証のみ" if args.dry_run else "生成完了"
        print(f"{mode}: {len(results)}シート / {report['summary']['records']}レコード")
        print(f"警告: {report['summary']['warnings']}件 / エラー: 0件")
        print(f"レポート: {args.report}")
        if not args.dry_run:
            print(f"出力先: {args.output_dir}")
        return 0

    except (OSError, zipfile.BadZipFile, ET.ParseError, ValueError, KeyError) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
