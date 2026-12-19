import {expandV39FusionRoutes} from "./v39-fusion-material-types.js";
import {createSoulResolver} from "./v39-soul-classes.js";
import {normalizeV39ReductionFields} from './v39-reduction-keys.js';
import {parseV39EnemyClassColumn,parseV39EnemyClassComposition} from './v39-enemy-class-composition.js';
import expeditionDefaults from "../../../config/v39-expedition-defaults.json";
import terrainGroups from "../../../config/v39-terrain-groups.json";
const rawGameDataModules = import.meta.glob("../../../data/source/export/json/*.json", {
  eager: true,
  import: "default"
});

import {
  GAME_DATA_VALUE_RULES,
  getGameDataFieldUnit,
  hasGameDataValue,
  isValidGameDataNumber,
  normalizeEquipmentSlotValue,
  normalizeGameDataReference,
  parseGameDataNumber,
  readGameDataNumber
} from "./game-data-values.js";

export {
  GAME_DATA_VALUE_RULES,
  getGameDataFieldUnit,
  hasGameDataValue,
  isValidGameDataNumber,
  normalizeEquipmentSlotValue,
  normalizeGameDataReference,
  parseGameDataNumber,
  readGameDataNumber
};

function tableNameFromPath(path) {
  const normalized = String(path || "").replaceAll("\\", "/");
  const fileName = normalized.split("/").pop() || "";
  return fileName.replace(/\.json$/i, "");
}

function recordCount(value) {
  if (Array.isArray(value)) return value.length;
  return value && typeof value === "object" ? 1 : 0;
}

const tableMap = new Map();
const sourcePathMap = new Map();

const TABLE_KEY_FIELDS = Object.freeze({
  画像反転:["画像ファイル","画像番号"],
  命名辞書:["種族", "語", "区分", "性別傾向"],
  召喚モンスターリスト:["名称"],
  ゴーレム作成レシピ:["ゴーレム名"], ゴーレム追加スキル:["名前"],
  性格会話:["性格"],
  モンスター合成:["素材", "合成結果"],
  イベント会話:["ID"],
  道具:["名前"],
  特産品:["名前"],
  クラス:["名前"], テストクラス:["名前"], スキル一覧:["名前"], テストスキル:["名前"], テストゲーム状態:["activePlayerId"],
  外交姿勢:["項目カテゴリ", "項目名"], 研究:["技術対象", "Lv", "項目名"], 効果:["追加効果"],
  災害:["表示名"], 施設:["施設名"], 種族:["key"], 種族分類:["種類"], 種族幸福度仮:["名前"],
  出現敵:["種族名"], 消費量:["種別", "Lv"],
  勢力:["種族"], 説明:["技能名"], 技能:["技能参照キー"], 組織:["項目名"], 装備:["装備名"],
  ネームド武器:["name"], ネームドユニット:["name"],
  体制:["項目カテゴリ", "項目名"], 地形:["地形"], 地形グループ:["グループ"], 都市:["項目名", "レア度"],
  都市基本データ:["データ分類", "分類", "詳細"], 範囲:["範囲タイプ"], 付与:["付与能力", "Lv"],
  勝利対象土地:["ID"]
});

const RUNTIME_ROW_KEY_FIELDS = Object.freeze({
  画像反転:["画像ファイル","画像番号"],
  命名辞書:["種族", "語", "区分", "性別傾向"],
  召喚モンスターリスト:["名称"],
  道具:["名前"],
  特産品:["名前"],
  クラス:["名前"], テストクラス:["名前"], スキル一覧:["名前"], テストスキル:["名前"],
  種族:["key"], 勢力:["種族"], 説明:["技能名"], 技能:["技能参照キー"], 範囲:["範囲タイプ"], 効果:["追加効果"],
  地形:["地形"], 出現敵:["種族名"], 災害:["表示名"], 都市:["項目名"], 外交姿勢:["項目カテゴリ", "項目名"],
  組織:["項目名"], 体制:["項目カテゴリ", "項目名"], 施設:["施設名"], 研究:["ID"],
  付与:["付与能力", "Lv"], 消費量:["Lv", "種別"], 装備:["装備名"], 勝利対象土地:["ID"],
  ネームド武器:["name"], ネームドユニット:["name"]
});

