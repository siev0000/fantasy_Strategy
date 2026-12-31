import { resolveV39UnitExpDisplay } from "../../lib/v39-unit-experience.js";
import {visualV39CombatUnit} from '../../lib/v39-combat-visual-state.js';
import {getV39UnitCast,describeV39Cast} from '../../lib/v39-casting-rules.js';
import {resolveV39MaxAp} from '../../lib/v39-control-status.js';
import {renderV39CastSymbol} from '../../lib/v39-cast-symbol.js';
import { getRaceIconSrc } from "../../lib/race-icon-library.js";
import {resolveEnemyArtwork,resolveUnitArtwork,getV39UnitArtworkBrightness} from '../../lib/map-entity-artwork.js';
import {resolveMonsterSheetArtwork} from '../../lib/monster-sheet-artwork.js';
import {resolveV39ActiveTransformationArtwork} from '../../lib/v39-transformation-artwork.js';
import {resolveV39NamedUnitArtwork} from '../../lib/v39-named-unit-artwork.js';
import {renderV39ScreenIcon} from "../ui/v39-screen-icons.js";
import "./v39-unit-card.css";
import {resolveV39UnitAttributeAura} from "../../lib/v39-unit-attribute-aura.js";
import {renderV39AuraLayers} from "./v39-attribute-aura-view.js";
import "../ui/v39-selection-state.css";
import './v39-unit-card-name-fit.js';
import {v39SquadMoveMode,v39SquadMoveLabel} from '../../lib/v39-squad-coordination.js';
import {getV39UnitDisplayName} from './v39-unit-heading.js';
import {isV39UnitWaitDimmed, V39_WAITED_UNIT_BRIGHTNESS} from '../../lib/v39-unit-action-rules.js';

const escapeHtml = value => String(value ?? "").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const ratio = (current,max) => max > 0 ? Math.max(0,Math.min(100,current/max*100)) : 0;
const count = value => Math.max(0,Number(value)||0);

function automaticOperationIcon(unit) {
  if (count(unit.hp ?? unit.currentHp) <= 0 || unit.state === "死亡") return "";
  const duty = unit.caveDuty;
  const route = unit.tradeAssignment?{...unit.tradeAssignment,enabled:unit.tradeAssignment.automatic,status:unit.tradeAssignment.automatic?'取引・自動往復':'取引中断'}:unit.transportAssignment;
  if (!duty && !route) return "";
  const stopped = duty ? /停止|塞がれ/.test(duty.status || "")
    : route.enabled !== true || ["blocked","paused","awaiting-route"].includes(route.status);
  const operation = duty?.duty === "guard" ? "入口警備" : "自動輸送";
  const icon = stopped ? "⚠" : duty?.duty === "guard" ? "🛡" : "🔁";
  const description = `${operation} / ${duty?.status || route?.reason || (stopped ? "停止・経路未設定" : "自動往復中")}`;
  return ` <span class="v39-auto-operation-icon" title="${escapeHtml(description)}" aria-label="${escapeHtml(description)}">${icon}</span>`;
}

function raceValue(unit, options = {}) {
  return options.race
    ?? unit?.race
    ?? unit?.raceName
    ?? unit?.種族
    ?? unit?.raceKey
    ?? "";
}

function levelBadgeIconMarkup(unit, options = {}) {
  const src = getRaceIconSrc(raceValue(unit, options));
  if (src) {
    return `<img class="squad-race-icon" src="${escapeHtml(src)}" alt="" aria-hidden="true">`;
  }
  return escapeHtml(options.icon ?? unit.icon ?? unit.glyph ?? unit.symbol ?? "◆");
}

