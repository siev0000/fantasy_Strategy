"""P allocation design calculation (CLASS_SKILL_RULES.md, section 11).
Only called in the explicit passive migration preview. No runtime recalculation.
"""
from decimal import Decimal, ROUND_HALF_UP
import re

# Confirmed section 11.1 field categories; unknown/special effects require a fixed P.
BASE = {}
for fields, values in (
    ("HP MP ST 攻撃 防御 魔力 精神 速度 命中 SIZ APP", (10, 15, 20, 25)),
    ("指揮 威圧 騙す 変装 看破 索敵 隠密 早業 軽業 飛行 遊泳 鑑定 知識 装置 制作 芸術 統治 交渉 魔術 信仰 農業 林業 漁業 鉱業 技術 工業", (20, 30, 40, 50)),
    ("物理軽減 魔法軽減 遠隔軽減 切断耐性 貫通耐性 打撃耐性 炎耐性 氷耐性 雷耐性 毒耐性 光耐性 闇耐性 精神耐性 盲目耐性 怯み耐性 出血耐性 拘束耐性 幻覚耐性", (10, 15, 20, 25)),
    ("装甲", (20, 30, 40, 50)),
    ("威力 ガード 回復", (2, 3, 4, 5)),
    ("Cr率 耐性貫通", (5, 10, 15, 20)),
    ("Cr威力", (10, 15, 20, 25)),
    ("射程補正", (5, 5, 10, 10)),
):
    BASE.update({field: values for field in fields.split()})

ALIASES = {"魔防": "精神", "魔法技術": "魔術"}
CONDITION_INCLUDED = frozenset(("威力", "ガード", "回復"))
UNIT_ONE = CONDITION_INCLUDED | {"Cr率", "耐性貫通"}
META = frozenset(("Tier", "条件", "条件系統", "攻撃手段", "対象"))
STATES = frozenset(("変身中", "変形中", "ガード時", "搭乗", "空中"))
BONUS_PER_EXTRA = Decimal("0.20")
MIN_COUNTED_ALLOCATION = 20
MAX_COUNTED_FIELDS = 5


def condition_multiplier(parsed, known_conditions=()):
    factor = Decimal(1)
    if parsed.get("攻撃手段"):
        factor = Decimal("1.5")
    if parsed.get("条件系統"):
        factor = Decimal(2)
    condition = parsed.get("条件")
    if condition:
        for name in re.split(r"[/／]", str(condition)):
            if name in known_conditions or name in STATES or re.fullmatch(r"HP(?:100|[1-9]?\d)(?:\.\d+)?%以下", name):
                factor = Decimal(2)
            else:
                raise ValueError(f"未分類のP条件: {name}（個別固定値または条件分類を確認）")
    return factor


def round_passive(value, field):
    unit = 1 if field in UNIT_ONE or value <= 10 else 2 if value <= 20 else 5
    return int((value / unit).quantize(Decimal(1), rounding=ROUND_HALF_UP)) * unit


def calculate_passive_design(parsed, known_conditions=()):
    """Convert Tier P allocation; return a new dict and a serializable audit."""
    tier = parsed.get("Tier")
    if type(tier) is not int or not 1 <= tier <= 4:
        raise ValueError(f"P Tier must be an integer 1..4: {tier!r}")
    if parsed.get("対象") not in (None, "", "自身"):
        raise ValueError("P配分: 自身以外の対象は個別設計")
    parts = {}
    canonical = set()
    for raw, value in parsed.items():
        if raw in META:
            continue
        field = ALIASES.get(raw, raw)
        if field not in BASE:
            raise ValueError(f"P配分未対応の項目: {raw}（固定値Pとして個別設計）")
        if field in canonical:
            raise ValueError(f"P配分項目の重複: {field}")
        if type(value) is not int or value <= 0:
            raise ValueError(f"P配分は正整数: {raw}={value!r}")
        canonical.add(field)
        parts[raw] = value
    if sum(parts.values()) != 100:
        raise ValueError(f"P配分合計は100: {parts!r}")
    condition = condition_multiplier(parsed, known_conditions)
    count = min(MAX_COUNTED_FIELDS, sum(value >= MIN_COUNTED_ALLOCATION for value in parts.values()))
    bonus = 1 + BONUS_PER_EXTRA * max(0, count - 1)
    out = dict(parsed)
    unrounded = {}
    for raw, allocation in parts.items():
        field = ALIASES.get(raw, raw)
        if field in CONDITION_INCLUDED and condition == 1:
            raise ValueError(f"Pの{raw}には適用条件が必要")
        multiplier = 1 if field in CONDITION_INCLUDED else condition
        value = Decimal(BASE[field][tier - 1]) * multiplier * Decimal(allocation) / 100 * bonus
        unrounded[raw] = str(value)
        out[raw] = round_passive(value, field)
    return out, {
        "tier": tier, "allocation": parts, "counted_fields": count,
        "condition_multiplier": str(condition), "multi_effect_multiplier": str(bonus),
        "unrounded": unrounded, "values": {raw: out[raw] for raw in parts},
    }