const REQUIRED_FIELDS = Object.freeze({
  画像反転:["画像ファイル","画像番号"],
  召喚モンスターリスト:["名称","分類","クラス構成","総Lv"],
  道具:["名前", "AP消費", "携帯上限"],
  特産品:["名前", "出現地形", "分類"],
  クラス:["名前", "種類"], テストクラス:["名前", "種類", "テスト専用"], スキル一覧:["名前", "行動"], テストスキル:["名前", "行動", "テスト専用"], 装備:["装備名", "装備箇所"],
  地形:["地形"], 出現敵:["ID", "種族名"],
  研究:["ID", "項目名", "技術対象", "Lv", "必要ユニットLv"], 災害:["表示名", "効果"],
  命名辞書:["種族", "語", "意味", "区分", "性別傾向"],
  種族:["key", "name", "className"], 種族分類:["種類", "説明"], 勢力:["種族", "カナ", "マーカー文字", "マーカー色"], 範囲:["範囲タイプ", "処理タイプ"],
  勝利対象土地:["ID", "名称", "配置地形", "発見方法"],
  ネームド武器:["name", "baseWeapon"], ネームドユニット:["name", "requiredWeapon"]
});

export const GAME_DATA_TABLE_METADATA = Object.freeze({
  画像反転:{purpose:"画像単位・枠単位の左右反転表示",status:"connected"},
  召喚モンスターリスト:{purpose:"系統召喚の候補・総合Lv・クラス配分・装備。対応施設で召喚可能上限と生成Lvを補正",status:"connected"},
  モンスター合成:{purpose:"出現敵の素材指定を経路ごとに展開したレシピ",status:"connected"},
  イベント会話:{purpose:"イベントシートの有効行。一般村の旧保存互換と守護者の試練を接続。村計画・支援/定期契約のひな型は同じシートから生成",status:"connected"},
  道具:{purpose:"携帯消耗品、素材、製造施設、回復・浄化・霧",status:"connected"},
  特産品:{ purpose:"マップ特産品・特殊資源の配置地形、採取周期、研究速度補正", status:"connected" },
  クラス:{ purpose:"種族・職業・敵クラスの能力、成長、装備、取得スキル", status:"connected" },
  テストクラス:{ purpose:"テストモード専用キャラクターの能力と取得スキル", status:"test-only" },
  スキル一覧:{ purpose:"行動A、攻撃、回復、補助効果、射程、時間", status:"connected" },
  テストスキル:{ purpose:"テストモード専用の戦闘・死亡・蘇生などの動作確認スキル", status:"test-only" },
  テストゲーム状態:{ purpose:"ローカル確認用プレイヤー・部隊・配置", status:"connected" },
  外交姿勢:{ purpose:"国家の外交姿勢選択と補正", status:"connected" },
  研究:{ purpose:"研究ツリー、条件、進行", status:"connected" },
  効果:{ purpose:"スキル追加効果名の説明辞書", status:"definition-only" },
  災害:{ purpose:"自然災害・常設危険地帯・攻撃による地形崩壊/落石/瓦礫。発生条件と威力・耐久・撤去APを参照", status:"connected" },
  施設:{ purpose:"建設条件、費用、時間、範囲、都市・土地効果", status:"connected" },
  種族:{ purpose:"種族統合表の表示・能力参照・初期設定・使用可否・旧名称。未完成は新規選択しない", status:"connected" },
  命名辞書:{ purpose:"種族別の命名用語彙・意味・位置・性別傾向。設定画面の名前作成で使用", status:"connected" },
  種族分類:{ purpose:"開始種族UIの人族・亜人・魔族分類説明", status:"connected" },
  種族幸福度仮:{ purpose:"クラス.jsonへ幸福度係数を追加するまでの種族別幸福度フォールバック", status:"provisional" },
  出現敵:{ purpose:"地形別の敵、レベル、装備、個体数", status:"connected" },
  消費量:{ purpose:"装備生成、レア度変更、付与の資材費", status:"connected" },
  勢力:{ purpose:"種族統合表から生成した初期人口・土地傾向・国家基礎値。編集元は種族1表", status:"connected" },
  説明:{ purpose:"技能・能力の表示説明", status:"connected" },
  技能:{ purpose:"技能配分テンプレート（クラスの技能参照は原本未設定）", status:"definition-only" },
  組織:{ purpose:"国家組織の選択肢と補正", status:"connected" },
  装備:{ purpose:"装備性能、スロット、素材倍率、特性", status:"connected" },
  ネームド武器:{ purpose:"固有武器への変化条件、素材、品質補正、効果", status:"connected" },
  ネームドユニット:{ purpose:"自動ネームド化の装備・種族・クラス・Lv条件", status:"connected" },
  体制:{ purpose:"国家体制の選択肢と補正", status:"connected" },
  地形:{ purpose:"地形性能、産出、危険度、能力補正、探索資源", status:"connected" },
  地形グループ:{ purpose:"現在地の共通条件グループ（地形そのものではない）", status:"connected" },
  都市:{ purpose:"通常特化の条件/数値補正/切替待機とレア特性の数値補正。遺産は未接続", status:"connected" },
  都市基本データ:{ purpose:"都市項目の分類・説明・対応技能", status:"definition-only" },
  範囲:{ purpose:"スキル範囲名と対象抽出処理タイプ", status:"connected" },
  付与:{ purpose:"装備付与、条件、費用、能力・耐性・攻撃属性", status:"connected" },
  勝利対象土地:{ purpose:"覇権地の配置・発見、守護者候補/配下/生成Lv/試練ID。取得後5T確保で勝利", status:"connected" }
});

