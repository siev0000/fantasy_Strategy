import {renderV39IconAssignment, resolveV39IconAssignment} from "../../lib/v39-icon-assignment.js";
import {getV39SharedIconRow} from "../../lib/v39-shared-icon-settings.js";
import {RESEARCH_CATEGORY_ORDER,getResearchCategoryMeta} from "../../lib/research-tree-config.js";
import "./v39-resource-item-icon.css";
import {escapeHtml} from "../../lib/escape-html.js";
import operations from "../../../../assets/images/アイコン/シート/共通操作アイコン.json";
import operationSrc from "../../../../assets/images/アイコン/シート/共通操作アイコン.webp";

const operationSheet = {...operations, src:operationSrc};

export function renderV39TicketWallet(count,attributes=""){
  return `<div class="v39-gacha-wallet" title="チケット"><span aria-hidden="true">${renderV39ScreenIcon("チケット")}</span><strong ${attributes}>${escapeHtml(count)}枚</strong></div>`;
}

export const V39_SCREEN_ICON_TYPE = "画面用アイコン";
const screenDefaults = new Map([
  ["携帯食料・補給","🍞"],
  ["手持ち物資","🎒"],
  ["特殊資源","🍄"],
  ["部隊","👥"],
  ["土地","⬢"],
  ["交流","◇"],
  ["物流","⇄"],
  ["テスト","試"],
  ["装備","⚒"],
  ["製作ポイント","⚒"],
  ["資源表示","⇄"],
  ["国家・外交","🏳"],
  ["表示設定","目"],
  ["ゲーム開始設定","⬢"],
  ["設計書","📝"],
  ["移動","➜"],
  ["待機","◷"],
  ["回復まで待機","◷"],
  ["採取","⛏"],
  ["魂を回収","◇"],
  ["戻る","←"],["保存","💾"],["タイトルへ","⌂"],["探索","🗺"],["ガチャ","🎁"],["合体","⇄"],["追加","＋"],["外す","−"],["先発","★"],["チケット","🎟"],["未編成","▽"]
]);
export const V39_SCREEN_ICON_ROWS = ["人口","友好度","索敵","攻撃","防御","建設","住宅","設定","一覧",...screenDefaults.keys(),...RESEARCH_CATEGORY_ORDER.map(key=>"研究・"+getResearchCategoryMeta(key).label),...["武器","魔法","肉体","その他","素手","蹴り","牙","爪","角","翼","尾","針","吐息","眼","剣","槍","斧","鈍器","弓","銃","炎","氷","雷","毒","光","闇","水","風","地","力場","強化","弱体","回復","防御","召喚","声","音波","接触","装甲","念動力"].map(name=>"技・"+name),...["森","山岳","火山","砂漠","薬草の群生地","死の霧","峡谷","洞窟","遺跡"].map(name=>"地形・"+name)]
  .map(name => ({名前:name}));

export function renderV39ScreenIcon(name) {
  const row = getV39SharedIconRow(V39_SCREEN_ICON_TYPE, name);
  const assigned = resolveV39IconAssignment(row);
  const number = operations.numbers[name];
  // Older installations also carry these two defaults in local settings.
  const legacyDefault = !assigned?.color && (
    (name === "手持ち物資" && assigned?.filename === "inventory.webp" && assigned.number === 44)
    || (name === "設計書" && assigned?.glyph === "📜")
  );
  if (Number.isInteger(number) && (!assigned || legacyDefault)) {
    return renderV39IconAssignment({sheet:operationSheet, number}, "v39-operation-sprite");
  }
  return renderV39IconAssignment(assigned, "v39-resource-item-sprite")
    || screenDefaults.get(name) || "";
}

// attributes is trusted caller-generated markup; dynamic IDs/values must be escaped by the caller.
export function renderV39IconButton({icon,label,attributes="",className="",fallback="",showLabel=false}){
  const caption=showLabel ? `<span class="v39-icon-label">${escapeHtml(label)}</span>` : "";
  const compact=["戻る","設定"].includes(icon)?"v39-icon-compact ":"";
  return `<button type="button" class="v39-icon-button ${compact}${escapeHtml(className)}" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}" ${attributes}><span aria-hidden="true">${renderV39ScreenIcon(icon)||escapeHtml(fallback||icon)}</span>${caption}</button>`;
}
