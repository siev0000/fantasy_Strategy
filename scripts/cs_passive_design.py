"""A/P/Q numeric buff allocation (CLASS_SKILL_RULES.md, sections 11–13).
Shared by design preview and publish modes. No runtime recalculation.
"""
from decimal import Decimal, ROUND_HALF_UP, ROUND_FLOOR
import re

# Confirmed section 11.1 field categories; unknown/special effects require a fixed P.
SKILL_FIELDS = "指揮 威圧 騙す 変装 看破 索敵 隠密 早業 軽業 飛行 遊泳 鑑定 知識 装置 制作 芸術 統治 交渉 魔術 信仰 農業 林業 漁業 鉱業 技術 工業"
BODY_WEAPON_REFERENCES = frozenset("角 牙 爪 尾 翼 装甲 素手 蹴り".split())
SKILL_OR_BODY_REFERENCES = frozenset(SKILL_FIELDS.split()) | BODY_WEAPON_REFERENCES
BASE = {}
for fields, values in (
    ("HP MP ST 攻撃 防御 魔力 精神 速度 命中 SIZ APP", (10, 15, 20, 25)),
    (SKILL_FIELDS, (20, 30, 40, 50)),
    ("物理軽減 魔法軽減 遠隔軽減 切断耐性 貫通耐性 打撃耐性 炎耐性 氷耐性 雷耐性 毒耐性 光耐性 闇耐性 音耐性 石化耐性 混乱耐性 時空耐性 精神耐性 盲目耐性 怯み耐性 出血耐性 拘束耐性 幻覚耐性 体幹耐性", (10, 15, 20, 25)),
    ("再生", (15, 30, 45, 60)),
    ("装甲", (20, 30, 40, 50)),
    ("威力 ガード 回復", (2, 3, 4, 5)),
    ("Cr率 Cr率耐性 移動", (4, 6, 8, 10)),
    ("耐性貫通", (2, 4, 6, 8)),
    ("Cr威力 Cr威力耐性 支配耐性 疲労耐性", (10, 15, 20, 25)),
    ("射程補正", (5, 5, 10, 10)),
):
    BASE.update({field: values for field in fields.split()})

# Fixed attribute/status grants: condition-inclusive design bases, P only.
# The non-established tiers remain provisional for migration previews.
GRANT_FIELDS = frozenset("切断 貫通 打撃 炎 氷 雷 毒 光 闇 音 力場 精神攻撃 盲目 怯み 出血 拘束 幻覚 呪い".split())
GRANT_PARTS = frozenset("牙 爪 角 尾 翼 糸".split())
GRANT_BASE = {"part": (20, 25, 30, 40), "body": (10, 15, 20, 25)}
PASSIVE_DAMAGE_FIELDS = frozenset("威力 全威力 物理 魔法 射撃 切断 貫通 打撃 炎 氷 雷 光 闇 音".split())
PREPARATION_GRANTS = (GRANT_FIELDS | PASSIVE_DAMAGE_FIELDS) - {"威力", "全威力"}
# Dictionary tags identify the target stat. They never consume allocation.
STAT_DAMAGE_EFFECTS = frozenset(stat + "ダメージ" for stat in (
    "AP HP 攻撃 防御 魔力 精神 速度 命中 技能 隠密 APP 回避 遠隔命中 移動 再生 索敵 "
    "魔法軽減 Cr率耐性 Cr威力耐性 装甲").split())
# A suffix is a duration marker on an existing effect, never a separate power field.
TIMED_STAT_DAMAGE_EFFECTS = frozenset(key + "_1T" for key in STAT_DAMAGE_EFFECTS)
ALL_STAT_DAMAGE_EFFECTS = STAT_DAMAGE_EFFECTS | TIMED_STAT_DAMAGE_EFFECTS
# Q-only spellings reuse the matching personal base. Keep the original key in JSON.
PREPARATION_BASES = {
    "精神接続": BASE["魔術"],  # legacy skill, same scale as other skills
    "回復量低下": (20, 30, 40, 50),
}
PREPARATION_FIELDS = (PREPARATION_GRANTS | set(SKILL_FIELDS.split()) | set(PREPARATION_BASES)
                      | set("SIZ 威力 全威力 命中 Cr率 Cr威力 攻撃 防御 魔力 精神 速度 物理軽減 装甲 回復 耐性貫通 射程補正".split()))
DEFENSE_FIELDS = frozenset(k for k in BASE if k.endswith(("耐性", "軽減"))) | {"防御", "装甲"}