const asText = value => String(value ?? "").trim();

function isHeaderRecord(name, row) {
  if (!row || typeof row !== "object") return true;
  const fields = TABLE_KEY_FIELDS[name] || [];
  if (!fields.length) return false;
  if (fields.some(field => asText(row[field]) === field)) return true;
  if (name === "出現敵" && Number(row?.出現地形) === 1 && Number(row?.種族名) === 2) return true;
  return name === "災害" && asText(row.表示名) === "災害種別";
}

function getLegacyGameDataRecordId(name, row) {
  const tableName = asText(name).replace(/\.json$/i, "");
  if (isHeaderRecord(tableName, row)) return "";
  const fields = TABLE_KEY_FIELDS[tableName];
  if (!fields?.length) return "";
  const values = fields.map(field => asText(row?.[field]));
  return values.some(Boolean) ? `${tableName}:${values.join(":")}` : "";
}

export function getGameDataRecordId(name, row) {
  const tableName = asText(name).replace(/\.json$/i, "");
  if (isHeaderRecord(tableName, row)) return "";
  return asText(row?.ID ?? row?.id) || getLegacyGameDataRecordId(tableName, row);
}

for (const [path, data] of Object.entries(rawGameDataModules)) {
  const name = tableNameFromPath(path);
  if (!name) continue;
  if (tableMap.has(name)) {
    throw new Error(`[ゲームデータ] JSON名が重複しています: ${name}`);
  }
  tableMap.set(name, Array.isArray(data)?data.map(row=>normalizeV39ReductionFields(row)):data);
  sourcePathMap.set(name, path);
}

tableMap.set("地形グループ", terrainGroups);
sourcePathMap.set("地形グループ", "../../../config/v39-terrain-groups.json");

// 未定義の試作職だけ補充する。原本に同名が追加されたら自動的に正式行を使う。
const prototypeClasses = tableMap.get("クラス") || [];
export const resolveSoulClass = createSoulResolver(prototypeClasses);
export const resolveSoulTokens = value => value.replace(/(^|[,、，\s])([^,、，\s_]+)(?=_|[,、，\s]|$)/gu,
  (_,separator,name)=>separator+resolveSoulClass(name));
for (const [table,fields] of [
  ["出現敵",["種族","サブクラス"]], ["召喚モンスターリスト",["クラス構成"]]
]) {
  const rows = tableMap.get(table);
  if (!Array.isArray(rows)) continue;
  tableMap.set(table,rows.map(row=>{
    let result=row;
    for (const field of fields) {
      if (typeof row[field]!=="string") continue;
      const value=resolveSoulTokens(row[field]);
      if (value!==row[field]) result={...result,[field]:value};
    }
    return result;
  }));
}
// The converter normally supplies one row per route. Normalize grouped rows
// here too so the picker, boss lookup and execution always see the same slots.
const fusionRows=tableMap.get("モンスター合成");
if(Array.isArray(fusionRows)){
  tableMap.set("モンスター合成",fusionRows.flatMap(row=>
    expandV39FusionRoutes(row.素材).map(route=>({...row,素材:route}))));
}
tableMap.set("クラス", [...prototypeClasses, ...expeditionDefaults.supportClasses
  .filter(row => !prototypeClasses.some(source => source.名前 === row.名前))
  .map(row => ({...prototypeClasses.find(source => source.名前 === row.基本クラス), ...row}))]);
const prototypeSkills=tableMap.get("スキル一覧") || [];
tableMap.set("スキル一覧",[...prototypeSkills,...(expeditionDefaults.supportSkills || [])
  .filter(row=>!prototypeSkills.some(source=>source.名前===row.名前))]);

export function hasGameDataTable(name) {
  return tableMap.has(String(name || "").replace(/\.json$/i, ""));
}

export function getGameDataTable(name, fallback = null) {
  const normalizedName = String(name || "").replace(/\.json$/i, "");
  return tableMap.has(normalizedName) ? tableMap.get(normalizedName) : fallback;
}