function portraitMarkup(unit, exp, expTitle, snapshot, tile=false, showLevel=true, underlay="") {
  const state=!snapshot&&typeof window.getV39GameState==='function'?window.getV39GameState({includeWorlds:false}):null;
  const transformation=snapshot?null:resolveV39ActiveTransformationArtwork(unit,state,{normal:true});
  const named=resolveV39NamedUnitArtwork(unit,{normal:true,state});
  let art=transformation||named||resolveMonsterSheetArtwork(unit)||resolveUnitArtwork(unit);
  if(tile&&(!art?.src||art.type==='icon'))art=resolveEnemyArtwork(unit)||art;
  const brightness=transformation||named?1:getV39UnitArtworkBrightness(unit);
  if(!art?.src || art.type==='icon')return '';
  const frame=art.sheetFrame;
  const columns=Math.max(1,Number(frame?.columns)||1),rows=Math.max(1,Number(frame?.rows)||1);
  const style=frame
    ? `background-size:${columns*100}% ${rows*100}%;background-position:${columns>1?frame.column/(columns-1)*100:0}% ${rows>1?frame.row/(rows-1)*100:0}%`
    : 'background-size:contain;background-position:center';
  const progress=showLevel?` style="--v39-exp-progress:${exp.percent.toFixed(2)}%" title="${escapeHtml(expTitle)}" aria-label="${escapeHtml(expTitle)}"`:"";
  const aura=resolveV39UnitAttributeAura(unit,art), layers=renderV39AuraLayers(aura);
  return `<span class="v39-card-portrait${aura?' v39-aura-composite':''}"${progress}>${underlay}${layers.back}<span class="v39-card-portrait-image" style="background-image:url(&quot;${escapeHtml(art.src)}&quot;);${style};${art.flipX ? "scale:-1 1;" : ""}--v39-artwork-brightness:${brightness}" data-v39-portrait-file="${escapeHtml(frame?.fileName||art.name)}" data-v39-portrait-slot="${frame?.slotNumber||''}" aria-hidden="true"></span>${layers.front}${showLevel?`<span class="v39-card-portrait-level" aria-hidden="true">${exp.level}</span>`:""}</span>`;
}

export function getV39UnitCardVitals(unit, sustainAp=0) {
  return {
    hp:{current:count(unit.hp ?? unit.currentHp),max:count(unit.maxHp ?? unit.status?.HP)},
    ap:{current:count(unit.ap ?? unit.currentAp),max:count(resolveV39MaxAp(unit,unit.maxAp ?? unit.apMax ?? 100)),sustain:count(sustainAp)}
  };
}

export function renderV39CardVital(kind,label,values,overlays=[],{plannedCost,plannedOwner}={}) {
  const sustain = kind==='ap' ? values.sustain : 0;
  const sustainWidth = ratio(sustain || 0,values.max);
  const sustainLabel = sustain ? `維持AP ${sustain}／ターン` : '';
  const planned = kind==='ap'&&Number.isFinite(plannedCost)&&plannedCost>=0;
  const remaining = planned ? Math.max(0,values.current-plannedCost) : values.current;
  const remainingWidth = ratio(remaining,values.max);
  const plannedWidth = planned ? ratio(values.current,values.max)-remainingWidth : 0;
  const plannedLabel = planned ? `残り${remaining} / 消費予定−${plannedCost} AP` : '';
  const ownerLabel = planned&&plannedOwner ? `${plannedOwner}の移動AP、` : '';
  const vitalHint = (planned||sustainLabel) ? ` title="${escapeHtml([ownerLabel+plannedLabel,sustainLabel].filter(Boolean).join('、'))}" role="img" aria-label="${escapeHtml(planned?[ownerLabel+plannedLabel,sustainLabel].filter(Boolean).join('、'):`AP ${values.current}/${values.max}、${sustainLabel}`)}"` : '';
  const plannedFill = plannedWidth>0
    ? `<i class="v39-card-planned-ap-fill" style="--v39-card-ap-left:${remainingWidth.toFixed(2)}%" aria-hidden="true"></i>`
    : '';
  const sustainFill = sustainWidth > 0
    ? `<i class="v39-card-sustain-fill${values.current+sustain>values.max?' overlapping':''}" style="width:${sustainWidth.toFixed(2)}%" aria-hidden="true"></i>`
    : '';
  return `<div class="v39-card-vital ${kind}${planned?' v39-card-vital-planned':''}"${planned?` style="--v39-card-planned-width:${plannedWidth.toFixed(2)}%"`:''}><span class="v39-card-vital-label">${label}</span><span class="v39-card-vital-track"${vitalHint}><i class="v39-card-vital-fill" style="width:${remainingWidth.toFixed(2)}%"></i>${plannedFill}${sustainFill}${overlays.map(value=>`<i class="v39-card-defense-fill ${value.kind}" style="width:${value.percent.toFixed(2)}%" aria-hidden="true"></i>`).join("")}<b class="v39-card-vital-value">${planned?`<span class="v39-card-ap-wide">残${remaining} / 予定−${plannedCost}</span><span class="v39-card-ap-compact">${remaining}/−${plannedCost}</span>`:`${values.current}/${values.max}`}</b></span></div>`;
}