def validate_defense_preparation(parsed):
    if parsed.get("準備") != "防御" or parsed.get("対象") != "自身":
        raise ValueError("防御Qは準備:防御・対象:自身を指定してください")
    shares = set(parsed) - {"Tier", "対象", "準備", "効果", "CT"}
    if not shares or not shares <= DEFENSE_FIELDS or any(type(parsed[k]) is not int for k in shares):
        raise ValueError("防御Qには防御・装甲・軽減・耐性の整数配分が必要です")
    if "効果" in parsed:
        reflection = re.fullmatch(r"反射_([^_/／]+)_([1-9][0-9]?|100)", str(parsed["効果"]))
        if not reflection or reflection[1] not in GRANT_FIELDS or reflection[1] + "耐性" not in BASE:
            raise ValueError("防御Qの反射は反射_属性_率（1～100）で指定してください")


# Only these named triggers have an approved numeric payload. Other effects stay held.
PREPARATION_PAYLOADS = {
    "魂魄侵食/精神ダメージ/魔法軽減ダメージ": ({"呪い"}, {"条件系統": "死霊", "攻撃手段": "魔法"}),
    "腐敗促進/防御ダメージ": ({"毒", "呪い"}, {"攻撃手段": "肉体"}),
    "凍える指先/速度ダメージ": ({"氷"}, {"攻撃手段": "素手"}),
    "壊死の傷痕": ({"回復量低下"}, {"攻撃手段": "爪"}),
    "毒血付与/防御ダメージ": ({"毒", "呪い"}, {}),
    "骨武装増幅": ({"威力"}, {}),
    "吸血": ({"出血"}, {"攻撃手段": "武器"}),
}
PREPARATION_META = frozenset("条件範囲 条件属性 条件効果 判定 追加威力 CT 発動 範囲 炸裂 攻撃回数 効果時間".split())
PREPARATION_LOSS_EFFECTS = frozenset("腐敗促進 凍える指先 壊死の傷痕 魂魄侵食 毒血付与".split())
PREPARATION_ATTACK_EFFECTS = ALL_STAT_DAMAGE_EFFECTS | frozenset(
    "吸血 ドレイン 恐怖 睡眠 組み付き 突撃 貫通 転倒 打ち倒し 燃焼 回復阻害 吹き飛ばし".split()
)


def preparation_attack_effect(token):
    charge = re.fullmatch(r"突撃_[1-9]\d*_\d+(?:\.\d+)?_(\d+(?:\.\d+)?)", token)
    return (token in PREPARATION_ATTACK_EFFECTS
            or bool(re.fullmatch(r"ドレイン_\d+(?:\.\d+)?", token))
            or bool(charge and Decimal(charge[1]) <= 100))


def validate_preparation_changes(parsed):
    if "効果時間" in parsed and not re.fullmatch(r"[1-9]\d*[tT]", str(parsed["効果時間"])):
        raise ValueError("Qの命中時の効果時間は1t以上で指定してください")
    if "攻撃回数" in parsed:
        count = parsed["攻撃回数"]
        multiple = re.fullmatch(r"(\d+(?:\.\d+)?)倍(?:加)?", str(count))
        if not (type(count) is int and count > 0 or multiple and Decimal(multiple[1]) > 0):
            raise ValueError("Qの攻撃回数は正の回数・加算・倍率を指定してください")
    if "炸裂" in parsed and (type(parsed["炸裂"]) is not int or parsed["炸裂"] <= 0):
        raise ValueError("Qの炸裂は正の整数で指定してください")
    if "範囲" in parsed and parsed["範囲"] not in ("単体", "放射", "扇", "直線", "前方", "円", "周囲", "全体", "ライン"):
        raise ValueError("Qの変更先の範囲を確認してください")


PREPARATION_RATE_PER_AP = Decimal("2.5") / 40
# 個人Pと攻撃準備Qで共有。ガード、回復、部隊支援と限定部位の付与は従来の表を使う。
PASSIVE_POWER_BASES = {
    "威力": {"固定": (6, 9, 12, 15), "追加威力": (4, 6, 8, 10), "判定": BASE["威力"]},
    "肉体": {
        "固定": GRANT_BASE["body"], "追加威力": (7, 10, 14, 17),
        "技能・肉体武器": (8, 12, 16, 20), "判定": (3, 5, 7, 8),
    },
}

ALIASES = {"魔防": "精神", "魔法技術": "魔術"}
CONDITION_INCLUDED = frozenset(("威力", "ガード", "回復"))
UNIT_ONE = CONDITION_INCLUDED | {"Cr率", "耐性貫通", "再生"}
META = frozenset(("Tier", "条件", "条件系統", "攻撃手段", "対象"))
STATES = frozenset(("変身中", "変形中", "ガード時", "搭乗", "空中"))
# Existing CS attack-method names: only explicit single narrow methods get 2x.
BROAD_ATTACK_METHODS = frozenset("武器 肉体 遠距離攻撃 近接武器 射撃攻撃 射撃 魔法".split())
SPECIFIC_ATTACK_METHODS = frozenset("剣 弓 槍 鈍器 銃 銃器 素手 牙 爪 角 尾 翼 糸 眼 毛皮 装甲".split())

