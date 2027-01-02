#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
CSシート -> スキル一覧.json 変換器

対象:
  game_data.xlsx の「CS」シート

既定出力:
  スキル一覧.json
  スキル一覧.report.json

特徴:
- 外部ライブラリ不要（Python標準ライブラリだけで .xlsx を読む）
- CSの A:N のうちゲーム用項目を直接読む
- H列「データ」を key:value / key+value / key-value 形式で展開
- 効果時間3t / 射程8m / 炸裂1 などのコロン無し表記にも対応
- I列「効果」は「追加効果」として保持し、「用語辞書」A:Bから説明を補完（旧ブックの「効果」にも対応）
- 同名スキルは先頭行を採用。後続重複は report.json に記録
- 空欄はJSONから除外
- CSの「出力確認」列が TRUE の行だけを出力

使い方:
  python cs_skill_json_converter.py game_data.xlsx

出力先指定:
  python cs_skill_json_converter.py game_data.xlsx -o スキル一覧.json

同名重複をエラーにしたい場合:
  python cs_skill_json_converter.py game_data.xlsx --duplicates error

同名重複も全部残したい場合:
  python cs_skill_json_converter.py game_data.xlsx --duplicates all
"""

from __future__ import annotations

import argparse
import json
import math
import re
import sys
from collections import defaultdict
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional, Tuple
from xml.etree import ElementTree as ET
from zipfile import ZipFile

from cs_passive_design import (
    buff_base, duration_multiplier, round_passive, is_shadow_buff,
    attack_methods, BASE as BUFF_BASE, ALIASES as BUFF_ALIASES, BODY_WEAPON_REFERENCES, PREPARATION_GRANTS,
    STAT_DAMAGE_EFFECTS, TIMED_STAT_DAMAGE_EFFECTS, ALL_STAT_DAMAGE_EFFECTS, PREPARATION_BASES, calculate_passive_design, is_preparation_allocation,
    PREPARATION_LOSS_EFFECTS, preparation_attack_effect, validate_preparation_changes,
)

VERSION = "1.17"
DEFAULT_OUTPUT = Path("スキル一覧.json")

MAIN_NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"

ACTION_ALIASES = {
    "Ａ": "A", "Ｐ": "P", "Ｑ": "Q", "Ｓ": "S",
    "a": "A", "p": "P", "q": "Q", "s": "S",
}
VALID_ACTIONS = {"A", "P", "Q", "S"}

# 「key<値>」のようにコロンを省略して書かれている既存表記。
# 長いキーを先に判定する。
BARE_PREFIX_KEYS = sorted({
    "クールタイム", "待機時間", "効果時間", "追加行動", "攻撃追加回数",
    "攻撃回数", "ノックバック", "スタン", "体幹", "消費増加", "移動速度", "物理貫通",
    "魔法貫通", "物理軽減", "魔法軽減", "遠隔軽減", "物理ガード", "魔法ガード",
    "Cr率耐性", "Cr威力耐性", "Cr耐性", "Cr率", "Cr威力",
    "射撃耐性", "切断耐性", "貫通耐性", "打撃耐性", "炎耐性", "氷耐性",
    "雷耐性", "毒耐性", "光耐性", "闇耐性", "音耐性", "精神耐性", "盲目耐性",
    "怯み耐性", "出血耐性", "拘束耐性", "幻覚耐性", "疲労耐性", "支配耐性",
    "全威力", "威力", "ガード", "物理", "魔法", "射撃", "切断", "貫通",
    "打撃", "炎", "氷", "雷", "毒", "燃焼", "呪い", "光", "闇", "音", "精神攻撃", "盲目",
    "怯み", "出血", "拘束", "幻覚", "回復", "HP", "MP", "ST",
    "攻撃", "防御", "魔力", "魔防", "精神", "速度", "命中", "SIZ",
    "指揮", "威圧", "看破", "早業", "技術", "隠密", "索敵",
    "軽業", "農業", "林業", "漁業", "工業", "統治", "交渉", "魔術", "信仰",
    "射程", "範囲", "炸裂", "対象", "効果", "判定", "追加威力", "条件系統",
    "攻撃手段", "発動", "条件", "特殊", "溜め", "CT", "移動", "全力",
}, key=len, reverse=True)


def _col_to_num(ref: str) -> int:
    m = re.match(r"([A-Z]+)", ref)
    if not m:
        raise ValueError(f"不正なセル参照: {ref}")
    n = 0
    for ch in m.group(1):
        n = n * 26 + ord(ch) - 64
    return n


def _clean_text(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, bool):
        return "TRUE" if value else "FALSE"
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    return str(value).strip()


def _is_true_flag(value: Any) -> bool:
    """Excel/文字列の TRUE を出力対象として扱う。"""
    if value is True:
        return True
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        return value == 1
    return _clean_text(value).upper() == "TRUE"


def _find_header_column(
    xlsx: "XlsxReader",
    sheet_name: str,
    header_name: str,
    search_rows: int = 10,
) -> Tuple[int, int]:
    """先頭付近から指定ヘッダーを探し、(行番号, 列番号) を返す。"""
    for row_no, row in xlsx.sheet_rows(sheet_name):
        if row_no > search_rows:
            break
        for col_no, value in row.items():
            if _clean_text(value) == header_name:
                return row_no, col_no
    raise ValueError(
        f"シート '{sheet_name}' の先頭{search_rows}行以内に"
        f"ヘッダー '{header_name}' がありません"
    )


def _json_scalar(raw: Any) -> Any:
    """数値は数値化。%, t, m, 倍加など単位・意味を持つ文字列はそのまま保持。"""
    if raw is None:
        return None
    if isinstance(raw, (int, float, bool)):
        return raw
    s = str(raw).strip()
    if not s:
        return ""
    # +10 / -2 / 3.5 は数値にする。% や m / t / 倍 は文字列のまま。
    if re.fullmatch(r"[+-]?\d+(?:\.\d+)?", s):
        f = float(s)
        return int(f) if f.is_integer() else f
    return s


def _split_tokens(text: str) -> List[str]:
    """空白区切り。丸括弧内の空白は一塊として扱う。"""
    text = str(text or "").strip()
    if not text:
        return []
    tokens: List[str] = []
    buf: List[str] = []
    depth = 0
    for ch in text:
        if ch in "（(":
            depth += 1
            buf.append(ch)
        elif ch in "）)":
            depth = max(0, depth - 1)
            buf.append(ch)
        elif ch.isspace() and depth == 0:
            if buf:
                tokens.append("".join(buf))
                buf = []
        else:
            buf.append(ch)
    if buf:
        tokens.append("".join(buf))
    return tokens


def _set_value(out: Dict[str, Any], key: str, value: Any, duplicates: List[dict], token: str) -> None:
    key = {"物理耐性":"物理軽減", "魔法耐性":"魔法軽減", "射撃耐性":"遠隔軽減", "遠隔耐性":"遠隔軽減"}.get(key.strip(), key.strip())
    if not key:
        return
    value = _json_scalar(value)
    if value in (None, ""):
        return
    if key not in out:
        out[key] = value
        return
    # 同じキーが複数回ある場合は、勝手に合算・上書きしない。
    if key == "準備" or out[key] != value:
        duplicates.append({"field": key, "kept": out[key], "ignored": value, "token": token})


def attack_count_notation(detail: str) -> Optional[str]:
    """Keep the distinction erased by numeric normalization of +N."""
    for token in _split_tokens(detail):
        if not token.startswith("攻撃回数"):
            continue
        if re.fullmatch(r"攻撃回数:?\+\d+", token):
            return "加算"
        if re.fullmatch(r"攻撃回数:?\d+(?:\.\d+)?倍(?:加)?", token):
            return "倍率"
        if re.fullmatch(r"攻撃回数:?\d+", token):
            return "固定"
        if token.startswith("攻撃回数:"):
            return None
    return None


def is_movement_attack_effect(effect: str) -> bool:
    return bool(re.fullmatch(r"後退_[1-9]\d*", effect)) or is_charge_effect(effect)


def is_charge_effect(effect: str) -> bool:
    if effect == "突撃":
        return True
    match = re.fullmatch(r"突撃_([1-9]\d*)_(\d+(?:\.\d+)?)_(\d+(?:\.\d+)?)", effect)
    return bool(match and float(match.group(3)) <= 100)


def is_relative_summon_effect(effect: str) -> bool:
    match = re.fullmatch(r"召喚_[^_]+_Lv(\d+(?:\.\d+)?)%", effect)
    return bool(match and float(match.group(1)) > 0)


LEGACY_POWER_KEYS = {"スタン": "怯み", "ノックバック": "体幹"}


def normalize_scout_detail(detail):
    # 技能値と参照先だけを統一し、生命感知などの効果・スキル名は保持する。
    if "感知" not in detail and "知覚" not in detail:
        return detail
    tokens = _split_tokens(detail)
    has_scout = any(re.match(r"^索敵(?=[:+\d.-])", token) for token in tokens)
    result = []
    for token in tokens:
        if re.match(r"^(?:感知|知覚)(?=[:+\d.-])", token):
            if has_scout:
                continue
            token = "索敵" + token[2:]
        elif token.startswith(("判定:", "追加威力:")):
            token = re.sub(r"(?<=[:/／_・,，])(?:知覚|感知)(?=$|[/／・,，])", "索敵", token)
        result.append(token)
    return " ".join(result)
LEGACY_PUSH_SKILLS = {"打ち倒す一撃", "守りの去なし"}
FORCED_MOVEMENT_EFFECTS = {"吹き飛ばし", "吹飛ばし", "押し出し", "引き寄せ"}


def normalize_power_detail(detail, name="", warnings=None):
    """Normalize complete power tokens before allocation, without rewriting prose or effect names."""
    detail = normalize_scout_detail(detail)
    if "効果:朽ちる力" in detail and "呪い/防御+" in detail:
        detail = detail.replace("呪い/防御+", "呪い+").replace("効果:朽ちる力", "効果:朽ちる力/防御ダメージ")
    if not any(key in detail for key in LEGACY_POWER_KEYS):
        return detail
    fields, _, _ = _parse_raw_data_field(detail)
    if not LEGACY_POWER_KEYS.keys() & fields.keys():
        return detail
    effects = re.split(r"[/／,，、|]+", str(fields.get("効果", "")))
    old = fields.get("ノックバック")
    power = fields.get("体幹", old)
    add_push = (name in LEGACY_PUSH_SKILLS and type(old) in (int, float) and old > 0
                and type(power) in (int, float) and power > 0
                and not FORCED_MOVEMENT_EFFECTS.intersection(effects))
    tokens = []
    for token in _split_tokens(detail):
        values, _, _ = _parse_raw_data_field(token)
        key = next(iter(values), None)
        if key in LEGACY_POWER_KEYS:
            new = LEGACY_POWER_KEYS[key]
            reason = None
            if new in fields:
                reason = "新名優先"
            elif isinstance(values[key], str):
                reason = "文字列・割合の単位を保持。効果を要確認"
            elif key == "ノックバック" and name not in LEGACY_PUSH_SKILLS and not FORCED_MOVEMENT_EFFECTS.intersection(effects):
                reason = "体幹のみ変換。強制移動の要否を確認"
            if warnings is not None and reason:
                warnings.append({"legacy_power_review": token, "field": new, "reason": reason})
            if new in fields:
                continue
            token = new + token[len(key):]
        if add_push and key == "効果":
            token += "/吹き飛ばし"
            add_push = False
        tokens.append(token)
    if add_push:
        tokens.append("効果:吹き飛ばし")
    return " ".join(tokens)


def parse_data_field(data: str) -> Tuple[Dict[str, Any], List[dict], List[str]]:
    return _parse_raw_data_field(normalize_power_detail(data or ""))


def _parse_raw_data_field(data: str) -> Tuple[Dict[str, Any], List[dict], List[str]]:
    parsed: Dict[str, Any] = {}
    duplicate_fields: List[dict] = []
    unparsed: List[str] = []

    for token in _split_tokens(data):
        token = token.strip()
        if not token:
            continue

        # 注釈だけのトークンは詳細本文に残っているため、展開しない。
        if (token.startswith("(") and token.endswith(")")) or (token.startswith("（") and token.endswith("）")):
            unparsed.append(token)
            continue

        # key:value
        m = re.match(r"^([^:\s]+):(.+)$", token)
        if m:
            _set_value(parsed, m.group(1), m.group(2), duplicate_fields, token)
            continue

        # key+10 / key-15% / key+3.5
        m = re.match(r"^(.+?)([+-])((?:\d|\.)[^\s]*)$", token)
        if m:
            # 射程+Nは絶対射程ではなく、装備・既定射程への加算値。
            key = "射程補正" if m.group(1) == "射程" else m.group(1)
            _set_value(parsed, key, m.group(2) + m.group(3), duplicate_fields, token)
            continue

        # 効果時間3t / 射程8m / 炸裂1 / CT3t など
        matched = False
        for key in BARE_PREFIX_KEYS:
            if token.startswith(key) and len(token) > len(key):
                rest = token[len(key):]
                # 日本語単語そのものを誤分解しにくくするため、値っぽい開始だけ許可。
                if re.match(r"^[0-9.+\-%]", rest):
                    _set_value(parsed, key, rest, duplicate_fields, token)
                    matched = True
                    break
        if matched:
            continue

        unparsed.append(token)

    return parsed, duplicate_fields, unparsed


class XlsxReader:
    """Python標準ライブラリだけで必要セルを読む簡易 .xlsx reader。"""

    def __init__(self, path: Path):
        self.path = Path(path)
        self.z = ZipFile(self.path)
        self.shared_strings = self._load_shared_strings()
        self.sheet_targets = self._load_sheet_targets()

    def close(self) -> None:
        self.z.close()

    def __enter__(self) -> "XlsxReader":
        return self

    def __exit__(self, exc_type, exc, tb) -> None:
        self.close()

    def _load_shared_strings(self) -> List[str]:
        if "xl/sharedStrings.xml" not in self.z.namelist():
            return []
        root = ET.fromstring(self.z.read("xl/sharedStrings.xml"))
        result = []
        for si in root.findall(f"{{{MAIN_NS}}}si"):
            result.append("".join((t.text or "") for t in si.iter(f"{{{MAIN_NS}}}t")))
        return result

    def _load_sheet_targets(self) -> Dict[str, str]:
        wb = ET.fromstring(self.z.read("xl/workbook.xml"))
        rels = ET.fromstring(self.z.read("xl/_rels/workbook.xml.rels"))
        relmap = {r.attrib["Id"]: r.attrib["Target"] for r in rels}
        result: Dict[str, str] = {}
        sheets = wb.find(f"{{{MAIN_NS}}}sheets")
        if sheets is None:
            return result
        for s in sheets:
            rid = s.attrib[f"{{{REL_NS}}}id"]
            target = relmap[rid]
            if not target.startswith("xl/"):
                target = "xl/" + target.lstrip("/")
            result[s.attrib["name"]] = target
        return result

    def sheet_rows(self, sheet_name: str) -> Iterable[Tuple[int, Dict[int, Any]]]:
        if sheet_name not in self.sheet_targets:
            raise KeyError(f"シート '{sheet_name}' がありません")
        root = ET.fromstring(self.z.read(self.sheet_targets[sheet_name]))
        sheet_data = root.find(f"{{{MAIN_NS}}}sheetData")
        if sheet_data is None:
            return
        for row in sheet_data:
            row_no = int(row.attrib.get("r", "0") or 0)
            values: Dict[int, Any] = {}
            for cell in row.findall(f"{{{MAIN_NS}}}c"):
                ref = cell.attrib.get("r", "")
                if not ref:
                    continue
                col = _col_to_num(ref)
                typ = cell.attrib.get("t")
                v = cell.find(f"{{{MAIN_NS}}}v")
                raw = None if v is None else v.text

                if typ == "s" and raw is not None:
                    try:
                        value = self.shared_strings[int(raw)]
                    except (ValueError, IndexError):
                        value = raw
                elif typ == "inlineStr":
                    inline = cell.find(f"{{{MAIN_NS}}}is")
                    value = "" if inline is None else "".join(
                        (t.text or "") for t in inline.iter(f"{{{MAIN_NS}}}t")
                    )
                elif typ == "b":
                    value = raw == "1"
                elif raw is None:
                    value = None
                else:
                    # 数値セルは数値型へ寄せる。文字列式のキャッシュはそのまま。
                    if typ in ("str", "e"):
                        value = raw
                    else:
                        try:
                            num = float(raw)
                            value = int(num) if num.is_integer() else num
                        except ValueError:
                            value = raw
                values[col] = value
            yield row_no, values


def load_effect_descriptions(xlsx: XlsxReader, sheet_name: str) -> Dict[str, str]:
    result: Dict[str, str] = {}
    if sheet_name == "効果" and "用語辞書" in xlsx.sheet_targets:
        sheet_name = "用語辞書"
    if sheet_name not in xlsx.sheet_targets:
        return result
    for row_no, row in xlsx.sheet_rows(sheet_name):
        if row_no == 1:
            continue
        name = _clean_text(row.get(1))
        desc = _clean_text(row.get(2))
        if name and desc and name not in result:
            result[name] = desc
    return result


def normalize_action(value: Any) -> str:
    s = _clean_text(value)
    return ACTION_ALIASES.get(s, s.upper())


# Keep these attack components aligned with DAMAGE_SUM_KEYS in skill-power.js.
ATTACK_POWER_FIELDS = ("物理", "魔法", "射撃", "切断", "貫通", "打撃", "炎", "氷", "雷", "毒", "光", "闇", "音", "力場")


def _power_number(value: Any) -> Optional[float]:
    if isinstance(value, bool) or value in (None, ""):
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if math.isfinite(number) else None


def complete_attack_target(record: Dict[str, Any]) -> Optional[Dict[str, str]]:
    """Set a missing enemy target on immediate active skills with positive attack power."""
    if record.get("行動") != "A":
        return None
    target = _clean_text(record.get("対象"))
    if _clean_text(record.get("効果時間")):
        return None
    power = _power_number(record.get("全威力"))
    if power is None:
        power = sum(_power_number(record.get(key)) or 0 for key in ATTACK_POWER_FIELDS)
    if power <= 0:
        if not target and any(_clean_text(record.get(key)) for key in ("攻撃手段", "追加威力", "威力")):
            return {"status": "undetermined", "reason": "正の基礎攻撃威力を確認できない"}
        return None
    if not target:
        record["対象"] = "敵"
        return {"status": "filled", "target": "敵"}
    if target not in {"敵", "相手"}:
        return {"status": "explicit_difference", "target": target}
    return None


def compact_record(record: Dict[str, Any]) -> Dict[str, Any]:
    out: Dict[str, Any] = {}
    for key, value in record.items():
        if value is None:
            continue
        if isinstance(value, str):
            value = value.strip()
            if not value:
                continue
        if isinstance(value, list) and not value:
            continue
        if isinstance(value, dict) and not value:
            continue
        out[key] = value
    return out


# Project by header names: optional MP/ST columns must not shift AP or data.
CS_LEGACY_COLUMNS = {1:"Lv", 2:"スキル名", 3:"ルビ", 4:"系統", 5:"行動", 6:"HP消費",
                     7:"AP消費", 8:"データ", 9:"効果", 10:"効果説明", 11:"取得条件", 14:"アニメ"}

def project_cs_row(row, headers):
    columns = {str(value).strip():col for col,value in headers.items() if value is not None}
    missing = [name for name in CS_LEGACY_COLUMNS.values() if name not in columns]
    if missing:
        raise ValueError("CSの必須列がありません: " + ", ".join(missing))
    projected = {legacy:row.get(columns[name]) for legacy,name in CS_LEGACY_COLUMNS.items()}
    # Optional cost columns are carried through without changing legacy indexes.
    for index, name in ((15, "MP消費"), (16, "ST消費")):
        if name in columns:
            projected[index] = row.get(columns[name])
    return projected


# Explicit allocation mode uses the same validated table for staging and publishing.
INVALID_STAT_KEYS = ALL_STAT_DAMAGE_EFFECTS | {
    key.removesuffix("ダメージ") + "低下" for key in STAT_DAMAGE_EFFECTS
}


def check_stat_effects(parsed):
    invalid = INVALID_STAT_KEYS.intersection(parsed)
    if parsed.get("効果") == "悪臭":
        invalid = invalid - {"命中低下", "速度低下"}
    if invalid:
        raise ValueError("能力ダメージは配分せず効果:に指定してください: " + ", ".join(sorted(invalid)))

DESIGN_FIELDS = frozenset(ATTACK_POWER_FIELDS) | frozenset(
    "威力 回復 時空 精神攻撃 盲目 怯み 出血 拘束 幻覚 疲労 呪い 麻痺 燃焼 体幹 ガード".split()
)
WEATHER_CONFIG = json.loads((Path(__file__).resolve().parents[1] / "config" / "v39-gacha-weather.json").read_text(encoding="utf-8"))
WEATHERS = set(WEATHER_CONFIG["profiles"]) | set(WEATHER_CONFIG["aliases"])
WEATHER_CHOICES = set(WEATHER_CONFIG["choices"])
WEATHER_CONDITIONS = WEATHERS | {"天候_" + name for name in WEATHERS}
WEATHER_EFFECTS = {"天候変更", "吹雪"} | {"天候_" + name for name in WEATHERS | WEATHER_CHOICES}
PERIOD_ZONES = {"時間帯_昼", "時間帯_夜"}


def is_period_zone(action, parsed):
    """時間帯だけを変える未対応の魔法や月相変更とは区別する。"""
    return (action == "A" and parsed.get("攻撃タイプ") == "魔法"
            and parsed.get("効果") in PERIOD_ZONES and parsed.get("対象") == "地点"
            and parsed.get("範囲") == "炸裂" and (_power_number(parsed.get("炸裂")) or 0) > 0
            and re.fullmatch(r"[1-9]\d*[tT]?", str(parsed.get("効果時間", "")))
            and any((_power_number(parsed.get(key)) or 0) > 0 for key in ("炎", "氷", "光")))


def check_surprise_effects(action, effects, main_effects):
    for tag, expected in (("不意打ち", "A"), ("不意打ち無効", "P")):
        if tag in effects and (action != expected or tag not in main_effects):
            raise ValueError(f"{tag}は行動{expected}のデータに「効果:{tag}」と指定してください")


def check_weather(action, parsed):
    """Keep the CS notation. Only weather-only actions use the battlefield as target."""
    condition = str(parsed.get("条件", ""))
    if condition.startswith("時間帯_") and (condition not in PERIOD_ZONES or action != "P"):
        raise ValueError("時間帯条件はPに 条件:時間帯_昼 または 条件:時間帯_夜 を指定してください")
    if condition.startswith("天候_") and (condition not in WEATHER_CONDITIONS or action != "P"):
        raise ValueError("天候条件はPに 条件:天候_雨 などの登録済み天候を指定してください")
    tags = re.split(r"[/／]", str(parsed.get("効果", "")))
    weather = [tag for tag in tags if tag.startswith("天候_") or tag in ("天候変更", "吹雪")]
    if not weather and "天候" not in parsed:
        return False
    if action != "A" or len(weather) != 1 or weather[0] not in WEATHER_EFFECTS:
        raise ValueError("天候変更には行動Aと登録済みの天候効果を1つ指定してください")
    tag = weather[0]
    if (tag == "天候変更" and parsed.get("天候") not in WEATHERS) or (tag != "天候変更" and "天候" in parsed):
        raise ValueError("効果:天候変更 天候:雨 または 効果:天候_雨 のいずれかで指定してください")
    if not re.fullmatch(r"[1-9]\d*[tT]?", str(parsed.get("効果時間", ""))):
        raise ValueError("天候変更には効果時間:5tなどの正のターン数が必要です")
    if DESIGN_FIELDS.intersection(parsed) or "全威力" in parsed:
        if parsed.get("対象") in ("戦場", "自身", "自分") or tag.removeprefix("天候_") in WEATHER_CHOICES:
            raise ValueError("攻撃を伴う天候変更には固定天候と攻撃対象を指定してください")
        return False
    if len(tags) != 1 or parsed.get("対象", "戦場") != "戦場":
        raise ValueError("天候変更のみの魔法は対象:戦場で指定してください")
    parsed["対象"] = "戦場"
    return True


DESIGN_BASE = {"独立": (40, 50, 70, 90), "加算": (20, 25, 35, 45), "牽制": (20, 25, 35, 45)}
MAGIC_BASE = (50, 75, 85, 100, 110, 125, 135)
MAGIC_TIER = (1, 2, 2, 3, 3, 4, 4)
HIT_PERCENT = (100, 60, 45, 35, 30, 25, 22, 20)


def load_design_power_table(xlsx):
    """Read the editing-source table once; never fall back for allocation conversion."""
    name = "ティア威力表"
    if name not in xlsx.sheet_targets:
        raise ValueError(f"シート '{name}' がありません（威力配分の変換に必須）")
    rows = dict(xlsx.sheet_rows(name))
    header = rows.get(1, {})
    expected = {1: "Tier", 2: "独立", 3: "加算", 4: "牽制",
                6: "Rank", 7: "対応Tier", 8: "魔法"}
    if any(_clean_text(header.get(c)) != v for c, v in expected.items()):
        raise ValueError(f"{name}: A1:D1/F1:H1 のヘッダーが不正です")

    def read_int(row, col, low=1, high=None):
        v = rows.get(row, {}).get(col)
        if type(v) is not int or v < low or (high is not None and v > high):
            raise ValueError(f"{name}: row {row}, column {col}: 整数値が不正です: {v!r}")
        return v

    normal = {}
    magic = {}
    for row in range(2, 6):
        tier = read_int(row, 1, high=4)
        if tier in normal:
            raise ValueError(f"{name}: Tier {tier} が重複しています")
        normal[tier] = tuple(read_int(row, c) for c in (2, 3, 4))
    for row in range(2, 9):
        rank = read_int(row, 6, high=7)
        if rank in magic:
            raise ValueError(f"{name}: Rank {rank} が重複しています")
        magic[rank] = (read_int(row, 7, high=4), read_int(row, 8))
    # Rows 6..10 in A:D and 9..10 in F:H must not contain extra table entries.
    for start, cols in ((6, range(1, 5)), (9, range(6, 9))):
        if any(_clean_text(rows.get(r, {}).get(c)) for r in range(start, 11) for c in cols):
            raise ValueError(f"{name}: 基準表の範囲外にデータがあります")
    return {**{mode: tuple(normal[t][i] for t in range(1, 5))
               for i, mode in enumerate(("独立", "加算", "牽制"))},
            "魔法": tuple(magic[r][1] for r in range(1, 8)),
            "対応Tier": tuple(magic[r][0] for r in range(1, 8))}


def load_design_effects(xlsx):
    if "用語辞書" not in xlsx.sheet_targets:
        return {}
    return {_clean_text(row.get(1)): row.get(3) for i, row in xlsx.sheet_rows("用語辞書")
            if i > 1 and _clean_text(row.get(1))}


def design_condition_factors(condition, restriction, warn):
    """Recognize only explicit design categories or existing unambiguous conditions."""
    from decimal import Decimal
    rates = {"特定地形": "1.20", "敵が特定状態": "1.20", "自身が特定状態": "1.25",
             "HP50%以下": "1.25", "HP25%以下": "1.50", "特定スキル使用後": "1.25"}
    weapon_conditions = {f"{element}の武器" for element in ("炎", "氷", "雷", "酸", "風", "岩", "光", "闇")}
    terrain_conditions = {"森", "洞窟", "湿地", "火山", "平地", "水辺", "溶岩", "雪原", "荒野", "岩場", "丘陵"}
    categories = set()
    if condition not in (None, ""):
        for term in re.split(r"[/／]", str(condition)):
            term = term.strip()
            if term in weapon_conditions or term in ("通常使用", "武器指定", "攻撃手段指定", "系統指定", "属性指定", "組み付き中"):
                continue
            if term in terrain_conditions:
                categories.add("特定地形")
            elif term in rates:
                categories.add(term)
            else:
                warn(f"individual use condition multiplier needs review: {term}")
    if "HP25%以下" in categories:
        categories.discard("HP50%以下")
    factors = [("使用条件:" + key, Decimal(rates[key])) for key in rates if key in categories]
    if restriction is True or str(restriction).strip() in ("TRUE", "あり"):
        factors.append(("使用制約", Decimal("1.15")))
    elif restriction not in (None, "", False, "FALSE", "なし"):
        warn(f"individual use restriction multiplier needs review: {restriction}")
    return factors


def design_blast_multiplier(shape, radius):
    """Blast stat uses 10 per tile, like range. Convert once for design math."""
    from decimal import Decimal
    if shape not in ("三角形", "周囲"):
        raise ValueError(f"unknown blast shape: {shape}")
    if type(radius) not in (int, float) or not math.isfinite(radius) or radius < 0:
        raise ValueError(f"invalid blast radius: {radius}")
    rate = Decimal(1) - (Decimal(str(radius)) / Decimal(10)) * (Decimal("0.05") if shape == "三角形" else Decimal("0.10"))
    if rate <= 0:
        raise ValueError("extreme blast radius requires individual design; no minimum multiplier is confirmed")
    return rate


def is_immediate_heal_allocation(action, parsed):
    # 攻撃タイプなしの旧固定値・持続強化は配分に読み替えない。
    return (action == "A" and "効果時間" not in parsed and parsed.get("回復") == 100
            and ("Tier" in parsed or "Rank" in parsed))


# 効果時間だけでは、攻撃自体の持続と付随する状態・天候の持続を区別できない。
ONGOING_MAGIC_PERCENT = (100, 65, 45, 35, 31, 25, 22)
FIXED_ONGOING_MAGIC = {"雷雲": {"雷"}, "雷雨": {"雷", "打撃"}, "暈": {"光", "盲目"}}
ONGOING_MAGIC = frozenset({
    "白銀の嵐", "春雷", "巨大積乱雲", "毒霧", "砂地獄", "氷霧", "天地混沌", "大嵐", "黒穴",
    "炎の壁", "地吹雪", "極渦",
    *FIXED_ONGOING_MAGIC,
})


def ongoing_magic_multiplier(duration):
    from decimal import Decimal
    match = re.fullmatch(r"([1-9]\d*)[tT]?", str(duration))
    if not match or int(match[1]) > len(ONGOING_MAGIC_PERCENT):
        raise ValueError(f"持続攻撃魔法の効果時間は1〜{len(ONGOING_MAGIC_PERCENT)}tで指定してください: {duration}")
    return Decimal(ONGOING_MAGIC_PERCENT[int(match[1]) - 1]) / 100


def scale_fixed_ongoing_magic(name, parsed, detail):
    """旧CSの固定威力はRankで作り直さず、持続補正だけを適用する。"""
    from decimal import Decimal, ROUND_HALF_UP
    fields = FIXED_ONGOING_MAGIC[name]
    if DESIGN_FIELDS.intersection(parsed) != fields or any(type(parsed[k]) is not int or parsed[k] <= 0 for k in fields):
        raise ValueError(f"{name}の固定威力を確認してください")
    rate = ongoing_magic_multiplier(parsed["効果時間"])
    power = {k: int((Decimal(parsed[k]) * rate).quantize(Decimal(1), rounding=ROUND_HALF_UP)) for k in fields}
    return {**parsed, **power}, rewrite_power_detail(detail, power), {
        "source": detail, "power": power, "factors": [("持続攻撃", str(rate))], "warnings": [],
    }


def calculate_design_power(parsed, detail, effect_name, effect_rates, *, hp_cost=0, ap=None,
                           power_table=None, skill_name=""):
    """Return staging fields and calculation audit. Never infer a missing Tier or Rank."""
    from decimal import Decimal, ROUND_HALF_UP
    check_stat_effects(parsed)
    out = dict(parsed)
    mode = out.get("攻撃タイプ")
    if mode is None and is_immediate_heal_allocation("A", out):
        # 表の選択だけに使用。回復Aに攻撃タイプを新設しない。
        mode = "魔法" if "Rank" in out else "独立"
    warnings = []
    factors = []
    def warn(message):
        if message not in warnings:
            warnings.append(message)
    def factor(name, value):
        factors.append((name, Decimal(str(value))))
    def integer(key, low, high):
        v = out.get(key)
        if isinstance(v, bool) or not isinstance(v, int) or not low <= v <= high:
            raise ValueError(f"{key} must be an integer in {low}..{high}: {v!r}")
        return v
    # Direct calculation callers retain the legacy defaults for regression tests.
    # XLSX design previews always pass a validated table explicitly.
    table = power_table if power_table is not None else {**DESIGN_BASE, "魔法": MAGIC_BASE, "対応Tier": MAGIC_TIER}
    if mode == "魔法":
        rank = integer("Rank", 1, 7)
        tier = table["対応Tier"][rank - 1]
        if "Tier" in out and out["Tier"] != tier:
            raise ValueError("Rank and Tier conflict")
        base = table["魔法"][rank - 1]
    elif mode in DESIGN_BASE:
        tier = integer("Tier", 1, 4)
        if "Rank" in out:
            raise ValueError("non-magic attack has Rank")
        base = table[mode][tier - 1]
    else:
        raise ValueError(f"unknown attack type: {mode!r}")
    fields = DESIGN_FIELDS
    # 耐性貫通を配分指定した技のみ換算。水晶槍などの固定実値は保持する。
    penetration_share = (skill_name, mode) in {("天火", "魔法"), ("闇の刃", "加算")} and "耐性貫通" in out
    if penetration_share:
        fields = fields | {"耐性貫通"}
    # A curse supplies the power once, while the effect names its recipient stat.
    has_stat_effect = bool(ALL_STAT_DAMAGE_EFFECTS.intersection(str(out.get("効果", "")).split("/")))
    if has_stat_effect:
        fields = fields | {"死霊", "酸"}
    if out.get("効果") == "災厄の大顎":
        fields = fields | {"酸"}
    if "恐怖" in out and has_stat_effect:
        fields = fields | {"恐怖"}
    invalid_parts = {k: v for k, v in out.items() if k in fields
                     and type(v) in (int, float) and (not math.isfinite(v) or v < 0)}
    if invalid_parts:
        raise ValueError(f"invalid negative or non-finite allocation: {invalid_parts!r}")
    parts = {k: v for k, v in out.items() if k in fields
             and type(v) in (int, float) and v > 0}
    if not parts or sum(Decimal(str(v)) for v in parts.values()) != 100:
        raise ValueError(f"allocation must total 100: {parts!r}")
    immediate_heal = parts.keys() == {"回復"}
    if len(parts) > 5:
        warn("six or more power components require review")
    # 魔法・独立・武器非依存の牽制は射程10につき威力を5減算する。
    independent_range = mode in ("独立", "魔法") or (
        mode == "牽制" and bool(set(attack_methods(out.get("攻撃手段"))) & {"吐息", "念動", "音波", "眼"})
    )
    if mode == "牽制" and not out.get("攻撃手段"):
        warn("牽制 attack requires explicit attack method for range deduction")
    distance = Decimal(0)
    for key in ("射程", "射程補正"):
        value = out.get(key)
        if value is None:
            continue
        if type(value) in (int, float) and value >= 0:
            if key != "射程" or mode not in ("加算", "牽制") or independent_range:
                distance += Decimal(str(value))
        else:
            warn(f"unsupported range notation {key}:{value}")
    if mode in ("加算", "牽制") and not independent_range and "射程" in out:
        warn("absolute range on equipment-dependent attack requires review")
    if independent_range:
        distance /= 2
    total = max(Decimal(0), Decimal(base) - distance)
    # The four approved common breath forms have explicit AP/range/area/CT.
    # Do not generalize their AP or CT bonus to other skills.
    breath_forms = {
        ("牽制", 1, 10, "単体", 30): ("1", "1"),
        ("独立", 2, 20, "放射", 60): ("0.9", "1"),
        ("独立", 3, 30, "放射", 80): ("0.75", "1.2"),
        ("独立", 3, 40, "直線", 80): ("1", "1.2"),
    }
    breath = None
    if (immediate_heal or penetration_share) and "CT" in out:
        ct = re.fullmatch(r"(\d+)[tT]?", str(out["CT"]))
        if not ct:
            raise ValueError(f"CTはターン数で指定してください: {out['CT']}")
        factor("CT", Decimal(1) + Decimal("0.15") * max(0, min(int(ct[1]), 5) - 1))
    elif "吐息" in attack_methods(out.get("攻撃手段")) and str(out.get("CT", "")).lower() == "3t":
        breath = breath_forms.get((mode, tier, out.get("射程"), out.get("範囲"), ap))
        if breath is None:
            warn("breath CT3 form does not match an approved AP/range/area combination")
        else:
            factor("吐息CT3", "1.30")
            factor("吐息範囲", breath[0])
            factor("吐息AP", breath[1])
    elif out.get("CT"):
        warn("CT design multiplier requires individual review")
    if mode == "魔法" and (skill_name in ONGOING_MAGIC or out.get("効果") == "自動攻撃") and "効果時間" in out:
        # 攻撃は1ターンを等倍とする。発動回数は多段に含めず、各属性の丸め前に一度だけ補正。
        factor("持続攻撃", ongoing_magic_multiplier(out["効果時間"]))
    component_count = max(1, len(parts.keys() - {"耐性貫通"}))
    factor("複合", Decimal(1) + Decimal("0.1") * (component_count - 1))
    if out.get("追加威力"):
        factor("追加威力", Decimal(1) - Decimal("0.08") * tier)
    accuracy = re.fullmatch(r"-(\d+(?:\.\d+)?)%", str(out.get("命中", "")))
    if accuracy:
        factor("命中低下", Decimal(1) + Decimal(accuracy[1]) / 100)
    elif type(out.get("命中")) in (int, float) and out["命中"] < 0:
        warn("flat accuracy penalty is not a confirmed percentage")
    waits = [out[k] for k in ("待機", "待機時間", "溜め") if k in out]
    if waits:
        match = re.fullmatch(r"(\d+)(?:[tT])?", str(waits[0]))
        if len(waits) != 1 or not match:
            warn(f"ambiguous wait: {waits!r}")
        else:
            turns = max(0, int(match[1]) - (1 if mode == "魔法" else 0))
            factor("追加待機", Decimal(1) + Decimal("0.5") * turns)
    hit = out.get("攻撃回数", 1)
    count_notation = attack_count_notation(detail)
    if count_notation in ("加算", "倍率"):
        # Dynamic counts depend on the equipped/body weapon. Preserve any explicitly
        # authored all-power multiplier; do not infer a fixed per-hit percentage.
        warn("relative hit count requires runtime review")
    elif type(hit) is int and 1 <= hit <= 8:
        if hit > 1:
            per_hit = HIT_PERCENT[hit - 1]
            if mode in ("加算", "牽制"):
                expected = f"-{100 - per_hit}%"
                if "全威力" not in out:
                    out["全威力"] = expected
                elif out["全威力"] != expected:
                    warn(f"existing all-power multiplier {out['全威力']} differs from {expected}")
            elif "全威力" in out:
                warn("explicit all-power and multihit overlap; existing percentage retained")
            else:
                factor("多段", Decimal(per_hit) / 100)
    else:
        warn(f"unsupported hit count: {hit!r}")
    # 炸裂 uses the same stat unit as 射程 (10 per tile).
    # Attack area type is not a blast shape.
    if "着弾範囲" in out:
        warn("blast shape/radius correction needs review: explicit landing area notation")
    elif "炸裂" in out and skill_name != "春雷":  # 春雷の炸裂は森化だけに適用
        radius = out["炸裂"]
        # 指定地点からの半径。昼夜の持続時間は初撃の回数に含めない。
        radial_blast = is_period_zone("A", out) or (skill_name, out.get("範囲")) in {("天火", "柱"), ("雷円環", "炸裂")}
        if radial_blast or out.get("範囲") in (None, "", "単体", "周囲"):
            try:
                factor("着弾範囲:周囲", design_blast_multiplier("周囲", radius))
            except ValueError as exc:
                warn(str(exc))
        else:
            warn("blast shape/radius correction needs review: attack area differs")
    for name, multiplier in design_condition_factors(out.get("条件"), out.get("使用制約"), warn):
        if breath and name == "使用制約":
            warn("breath CT3 already includes restriction; separate restriction requires review")
            continue
        factor(name, multiplier)
    if out.get("使用条件"):
        warn("explicit use condition notation needs review")
    if "全力" in out:
        warn("全力 has no confirmed design multiplier")
    component_factors = {}
    effects = list(dict.fromkeys(e for e in re.split(r"[/／]", str(out.get("効果", ""))) + [effect_name] if e))
    for effect in effects:
        if breath and out.get("範囲") == "直線" and effect == "貫通":
            continue  # already included in the approved straight-breath design
        # Charge power is calculated at runtime from the actual travel distance.
        if is_movement_attack_effect(effect) or effect in DAMAGE_PLACEMENT_EFFECTS or effect in WEATHER_EFFECTS and effect not in effect_rates:
            continue
        if effect == "外向攻撃不可" and "結界" in effects:
            continue  # 結界の方向フラグであり、別個の攻撃威力項目ではない。
        # 謎掛けの拘束は幻覚の対抗差を共有し、独立した配分・倍率は持たない。
        if effect in ("謎掛け", "自動攻撃") or effect in TIMED_STAT_DAMAGE_EFFECTS or effect in PERIOD_ZONES:
            continue
        rate = effect_rates.get(effect)
        if effect == "曲射" and accuracy:
            warn("curve and accuracy penalty overlap; no extra curve modifier")
        if type(rate) in (int, float) and 0 <= rate <= 1:
            factor("効果:" + effect, rate)
        elif rate == "体幹+20%":
            component_factors["体幹"] = Decimal("1.2")
        elif rate == "命中-15%":
            warn("curve hit penalty needs runtime review")
        elif rate != "-":
            warn(f"unconfirmed effect correction: {effect}")
    for _, multiplier in factors:
        total *= multiplier
    if not immediate_heal:
        total += Decimal(str(hp_cost or 0)) / 2
    for key, allocation in parts.items():
        if key == "耐性貫通" and penetration_share:
            value = Decimal((10, 15, 20, 25)[tier - 1]) * Decimal(str(allocation)) / 100
            out[key] = int(value.quantize(Decimal(1), rounding=ROUND_HALF_UP))
            continue
        out[key] = int((total * Decimal(str(allocation)) / 100 * component_factors.get(key, Decimal(1)))
                       .quantize(Decimal(1), rounding=ROUND_HALF_UP))
    power = {k: out[k] for k in parts}
    rewritten = rewrite_power_detail(detail, power)
    if "全威力" in out and "全威力" not in parsed:
        rewritten += " 全威力" + str(out["全威力"])
    return out, rewritten, {"source": detail, "tier": tier, "base": base,
        "allocation": parts, "factors": [(name, str(value)) for name, value in factors],
        "power": power, "warnings": warnings}


def rewrite_power_detail(detail, power):
    # Preserve source notation in the audit, but expose actual power in detail too.
    tokens = []
    replaced = set()
    for token in _split_tokens(detail):
        token_values, _, _ = parse_data_field(token)
        key = next(iter(token_values), None)
        if key in power:
            if key not in replaced:
                tokens.append(f"{key}+{power[key]}")
                replaced.add(key)
        else:
            tokens.append(token)
    return " ".join(tokens)


# Only convert effect-specific allocations whose recipients and timing are known.
# Do not treat every enemy debuff as a negative permanent passive.
UNDEAD_ALLOCATIONS = {
    "死者の号令": ("A", "攻撃 命中"),
    "死者の指揮官": ("P", "防御 精神"),
    "腐臭": ("P", "威力"),
    "災厄の腐臭": ("P", "威力"),
    "破滅の代償": ("P", "攻撃"),
    "破滅の力": ("P", "命中"),
    "朽ちる力": ("P", "呪い"),
    "破滅の王": ("P", "攻撃 速度 威圧"),
    "破滅の武装": ("A", "闇 呪い"),
    "血の狂乱": ("P", "攻撃 速度 防御"),
    "壊死の傷痕": ("A", "回復量低下"),
    "毒性強化": ("A", "毒"),
    "限界突破": ("A", "速度 命中"),
    "破滅の刻印": ("A", "破滅被ダメージ"),
}
UNDEAD_EFFECTS = set(UNDEAD_ALLOCATIONS) | {
    "腐敗促進", "凍える指先",
    "生命力吸収", "呪詛炸裂", "破滅解放", "破滅の上限", "腐臭拡散", "血の不滅", "血の強欲", "神祖の再生力", "血の回収"
}

# Fixed amounts per 100 allocation.
UNDEAD_LOSS_BASE = {"回復量低下": PREPARATION_BASES["回復量低下"]}


def undead_allocation_key(name, parsed):
    effect = str(parsed.get("効果", "")).split("/")[0]
    if not effect and name == "死者の号令" and parsed.get("範囲") == "半径1":
        return name
    if not effect and parsed.get("条件") == "限界無視" and name == "破滅の王":
        return name
    return effect if effect in UNDEAD_ALLOCATIONS else None


def convert_undead_allocation(effect, action, parsed, hp_cost):
    from decimal import Decimal, ROUND_HALF_UP
    from cs_passive_design import GRANT_BASE
    expected, fields = UNDEAD_ALLOCATIONS[effect]
    out = dict(parsed)
    if effect == "限界突破" and "Tier" not in out:
        out.update({"Tier": 1, **dict.fromkeys(fields.split(), 50)})
    tier = out.get("Tier")
    if action != expected or type(tier) is not int or not 1 <= tier <= 4:
        raise ValueError(f"{effect} の行動またはTierが不正です")
    parts = {k: out.get(k) for k in fields.split()}
    unknown = set(out) - set(parts) - {"Tier", "条件", "効果", "発動", "対象", "範囲", "効果時間", "射程", "判定", "攻撃手段"}
    if unknown or not all(type(v) is int and v for v in parts.values()):
        raise ValueError(f"{effect} の配分項目を確認してください")
    if effect == "朽ちる力" and "防御ダメージ" not in str(out.get("効果", "")).split("/"):
        raise ValueError("朽ちる力には防御ダメージの指定が必要です")
    if sum(parts.values()) != 100 or any(
        value < 0 for key, value in parts.items() if not (effect == "血の狂乱" and key == "防御")
    ):
        raise ValueError(f"{effect} の配分または符号が不正です")
    if effect == "破滅の刻印":
        if tier != 4:
            raise ValueError("破滅の刻印の配分基準はTier4のみ")
        out["破滅被ダメージ"] = 20
    elif effect in ("腐臭", "災厄の腐臭"):
        from cs_passive_design import passive_power_base
        targets = {"命中ダメージ", "速度ダメージ"} if effect == "腐臭" else {"防御ダメージ", "精神ダメージ"}
        if set(out["効果"].split("/")[1:]) != targets or out.get("対象") != "敵":
            raise ValueError("敵対象のオーラには対応する能力ダメージが必要です")
        out["威力"] = int(passive_power_base(out, "威力"))
    elif effect == "壊死の傷痕":
        for field, share in parts.items():
            value = Decimal(UNDEAD_LOSS_BASE[field][tier - 1]) * share / 100
            out[field] = int(value.quantize(Decimal(1), rounding=ROUND_HALF_UP))
    elif effect in ("破滅の武装", "朽ちる力", "毒性強化"):
        # Grants use the body-wide base.
        for field, share in parts.items():
            base = BUFF_BASE.get(field, GRANT_BASE["body"])[tier - 1]
            budget = Decimal(base) + (Decimal(str(hp_cost or 0)) / 2 if effect == "破滅の武装" else 0)
            out[field] = int((budget * share / 100).quantize(Decimal(1), rounding=ROUND_HALF_UP))
    else:
        if effect == "死者の号令":
            values, _ = calculate_passive_design({"Tier": tier, "効果時間": out.get("効果時間"),
                                                  "効果": "部隊支援", "対象": "部隊全員", **parts}, action="A")
        else:
            values, _ = calculate_passive_design({"Tier": tier, **parts})
        for field in parts:
            out[field] = values[field]
    return out, parts


DAMAGE_PLACEMENT_EFFECTS = {"設置", "ダメージ設置"}


def is_damage_placement(action, parsed):
    # 状態だけの設置（煙幕など）は従来の記法を維持。
    effects = set(re.split(r"[/／]", str(parsed.get("効果", ""))))
    return action == "A" and bool(effects & DAMAGE_PLACEMENT_EFFECTS) and any(
        (_power_number(parsed.get(key)) or 0) > 0 for key in (*ATTACK_POWER_FIELDS, "全威力")
    )


def is_fixed_defense(action, parsed):
    # 素材は画像選択用のメタデータ。攻撃タイプ付きの魔法壁は従来の威力配分を通す。
    return action == "A" and "攻撃タイプ" not in parsed and parsed.get("効果") in ("壁", "柵")


# 旧固定耐久・設置物と区別できる移行済みの付与魔法だけを換算する。
DEFENSE_MAGIC = {
    "盾", "硬盾", "偏向膜", "吸収の帯", "弾力球", "命の泡", "魔法の守り", "三重の盾",
    "波の盾", "水流の鎧", "海の外套", "聖盾", "白銀要塞", "放電の盾",
}
DEFENSE_STATS = {"遠隔軽減", "切断耐性", "打撃耐性", "炎耐性", "雷耐性", "酸耐性", "光耐性"}


def calculate_defense_magic(name, parsed, detail, power_table):
    from decimal import Decimal, ROUND_HALF_UP
    rank = parsed.get("Rank")
    kind = parsed.get("効果")
    metadata = {"Rank", "攻撃手段", "特殊", "効果時間", "追加威力", "対象", "射程", "効果", "判定", "範囲"}
    allocation = {k: v for k, v in parsed.items() if k not in metadata}
    allowed = DEFENSE_STATS | {"ガード"}
    if name == "放電の盾":
        allowed = {"ガード", "雷"}
        if (kind != "盾" or allocation.keys() != allowed or parsed.get("対象") != "自身"
                or parsed.get("射程") != 0 or parsed.get("効果時間") != "3t"):
            raise ValueError("放電の盾は自身・射程0・盾・3t・ガードと雷の配分です")
    if (type(rank) is not int or not 1 <= rank <= 7 or parsed.get("攻撃手段") != "魔法"
            or kind not in ("盾", "障壁") or "ガード" not in allocation
            or allocation.keys() - allowed
            or any(type(v) is not int or v <= 0 for v in allocation.values()) or sum(allocation.values()) != 100):
        raise ValueError(f"{name}: 盾・障壁はRankとガードを含む合計100の配分が必要です")
    duration = duration_multiplier(parsed.get("効果時間"))
    base = (power_table["魔法"] if power_table is not None else MAGIC_BASE)[rank - 1]
    if name == "命の泡":
        if kind != "障壁" or allocation != {"ガード": 100} or parsed["効果時間"] != "3t":
            raise ValueError("命の泡は障壁・固定耐久100・3tです")
        power = {"ガード": 100}
    else:
        guard = Decimal(base) * allocation["ガード"] * (2 if kind == "障壁" else 1) / 100
        power = {"ガード": int(guard.quantize(Decimal(1), rounding=ROUND_HALF_UP))}
    for key, share in allocation.items():
        if key == "雷":
            # 接触ごとに発生する放電。持続バフや毎ターンの固定ダメージではない。
            power[key] = int((Decimal(base) * share / 100).quantize(Decimal(1), rounding=ROUND_HALF_UP))
        elif key != "ガード":
            # 酸も他の属性耐性と同じ基準。耐久倍率は適用しない。
            table = BUFF_BASE["炎耐性" if key == "酸耐性" else key]
            power[key] = round_passive(buff_base(table, parsed) * duration * share / 100, key)
    return {**parsed, **power}, rewrite_power_detail(detail, power), {
        "source": detail, "base": base, "allocation": allocation, "power": power, "warnings": [],
    }


def is_rank_buff_allocation(action, parsed):
    # Do not reclassify magic attacks, immediate healing, barriers or
    # status-only magic as numeric buffs just because they have Rank.
    fields = (set(BUFF_BASE) | PREPARATION_GRANTS | {"全威力", "燃焼", "善耐性", "悪耐性", "回避"}) - {"ガード", "回復"}
    return (action == "A" and "Rank" in parsed and "攻撃タイプ" not in parsed
            and "効果時間" in parsed and not is_fixed_defense(action, parsed)
            and not is_damage_placement(action, parsed)
            and any(BUFF_ALIASES.get(k, k) in fields for k in parsed))


def row_to_skill(
    row_no: int,
    row: Dict[int, Any],
    effect_descriptions: Dict[str, str],
    design_effects: Optional[Dict[str, Any]] = None,
    power_table: Optional[Dict[str, Tuple[int, ...]]] = None,
    *, passive_design_preview: bool = False,
    active_buff_design_preview: bool = False,
    known_passive_conditions=(),
    known_passive_terrains=(),
    allow_unresolved_buff_scope=False,
) -> Tuple[Optional[Dict[str, Any]], Dict[str, Any]]:
    # CS: A Lv / B スキル名 / C ルビ / D 系統 / E 行動 / F HP / G AP /
    #     H データ / I 効果 / J 効果説明 / K 取得条件 / N アニメ
    name = _clean_text(row.get(2))
    action = normalize_action(row.get(5))
    info: Dict[str, Any] = {"row": row_no, "name": name, "warnings": []}

    if not name:
        info["skipped"] = "名前なし"
        return None, info
    if action not in VALID_ACTIONS:
        info["skipped"] = f"行動がA/P/Q/Sではない: {action or '(空欄)'}"
        return None, info

    detail = normalize_power_detail(_clean_text(row.get(8)), name, info["warnings"])
    parsed, duplicate_fields, unparsed = parse_data_field(detail)
    if any(item["field"] in ("攻撃タイプ", "攻撃手段") for item in duplicate_fields):
        raise ValueError("攻撃タイプと攻撃手段は各1項目。複数の手段は / で区切ってください")
    if re.search(r"[/／]", str(parsed.get("攻撃タイプ", ""))):
        raise ValueError("攻撃タイプは1種類のみ指定できます")
    raw_method = parsed.get("攻撃手段")
    if raw_method and re.search(r"[/／]", str(raw_method)):
        method = "/".join(attack_methods(raw_method))
        parsed["攻撃手段"] = method
        detail = detail.replace(f"攻撃手段:{raw_method}", f"攻撃手段:{method}")
    check_stat_effects(parsed)
    main_effects = set(re.split(r"[/／]", str(parsed.get("効果", ""))))
    all_effects = main_effects | set(re.split(r"[/／]", _clean_text(row.get(9))))
    check_surprise_effects("A" if action == "Q" and name in ("死角接続", "転移空間接続（アークデヴィル）") else action, all_effects, main_effects)
    if "謎掛け" in all_effects:
        if (action != "A" or parsed.get("攻撃タイプ") != "魔法" or parsed.get("判定") != "魔力"
                or "謎掛け" not in main_effects or (_power_number(parsed.get("幻覚")) or 0) <= 0
                or "拘束" in parsed or all_effects & {"拘束", "組み付き"}):
            raise ValueError("効果:謎掛けは魔法A・判定:魔力・幻覚の正の配分が必要です。拘束・組み付きは併記できません")
    # 旧CSでは持続攻撃4件の攻撃タイプが省略されている。強化配分に入る前に識別する。
    legacy_ongoing = (action == "A" and (name == "氷霧" or name in FIXED_ONGOING_MAGIC) and "効果時間" in parsed
                      and "攻撃タイプ" not in parsed and parsed.get("攻撃手段") == "魔法"
                      and "Rank" in parsed and "Tier" not in parsed)
    if legacy_ongoing and name == "氷霧":
        parsed["攻撃タイプ"] = "魔法"
        detail = "攻撃タイプ:魔法 " + detail
    if legacy_ongoing:
        parsed.setdefault("対象", "敵")
    weather_only = check_weather(action, parsed)
    if action == "P" and parsed.get("条件") in WEATHER_CONDITIONS | PERIOD_ZONES:
        known_passive_conditions = set(known_passive_conditions) | WEATHER_CONDITIONS | PERIOD_ZONES
    if "準備" in parsed and (action != "Q" or _clean_text(row.get(9))):
        raise ValueError("準備はQ専用。防御Qの反射はデータ欄の効果に指定してください")
    if action == "Q" and parsed.keys() & {"準備", "攻撃回数", "範囲", "炸裂", "効果", "効果時間", "回復量低下", "耐性貫通"}:
        if duplicate_fields or unparsed:
            raise ValueError("Qの条件・変更項目の重複または未解析記法を確認してください")
        validate_preparation_changes(parsed)
    # 組み付きを開始する効果とは別の、攻撃先を限定する条件。配分・威力倍率には加えない。
    grapple_followup = parsed.get("条件") == "組み付き中"
    if "組み付き中" in str(parsed.get("条件", "")) or any(
            item["field"] == "条件" and "組み付き中" in detail for item in duplicate_fields):
        if (not grapple_followup or action != "A" or parsed.get("対象", "敵") not in ("敵", "相手")
                or any(item["field"] == "条件" for item in duplicate_fields)):
            raise ValueError("条件:組み付き中は敵に対する攻撃Aの単独条件として指定してください")
        parsed.setdefault("対象", "敵")
    if "組み付き中" in all_effects:
        raise ValueError("組み付き中は効果ではなく条件:組み付き中で指定してください")
    # 部位値は使用者ごとに変わる。配分計算後にも参照式をそのまま出力する。
    body_refs = {
        key: parsed[key] for key in ("判定", "追加威力")
        if key in parsed and BODY_WEAPON_REFERENCES.intersection(
            re.split(r"[_/／・,，\s]+", str(parsed[key])))
    }
    if "高度" in parsed or any(token.startswith("高度:") for token in unparsed):
        if (action != "A" or parsed.get("高度") not in ("地上", "空中")
                or any(item["field"] == "高度" for item in duplicate_fields)
                or any(token.startswith("高度:") for token in unparsed)):
            raise ValueError("高度は行動Aに高度:地上または高度:空中のどちらかを指定してください")
        if parsed.get("範囲") == "円" and parsed["高度"] == "空中":
            raise ValueError("範囲:円は地上限定のため高度:空中と併記できません")
    if "カウンター" in parsed:
        raise ValueError("カウンターPは --design-preview または --publish-design で変換")
    if REVENANT_IMMORTALITY in re.split(r"[/／]", str(parsed.get("効果", ""))):
        if (action != "P" or parsed.get("効果") != REVENANT_IMMORTALITY
                or parsed.get("対象", "自身") != "自身" or parsed.keys() - {"対象", "効果"}
                or _clean_text(row.get(9)) or duplicate_fields or unparsed
                or any(_clean_text(row.get(col)) not in ("", "0") for col in (6, 7, 15, 16))):
            raise ValueError("不滅（レヴナント）は自身への消費なしの常時Pとして単独で指定してください")
    special = undead_allocation_key(name, parsed)
    # The blood resource has one runtime conversion rate for all users, including
    # those who only know 吸血. Do not require balance fields on individual skills.
    if _clean_text(row.get(9)) == "血の回収" or parsed.get("効果") == "血の回収":
        if (action != "P" or parsed.get("発動") != "出血付与" or parsed.get("対象") != "自身"
                or parsed.get("加算カウンター") != "血_1"):
            raise ValueError("血の回収は出血付与時に自身の血を1増やすPです")
        parsed["効果"] = "血の回収"
    frenzy = special != "血の狂乱" and "狂乱" in re.split(r"[/／]", str(parsed.get("効果", "")))
    if frenzy and action == "P":
        threshold = re.fullmatch(r"HP(\d+(?:\.\d+)?)%以下", str(parsed.get("条件", "")))
        if not threshold or not 0 < float(threshold[1]) <= 100:
            raise ValueError("狂乱Pには条件:HP50%以下などのHP条件が必要です")
        if parsed.get("対象", "自身") != "自身" or any(
            key in parsed for key in ("効果時間", "発動", "攻撃手段", "条件系統")
        ):
            raise ValueError("狂乱Pは自身のHP条件で継続します。効果時間・発動・攻撃手段・条件系統は指定できません")
    elif frenzy:
        if not re.fullmatch(r"[1-9]\d*[tT]", str(parsed.get("効果時間", ""))):
            raise ValueError("狂乱には効果時間:3tなどの正のターン数が必要です")
        if action == "A" and not parsed.get("対象"):
            parsed["対象"] = "敵" if "攻撃タイプ" in parsed or any(
                (_power_number(parsed.get(key)) or 0) > 0 for key in ATTACK_POWER_FIELDS
            ) else "自身"
    fixed_defense = is_fixed_defense(action, parsed)
    damage_placement = is_damage_placement(action, parsed)
    if parsed.get("効果") == "設置" and parsed.get("幻覚") and not damage_placement:
        if (action != "A" or parsed.get("対象") != "地点" or parsed.get("範囲") != "炸裂"
                or (_power_number(parsed.get("炸裂")) or 0) <= 0
                or not re.fullmatch(r"[1-9]\d*[tT]?", str(parsed.get("効果時間", "")))):
            raise ValueError("幻覚設置は対象:地点・範囲:炸裂・正の炸裂半径と効果時間が必要です")
    if damage_placement:
        if not re.fullmatch(r"[1-9]\d*[tT]?", str(parsed.get("効果時間", ""))):
            raise ValueError("ダメージを与える設置には効果時間:2tなどの正のターン数が必要です")
        parsed.setdefault("対象", "地点")
    if fixed_defense or parsed.get("効果") == "柵":
        kind = parsed["効果"]
        if kind == "柵" and (action != "A" or parsed.get("対象") != "地点" or parsed.get("範囲") != "辺"):
            raise ValueError("柵は行動A・対象:地点・範囲:辺を指定してください")
        if type(parsed.get("ガード")) is not int or parsed["ガード"] <= 0:
            raise ValueError(f"{kind}の耐久には正の整数のガード値が必要です")
        if kind == "柵" and "効果時間" in parsed and not re.fullmatch(r"[1-9]\d*[tT]", str(parsed["効果時間"])):
            raise ValueError("柵の効果時間は5tなどのターン数を指定してください")
    if parsed.get("効果") == "部隊支援":
        if action not in ("A", "P") or parsed.get("対象") not in ("自身", "他部隊員", "部隊全員"):
            raise ValueError("部隊支援はA/P、対象は自身・他部隊員・部隊全員")
        if action == "A" and not re.fullmatch(r"[1-9]\d*[tT]", str(parsed.get("効果時間", ""))):
            if parsed.get("効果時間") != "持続" or name not in ("不屈の指揮", "聖戦の指揮", "聖戦の声", "天軍の加護"):
                raise ValueError("部隊支援Aにはターン数または持続が必要")
        if any(parsed.get(key) not in (None, "指揮") for key in ("判定", "追加威力")):
            raise ValueError("部隊支援の判定・追加威力は指揮のみ対応")
        if parsed.get("攻撃手段") not in (None, "武器") or "攻撃タイプ" in parsed:
            raise ValueError("部隊支援は能力強化または武器強化のみ対応")
        weapon_fields = set(ATTACK_POWER_FIELDS) | {"威力"}
        if parsed.get("攻撃手段") == "武器":
            if not weapon_fields.intersection(parsed) or set(parsed) - weapon_fields - {
                    "効果", "対象", "攻撃手段", "Tier", "判定", "追加威力", "効果時間", "CT", "条件"}:
                raise ValueError("部隊支援の武器強化には属性威力・威力を指定してください")
        elif weapon_fields.intersection(parsed):
            raise ValueError("部隊支援の属性威力・威力には攻撃手段:武器が必要")
    # 壁・柵の固定耐久は能力強化の配分値には変換しない。
    # 狂乱の能力補正は対象の能力から戦闘時に計算する。攻撃配分は通常処理を使う。
    numeric_buff = not weather_only and not fixed_defense and not damage_placement and not frenzy and ("Tier" in parsed or is_rank_buff_allocation(action, parsed)) and (
        (passive_design_preview and action == "P") or
        (active_buff_design_preview and action == "A" and "攻撃タイプ" not in parsed and "効果時間" in parsed)
    )
    preparation = is_preparation_allocation(action, parsed)
    if parsed.get("効果") in FIXED_CLASS_EFFECTS and (name in CLASS_EFFECTS or name in ("死角接続", "転移空間接続（アークデヴィル）")):
        numeric_buff = preparation = False
    if action == "Q" and parsed.get("効果") in PREPARATION_LOSS_EFFECTS:
        # Same effect names also occur in A data. Never run both allocation paths.
        special = None
        if not preparation:
            raise ValueError("Q固有の能力ダメージ・回復量低下にはTierと配分が必要です")
    if preparation and (special or "攻撃タイプ" in parsed):
        raise ValueError("Qの数値配分と固有効果・直接攻撃の併用は個別確認")
    # A timed enemy curse shares one grant budget across its numeric fields.
    tags = set(str(parsed.get("効果", "")).split("/"))
    if (action == "A" and "攻撃タイプ" not in parsed and "Tier" in parsed and
            parsed.get("対象") == "敵単体" and "呪い" in parsed and tags & ALL_STAT_DAMAGE_EFFECTS):
        from cs_passive_design import GRANT_BASE
        from decimal import Decimal, ROUND_HALF_UP
        tier = parsed["Tier"]
        allocation = {k: parsed[k] for k in ("呪い", "恐怖") if k in parsed}
        if (duplicate_fields or unparsed or _clean_text(row.get(9)) or type(tier) is not int or
                not 1 <= tier <= 4 or not re.fullmatch(r"[1-9]\d*t", str(parsed.get("効果時間", ""))) or
                tags - ALL_STAT_DAMAGE_EFFECTS - {"回復阻害"} or
                set(parsed) - {"Tier", "対象", "効果", "射程", "判定", "効果時間"} - set(allocation) or
                any(type(v) is not int or v <= 0 for v in allocation.values()) or sum(allocation.values()) != 100):
            raise ValueError("敵単体の呪いの配分・効果時間・効果を確認してください")
        for key, share in allocation.items():
            value = Decimal(GRANT_BASE["body"][tier - 1]) * share / 100
            parsed[key] = int(value.quantize(Decimal(1), rounding=ROUND_HALF_UP))
        info["status_design"] = {"allocation": allocation, "source": detail}
        detail = " ".join(f"{key}{parsed[key]:+d}" if key in allocation else token
                          for token in _split_tokens(detail) for key in [next(iter(parse_data_field(token)[0]), None)])
    elif special:
        if duplicate_fields or unparsed or _clean_text(row.get(9)) not in ("", special):
            raise ValueError(f"{special} の追加効果を確認してください")
        parsed, allocation = convert_undead_allocation(special, action, parsed, _json_scalar(row.get(6)))
        info["undead_design"] = {"allocation": allocation, "source": detail}
        # Do not show the source share as a final value for fixed-duration fear.
        detail = " ".join(f"{key}{parsed[key]:+d}" if key in allocation and key in parsed else token
                          for token in _split_tokens(detail) for key in [next(iter(parse_data_field(token)[0]), None)]
                          if key not in allocation or key in parsed)
    elif legacy_ongoing and name in FIXED_ONGOING_MAGIC:
        if duplicate_fields or unparsed:
            raise ValueError(f"CS row {row_no} ({name}): 持続攻撃の重複・未解析記法を確認してください")
        parsed, detail, info["design_power"] = scale_fixed_ongoing_magic(name, parsed, detail)
    elif action == "A" and name in DEFENSE_MAGIC and "Rank" in parsed:
        if duplicate_fields or unparsed or _clean_text(row.get(9)):
            raise ValueError(f"{name}: 防御魔法の重複・未解析記法・追加効果を確認してください")
        parsed, detail, info["design_power"] = calculate_defense_magic(name, parsed, detail, power_table)
    elif numeric_buff or preparation:
        try:
            if duplicate_fields or unparsed or _clean_text(row.get(9)):
                raise ValueError(f"{action}配分: 重複・未解析トークン・追加効果は個別確認")
            hp_cost = _json_scalar(row.get(6)) if action == "A" else 0
            if hp_cost in (None, ""):
                hp_cost = 0
            if isinstance(hp_cost, str) and re.fullmatch(r"\d+", hp_cost):
                hp_cost = int(hp_cost)
            if type(hp_cost) is float and hp_cost.is_integer():
                hp_cost = int(hp_cost)
            # 部位変身の身体武器値は固定加算。毒・貫通などの100配分と分ける。
            part = parsed.get("攻撃手段")
            partial_body = (action == "A" and row.get(4) == "変身" and parsed.get("対象") == "自身"
                            and part in ("尾", "翼") and part in parsed)
            budget_data = parsed
            # 確定した外見補正は強化配分に含めず、元の固定値を保持する。
            fixed_app = {"渦巻く混沌": -100, "混沌の化身": -100, "魂への冒涜者": -50}.get(name)
            if action == "P" and fixed_app is not None and parsed.get("APP") == fixed_app:
                budget_data = {key: value for key, value in parsed.items() if key != "APP"}
            if partial_body:
                if type(parsed[part]) is not int or parsed[part] <= 0:
                    raise ValueError("変身の身体武器値は正の整数で指定してください")
                budget_data = dict(parsed)
                del budget_data[part]
                # 悪魔の翼だけの外見補正。通常のAPP配分・ペナルティ判定は維持する。
                if (name == "悪魔の翼" and part == "翼" and parsed.get("効果時間") == "3t"
                        and parsed.get("APP") == -100):
                    del budget_data["APP"]
                if part == "尾" and parsed.get("効果") == "速度ダメージ" and "毒" in parsed:
                    del budget_data["効果"]
            if name == "不浄な尾" and partial_body and part == "尾" and parsed.get("尾リーチ") == 20:
                del budget_data["尾リーチ"]
            if name in ("力を祈る","閃光の気功") and action == "A" and parsed.get("待機") == "1t":
                budget_data = {k:v for k,v in parsed.items() if k != "待機"}
            if name in CLASS_EFFECTS or name in ("地獄の旋律","安定の音","天使の演奏隊","我が神の名のもとに","勝利を授ける"):
                fixed = {"効果", "範囲", "射程", "炸裂"}
                if name in ("安定の音","天使の演奏隊") and parsed.get("条件") == "天使の角笛" and parsed.get("攻撃手段") == "楽器":
                    fixed.update(("条件","攻撃手段"))
                if parsed.get("効果") == "変身_霊体" and parsed.get("変身体分類") == "霊体":
                    fixed.add("変身体分類")
                if name == "勝利を授ける":
                    fixed.update(("最低ダメージ","全技能"))
                if name == "我が神の名のもとに":
                    fixed.add("判定")
                if name == "地獄の旋律":
                    fixed.add("APP")
                if parsed.get("効果") == "変身":
                    fixed.update(("SIZ倍", "角", "爪", "尾", "爪リーチ", "翼リーチ", "尾リーチ", "攻撃手段", "重複不可", name[1]))
                budget_data = {k:v for k,v in parsed.items() if k not in fixed}
                if name == "悪臭":
                    budget_data["命中"] = budget_data.pop("命中低下")
                    budget_data["速度"] = budget_data.pop("速度低下")
                if parsed.get("対象") in ("味方", "敵"):
                    budget_data["対象"] = "自身"
            calculated, audit = calculate_passive_design(
                budget_data, known_passive_conditions, known_terrains=known_passive_terrains,
                action=action, hp_cost=hp_cost, ap=_json_scalar(row.get(7)) if preparation else None,
                allow_unresolved_buff_scope=allow_unresolved_buff_scope,
            )
            if name in CLASS_EFFECTS or name in ("地獄の旋律","安定の音","天使の演奏隊","力を祈る","閃光の気功","我が神の名のもとに","勝利を授ける"):
                if name == "悪臭":
                    audit["allocation"] = {k+"低下": v for k,v in audit["allocation"].items()}
                    calculated = {k+"低下": calculated[k] for k in ("命中","速度")}
                calculated = {**parsed, **{k: calculated[k] for k in audit["allocation"]}}
            if action == "P" and "APP" in parsed and "APP" not in budget_data:
                calculated["APP"] = parsed["APP"]
                audit["fixed_modifiers"] = {"APP": parsed["APP"]}
            if partial_body:
                calculated = {**parsed, **calculated}
                audit["fixed_body"] = {part: parsed[part]}
                if "APP" in parsed and "APP" not in budget_data:
                    audit["fixed_modifiers"] = {"APP": parsed["APP"]}
            if name in ("天界の護り手", "太陽の守り", "閃光の気功", "不浄な尾", "悪魔の翼", "地獄の棘尾", "悪魔の諸相:鋭利な断爪"):
                audit.pop("scope_review", None)
            audit["source"] = detail
            tokens = []
            seen = set()
            for token in _split_tokens(detail):
                token_values, _, _ = parse_data_field(token)
                key = next(iter(token_values), None)
                if key in audit["allocation"]:
                    if key in seen:
                        raise ValueError(f"{action}配分項目の重複: {key}")
                    seen.add(key)
                    label = "射程" if key == "射程補正" else key
                    tokens.append(f"{label}{calculated[key]:+d}")
                else:
                    tokens.append(token)
            parsed, detail = calculated, " ".join(tokens)
            design_key = {"P": "passive_design", "A": "active_buff_design", "Q": "preparation_design"}
            info[design_key[action]] = audit
            if not preparation and re.search(r"[/／]", str(parsed.get("条件", ""))):
                info["warnings"].append({"passive_design_review": "複数条件のOR実行対応は要検証"})
        except ValueError as exc:
            raise ValueError(f"CS row {row_no} ({name}): {exc}") from exc
    elif not weather_only and ("攻撃タイプ" in parsed or is_immediate_heal_allocation(action, parsed)):
        if design_effects is None:
            raise ValueError(f"CS row {row_no}: design allocation requires --design-preview or --publish-design")
        try:
            parsed, detail, audit = calculate_design_power(
                parsed, detail, _clean_text(row.get(9)), design_effects,
                hp_cost=_json_scalar(row.get(6)) if _clean_text(row.get(4)) == "破滅" else 0,
                ap=_json_scalar(row.get(7)), power_table=power_table, skill_name=name if action == "A" else "",
            )
        except ValueError as exc:
            raise ValueError(f"CS row {row_no} ({name}): {exc}") from exc
        if action != "A":
            audit["warnings"].append(f"attack type on action {action}: verify classification")
        info["design_power"] = audit
        if audit["warnings"]:
            info["warnings"].append({"design_review": audit["warnings"]})

    record: Dict[str, Any] = {
        "名前": name,
        "ルビ": _clean_text(row.get(3)),
        "系統": _clean_text(row.get(4)),
        "行動": action,
        "Lv": _json_scalar(row.get(1)),
        "HP消費": _json_scalar(row.get(6)),
        "MP消費": _json_scalar(row.get(15)),
        "ST消費": _json_scalar(row.get(16)),
        "AP消費": _json_scalar(row.get(7)),
        "アニメ": _clean_text(row.get(14)),
        "詳細": detail,
        "取得条件": _clean_text(row.get(11)),
    }

    # H列の展開結果を追加。直接列と同名でも、直接列を優先する。
    for key, value in parsed.items():
        if key not in record or record[key] in (None, ""):
            record[key] = value
        elif record[key] != value:
            info["warnings"].append({
                "direct_field_conflict": {"field": key, "direct": record[key], "data": value}
            })

    # Preserve signed A/Q count notation for the runtime without changing the
    # numeric fields used by passive/buff allocation and legacy save data.
    if action in ("A", "Q") and "攻撃回数" in record:
        notation = attack_count_notation(detail)
        if notation:
            record["攻撃回数方式"] = notation
    if action == "Q" and "炸裂" in record:
        addition = any(re.fullmatch(r"炸裂:?\+\d+", token) for token in _split_tokens(detail))
        record["炸裂方式"] = "加算" if addition else "固定"

    # CS I列は機械処理用の「効果:～」と衝突させず別名で保持する。
    added_effect = _clean_text(row.get(9))
    if added_effect in UNDEAD_EFFECTS and added_effect in str(parsed.get("効果", "")).split("/"):
        added_effect = ""
    if added_effect:
        record["追加効果"] = added_effect
        desc = effect_descriptions.get(added_effect) or _clean_text(row.get(10))
        if desc:
            record["効果説明"] = desc
        elif added_effect:
            info["warnings"].append({"effect_description_missing": added_effect})

    if duplicate_fields:
        info["warnings"].append({"duplicate_data_fields": duplicate_fields})
    if unparsed:
        info["warnings"].append({"unparsed_tokens": unparsed})

    record = compact_record(record)
    if grapple_followup and record.get("条件") != "組み付き中":
        raise ValueError(f"CS row {row_no} ({name}): 条件:組み付き中を保持できません")
    if body_refs:
        if any(record.get(key) != value for key, value in body_refs.items()):
            raise ValueError(f"CS row {row_no} ({name}): 肉体武器の判定・追加威力を保持できません")
        info["body_weapon_references"] = body_refs
    target_report = complete_attack_target(record)
    if target_report:
        info["target_inference"] = target_report
    return record, info


# Partial exports preserve references to unfinished skills, never executable payloads.
# The source names below are the seven unresolved P migration entries in the 2026-12-16 handoff.
# Hold the exact unresolved source definition, not the name forever. Changed definitions are revalidated.
PARTIAL_HELD_DEFINITIONS = {
    "不滅の肉体": "Tier:3 再生+20",
    "光晶屈折": "Tier:3 光耐性+20",
    "死際の狂乱": "Tier:2",
    "寄生蜘蛛群": "Tier:2",
    "金属感知": "Tier:2",
    "ナイトシェイドの肉体": "Tier:4 物理軽減+25",
    "盾の扱い": "Tier:2 物理ガード+10 魔法ガード+5",
}
REVENANT_IMMORTALITY = "不滅（レヴナント）"

# Known unsupported effects, as documented in スキル効果対応状況.md.
PARTIAL_HELD_EFFECTS = frozenset(("前移動", "すり抜け", "憑依", "アンデッド化", "幻影", "魅了", "支配", "分身", "分身_影体", "影体_分身_", "眷族_ゾンビ", "眷族_グール"))


def partial_placeholder(row_no, row, reason):
    name = _clean_text(row.get(2))
    action = normalize_action(row.get(5))
    info = {"row": row_no, "name": name, "warnings": [], "partial_hold": reason}
    if not name or action not in VALID_ACTIONS:
        info["skipped"] = reason
        return None, info
    # An unfinished A must not enter combat action candidates, nor a P apply passives.
    # 元行動 records the original classification without activating any effect.
    return compact_record({"名前": name, "ルビ": _clean_text(row.get(3)),
        "系統": _clean_text(row.get(4)), "行動": "未完成", "元行動": action,
        "Lv": _json_scalar(row.get(1)), "取得条件": _clean_text(row.get(11)),
        "未完成": True}), info


def looks_like_allocation(action, parsed, detail):
    """Detect an unclassified allocation, not a confirmed fixed-value exception.

    A matching total is only a reason to hold an ambiguous definition; never
    infer attack type, duration, or a numerical formula from it.
    """
    if action == "Q":
        return is_preparation_allocation(action, parsed)
    if is_immediate_heal_allocation(action, parsed) or is_rank_buff_allocation(action, parsed):
        return True
    if action not in ("A", "P") or "Tier" not in parsed:
        return False
    if "攻撃タイプ" in parsed:
        return True
    if is_fixed_defense(action, parsed) or is_damage_placement(action, parsed):
        return False
    if action == "A" and "効果時間" not in parsed:
        # Other untyped recovery and guard values are not buff allocations.
        attack_fields = DESIGN_FIELDS - {"回復", "ガード"}
        fields = attack_fields | (set(BUFF_BASE) - {"回復", "ガード", "射程補正"})
        values = [v for k, v in parsed.items()
                  if BUFF_ALIASES.get(k, k) in fields and type(v) is int]
        attack_values = [v for k, v in parsed.items()
                         if k in attack_fields and type(v) is int]
        return bool(values) and (sum(values) == 100 or (bool(attack_values) and sum(attack_values) == 100))
    # Only signed, integral modifier tokens count here. Tier, time, range, and
    # real percentage modifiers (e.g. +10%) must not be mistaken for allocation.
    values = []
    for token in _split_tokens(detail):
        if not re.fullmatch(r".+?[+-]\d+", token) or ":" in token:
            continue
        fields, _, _ = parse_data_field(token)
        values.extend(v for v in fields.values() if type(v) is int)
    return bool(values) and sum(values) == 100


def counter_events():
    config = Path(__file__).resolve().parents[1] / "config" / "v39-skill-triggers.json"
    return json.loads(config.read_text(encoding="utf-8"))["events"]


# Only these reviewed class effects may cross the partial-publication gate.
CLASS_EFFECTS = {
    "流水加速": "流水加速", "光の盾": "光盾", "天界の護り手": "遮断/麻痺",
    "星幽体": "変身_霊体", "猫の霧": "変身_霊体", "肉体安定": "肉体安定",
    "分解の凝視": "分解", "不能の凝視": "APダメージ",
    "限られた願い": "限られた願い", "呪言・従え": "精神支配", "天上なる言葉": "支配/朦朧化",
    "守護の光輪": "守護領域", "天国の帳": "守護領域", "天界の領域": "守護領域/敵転移禁止",
    "天上の場": "守護領域/致死ダメージ保護", "天界の裁き": "領域内必中", "天国への門": "昇天",
    "天使の祝福": "天使の祝福", "浄化の波動": "浄化の波動", "星の調和": "全浄化",
    "存在超越（ヘヴンエンジェル）": "存在超越/戦闘中1回", "悪臭": "悪臭",
    "影渡り": "影渡り", "影化の熟練（シャドウ）": "影化の熟練", "影化（シャドウ）": "変身_影/ユニット通過",
    "魂の滋養": "魂の滋養", "飽くなき食欲": "飽くなき食欲", "魂削りの掌": "精神ダメージ/怯み",
    "魂吸の魔眼": "HPダメージ/ドレイン/蘇生無効2", "獄雷を落とす金棒": "怯み",
    "空間接続": "空間接続", "空間接続の極意": "空間接続の極意", "次元移動": "短距離転移",
    "転移門": "転移門", "転移空間封鎖": "転移禁止領域/移動半減領域",
    "歪みの揺れ": "吹き飛ばし/転倒", "凍りつく湖": "時間停止", "暗黒の霊魂棺": "魂封印",
    "大叫喚地獄": "拘束ダメージ", "凍結の魔眼": "凍結", "悪魔の諸相:鋭利な断爪": "麻痺",
    "大悪魔の現身": "変身_ピット・フィーンド/戦闘中1回",
    **{f"獄{k}の大悪魔化": "変身" for k in "炎氷雷"},
    **{k+"の牢獄": "転移禁止/移動半減" for k in ("地獄","獄炎","獄氷","獄雷")},
}
FIXED_CLASS_EFFECTS = {"流水加速", "空間接続", "空間接続の極意", "影化の熟練", "魂の滋養", "飽くなき食欲",
                       "転移禁止領域/移動半減領域", "浄化の波動", "全浄化", "不意打ち"}


def partial_row_to_skill(row_no, row, effects, design_effects, power_table, *,
                         known_passive_conditions=(), known_passive_terrains=(), trigger=None,
                         legacy_details=None, known_effects=None):
    name = _clean_text(row.get(2))
    action = normalize_action(row.get(5))
    detail = normalize_power_detail(_clean_text(row.get(8)), name)
    parsed, duplicates, unparsed = parse_data_field(detail)
    if not name or action not in VALID_ACTIONS:
        return partial_placeholder(row_no, row, "必須項目なし")
    try:
        check_stat_effects(parsed)
        check_weather(action, parsed)
    except ValueError as exc:
        return partial_placeholder(row_no, row, str(exc))
    if name.startswith("旧参照："):
        return None, {"row": row_no, "name": name, "warnings": [], "skipped": "旧参照見出し"}
    if action == "P" and PARTIAL_HELD_DEFINITIONS.get(name) == detail:
        return partial_placeholder(row_no, row, "個別定義・移行未完成")
    if not parsed and not _clean_text(row.get(9)):
        return partial_placeholder(row_no, row, "効果未設定")
    # 明示保留を未知トークンの取りこぼしと区別し、効果は実行させない。
    if "未確定" in unparsed:
        return partial_placeholder(row_no, row, "実行記法未確定")
    # Unparsed prose inside parentheses is explanatory; unknown executable tokens are not.
    if duplicates or any(not (t.startswith("(") and t.endswith(")")) for t in unparsed):
        return partial_placeholder(row_no, row, "重複または未解析記法")
    # Do not let the generic effect-removal path turn a defensive action into attack Q.
    if "準備" in parsed:
        if action != "Q" or trigger:
            return partial_placeholder(row_no, row, "防御準備は発動列が空のQのみ")
        try:
            record, checked = row_to_skill(row_no, row, effects, design_effects, power_table)
        except ValueError as exc:
            return partial_placeholder(row_no, row, str(exc))
        held, info = partial_placeholder(row_no, row, "防御Qの被弾時適用・次手番開始時解除の実装待ち")
        info["held_preparation_design"] = {
            **checked["preparation_design"], "source": detail, "準備": record["準備"],
            "効果": record.get("効果"), "期限": "次の自身のターン開始まで",
        }
        return held, info
    main_effects = set(re.split(r"[/／]", str(parsed.get("効果", ""))))
    effect_tokens = (main_effects | set(re.split(r"[/／]", _clean_text(row.get(9))))) - {""}
    try:
        check_surprise_effects("A" if action == "Q" and name in ("死角接続", "転移空間接続（アークデヴィル）") else action, effect_tokens, main_effects)
    except ValueError as exc:
        return partial_placeholder(row_no, row, str(exc))
    if REVENANT_IMMORTALITY in effect_tokens and (trigger or parsed.get("効果") != REVENANT_IMMORTALITY):
        return partial_placeholder(row_no, row, "不滅（レヴナント）は発動列を空欄にし、効果として単独で指定してください")
    timed_tags = effect_tokens & TIMED_STAT_DAMAGE_EFFECTS
    if timed_tags:
        held, info = partial_placeholder(row_no, row, "能力ダメージ_1T: 戦闘でのターン終了解除未対応")
        info["held_timed_stat_damage"] = {"effects": sorted(timed_tags), "source": detail}
        try:
            record, checked = row_to_skill(row_no, row, effects, design_effects, power_table,
                passive_design_preview=True, active_buff_design_preview=True,
                known_passive_conditions=known_passive_conditions,
                known_passive_terrains=known_passive_terrains)
            for key in ("design_power", "preparation_design", "status_design", "passive_design"):
                if key in checked:
                    info["held_timed_stat_damage"][key] = checked[key]
            info["warnings"].extend(checked["warnings"])
        except ValueError as exc:
            info["partial_hold"] += " / " + str(exc)
        return held, info
    # Existing published vocabulary is only a compatibility baseline, not proof of implementation.
    if action == "P" and trigger and "狂乱" in effect_tokens:
        return partial_placeholder(row_no, row, "狂乱Pの発動列は空欄にしてください")
    if "カウンター" not in parsed and str(parsed.get("条件", "")).startswith("被ダメージ_"):
        if action != "P" or (trigger or parsed.get("発動")) not in ("被弾", "被ダメージ") or (
            trigger and parsed.get("発動", trigger) != trigger
        ) or not re.fullmatch(r"被ダメージ_([1-9]\d?|100)", parsed["条件"]):
            return partial_placeholder(row_no, row, "被ダメージ条件は被弾・被ダメージのPに1〜100の整数で指定してください")
    # New unknown tokens require review; 結界 is explicitly implemented in the effect-status document.
    if "石化" in effect_tokens:
        curse = _power_number(parsed.get("呪い")) or 0
        if action != "A" or curse <= 0 or "石化" not in re.split(r"[/／]", str(parsed.get("効果", ""))):
            return partial_placeholder(row_no, row, "石化には行動A・呪いの正の配分・効果:石化が必要")
    unsupported = effect_tokens & PARTIAL_HELD_EFFECTS
    if known_effects is not None:
        unsupported |= {effect for effect in effect_tokens - known_effects - ALL_STAT_DAMAGE_EFFECTS - UNDEAD_EFFECTS - DAMAGE_PLACEMENT_EFFECTS - WEATHER_EFFECTS - {"結界", "部隊支援", "壁", "柵", "狂乱", "石化", "謎掛け", REVENANT_IMMORTALITY}
                        if not is_movement_attack_effect(effect) and not is_relative_summon_effect(effect)
                        and not (action == "Q" and (preparation_attack_effect(effect)
                                 or effect in PREPARATION_LOSS_EFFECTS and effect == parsed.get("効果")))}
    # 対応済みの効果は既存JSONに同名のスキルがない初回変換でも残す。
    if name in CLASS_EFFECTS:
        if parsed.get("効果") != CLASS_EFFECTS[name] or _clean_text(row.get(9)):
            return partial_placeholder(row_no, row, "固有効果の変更を確認")
        unsupported.difference_update(main_effects)
    unsupported.difference_update({"不意打ち", "不意打ち無効"})
    # 魔眼など別の記法は検証が済むまで保留。変換済みJSONの有無に依存させない。
    unsupported.update(effect_tokens & {"自動攻撃", "魅了"})
    if action == "A" and not trigger and parsed.get("攻撃タイプ") == "魔法":
        if (parsed.get("効果") == "自動攻撃" and parsed.get("対象") == "自身"
                and re.fullmatch(r"[1-7][tT]?", str(parsed.get("効果時間", "")))
                and any((_power_number(parsed.get(k)) or 0) > 0 for k in ("切断", "貫通", "打撃"))):
            unsupported.discard("自動攻撃")
        if (parsed.get("効果") == "魅了" and parsed.get("対象") == "敵単体"
                and (_power_number(parsed.get("精神攻撃")) or 0) > 0):
            unsupported.discard("魅了")
    # 再変換時も、同じタグを持つ未実装の魔法を解禁しない。
    unsupported.update(effect_tokens & PERIOD_ZONES)
    if not trigger and is_period_zone(action, parsed):
        unsupported.discard(parsed["効果"])
    # A previous export containing these tokens must not unlock unrelated uses
    # (e.g. a preparation skill that would leave a tornado on the field).
    if known_effects is not None:
        unsupported |= effect_tokens & {"曲射", "竜巻"}
    if action == "A" and not trigger:
        attack_effects = re.split(r"[/／]", str(parsed.get("効果", "")))
        # 射線上の通常ユニットだけを通す。移動・付与・範囲攻撃には適用しない。
        if ("すり抜け" in attack_effects and parsed.get("攻撃タイプ") in ("魔法", "独立")
                and parsed.get("対象") in ("敵", "相手", "敵単体")
                and parsed.get("範囲", "単体") == "単体" and not parsed.get("炸裂")
                and (_power_number(parsed.get("射程")) or 0) > 0
                and set(attack_effects) <= {"すり抜け", "不意打ち"}):
            unsupported.discard("すり抜け")
        if "曲射" in attack_effects and "攻撃タイプ" in parsed and (_power_number(parsed.get("射程")) or 0) > 0:
            unsupported.discard("曲射")
        if ("竜巻" in attack_effects and parsed.get("攻撃タイプ") == "魔法" and parsed.get("範囲") == "柱"
                and not parsed.get("効果時間") and re.fullmatch(r"[1-9]\d*", str(parsed.get("高さ", "")))
                and (_power_number(parsed.get("炸裂")) or 0) > 0):
            unsupported.discard("竜巻")
        if name in DEFENSE_MAGIC and "Rank" in parsed and parsed.get("効果") in ("盾", "障壁"):
            unsupported.discard(parsed["効果"])
        if name == "天火" and parsed.get("攻撃タイプ") == "魔法" and parsed.get("効果") == "ドレイン_40":
            unsupported.discard("ドレイン_40")
        if is_shadow_buff(parsed, action):
            unsupported.discard("影")
    # 結界の既存方向フラグはランタイムで処理済み。単独では許容しない。
    if "結界" in effect_tokens:
        unsupported.discard("外向攻撃不可")
    # A status attack loses its targeting, timing or condition if a linked
    # effect is dropped. Audit the power, but never emit an incomplete attack.
    if (unsupported and action == "A" and "攻撃タイプ" in parsed and
            (ALL_STAT_DAMAGE_EFFECTS.intersection(effect_tokens)
             or "災厄の大顎" in effect_tokens
             # 石化の魔眼の石化は攻撃の主目的。未対応なら呪い攻撃として公開しない。
             or ("石化" in unsupported and (name == "石化の魔眼" or
                 (row.get(4) == "変身" and "眼" in attack_methods(parsed.get("攻撃手段"))))))):
        held, info = partial_placeholder(row_no, row, "未対応効果: " + ",".join(sorted(unsupported)))
        try:
            _, checked = row_to_skill(row_no, row, effects, design_effects, power_table)
            info["held_design_power"] = checked["design_power"]
            info["warnings"].extend(checked["warnings"])
        except ValueError as exc:
            info["partial_hold"] += " / " + str(exc)
        return held, info
    if unsupported and is_preparation_allocation(action, parsed):
        # Check the numeric design even while the runtime effect is unavailable.
        # Never expose calculated values as a usable action in the partial JSON.
        held, info = partial_placeholder(row_no, row, "未対応効果: " + ",".join(sorted(unsupported)))
        try:
            _, checked = row_to_skill(row_no, row, effects, design_effects, power_table)
            info["held_preparation_design"] = checked["preparation_design"]
        except ValueError as exc:
            info["partial_hold"] += " / " + str(exc)
        return held, info
    if unsupported:
        # Strip only the independent additional effect, and only when the remaining
        # definition is an explicitly classified attack. Never drop a restriction or
        # a special effect that is itself the action's purpose.
        if action != "A" or "攻撃タイプ" not in parsed or trigger:
            return partial_placeholder(row_no, row, "未対応効果: " + ",".join(sorted(unsupported)))
    allocation_like = looks_like_allocation(action, parsed, detail)
    tiered_buff = is_rank_buff_allocation(action, parsed) or ("Tier" in parsed and (action == "P" or (action == "A" and "攻撃タイプ" not in parsed and "効果時間" in parsed)))
    if "攻撃タイプ" in parsed and action != "A":
        return partial_placeholder(row_no, row, "攻撃タイプは行動Aのみ")
    if "カウンター" in parsed:
        # Only emit supported stages. Never expose max bonuses as flat stats.
        if trigger and "発動" in parsed and parsed["発動"] != trigger:
            return partial_placeholder(row_no, row, "カウンターの発動列と詳細が不一致")
        if trigger:
            parsed["発動"] = trigger
        if _clean_text(row.get(9)) or unparsed:
            return partial_placeholder(row_no, row, "カウンターPの追加効果・未解析記法は個別確認")
        if parsed.get("発動") not in counter_events():
            return partial_placeholder(row_no, row, "カウンターの発動が未指定または未対応")
        try:
            _, audit = calculate_passive_design(parsed, known_passive_conditions,
                known_terrains=known_passive_terrains, action=action)
        except ValueError as exc:
            return partial_placeholder(row_no, row, str(exc))
        counter = audit["counter"]
        if ("damage_percent" in counter and set(audit["allocation"]) <= {"攻撃", "防御", "魔力", "精神", "速度", "命中"}
                and all(_clean_text(row.get(col)) in ("", "0") for col in (6, 7, 15, 16))):
            record = compact_record({
                "名前": name, "行動": "P", "Lv": _json_scalar(row.get(1)),
                "ルビ": _clean_text(row.get(3)), "系統": _clean_text(row.get(4)),
                "取得条件": _clean_text(row.get(11)), "アニメ": _clean_text(row.get(14)), "詳細": detail,
                "Tier": parsed["Tier"], "発動": parsed["発動"], "条件": parsed["条件"],
                "カウンター": counter["limit"], "段階補正": counter["stages"],
            })
            return record, {"row": row_no, "name": name, "warnings": [],
                            "counter_design": {**audit, "source": detail}}
        record, info = partial_placeholder(row_no, row, "カウンターP段階計算済み・戦闘接続待ち")
        info["counter_design"] = {**audit, "source": detail}
        return record, info
    if tiered_buff and trigger and not (parsed.get("効果") == "破滅の代償" and trigger == "HP消費"):
        return partial_placeholder(row_no, row, "発動付きTier A/Pは固定値の個別設計が必要")
    try:
        if (action == "A" and "Tier" in parsed and "攻撃タイプ" not in parsed and "効果時間" not in parsed
                and allocation_like and not is_immediate_heal_allocation(action, parsed) and not undead_allocation_key(name, parsed)):
            raise ValueError("Tier付きAの攻撃タイプ・効果時間・固定値分類を確認")
        record, info = row_to_skill(row_no, row, effects, design_effects, power_table,
            passive_design_preview=True, active_buff_design_preview=True,
            known_passive_conditions=known_passive_conditions, known_passive_terrains=known_passive_terrains,
            allow_unresolved_buff_scope=True)
    except ValueError as exc:
        # An unchanged, previously published fixed A/P definition can retain its legacy
        # source notation until its individual migration is complete. Never apply this
        if is_immediate_heal_allocation(action, parsed) or undead_allocation_key(name, parsed) or effect_tokens & UNDEAD_EFFECTS:
            return partial_placeholder(row_no, row, str(exc))
        # exception to explicit attack allocations, changed inputs or held effects.
        if ("Tier" in parsed and "攻撃タイプ" not in parsed and action in ("A", "P") and parsed.get("効果") != "部隊支援"
                and not unsupported and not trigger and not duplicates and not unparsed
                and legacy_details is not None and (name, action, normalize_scout_detail(_clean_text(row.get(8)))) in legacy_details):
            record, info = row_to_skill(row_no, row, effects, design_effects, power_table)
            info["partial_legacy_fixed"] = str(exc)
            if allocation_like:
                info["allocation_review"] = "公開済み旧固定値との完全一致。配分との区別を個別確認"
        else:
            return partial_placeholder(row_no, row, str(exc))
    if info.get("active_buff_design", {}).get("scope_review"):
        audit = info["active_buff_design"]
        held, report = partial_placeholder(row_no, row, audit["scope_review"])
        report["held_active_buff_design"] = audit
        return held, report
    if record is not None and unsupported:
        # Preserve calculated numerical power and the original design's reduction.
        removed = []
        for key in ("効果", "追加効果"):
            tokens = re.split(r"[/／]", str(record.get(key, "")))
            kept = [v for v in tokens if v and v not in unsupported]
            removed.extend(v for v in tokens if v in unsupported)
            if kept:
                record[key] = "/".join(kept)
            else:
                record.pop(key, None)
        if removed:
            record.pop("効果説明", None)
            tokens = []
            for token in _split_tokens(record.get("詳細", "")):
                fields, _, _ = parse_data_field(token)
                if "効果" in fields:
                    if record.get("効果"):
                        tokens.append("効果:" + record["効果"])
                else:
                    tokens.append(token)
            record["詳細"] = " ".join(tokens)
            info["partial_removed_effects"] = sorted(set(removed))
    if record is not None and trigger:
        record["発動"] = trigger
    return record, info


def _records_equal(a: Dict[str, Any], b: Dict[str, Any]) -> bool:
    # Lvの違いも定義差として扱う。
    return a == b


def convert(
    input_path: Path,
    output_path: Path,
    cs_sheet: str = "CS",
    effect_sheet: str = "効果",
    duplicate_mode: str = "first",
    design_preview: bool = False,
    publish_design: bool = False,
    passive_design_preview: bool = False,
    active_buff_design_preview: bool = False,
    partial: bool = False,
    legacy_reference: Optional[Path] = None,
) -> Dict[str, Any]:
    # The explicit migration previews remain selective; full design modes share publication routing.
    if passive_design_preview or active_buff_design_preview:
        if publish_design:
            raise ValueError("passive allocation migration is preview-only")
        design_preview = True
    if design_preview and publish_design:
        raise ValueError("choose either design_preview or publish_design")
    if design_preview and (output_path == DEFAULT_OUTPUT or "data/source/export/json" in output_path.resolve().as_posix()):
        raise ValueError("design preview requires staging output outside runtime data")
    if partial and not (design_preview or publish_design):
        raise ValueError("--partial requires --design-preview or --publish-design")
    legacy_details = None
    known_effects = None
    full_design = (design_preview or publish_design) and not (passive_design_preview or active_buff_design_preview)
    if partial or full_design:
        reference = legacy_reference or Path(__file__).resolve().parents[1] / "data/source/export/json/スキル一覧.json"
        baseline = json.loads(reference.read_text(encoding="utf-8"))
        if not isinstance(baseline, list):
            raise ValueError("部分更新の既存JSON参照が不正です")
        golem_reference = reference.with_name("ゴーレム追加スキル.json")
        if golem_reference.exists():
            golem_baseline = json.loads(golem_reference.read_text(encoding="utf-8"))
            if not isinstance(golem_baseline, list):
                raise ValueError("ゴーレム追加スキルの既存JSON参照が不正です")
            baseline += golem_baseline
        # 「遠視の魔眼」など旧固定値の照合では、技能名を原本と同じ表記にそろえる。
        legacy_details = {(r.get("名前"), r.get("行動"), normalize_scout_detail(r.get("詳細"))) for r in baseline
                          if not r.get("未完成") and r.get("詳細")}
        known_effects = {v for r in baseline for k in ("効果", "追加効果")
                         for v in re.split(r"[/／]", str(r.get(k, ""))) if v}
    design_enabled = design_preview or publish_design
    records: List[Dict[str, Any]] = []
    golem_additions: List[Dict[str, Any]] = []
    infos: List[Dict[str, Any]] = []
    by_name: Dict[str, List[Tuple[int, Dict[str, Any]]]] = defaultdict(list)

    with XlsxReader(input_path) as xlsx:
        effects = load_effect_descriptions(xlsx, effect_sheet)
        design_effects = load_design_effects(xlsx) if design_enabled else None
        power_table = load_design_power_table(xlsx) if design_enabled else None
        output_check_header_row, output_check_col = _find_header_column(
            xlsx, cs_sheet, "出力確認"
        )

        try:
            _, trigger_col = _find_header_column(xlsx, cs_sheet, "発動")
        except ValueError:
            trigger_col = None

        headers = next(row for number,row in xlsx.sheet_rows(cs_sheet) if number == output_check_header_row)
        known_passive_conditions = set()
        known_passive_terrains = set()
        if partial or full_design or passive_design_preview or active_buff_design_preview:
            name_col = next(col for col, value in headers.items() if value == "スキル名")
            action_col = next(col for col, value in headers.items() if value == "行動")
            known_passive_conditions.update(
                _clean_text(row.get(name_col)) for _, row in xlsx.sheet_rows(cs_sheet)
                if normalize_action(row.get(action_col)) in VALID_ACTIONS and _clean_text(row.get(name_col))
            )
            terrain_group_path = Path(__file__).resolve().parents[1] / "config" / "v39-terrain-groups.json"
            terrain_groups = json.loads(terrain_group_path.read_text(encoding="utf-8"))
            known_passive_terrains.update(group["グループ"] for group in terrain_groups)
            if "地形" in xlsx.sheet_targets:
                terrain_header, terrain_col = _find_header_column(xlsx, "地形", "地形")
                known_passive_terrains.update(
                    _clean_text(row.get(terrain_col)) for number, row in xlsx.sheet_rows("地形")
                    if number > terrain_header and _clean_text(row.get(terrain_col))
                )
        common_magic = set()
        in_magic = False
        for row_no, row in xlsx.sheet_rows(cs_sheet):
            heading = _clean_text(row.get(3)).strip("= ")
            if not row.get(2) and "====" in _clean_text(row.get(3)):
                in_magic = heading == "魔法一覧"
            if in_magic and row.get(2):
                common_magic.add(_clean_text(row[2]))
            if row_no <= max(3, output_check_header_row):
                continue

            output_check = row.get(output_check_col)
            if not _is_true_flag(output_check):
                infos.append({
                    "row": row_no,
                    "name": _clean_text(row.get(2)),
                    "warnings": [],
                    "skipped": "出力確認がTRUEではない",
                    "output_check": _clean_text(output_check),
                })
                continue

            projected = project_cs_row(row, headers)
            if partial or full_design:
                rec, info = partial_row_to_skill(row_no, projected, effects, design_effects, power_table,
                    known_passive_conditions=known_passive_conditions, known_passive_terrains=known_passive_terrains,
                    trigger=_clean_text(row.get(trigger_col)) if trigger_col is not None else None,
                    legacy_details=legacy_details, known_effects=known_effects)
                if not partial and ((info.get("partial_hold") and rec is not None) or info.get("partial_removed_effects")):
                    raise ValueError(f"CS row {row_no} ({_clean_text(projected.get(2))}): {info.get('partial_hold') or info.get('partial_removed_effects')}")
                # An unfinished golem addition must not enter the regular skill catalog.
                if rec is not None and rec.get("未完成") and parse_data_field(_clean_text(projected.get(8)))[0].get("追加元"):
                    rec = None
                    info["skipped"] = "未完成のゴーレム追加スキル"
            else:
                projected_action = normalize_action(projected.get(5))
                detail = normalize_power_detail(_clean_text(projected.get(8)), _clean_text(projected.get(2)))
                projected_data = parse_data_field(detail)[0]
                if "準備" in projected_data:
                    raise ValueError(f"CS row {row_no}: 防御Qは戦闘接続待ち。部分変換で配分を確認してください")
                if not design_enabled and looks_like_allocation(projected_action, projected_data, detail):
                    raise ValueError(f"CS row {row_no}: allocation requires --design-preview or --publish-design")
                is_buff = (passive_design_preview and projected_action == "P") or (active_buff_design_preview and projected_action == "A" and "攻撃タイプ" not in projected_data and "効果時間" in projected_data)
                if is_buff and trigger_col is not None and _clean_text(row.get(trigger_col)):
                    if "Tier" in projected_data or is_rank_buff_allocation(projected_action, projected_data):
                        raise ValueError(f"CS row {row_no}: 発動付きPは個別固定値として設計")
                rec, info = row_to_skill(row_no, projected, effects, design_effects, power_table,
                                         passive_design_preview=passive_design_preview,
                                         active_buff_design_preview=active_buff_design_preview,
                                         known_passive_conditions=known_passive_conditions,
                                         known_passive_terrains=known_passive_terrains)
                if rec is not None and any(
                    TIMED_STAT_DAMAGE_EFFECTS.intersection(re.split(r"[/／]", str(rec.get(key, ""))))
                    for key in ("効果", "追加効果")
                ):
                    raise ValueError(f"CS row {row_no}: 能力ダメージ_1Tの戦闘接続待ち")
                if rec is not None and trigger_col is not None and _clean_text(row.get(trigger_col)):
                    if rec.get("効果") == REVENANT_IMMORTALITY:
                        raise ValueError(f"CS row {row_no}: 不滅（レヴナント）の発動列は空欄にしてください")
                    if rec.get("行動") == "P" and "狂乱" in re.split(r"[/／]", str(rec.get("効果", ""))):
                        raise ValueError(f"CS row {row_no}: 狂乱Pの発動列は空欄にしてください")
                    rec["発動"] = _clean_text(row.get(trigger_col))
            infos.append(info)
            if rec is None:
                continue
            if rec.get("追加元"):
                golem_additions.append(rec)
                continue
            by_name[rec["名前"]].append((row_no, rec))

    # Only the common magic section can supply a temporary wish. Exclude private and held definitions.
    for _, wish in by_name.get("限られた願い", []):
        if wish.get("効果") == "限られた願い":
            wish["選択魔法"] = [n for n, items in by_name.items() if n in common_magic
                for spell in [items[0][1]] if spell.get("行動") == "A" and 1 <= (spell.get("Rank") or 0) <= 5
                and "魔法" in attack_methods(spell.get("攻撃手段"))
                and not re.search("個体固有|専用", str(spell.get("取得条件", "")))]
            if not wish["選択魔法"]:
                raise ValueError("限られた願い: 魔法一覧を確認してください")
    duplicates_report: List[Dict[str, Any]] = []
    for name, items in by_name.items():
        if len(items) == 1:
            records.append(items[0][1])
            continue

        first_row, first_rec = items[0]
        conflicts = []
        identical_rows = []
        for row_no, rec in items[1:]:
            if _records_equal(first_rec, rec):
                identical_rows.append(row_no)
            else:
                conflicts.append({"row": row_no, "record": rec})

        duplicates_report.append({
            "name": name,
            "kept_row": first_row,
            "identical_duplicate_rows": identical_rows,
            "conflicting_duplicates": conflicts,
        })

        if duplicate_mode == "error" and conflicts:
            raise ValueError(
                f"同名スキル '{name}' に内容違いの重複があります: "
                f"先頭行{first_row}, 後続={[x['row'] for x in conflicts]}"
            )
        if duplicate_mode == "all":
            records.extend(rec for _, rec in items)
        else:
            records.append(first_rec)

    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(
        json.dumps(records, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    golem_output_path = output_path.with_name("ゴーレム追加スキル.json")
    if golem_additions or golem_output_path.exists():
        golem_output_path.write_text(
            json.dumps(golem_additions, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )

    report = {
        "converter_version": VERSION,
        "input": str(input_path),
        "sheet": cs_sheet,
        "output": str(output_path),
        "duplicate_mode": duplicate_mode,
        "output_check_column": "出力確認",
        "output_check_header_row": output_check_header_row,
        "output_check_column_number": output_check_col,
        "skill_count": len(records),
        "unique_skill_names": len(by_name),
        "duplicate_name_count": sum(1 for v in by_name.values() if len(v) > 1),
        "warning_row_count": sum(1 for i in infos if i.get("warnings")),
        "duplicates": duplicates_report,
        "target_inference": {
            status: [
                {"row": info["row"], "name": info["name"], **info["target_inference"]}
                for info in infos if info.get("target_inference", {}).get("status") == status
            ]
            for status in ("filled", "undetermined", "explicit_difference")
        },
        "rows": infos,
    }
    report["allocation_summary"] = {
        "attack": sum("design_power" in i for i in infos),
        "passive": sum("passive_design" in i for i in infos),
        "active_buff": sum("active_buff_design" in i for i in infos),
        "preparation": sum("preparation_design" in i for i in infos),
        "counter_exported": sum("counter_design" in i and "partial_hold" not in i for i in infos),
        "counter_preview": sum("counter_design" in i for i in infos),
        "legacy_fixed": sum("partial_legacy_fixed" in i for i in infos),
        "holds": sum("partial_hold" in i and not i.get("skipped") for i in infos),
        "legacy_allocation_review": sum("allocation_review" in i for i in infos),
    }
    if partial or full_design:
        report["partial"] = {"holds": [i for i in infos if i.get("partial_hold")],
            "removed_effects": [i for i in infos if i.get("partial_removed_effects")],
            "unsupported_hold_count": sum(i.get("partial_hold", "").startswith("未対応効果: ") for i in infos),
            "legacy_fixed": [i for i in infos if i.get("partial_legacy_fixed")]}
    if design_enabled:
        report["design_power_table"] = power_table
        report["design_mode"] = "publish" if publish_design else "preview"
    if passive_design_preview:
        report["passive_design_mode"] = "preview"
    if active_buff_design_preview:
        report["active_buff_design_mode"] = "preview"
    report_path = output_path.with_suffix(".report.json")
    report_path.write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    return report


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(description="game_data.xlsx のCSシートからスキル一覧.jsonを生成")
    p.add_argument("input", nargs="?", default="game_data.xlsx", help="入力xlsx (既定: game_data.xlsx)")
    p.add_argument("-o", "--output", default=str(DEFAULT_OUTPUT), help="出力JSON (既定: スキル一覧.json)")
    p.add_argument("--sheet", default="CS", help="CSシート名 (既定: CS)")
    p.add_argument("--effect-sheet", default="効果", help="効果説明の論理表名 (既定: 効果。現在の原本は用語辞書A:Bを自動参照)")
    p.add_argument(
        "--duplicates", choices=("first", "error", "all"), default="first",
        help="同名重複: first=先頭採用, error=内容差があれば停止, all=全部出力",
    )
    mode = p.add_mutually_exclusive_group()
    mode.add_argument("--design-preview", action="store_true", help="検証用: 攻撃A・数値強化A/P・攻撃準備Qの配分を計算する（本番出力不可）")
    mode.add_argument("--publish-design", action="store_true", help="確認済みの攻撃A・数値強化A/P・攻撃準備Qの配分を正式出力する（ティア威力表が必須）")
    p.add_argument("--passive-design-preview", action="store_true", help="移行検証専用: Tier付きPを配分100として計算。本番出力不可")
    p.add_argument("--active-buff-design-preview", action="store_true", help="移行検証専用: Tier付き持続数値強化Aを配分100として計算。本番出力不可")
    p.add_argument("--partial", action="store_true", help="完成済みを随時出力し、未完成は効果なしの非実行定義として記録")
    p.add_argument("--legacy-reference", type=Path, help="部分更新の互換性比較元（既定: リポジトリの実行用スキル一覧JSON）")
    return p


def print_partial_effects(report, sheet):
    partial = report.get("partial")
    if partial is None:
        return
    removed = partial["removed_effects"]
    print(f"未対応効果: 効果のみ除外 {len(removed)}行 / スキル保留 {partial['unsupported_hold_count']}行（保留理由はレポート参照）")
    for item in removed:
        print(f"  [効果のみ除外] {sheet} {item['row']}行 {item['name']} / {'、'.join(item['partial_removed_effects'])}")


def main(argv: Optional[List[str]] = None) -> int:
    args = build_parser().parse_args(argv)
    input_path = Path(args.input)
    output_path = Path(args.output)
    if (args.design_preview or args.passive_design_preview or args.active_buff_design_preview) and (output_path == DEFAULT_OUTPUT or "data/source/export/json" in output_path.resolve().as_posix()):
        print("ERROR: --design-preview requires an explicit staging output outside runtime data", file=sys.stderr)
        return 2
    if not input_path.exists():
        print(f"ERROR: 入力ファイルがありません: {input_path}", file=sys.stderr)
        return 2
    try:
        report = convert(
            input_path=input_path,
            output_path=output_path,
            cs_sheet=args.sheet,
            effect_sheet=args.effect_sheet,
            duplicate_mode=args.duplicates,
            design_preview=args.design_preview,
            publish_design=args.publish_design,
            passive_design_preview=args.passive_design_preview,
            active_buff_design_preview=args.active_buff_design_preview,
            partial=args.partial,
            legacy_reference=args.legacy_reference,
        )
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1

    print(f"生成完了: {output_path}")
    print(f"スキル数: {report['skill_count']} / ユニーク名: {report['unique_skill_names']}")
    print(f"同名重複: {report['duplicate_name_count']}件")
    print(f"警告行: {report['warning_row_count']}件")
    print_partial_effects(report, args.sheet)
    print(f"レポート: {output_path.with_suffix('.report.json')}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