export function getGameDataRows(name) {
  const normalizedName = String(name || "").replace(/\.json$/i, "");
  const value = getGameDataTable(normalizedName, []);
  if (!Array.isArray(value)) return [];
  const keyFields = RUNTIME_ROW_KEY_FIELDS[normalizedName];
  if (!keyFields?.length) return value;
  return value.filter(row => keyFields.every(field => asText(row?.[field])))
    .map(row => normalizedName === "災害" ? {...row, ID:row.表示名} : row);
}

export function findGameDataRow(name, field, value) {
  const expected = String(value ?? "").trim();
  return getGameDataRows(name).find(row => String(row?.[field] ?? "").trim() === expected) || null;
}

export function findGameDataRowById(name, recordId) {
  const expected = asText(recordId);
  return getGameDataRows(name).find(row => getGameDataRecordId(name, row) === expected
    || getLegacyGameDataRecordId(name, row) === expected) || null;
}

function validateReference(issues, sourceTable, rowId, field, targetTable, targetField, value) {
  const reference = asText(value);
  if (!reference || reference === "-" || reference === "なし" || reference === "0") return;
  if (!getGameDataRows(targetTable).some(row => asText(row?.[targetField]) === reference)) {
    issues.push({ level:"warning", type:"missing-reference", table:sourceTable, recordId:rowId, field, value:reference, targetTable });
  }
}

function validateSkillReference(issues, sourceTable, rowId, field, value) {
  const reference = asText(value);
  if (!reference || reference === "-" || reference === "なし" || reference === "0" || reference.startsWith("#")) return;
  const isKnownSkill = [...getGameDataRows("スキル一覧"), ...getGameDataRows("テストスキル")].some(row => asText(row?.名前) === reference);
  const isKnownAbility = getGameDataRows("説明").some(row => asText(row?.技能名) === reference);
  const isClassTransition = getGameDataRows("クラス").some(row => asText(row?.名前) === reference);
  if (!isKnownSkill && !isKnownAbility && !isClassTransition) {
    issues.push({ level:"warning", type:"missing-reference", table:sourceTable, recordId:rowId, field, value:reference, targetTable:"スキル一覧/説明" });
  }
}

export function validateGameDataRegistry() {
  const issues = [];
  const idsByTable = {};
  for (const table of listGameDataTables()) {
    const seen = new Set();
    idsByTable[table.name] = [];
    for (const row of getGameDataRows(table.name)) {
      if (isHeaderRecord(table.name, row)) continue;
      const id = getGameDataRecordId(table.name, row);
      if (!id) issues.push({ level:"error", type:"missing-id", table:table.name, recordId:"", field:(TABLE_KEY_FIELDS[table.name] || []).join("+") });
      else if (seen.has(id)) issues.push({ level:"error", type:"duplicate-id", table:table.name, recordId:id });
      else { seen.add(id); idsByTable[table.name].push(id); }
      for (const field of REQUIRED_FIELDS[table.name] || []) {
        if (table.name === "出現敵" && !asText(row.出現地形) && field !== "種族名") continue;
        if(table.name==="召喚モンスターリスト"&&(row.種族||row.基礎種族)&&!row.クラス構成&&!row.総Lv&&field!=="名称")continue;
        if (!asText(row?.[field])) issues.push({ level:"warning", type:"missing-required", table:table.name, recordId:id, field });
      }
      if (["クラス", "テストクラス"].includes(table.name)) for (const field of Object.keys(row)) {
        if (/^(Skill|スキル)[1-9]\d*$/.test(field)) validateSkillReference(issues, table.name, id, field, row[field]);
      }
      if (table.name === "出現敵") {
        for (const field of ["種族","サブクラス"]) {
          for (const {name} of parseV39EnemyClassColumn(row[field])) {
            validateReference(issues, table.name, id, field, "クラス", "名前", name);
          }
        }
        if (asText(row.出現地形) && row.種族 && !parseV39EnemyClassComposition(row)) {
          issues.push({level:"error",type:"invalid-enemy-class-composition",table:table.name,recordId:id,field:"種族/サブクラス"});
        }
        for (const field of ["武器", "副武器", "胴", "頭", "足", "装飾1", "装飾2"]) validateReference(issues, table.name, id, field, "装備", "装備名", row?.[field]);
      }
      if (["スキル一覧", "テストスキル"].includes(table.name)) validateReference(issues, table.name, id, "範囲", "範囲", "範囲タイプ", row?.範囲);
      if (table.name === "範囲" && !["single", "line", "fan", "circle", "around", "front", "all"].includes(asText(row?.処理タイプ))) {
        issues.push({ level:"error", type:"invalid-handler", table:table.name, recordId:id, field:"処理タイプ", value:asText(row?.処理タイプ) });
      }
      if (table.name === "付与") {
        validateSkillReference(issues, table.name, id, "獲得スキル", row?.獲得スキル);
        validateReference(issues, table.name, id, "範囲", "範囲", "範囲タイプ", row?.範囲);
      }
      if (table.name === "モンスター合成") {
        for (const name of asText(row?.獲得スキル).split(/[,、\n]/).map(value => value.trim()).filter(Boolean)) {
          validateSkillReference(issues, table.name, id, "獲得スキル", name);
        }
      }
    }
  }
  const warningGroups = new Map();
  for (const {level,type,table,field,targetTable} of issues) {
    if (level !== "warning") continue;
    const key = JSON.stringify([type,table,field,targetTable]);
    const group = warningGroups.get(key) ?? {type,table,field,targetTable,count:0};
    group.count++;
    warningGroups.set(key,group);
  }
  return {
    valid:!issues.some(issue => issue.level === "error"),
    errorCount:issues.filter(issue => issue.level === "error").length,
    warningCount:issues.filter(issue => issue.level === "warning").length,
    warningGroups:[...warningGroups.values()].sort((a,b)=>b.count-a.count),
    issues,
    idsByTable
  };
}