def attack_methods(value):
    """Read one CS method field. Multiple methods are alternatives for matching."""
    if not value:
        return ()
    parts = re.split(r"[/／]", str(value))
    if not all(part.strip() for part in parts):
        raise ValueError("攻撃手段の区切りの前後に手段が必要です")
    return tuple(dict.fromkeys(part.strip() for part in parts))


def attack_method_multiplier(method):
    methods = attack_methods(method)
    return Decimal(2) if methods and all(part in SPECIFIC_ATTACK_METHODS for part in methods) else Decimal("1.5")
BONUS_PER_EXTRA = Decimal("0.20")
MIN_COUNTED_ALLOCATION = 20
MAX_COUNTED_FIELDS = 5
MAX_PENALTY_ALLOCATION = 50


def condition_multiplier(parsed, known_conditions=(), *, known_terrains=(), action="P"):
    factor = Decimal(1)
    if parsed.get("攻撃手段"):
        factor = attack_method_multiplier(parsed["攻撃手段"])
    if parsed.get("条件系統") or (action == "P" and parsed.get("条件属性") == "精神攻撃"):
        factor = max(factor, Decimal(2))
    condition = parsed.get("条件")
    if condition:
        for name in re.split(r"[/／]", str(condition)):
            hp = re.fullmatch(r"HP((?:100|[1-9]?\d)(?:\.\d+)?)%以下", name)
            if hp:
                threshold = Decimal(hp.group(1))
                if threshold <= 30:
                    scoped = Decimal("2.5")
                elif threshold <= 50:
                    scoped = Decimal(2)
                elif threshold <= 75:
                    scoped = Decimal("1.2")
                else:
                    scoped = Decimal(1)
            elif name in ("杖使用時", "斧槍使用時"):
                scoped = Decimal("2.5")
            elif name in STATES or name in ("影化中", "空間接続中", "天界の領域展開中"):
                scoped = Decimal(2)
            elif name in known_terrains:
                scoped = Decimal("2.5")
            elif name in known_conditions:
                # A name matching an attack method may also match that entire method at runtime.
                scoped = attack_method_multiplier(name) if name in BROAD_ATTACK_METHODS | SPECIFIC_ATTACK_METHODS else Decimal("2.5")
            else:
                raise ValueError(f"未分類のP条件: {name}（個別固定値または条件分類を確認）")
            factor = max(factor, scoped)
    if action == "A":
        # Reduce only the conditional bonus; preserve the P classification.
        return Decimal(1) + (factor - Decimal(1)) / Decimal(2)
    if action != "P":
        raise ValueError("数値強化配分はA/Pのみ")
    return factor

def round_passive(value, field):
    magnitude = abs(value)
    unit = 1 if field in UNIT_ONE or magnitude <= 10 else 2 if magnitude <= 20 else 5
    return int((value / unit).quantize(Decimal(1), rounding=ROUND_HALF_UP)) * unit


def is_skill_or_body_reference(value):
    # 複数候補に基礎能力やLvが混ざる場合は通常の基準を使う。
    refs = re.split(r"[_/／・,，\s]+", str(value).strip().removeprefix("最大_"))
    return all(ALIASES.get(ref, ref) in SKILL_OR_BODY_REFERENCES for ref in refs)


def rank_buff_base(values, rank):
    """Rank 1/2/4/6 = Tier 1/2/3/4 × 120%; interpolate, extrapolate R7.
    The inputs are unrounded, before duration scaling; no intermediate rounding.
    """
    a, b, c, d = map(Decimal, values)
    return (a, b, (b+c)/2, c, (c+d)/2, d, d+(d-c)/2)[rank-1] * Decimal("1.2")


def buff_base(values, parsed):
    return rank_buff_base(values, parsed["Rank"]) if "Rank" in parsed else Decimal(values[parsed["Tier"]-1])


def passive_power_base(parsed, category):
    judge = parsed.get("判定") not in (None, "")
    extra = parsed.get("追加威力") not in (None, "")
    skill_or_body = extra and is_skill_or_body_reference(parsed["追加威力"])
    mode = "判定" if judge else "追加威力" if extra else "固定"
    if not judge and category == "肉体" and skill_or_body:
        mode = "技能・肉体武器"
    base = buff_base(PASSIVE_POWER_BASES[category][mode], parsed)
    # 判定基準への補正は配分・複合倍率・特化上限の計算前には丸めない。
    if judge and extra:
        return base * (Decimal("0.8") if skill_or_body else Decimal("0.7"))
    return base


def duration_multiplier(duration):
    if duration == "持続":
        return Decimal("2.5")
    match = re.fullmatch(r"([1-9]\d*)[tT]", str(duration))
    if not match:
        raise ValueError("A配分: 効果時間は1t以上または持続")
    return Decimal(str({1: 5, 2: 4, 3: 3, 4: 2.5}.get(int(match[1]), 2)))