// 部隊一覧と自キャラ画面が同じカードを描く。クリック先だけ呼出し側で指定する。
export function renderV39UnitCard(unit, options={}) {
  if(!options.snapshot)unit=visualV39CombatUnit(unit);
  const waited = isV39UnitWaitDimmed(unit, options.turnNumber ?? window.getV39TimelineState?.()?.turnNumber);
  const id = options.id ?? unit.id;
  const name = getV39UnitDisplayName(unit,options.name ?? unit.name ?? id);
  const showLevel=options.layout!=="tile"||options.showLevel!==false;
  const exp = showLevel?resolveV39UnitExpDisplay(unit):{level:null,percent:0,exp:0,need:0};
  const vitals=getV39UnitCardVitals(unit,options.sustainAp);
  const hp=options.hp??vitals.hp, ap=options.ap??vitals.ap;
  const defenses = options.defenses ?? [["shield","盾"],["barrier","障壁"]].flatMap(([kind,label]) => {
    const value = unit[kind];
    return value?.maximum > 0 && (kind !== "barrier" || value.remaining > 0)
      ? [{kind,label,remaining:count(value.remaining),percent:ratio(count(value.remaining),value.maximum)}] : [];
  });
  const guard = options.showGuard && hp.current > 0
    ? Math.round(count(unit.guard) * 10) / 10 : null;
  const guardLabel = guard === null ? "" : ` <span class="v39-defense-value guard" title="残りガード ${guard}" aria-label="残りガード ${guard}">🛡 ${guard}</span>`;
  const position = options.position ?? `(${unit.x ?? "-"},${unit.y ?? "-"})`;
  const recoveryIcon=Number(unit.recoveryWaitTargetPercent)>0?` <span class="v39-auto-operation-icon" title="HP${Number(unit.recoveryWaitTargetPercent)}%まで回復待機" aria-label="回復待機中">◷</span>`:'';
  const positionLabel = options.showPosition===false?'':escapeHtml(position) + recoveryIcon + (unit.animalArmy?.members ? ` / ${unit.animalArmy.members.length}体` : '') + automaticOperationIcon(unit)
    +(v39SquadMoveMode(unit)==='follow'?'':` <span class="v39-squad-mode-label">${escapeHtml(v39SquadMoveLabel(unit))}</span>`);
  const expTitle = exp.atLimit ? `Lv${exp.level} 成長上限` : `Lv${exp.level} EXP ${exp.exp}/${exp.need}`;
  const attribute = options.attribute || (options.character ? "data-v39-character-row" : "data-v39-unit-id");
  const badgeIcon = levelBadgeIconMarkup(unit, options);
  const cast=options.snapshot||options.showPosition===false?null:describeV39Cast(getV39UnitCast(null,unit.id),options.turnNumber??window.getV39TimelineState?.()?.turnNumber);
  const tile=options.layout==='tile'||options.layout==='icon';
  const portrait = (options.portrait || tile) ? portraitMarkup(unit,exp,expTitle,options.snapshot,tile,showLevel,options.portraitUnderlay) : '';
  const badge = portrait || `<span class="squad-exp-ring" style="--v39-exp-progress:${exp.percent.toFixed(2)}%" title="${escapeHtml(expTitle)}" aria-label="${escapeHtml(expTitle)}"><span class="squad-icon">${badgeIcon}</span><span class="squad-level-number" aria-hidden="true">${exp.level}</span></span>`;
  const interactive = options.interactive !== false;
  const embedded = !interactive && options.layout==="tile" && options.embedded===true;
  const element = interactive ? "button" : embedded ? "span" : "div";
  const action = interactive ? ` ${attribute}="${escapeHtml(id)}"` : "";
  if(tile){
    const tilePortrait=portrait||
      `<span class="v39-card-portrait"${showLevel?` style="--v39-exp-progress:${exp.percent.toFixed(2)}%" title="${escapeHtml(expTitle)}"`:""}>${options.portraitUnderlay||""}<span class="v39-card-portrait-image v39-unit-tile-fallback">${badgeIcon}</span>${showLevel?`<span class="v39-card-portrait-level">${exp.level}</span>`:""}</span>`;
    const dead=options.dead!==false&&(unit.state==="死亡"||((unit.hp!=null||unit.currentHp!=null)&&hp.current<=0));
    if(options.layout==="icon"){
      const context=options.iconContext??[unit.gachaRarity==null?"合体":`★${unit.gachaRarity}`,
        unit.raceOnly?"":unit.className,options.inParty?"編成中":"未編成"].filter(Boolean).join(" · ");
      const label=escapeHtml([name,`Lv${exp.level}`,context,dead?"戦闘不能":"",options.unavailableReason].filter(Boolean).join(" · "));
      const mark=options.inParty?`<span class="v39-unit-party-mark" aria-hidden="true">${renderV39ScreenIcon("部隊")}</span>`:"";
      return `<${element} class="v39-unit-tile v39-unit-icon-card${options.unavailableReason?" unavailable":""}${options.selected?" selected":""}${dead?" dead":""}"${action}${interactive?` type="button" aria-pressed="${!!options.selected}"`:""} aria-label="${label}" title="${label}">${tilePortrait}${mark}</${element}>`;
    }
    const rarity=options.showRarity?(unit.gachaClearReward?"報酬":unit.gachaRarity==null?"合体":`★${unit.gachaRarity}`):"";
    const status=dead&&!embedded?"戦闘不能":options.status;
    const tileTitle=options.showLevel===false?name:`${name} Lv${exp.level}`;
    return `<${element} class="v39-unit-tile${embedded?' v39-unit-tile-inline':''}${options.selected?' selected':''}${dead?' dead':''}${options.showLevel===false?' v39-unit-tile-preview':''}"${action}${interactive?` type="button" aria-pressed="${!!options.selected}"`:''} data-rarity="${escapeHtml(options.showRarity?unit.gachaRarity??"":"")}" title="${escapeHtml(tileTitle)}">${tilePortrait}${rarity?`<span class="v39-unit-tile-rarity">${escapeHtml(rarity)}</span>`:""}<b class="v39-unit-tile-name" title="${escapeHtml(name)}">${escapeHtml(name)}</b>${options.meta!=null?`<small class="v39-unit-tile-meta" title="${escapeHtml(options.meta)}">${escapeHtml(options.meta)}</small>`:""}${status?`<small class="v39-unit-tile-status">${escapeHtml(status)}</small>`:""}${options.showVitals===false?"":`<div class="squad-bars" data-v39-gauge="1">${renderV39CardVital("hp","HP",hp,defenses)}${renderV39CardVital("ap","AP",ap)}</div>`}</${element}>`;
  }
  return `<${element} class="squad-card${waited ? " v39-unit-waited" : ""}${options.selected ? " selected" : ""}${options.character ? " v39-char-unit-row" : ""}${options.dead && hp.current<=0 ? " dead" : ""}${options.collapseUnselected !== false ? " v39-card-collapse-unselected" : ""}"${action} style="--v39-waited-brightness:${V39_WAITED_UNIT_BRIGHTNESS}" title="${escapeHtml(name)} Lv${exp.level}${waited ? " / 待機済み" : ""}"><div class="squad-card-top"><div class="squad-main">${badge}${cast ? `<span class="v39-cast-card-mark${cast.ready?' is-ready':''}" title="${escapeHtml(cast.label)}" aria-label="${escapeHtml(cast.label)}">${renderV39CastSymbol(cast.ready)}</span>` : ""}<div class="squad-name-wrap"><b class="squad-name" title="${escapeHtml(name)}">${escapeHtml(name)}</b>${options.showPosition===false?"":`<small class="squad-pos">${positionLabel}${cast ? ` <span class="v39-cast-state">${cast.label}</span>` : ""}${unit.movementHold ? " ⏸" : ""}${guardLabel}${defenses.map(value=>` <span class="v39-defense-value ${value.kind}">${value.label}${value.remaining}</span>`).join("")}</small>`}</div></div></div>${options.showVitals===false?"":`<div class="squad-bars" data-v39-gauge="1">${renderV39CardVital("hp","HP",hp,defenses)}${renderV39CardVital("ap","AP",ap)}</div>`}</${element}>`;
}