export function listGameDataTables() {
  return [...tableMap.entries()]
    .map(([name, data]) => ({
      name,
      sourcePath: sourcePathMap.get(name) || "",
      type: Array.isArray(data) ? "array" : "object",
      recordCount: recordCount(data),
      purpose:GAME_DATA_TABLE_METADATA[name]?.purpose || "用途未登録",
      status:GAME_DATA_TABLE_METADATA[name]?.status || "unclassified"
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "ja"));
}

export function getGameDataRegistryStatus() {
  const tables = listGameDataTables();
  return {
    tableCount: tables.length,
    recordCount: tables.reduce((sum, table) => sum + table.recordCount, 0),
    tables
  };
}

export const classData = getGameDataRows("クラス");
export const testClassData = getGameDataRows("テストクラス");
export const skillData = getGameDataRows("スキル一覧");
export const testSkillData = getGameDataRows("テストスキル");
export const testGameData = getGameDataTable("テストゲーム状態", {});
export const diplomacyStanceData = getGameDataRows("外交姿勢");
export const researchData = getGameDataRows("研究");
export const effectData = getGameDataRows("効果");
export const disasterData = getGameDataRows("災害");
export const facilityData = getGameDataRows("施設");
export const raceData = getGameDataRows("種族");
export const raceCategoryData = getGameDataRows("種族分類");
export const enemyCatalogData = getGameDataRows("出現敵");
export const enemySpawnData = enemyCatalogData.filter(row=>asText(row.出現地形)&&asText(row.ID));
export const consumptionData = getGameDataRows("消費量");
export const factionData = getGameDataRows("勢力");
export const descriptionData = getGameDataRows("説明");
export const organizationData = getGameDataRows("組織");
export const equipmentData = getGameDataRows("装備");
export const governmentData = getGameDataRows("体制");
export const terrainData = getGameDataRows("地形");
export const cityData = getGameDataRows("都市");
export const cityBaseData = getGameDataRows("都市基本データ");
export const rangeData = getGameDataRows("範囲");
export const enchantmentData = getGameDataRows("付与");
export const victoryLandmarkData = getGameDataRows("勝利対象土地");

if (typeof window !== "undefined") {
  window.getGameDataTable = getGameDataTable;
  window.getGameDataRows = getGameDataRows;
  window.getGameDataRegistryStatus = getGameDataRegistryStatus;
  window.getGameDataRecordId = getGameDataRecordId;
  window.findGameDataRowById = findGameDataRowById;
  window.validateGameDataRegistry = validateGameDataRegistry;
  window.getGameDataFieldUnit = getGameDataFieldUnit;
  window.normalizeGameDataReference = normalizeGameDataReference;
  window.normalizeEquipmentSlotValue = normalizeEquipmentSlotValue;
  window.parseGameDataNumber = parseGameDataNumber;
  const validation = validateGameDataRegistry();
  window.__gameDataValidation = validation;
  if (!validation.valid) console.error("[ゲームデータ検証]", validation);
  if (validation.warningCount) console.warn(`[ゲームデータ検証] 警告 ${validation.warningCount}件（原因別）`, validation.warningGroups, validation.issues);
}