def is_preparation_allocation(action, parsed):
    if action == "Q" and "準備" in parsed:
        return True  # 不完全な指定も検証し、固定値Qへフォールバックしない。
    # 射程+100は配分。固定の射程+10や割合だけでは配分計算を開始しない。
    return action == "Q" and "Tier" in parsed and any(
        (parsed[field] == 100 if field == "射程補正" else not str(parsed[field]).endswith("%"))
        for field in PREPARATION_FIELDS.intersection(parsed)
    )


RANK_MAGIC_AREA_RATES = {10: Decimal("0.4"), 20: Decimal("0.3")}


def is_shadow_buff(parsed, action):
    # 「影」は自己強化の付帯タグ。光耐性の低下だけを負配分として認める。
    return (action == "A" and "Rank" in parsed and "攻撃タイプ" not in parsed
            and parsed.get("攻撃手段") == "魔法" and parsed.get("対象") == "自身"
            and parsed.get("効果") == "影" and "効果時間" in parsed
            and {"隠密", "騙す", "光耐性"} <= parsed.keys())


def is_weapon_enchantment(parsed):
    """Rankで魔法、攻撃手段で付与先を指定。攻撃魔法や状態付与とは区別する。"""
    fields = (PASSIVE_DAMAGE_FIELDS | GRANT_FIELDS).intersection(parsed)
    return ("Rank" in parsed and "攻撃タイプ" not in parsed and parsed.get("攻撃手段") == "武器"
            and parsed.get("対象") == "味方単体" and not parsed.get("効果")
            and parsed.get("効果時間") != "持続" and bool(fields)
            and fields <= {"炎", "氷", "雷", "光", "闇", "音"})


def magic_ally_buff_scope(parsed, action):
    """Explicit targeted magic buff, not a condition on the recipient's attack method."""
    if (action != "A" or not ("魔法" in attack_methods(parsed.get("攻撃手段")) or is_weapon_enchantment(parsed))
            or "攻撃タイプ" in parsed
            or parsed.get("対象") not in ("味方単体", "味方")):
        return None
    distance = parsed.get("射程")
    if type(distance) is not int or distance <= 0:
        raise ValueError("味方強化魔法は正の整数の射程を指定してください")
    shape, blast = parsed.get("範囲"), parsed.get("炸裂")
    if parsed["対象"] == "味方単体" and shape in (None, "", "単体") and blast in (None, 0):
        return "single"
    if "Rank" in parsed and parsed["対象"] == "味方" and shape == "周囲" and blast is None:
        return "surrounding"
    if parsed["対象"] == "味方" and shape == "単体" and type(blast) is int and blast > 0:
        return "area"
    raise ValueError("味方強化魔法の指定地点範囲は範囲:単体 炸裂:正の整数、単体は炸裂なし")


def calculate_passive_design(parsed, known_conditions=(), *, known_terrains=(), action="P", drawback=1, hp_cost=0, ap=None,
                             allow_unresolved_buff_scope=False, preview_area_rate=None):
    """Share the allocation budget, caps and rounding. Q scales the P base by preparation AP."""
    if action not in ("A", "P", "Q"):
        raise ValueError("数値強化配分はA/P/Qのみ")
    duration = duration_multiplier(parsed.get("効果時間")) if action == "A" else Decimal(1)
    drawback = Decimal(str(drawback))
    if drawback not in (Decimal(1), Decimal("1.1"), Decimal("1.25"), Decimal("1.5")) or (action != "A" and drawback != 1):
        raise ValueError("未分類のデメリット倍率")
    meta = META | {"効果時間", "CT"} if action == "A" else META
    if action == "P" and parsed.get("条件属性") == "精神攻撃":
        meta = meta | {"条件属性"}
    ranked_magic = action == "A" and "Rank" in parsed
    if ranked_magic:
        if "Tier" in parsed or type(parsed["Rank"]) is not int or not 1 <= parsed["Rank"] <= 7:
            raise ValueError("強化魔法AはTierなし・Rank1〜7")
        if not is_weapon_enchantment(parsed) and ("魔法" not in attack_methods(parsed.get("攻撃手段")) or "攻撃タイプ" in parsed):
            raise ValueError("Rank数値強化Aは攻撃タイプなし。手段は魔法、装備武器への属性付与は武器")
        meta = meta | {"Rank"}
    elif "Rank" in parsed:
        raise ValueError("Rank数値強化は魔法Aのみ")
    magic_cast = ranked_magic or (action == "A" and "魔法" in attack_methods(parsed.get("攻撃手段")))
    once = action == "A" and parsed.get("効果") == "戦闘中1回"
    shadow = is_shadow_buff(parsed, action)
    if once or shadow:
        meta = meta | {"効果"}
    # 移動回避は速度基準で個別に換算し、通常の速度に加算しない。
    water_movement = (ranked_magic and parsed.get("対象") == "自身" and parsed.get("条件") == "水"
                      and "速度" in parsed and "移動回避" in parsed)
    if water_movement:
        known_terrains = set(known_terrains) | {"水"}
    ct_rate = Decimal(2) if once else Decimal(1)
    ap_rate = Decimal(1)
    if action == "Q":
        if type(ap) is float and ap.is_integer():
            ap = int(ap)
        if type(ap) is not int or ap <= 0:
            raise ValueError("Q配分には消費AP列に正の整数が必要")
        ap_rate = PREPARATION_RATE_PER_AP * ap
        meta = META | PREPARATION_META
        if "準備" in parsed:
            validate_defense_preparation(parsed)
            meta = meta | {"準備", "効果"}
        if "射程補正" in parsed:
            distance = parsed["射程補正"]
            if type(distance) is not int or distance not in (10, 100):
                raise ValueError("Qの射程補正は固定の+10または配分の+100")
            if distance == 10:
                meta = meta | {"射程補正"}
        validate_preparation_changes(parsed)
        if parsed.get("効果") in PREPARATION_PAYLOADS or all(
                preparation_attack_effect(token) for token in re.split(r"[/／]", str(parsed.get("効果", "")))):
            meta = meta | {"効果"}
    limit = parsed.get("カウンター")
    if "カウンター" in parsed:
        if action != "P" or type(limit) is not int or not 1 <= limit <= 5:
            raise ValueError("カウンターはPの上限1〜5のみ")
        if not parsed.get("発動") or parsed.get("効果") or parsed.get("攻撃手段") or parsed.get("条件系統"):
            raise ValueError("カウンターには発動と自身の数値強化が必要")
        meta = meta | {"発動", "カウンター"}
    if "CT" in parsed:
        ct = re.fullmatch(r"(\d+)[tT]?", str(parsed["CT"]))
        if not ct or action not in ("A", "Q") or (action == "Q" and (int(ct[1]) < 1 or not str(parsed["CT"]).lower().endswith("t"))):
            raise ValueError("QのCTは1t以上" if action == "Q" else "数値強化AのCTは0t以上")
        if action == "A" and not once:
            ct_rate = Decimal(1) + Decimal("0.15") * max(0, min(int(ct[1]), 5)-1)
    if type(hp_cost) is not int or hp_cost < 0 or (action != "A" and hp_cost):
        raise ValueError("数値強化AのHP消費は非負整数")
    tier = parsed.get("Tier")
    if not ranked_magic and (type(tier) is not int or not 1 <= tier <= 4):
        raise ValueError(f"{action} Tier must be an integer 1..4: {tier!r}")
    squad = parsed.get("効果") == "部隊支援"
    squad_weapon = squad and parsed.get("攻撃手段") == "武器"
    target_rate = Decimal(1)
    magic_scope = magic_ally_buff_scope(parsed, action) if not squad else None
    scope_review = "戦闘中1回の実行制限接続待ち" if once else None
    if magic_scope:
        meta = meta | {"射程", "範囲", "炸裂"}
        if "効果" in parsed and not once:
            raise ValueError("味方強化魔法と特殊効果の併用は個別確認")
        if magic_scope == "surrounding":
            # 術者の射程がそのまま半径。指定地点や炸裂は補わない。
            radius = parsed["射程"]
            if radius not in RANK_MAGIC_AREA_RATES:
                raise ValueError(f"Rank周囲強化の倍率未確定（射程:{radius}）")
            target_rate = RANK_MAGIC_AREA_RATES[radius]
        elif magic_scope == "area":
            if ranked_magic:
                blast = parsed["炸裂"]
                if blast not in RANK_MAGIC_AREA_RATES:
                    raise ValueError(f"Rank範囲強化の倍率未確定（炸裂:{blast}）")
                target_rate = RANK_MAGIC_AREA_RATES[blast]
                if preview_area_rate is not None and Decimal(str(preview_area_rate)) != target_rate:
                    raise ValueError("承認済みのRank範囲倍率は変更できません")
                # Numerical design is confirmed. Publication remains gated on
                # recipient selection and timed modifiers in actual combat.
                scope_review = " / ".join(filter(None, (scope_review, "範囲強化の戦闘接続確認待ち（倍率確定済み）")))
            else:
                # Legacy Tier rows are not implicitly migrated to Rank.
                scope_review = " / ".join(filter(None, (scope_review, "旧Tier範囲強化はRank移行・個別確認待ち")))
                if preview_area_rate is not None:
                    target_rate = Decimal(str(preview_area_rate))
                    if not 0 < target_rate <= 1:
                        raise ValueError("範囲強化の試算倍率は0超1以下")
        if parsed.get("条件系統") or parsed.get("条件"):
            scope_review = (scope_review + " / " if scope_review else "") + "味方時限強化の適用条件の戦闘接続未確認"
        if scope_review and not allow_unresolved_buff_scope:
            raise ValueError(scope_review)
    if preview_area_rate is not None and (magic_scope != "area" or not allow_unresolved_buff_scope):
        raise ValueError("範囲強化の試算倍率は保留プレビュー専用")
    if magic_cast and not magic_scope and parsed.get("対象") in (None, "", "自身"):
        if parsed.get("射程") not in (None, 0) or parsed.get("範囲") not in (None, "", "単体") or parsed.get("炸裂") not in (None, 0):
            raise ValueError("自己強化魔法の射程・範囲は個別確認")
        meta = meta | {"射程", "範囲", "炸裂"}
    active_power = action == "A" and not squad and bool((PASSIVE_DAMAGE_FIELDS | GRANT_FIELDS).intersection(parsed))
    if active_power:
        meta = meta | {"判定", "追加威力"}
        # 単体の装備武器への属性付与は術者の判定を保存し、付与先の武器攻撃に加える。
        weapon_buff = magic_scope == "single" and is_weapon_enchantment(parsed)
        # 自分の肉体への属性付与と眼の射程・威力は body-enhancements で処理する。
        body_buff = (parsed.get("対象") == "自身" and not parsed.get("効果") and (
            (parsed.get("攻撃手段") == "肉体" and parsed.get("効果時間") == "4t"
             and any(set(parsed) == {"Tier", "対象", "攻撃手段", "効果時間", key, key+"耐性", weak+"耐性"}
                     for key in ("炎", "氷", "雷") for weak in ("炎", "氷") if weak != key))
            or (parsed.get("攻撃手段") == "眼" and set(parsed) == {"Tier", "対象", "攻撃手段", "効果時間", "射程補正", "威力"})))
        if not weapon_buff and not body_buff:
            scope_review = " / ".join(filter(None, (scope_review, "時限威力・属性付与の戦闘接続確認待ち")))
            if not allow_unresolved_buff_scope:
                raise ValueError(scope_review)
    if squad:
        if action == "Q" or ranked_magic:
            raise ValueError("部隊支援はQ配分対象外")
        rates = {"自身": Decimal(1), "他部隊員": Decimal("0.5"), "部隊全員": Decimal("0.4")}
        if parsed.get("対象") not in rates:
            raise ValueError("部隊支援の対象は自身・他部隊員・部隊全員")
        target_rate = rates[parsed["対象"]]
        meta = meta | {"効果", "判定", "追加威力"}
    elif not magic_scope and parsed.get("対象") not in (None, "", "自身"):
        raise ValueError(f"{action}配分: 自身以外の対象は個別設計")
    elif action == "P" and not limit and PASSIVE_DAMAGE_FIELDS.intersection(parsed):
        # 参照指定は基準値の選択に使い、配分合計・強化項目数には含めない。
        meta = meta | {"判定", "追加威力"}
    parts = {}
    canonical = set()
    grant_scope = None
    grant_fields = PREPARATION_GRANTS if action == "Q" or active_power else GRANT_FIELDS
    # Fixed physical-component power is distinct from body-part attribute grants.
    # Preserve the earlier sword-only scope and extend only matching physical systems.
    method = parsed.get("攻撃手段")
    system = parsed.get("条件系統")
    fixed_power_field = None
    if action == "P":
        if method == "剣":
            fixed_power_field = "切断"
        elif not method and system in ("切断", "貫通", "打撃"):
            fixed_power_field = system
    for raw, value in parsed.items():
        if raw in meta:
            continue
        field = ALIASES.get(raw, raw)
        if action == "Q":
            if field in ALL_STAT_DAMAGE_EFFECTS:
                raise ValueError("能力ダメージは効果:に指定してください")
            if field == "回復量低下" and (type(value) is not int or value <= 0):
                raise ValueError("回復量低下は正の配分で指定してください")
            if field not in (DEFENSE_FIELDS if parsed.get("準備") == "防御" else PREPARATION_FIELDS):
                raise ValueError(f"Q配分対象外の項目は個別設計: {raw}")
            if isinstance(value, str) and re.fullmatch(r"[+-]?\d+(?:\.\d+)?%", value):
                continue  # 固定割合は配分に含めず、原文を維持。
        if (action in ("P", "Q") or active_power) and not squad and field == "全威力":
            field = "威力"
        if (action == "Q" or squad_weapon or active_power) and field in grant_fields:
            grant_scope = "body"
        elif squad_weapon and field == "威力":
            pass
        elif field == fixed_power_field:
            pass  # Valid numeric attack-power allocation; retain the original attribute key.
        elif water_movement and field == "移動回避":
            pass
        elif field in GRANT_FIELDS:
            method = parsed.get("攻撃手段")
            if action != "P" or (parsed.get("条件") != "悪魔の槍" and system != "変身" and method != "肉体" and method not in GRANT_PARTS):
                raise ValueError(f"属性・状態付与Pは単一の対応部位または肉体限定: {raw}")
            grant_scope = "body" if method == "肉体" else "part"
        elif action == "Q" and field in PREPARATION_BASES:
            pass
        elif field not in BASE or (action == "A" and field in CONDITION_INCLUDED and not (active_power and field == "威力")):
            raise ValueError(f"P配分未対応の項目: {raw}（固定値Pとして個別設計）")
        if field in canonical:
            raise ValueError(f"{action}配分項目の重複: {field}")
        if type(value) is not int or value == 0:
            raise ValueError(f"{action}配分はゼロ以外の整数: {raw}={value!r}")
        if field in grant_fields and value < 0:
            raise ValueError(f"属性・状態付与の負配分は個別設計: {raw}")
        canonical.add(field)
        parts[raw] = value
    if action == "Q" and parsed.get("効果") in PREPARATION_PAYLOADS:
        required, gates = PREPARATION_PAYLOADS[parsed["効果"]]
        if parts.keys() != required or any(v <= 0 for v in parts.values()) or any(
                parsed.get(k) != v for k, v in gates.items()):
            raise ValueError("Q固有効果の配分項目または適用条件が不正です")
    if sum(parts.values()) != 100:
        raise ValueError(f"{action}配分合計は100: {parts!r}")
    damage_gate = re.fullmatch(r"被ダメージ_([1-9][0-9]?|100)", str(parsed.get("条件", "")))
    if action == "Q":
        condition = Decimal(1)  # 攻撃対象の絞り込みによる追加倍率なし。
    elif "被ダメージ_" in str(parsed.get("条件", "")):
        if not damage_gate or not limit or parsed.get("発動") != "被弾":
            raise ValueError("被ダメージ_N は被弾カウンターP専用。Nは最大HPの1〜100%（整数）")
        # A gain gate does not change the magnitude of a stack.
        condition = Decimal(1)
    else:
        # 魔法は発動手段。雷系統等の明示条件のみ既存のA条件補正を適用。
        condition_input = {k: v for k, v in parsed.items() if k != "攻撃手段"} if magic_cast else parsed
        condition = condition_multiplier(condition_input, known_conditions, known_terrains=known_terrains, action=action)
    if limit:
        if grant_scope or fixed_power_field in parts or canonical & CONDITION_INCLUDED:
            raise ValueError("条件込み威力・属性付与はカウンター配分対象外")
        condition = max(condition, Decimal(1) + Decimal("0.2") * limit)
    positive = {key: value for key, value in parts.items() if value > 0}
    penalties = {key: value for key, value in parts.items() if value < 0}
    penalty_total = -sum(penalties.values())
    positive_budget = sum(positive.values())
    count = len(positive)
    label = "Q" if action == "Q" else "A/P"
    special_form = action == "A" and (
        parts == {"物理軽減":60, "闇耐性":35, "隠密":35, "炎耐性":-5, "雷耐性":-5, "光耐性":-20}
        or any(parts == {"攻撃":25, "防御":20, "魔力":20, "精神":15, element+"耐性":20}
               for element in "炎氷雷"))
    if not 1 <= count <= MAX_COUNTED_FIELDS or (not special_form and any(abs(value) < MIN_COUNTED_ALLOCATION for value in parts.values())):
        raise ValueError(f"{label}配分: 強化1〜5項目、各配分の絶対値20以上")
    if penalty_total > MAX_PENALTY_ALLOCATION:
        raise ValueError(f"{label}ペナルティ配分の合計は最大50")
    if shadow:
        if positive.keys() != {"隠密", "騙す"} or penalties.keys() != {"光耐性"}:
            raise ValueError("影の自己強化は隠密・騙すの強化と光耐性低下のみ")
    elif magic_cast and penalties:
        raise ValueError("味方強化魔法の負配分は個別確認")
    if penalties and drawback != 1:
        raise ValueError("負の配分とデメリット倍率の併用は個別確認（二重計上防止）")
    bonus = 1 + BONUS_PER_EXTRA * max(0, count - 1)
    # 速度を代償とする攻撃・貫通Qは後段の実値上限で75%に収める。
    capped_q = action == "Q" and positive.keys() == {"攻撃", "耐性貫通"} and penalties.keys() == {"速度"}
    if count > 1 and not capped_q and any(Decimal(value) * bonus * (Decimal(1) if magic_scope else target_rate) > Decimal(positive_budget) * Decimal("0.75") for value in positive.values()):
        raise ValueError(f"{label}複数配分: 特化型の75%を超える配分")
    hp_bonus = {}
    if hp_cost:
        if penalties or drawback != 1:
            raise ValueError("HP加算と他のデメリットの併用は個別確認")
        budget = Decimal(hp_cost) / 2
        # Whole-point largest remainder; retain a final half point when HP is odd.
        shares = {key: budget * allocation / positive_budget for key, allocation in positive.items()}
        hp_bonus = {key: int(value) for key, value in shares.items()}
        remaining = budget - sum(hp_bonus.values())
        order = sorted(shares, key=lambda key: shares[key]-hp_bonus[key], reverse=True)
        for key in order:
            if remaining <= 0:
                break
            extra = min(Decimal(1), remaining)
            hp_bonus[key] = Decimal(hp_bonus[key]) + extra
            remaining -= extra
    out = dict(parsed)
    unrounded = {}
    caps = {}
    for raw, allocation in parts.items():
        field = ALIASES.get(raw, raw)
        is_fixed_power = field == fixed_power_field
        calculation_field = "威力" if is_fixed_power or ((action in ("P", "Q") or active_power) and field == "全威力") else field
        if action == "P" and calculation_field in CONDITION_INCLUDED and condition == 1:
            raise ValueError(f"Pの{raw}には適用条件が必要")
        is_grant = field in grant_fields and not is_fixed_power
        multiplier = 1 if calculation_field in CONDITION_INCLUDED or is_grant else condition
        if (action in ("P", "Q") or active_power) and not squad and calculation_field == "威力":
            base = passive_power_base(parsed, "威力")
        elif (action in ("P", "Q") or active_power) and not squad and is_grant and grant_scope == "body" and field in PASSIVE_DAMAGE_FIELDS:
            base = passive_power_base(parsed, "肉体")
        elif action == "Q" and calculation_field in PREPARATION_BASES:
            base = Decimal(PREPARATION_BASES[calculation_field][tier - 1])
        else:
            if water_movement and calculation_field == "移動回避":
                calculation_field = "速度"
            table = GRANT_BASE[grant_scope] if is_grant else BASE[calculation_field]
            base = buff_base(table, parsed)
        single = base * ap_rate * multiplier * duration * drawback * ct_rate
        value = single * Decimal(allocation) / 100 * (bonus if allocation > 0 else 1)
        value = (value + Decimal(hp_bonus.get(raw, 0))) * target_rate
        unrounded[raw] = str(value)
        # Preserve exact unmodified single-stat specialization (e.g. Tier1 150 -> 15).
        unmodified = multiplier == duration == drawback == target_rate == ct_rate == 1 and not hp_cost and not ranked_magic
        rounded = int(value) if allocation > 0 and count == 1 and unmodified and value == value.to_integral_value() else round_passive(value, calculation_field)
        if count > 1 and allocation > 0:
            specialized = single * Decimal(positive_budget) / 100 + Decimal(hp_cost) / 2
            if magic_scope:
                specialized *= target_rate
            specialized_rounded = int(specialized) if unmodified and specialized == specialized.to_integral_value() else round_passive(specialized, calculation_field)
            cap = min(specialized, Decimal(specialized_rounded)) * Decimal("0.75")
            unit = 1 if calculation_field in UNIT_ONE or value <= 10 else 2 if value <= 20 else 5
            rounded = min(rounded, int((cap / unit).to_integral_value(rounding=ROUND_FLOOR)) * unit)
            caps[raw] = str(cap)
        if allocation < 0 and rounded >= 0:
            raise ValueError(f"{label}ペナルティが丸めで消失: {raw}")
        out[raw] = rounded
    counter_audit = {}
    if limit:
        # Calculate each cumulative stage directly. Never add rounded increments.
        stages = []
        for n in range(limit + 1):
            stage = {}
            for key, raw in unrounded.items():
                value = Decimal(raw) * n / limit
                if key in caps:
                    value = min(value, Decimal(caps[key]).to_integral_value(rounding=ROUND_FLOOR))
                stage[key] = int(value.to_integral_value(rounding=ROUND_HALF_UP))
            stages.append(stage)
        out.update(stages[-1])
        counter_audit = {"counter": {"event": parsed["発動"], "limit": limit, "stages": stages}}
        if damage_gate:
            counter_audit["counter"]["damage_percent"] = int(damage_gate[1])
    return out, {
        **counter_audit,
        "hp_cost": hp_cost, "hp_bonus": {k: float(v) if v % 1 else int(v) for k, v in hp_bonus.items()},
        "ct_multiplier": str(ct_rate),
        **({"rank": parsed["Rank"], "magic_multiplier": "1.2"} if ranked_magic else {}),
        "tier": tier, "action": action, "allocation": parts, "counted_fields": count,
        "duration_multiplier": str(duration), "drawback_multiplier": str(drawback), "caps": caps,
        "positive_budget": positive_budget, "penalty_allocation": penalties, "penalty_total": penalty_total,
        "grant_scope": grant_scope,
        **({"ap": ap, "ap_multiplier": str(ap_rate)} if action == "Q" else {}),
        **({"target_multiplier": str(target_rate)} if squad or magic_scope else {}),
        **({"magic_buff_scope": magic_scope} if magic_scope else {}),
        **({"scope_review": scope_review, "values_are_single_target_reference": target_rate == 1} if scope_review else {}),
        "condition_multiplier": str(condition), "multi_effect_multiplier": str(bonus),
        "unrounded": unrounded, "values": {raw: out[raw] for raw in parts},
    }
