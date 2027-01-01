import { escapeHtml } from "../../lib/escape-html.js";
import {preparationCommand,preparationEffects,hasPendingPreparationAllocation} from "../../lib/v39-attack-preparation.js";
import {renderV39ScreenIcon} from "../ui/v39-screen-icons.js";
import {resolveV39CurrentUnitAbilities} from '../../lib/v39-current-unit-abilities.js';
import {getV39UnitCast,describeV39Cast,resolveV39CastSelection} from '../../lib/v39-casting-rules.js';
import {getIconSrcByName,hasIconName} from "../../lib/icon-library.js";
import sheet from "../../../../assets/images/アイコン/シート/スキルアイコン.json";
import sheetSrc from "../../../../assets/images/アイコン/シート/スキルアイコン.webp";
import {resolveV39IconSpriteStyle} from "../../lib/v39-icon-assignment.js";
import {equippedWeaponForMethod,applyV39PassiveCombatSkills} from "../../lib/v39-combat-engine.js";
import {skillIconMarkup} from "./v39-skill-enhancements.js";
import {remainingV39Turns,resolveV39SkillCooldownTurns} from "../../lib/v39-turn-timing.js";
import {resolveV39AttackCooldownDeadline} from "../../lib/v39-body-weapon-rules.js";
import {skillBlockLabel} from "./v39-skill-selection.js";
import {skillModifiers,renderSkillModifiers} from "./v39-skill-summary.js";
import {skillSortAttributes,sortedSkillMarkup} from "./v39-skill-sort.js";
import { hasV39SkillWeapon, resolveAttackApCost, resolveAttackPower, resolveAttackRawRange, resolveAttackRows, resolveSkillGuard, resolveSkillHealing, resolveV39EquipmentActionRows, resolveV39SkillStatePower } from "../../lib/v39-combat-engine.js";
import {normalizeV39WeaponGenerationSkill} from "../../lib/v39-generated-weapon.js";
import {describeV39SkillCounters,inspectV39SkillCounterRequirements,getV39SkillCounterBlock} from "../../lib/v39-skill-counters.js";
import {normalizeV39SkillCounterHoldTurns} from "../../lib/v39-combat-settings.js";
import {resolveV39SpatialDistortionPercent} from '../../lib/v39-spatial-distortion.js';
import {formatV39SkillCombatValues,resolveSkillBaseGuard,resolveSkillBasePower,resolveSkillBaseState} from '../../lib/skill-power.js';
import { getV39UnitTestTechniques } from "../../lib/v39-test-skill-rules.js";
import { inspectV39Passive } from "../../lib/v39-passive-rules.js";
import {getV39SummonEntries,isV39MountedSummonSkill} from "../../lib/v39-summon-rules.js";
import {getV39CallEntries} from '../../lib/v39-call-rules.js';
import {getV39FusionSkills,inspectV39FusionAccess} from '../../lib/v39-monster-fusion.js';
import {getV39TeleportEntries,parseV39TeleportEffect} from '../../lib/v39-teleport-rules.js';
import {renderV39TeleportPanel} from './v39-teleport-ui.js';
import "./v39-unit-skills.css";
const text = (value, fallback = "") => String(value ?? "").trim() || fallback;
const num = (value, fallback = null) => Number.isFinite(Number(value)) ? Number(value) : fallback;
function techniqueEntries(unit) {
  const normal = Array.isArray(unit?.techniques) ? unit.techniques.filter(Boolean) : [];
  const rows = [...normal];
  const names = new Set(normal.map(row => text(row?.name ?? row?.名前 ?? row?.source?.名前)).filter(Boolean));
  for (const row of getV39UnitTestTechniques(unit)) {
    const name = text(row?.name ?? row?.名前 ?? row?.source?.名前);
    if (!name || names.has(name)) continue;
    names.add(name);
    rows.push(row);
  }
  return [...rows,...resolveV39EquipmentActionRows(unit,names)];
}

function techniqueSource(technique) {
  return technique?.source && typeof technique.source === "object" ? technique.source : technique;
}

// 名前だけの未登録技と、配分や効果がまだない定義。説明の有無や現在の使用可否だけでは判定しない。
const skillMetadata = new Set(["名前","行動","元行動","ルビ","Lv","取得条件","系統","Rank","Tier","AP消費","MP消費","HP消費","CT","射程","対象","範囲","詳細","説明","未完成",
  "name","action","source","detail","description","apCost","hpCost","range","area","target"]);
function isUnimplementedSkill(row) {
  const source=techniqueSource(row);
  const action=text(source.行動??row.action);
  if(source.未完成||action==="未完成"||action==="未実装")return true;
  if(source.装備攻撃||source.身体武器)return false;
  if(!action&&row.source===null)return true;
  if(techniqueDescription(row,source))return false;
  return !Object.keys(source).some(key=>!skillMetadata.has(key)&&text(source[key]));
}

function renderUnimplementedSkill(row,unit) {
  const source=techniqueSource(row);
  const name=text(source.名前??row.name,"名称未設定");
  const icon=techniqueIconMarkup(source,unit,[],0,0,0);
  return `<div class="technique-unimplemented">
    ${skillIconMarkup(icon,"technique-icon-neutral",name,null,unit)}
    <b>${escapeHtml(name)}</b><small>未実装</small>
  </div>`;
}

const BODY_ATTACK_METHODS = new Set(["素手", "蹴り", "角", "牙", "爪", "翼", "尾", "吐息", "針","眼","肉体"]);
const weapons=new Set(["武器","弓","銃","剣","槍","斧","鈍器","近接武器"]);
const elements=["炎","氷","雷","毒","光","闇","音","水","風","地","力場"];
function sheetIcon(name){
  const number=sheet.numbers[name];
  if(!Number.isInteger(number))return "";
  const {backgroundSize,backgroundPosition}=resolveV39IconSpriteStyle({...sheet,src:sheetSrc},number);
  return `<span class="technique-icon-image" aria-hidden="true" style="background-image:url(&quot;${escapeHtml(sheetSrc)}&quot;);background-size:${backgroundSize};background-position:${backgroundPosition}"></span>`;
}

function techniqueAttackCategory(method) {
  if (weapons.has(method)) return "武器";
  if (method === "魔法") return "魔法";
  if (BODY_ATTACK_METHODS.has(method)) return "肉体";
  return "その他";
}

function techniqueIconMarkup(source,unit,effects,power,guard,healing) {
  const raw=text(source.攻撃手段);
  const method=source.無刀元?"素手":sheet.aliases[raw]||raw;
  const category=techniqueAttackCategory(method);
  const buff=effects.length?(effects.every(effect=>effect.negative)?"弱体":"強化"):"";
  let kind=method;
  if(/^(召喚|呼集)(_|$)/.test(source.効果))kind="召喚";
  else if(healing>0&&!power)kind="回復";
  else if(buff&&category!=="肉体")kind=buff;
  else if(guard>0&&!power)kind="防御";
  else if(method==="魔法"){
    kind=elements.reduce((best,key)=>Number(source[key])>(Number(source[best])||0)?key:best,"")||"魔法";
    if(kind==="音")kind="音波";
  }else if(method==="武器"||method==="近接武器"){
    const weapon=source.装備元||equippedWeaponForMethod(unit,"武器");
    const type=[weapon?.source?.武器分類,weapon?.source?.装備名,weapon?.name].join(" ");
    kind=type.match(/剣|槍|斧|鈍器|弓|銃|刀|棍/)?.[0]||"武器";
    if(kind==="刀")kind="剣";
    if(kind==="棍")kind="鈍器";
  }
  const assigned=kind&&renderV39ScreenIcon("技・"+kind);
  const direct=sheetIcon(kind)||(hasIconName(kind)?`<img class="technique-icon-image" src="${escapeHtml(getIconSrcByName(kind))}" alt="">`:"");
  const fallback=assigned||(!direct&&(renderV39ScreenIcon("技・"+category)||renderV39ScreenIcon(power>0?"攻撃":guard>0?"防御":"その他")));
  const markup=fallback?`<span class="technique-icon-content" aria-hidden="true">${fallback}</span>`
    :direct||sheetIcon(category)||'<span class="technique-icon-glyph" aria-hidden="true">◆</span>';
  const badge=buff&&BODY_ATTACK_METHODS.has(kind)?`<span class="skill-badge ${buff==="強化"?"skill-up":"skill-down"}">${buff==="強化"?"＋":"−"}</span>`:"";
  return {category,title:kind||category,markup:markup+badge};
}

function techniqueAccentClass(power, guard, healing, mixed) {
  const hasPower = Number(power) > 0;
  const hasGuard = Number(guard) > 0;
  const hasHealing = Number(healing) > 0;
  if (mixed) return "technique-icon-mixed";
  if (hasPower) return "technique-icon-power";
  if (hasGuard) return "technique-icon-guard";
  if (hasHealing) return "technique-icon-heal";
  return "technique-icon-neutral";
}

function techniqueDurationLabel(row, source) {
  const raw = text(source?.効果時間 ?? row?.duration);
  if (!raw) return "";
  const match = raw.match(/^(\d+)\s*t$/i);
  return match ? `${match[1]}ターン` : raw;
}

function techniqueDescription(row, source) {
  return text(source?.詳細 ?? row?.detail ?? source?.説明 ?? row?.description);
}


export function renderV39UnitSkills(unit, {
  mapData,state:providedState,expandedName="",interactive=false,fieldActions=interactive,
  selectedAttackName="",availableAttackNames=null,actionChoices=null
} = {}) {
    const teleportPanel=fieldActions&&renderV39TeleportPanel(unit,mapData);
    if(teleportPanel)return teleportPanel;
    const state=providedState===undefined
      ? globalThis.window?.getV39GameState?.({includeWorlds:false})
      : providedState;
    const adjustedUnit = resolveV39CurrentUnitAbilities(unit,{mapData,state});
    const spatialPercent=resolveV39SpatialDistortionPercent(adjustedUnit,state)??100;
    const rows = actionChoices??techniqueEntries(adjustedUnit);
    const attacks=actionChoices?[]:resolveAttackRows(adjustedUnit);
    const weaponAttackRows = attacks.filter(row => row?.装備攻撃 === true);
    const variants=new Map(attacks.filter(row=>row.無刀元).map(row=>[row.無刀元,row]));
    const availableNames=new Set(attacks.map(row=>row.名前));
    const bodyNames = new Set(weaponAttackRows.filter(row => row.身体武器).map(row => row.名前));
    const activeRows=[...weaponAttackRows],passiveRows=[],unimplementedRows=[];
    for(const row of rows){
      const source=techniqueSource(row);
      const name=text(source?.名前??row?.name);
      const passive=text(source?.行動??row?.action).toUpperCase()==="P";
      if(!passive&&bodyNames.has(name))continue;
      if(isUnimplementedSkill(row)){
        unimplementedRows.push(row);
      }else if(passive){
        passiveRows.push(row);
      }else{
        const variant=variants.get(name);
        if(!variant||availableNames.has(name))activeRows.push(row);
        if(variant)activeRows.push(variant);
      }
    }
    const renderTechnique = (row,original) => {
          const source = normalizeV39WeaponGenerationSkill(techniqueSource(row)) || {};
          const name = text(source?.名前 ?? row?.name, "名称未設定");
          const action = text(source?.行動 ?? row?.action).toUpperCase();
          const preparation=action==="Q"?preparationCommand(source):null;
          const pendingAllocation=hasPendingPreparationAllocation(source);
          const prepared=preparation&&unit.attackPreparations?.some(q=>q.名前===name);
          const apValue = action === "A" ? resolveAttackApCost(source, adjustedUnit) : num(row?.apCost ?? source?.AP消費, null);
          const context=action==="A"?applyV39PassiveCombatSkills(adjustedUnit,source,{includePassiveRows:true}):null;
          const powerValue = action === "A"
            ? resolveAttackPower(context.skillRow, context.attacker,{resolvedContext:true})
            : num(source?.威力 ?? row?.power, null);
          const rangeValue = action === "A"
            ? Math.round(resolveAttackRawRange(source, adjustedUnit)*spatialPercent/100*10)/10
            : source?.射程補正 !== undefined
              ? `${num(source.射程補正,0) >= 0 ? "+" : ""}${num(source.射程補正,0)}`
              : num(row?.range ?? source?.射程, null);
          const guardValue = action === "A"
            ? resolveSkillGuard(source, adjustedUnit)
            : Math.max(0, num(source?.ガード ?? row?.guard, 0) || 0);
          const stateValue = action === "A" ? resolveV39SkillStatePower(source,adjustedUnit) : resolveSkillBaseState(source);
          const healingValue = action === "A"
            ? resolveSkillHealing(source, adjustedUnit)
            : Math.max(0, num(source?.回復 ?? row?.healing, 0) || 0);
          const effects=preparation?preparationEffects(source):skillModifiers(source,adjustedUnit);
          if(context?.preparations?.some(q=>q.攻撃回数))effects.push({label:"攻撃回数",value:context.skillRow.攻撃回数});
          if(context?.preparations?.some(q=>q.範囲||q.炸裂)){
            const skill=context.skillRow;
            effects.push({label:skill.__impactSplash?"着弾周囲":skill.範囲||"単体",value:skill.炸裂?"炸裂"+skill.炸裂:""});
          }
          const icon=techniqueIconMarkup(source,adjustedUnit,effects,powerValue,guardValue,healingValue);
          const ct=action==="A"||preparation?resolveV39SkillCooldownTurns(source):null;
          const values={original,name,power:powerValue,ap:apValue,range:rangeValue,ct};
          const mixed=action==="A"&&!source.装備攻撃&&resolveSkillBasePower(source)>0&&resolveSkillBaseGuard(source)>0;
          const iconAccent = techniqueAccentClass(powerValue, guardValue, healingValue, mixed);
          const combatValueText = (action==="P"||preparation)&&effects.length?"":formatV39SkillCombatValues({
            power:powerValue,guard:guardValue,state:stateValue,healing:healingValue
          });
          const durationLabel = techniqueDurationLabel(row, source);
          const description = techniqueDescription(row, source);
          const unsupported=action==="P" ? inspectV39Passive(source) : [];
          const expanded = name === expandedName;
          const counters = action === "A" ? inspectV39SkillCounterRequirements(unit,source) : [];
          const counterLabel = counters.map(({name,count,amount})=>`${name} ${count}/${amount}`).join(" / ");
          const counterBlock = action === "A" ? getV39SkillCounterBlock(unit,source) : "";
          const preparationHint=action!=="Q"?"":pendingAllocation?"配分値が未変換のため発動できません":!preparation?"この準備効果は未対応です":prepared?"このターンは発動中":
            "このターン中の対象攻撃すべてを強化"+(interactive?"。上画面で自分を選択して発動":"");
          const applied=context?.preparations?.map(q=>q.名前).join("・");
          const effectiveEffects=context?.preparations?.some(q=>q.効果)?"　効果 "+context.skillRow.効果:"";
          const detailHtml = `<span class="technique-detail-head"><b>説明</b>${durationLabel ? `<small>${escapeHtml(durationLabel)}</small>` : ""}</span>
            ${preparationHint||applied?`<span class="technique-detail-description">${escapeHtml(preparationHint||"適用中Q　"+applied+effectiveEffects)}</span>`:""}
            <span class="technique-detail-description">${description ? escapeHtml(description).replaceAll("\n","<br>") : "説明なし"}${unsupported.length ? `<br>未対応: ${escapeHtml(unsupported.join(" / "))}` : ""}</span>`;
          const isAttack=interactive&&(!!preparation||action==="A"&&(source.条件!=="搭乗"||unit.boardingPilot));
          const selectedAttack=isAttack&&name===selectedAttackName;
          const unavailable=interactive&&(action==="A"||action==="Q")&&(!isAttack||prepared||!!counterBlock||!hasV39SkillWeapon(adjustedUnit,preparation??source)
            ||(availableAttackNames!=null&&!availableAttackNames.has(name)));
          const blockLabel=prepared?"発動中":pendingAllocation?"未変換":action==="Q"&&!preparation?"未対応":unavailable?skillBlockLabel(preparation??source,
            remainingV39Turns(resolveV39AttackCooldownDeadline(cooldowns,preparation??source),turn),unit,apValue,
            resolveV39CastSelection(cast,name,turn).releaseCast):"";
          const attackAttr = isAttack ? ` data-v39-attack-name="${escapeHtml(name)}" aria-pressed="${selectedAttack}"` : "";
          const apLabel=cast?.aimAfterCast&&cast.skillName===name
            ? (cast.apRemaining>0?`残りAP ${cast.apRemaining}`:"AP 支払済")
            : `AP ${apValue ?? "-"}`;
          const showRange=action!=="P"&&action!=="Q"&&(!effects.length||Number(rangeValue));
          const html=`<button type="button" data-skill-group="${action==="P"?"passive":"active"}" ${skillSortAttributes(values)} class="technique-card technique-select-card${action==="A"||action==="Q" ? " action-technique" : ""}${expanded ? " is-expanded" : ""}${selectedAttack?" active":""}${unavailable?" unavailable":""}" ${interactive ? "data-v39-technique-name" : "data-v39-character-skill"}="${escapeHtml(name)}" aria-expanded="${expanded}"${attackAttr}${unavailable ? ' aria-disabled="true"' : ''}>
            <span class="technique-summary">
              ${skillIconMarkup(icon,iconAccent,name,context,adjustedUnit)}
              <b class="technique-name">${action==="Q"?"Q　":""}${escapeHtml(name)}</b>
              ${interactive&&(action==="A"||action==="Q")?`<small class="technique-block-reason">${blockLabel}</small>`:""}
              ${action==="P"?"":`<small class="technique-ap">${escapeHtml(apLabel)}</small>`}
              <span class="technique-stats">
                ${combatValueText ? `<span class="technique-power">${escapeHtml(combatValueText)}</span>` : ""}
                ${showRange?`<span class="technique-range">射${escapeHtml(rangeValue ?? "-")}</span>`:""}
                ${renderSkillModifiers(effects,source,ct)}
                ${counterLabel?`<span class="${counterBlock?'technique-counter-shortage':''}">${escapeHtml(counterLabel)}</span>`:""}
              </span>
            </span>
            <span class="technique-detail">${detailHtml}</span>
          </button>`;
          return {values,html};
        };
    const owner=state?.players?.find(player=>player.factionState?.units?.some(member=>member.id===unit.id));
    const cooldowns=owner?.factionState?.combatRuntime?.cooldownsByUnitId?.[unit.id];
    const turn=state?.timeline?.turnNumber??1;
    const cast=providedState===undefined?getV39UnitCast(null,unit.id):owner?.factionState?.combatRuntime?.pendingActionsByUnitId?.[unit.id];
    if(actionChoices)return sortedSkillMarkup(activeRows.map(renderTechnique));
    const summons=getV39SummonEntries(unit);
    const calls=getV39CallEntries(unit);
    const fusionSkills=getV39FusionSkills(unit);
    const fusionState=fieldActions?window.getV39GameState?.({includeWorlds:false}):null;
    const fusionFacility=fusionState&&inspectV39FusionAccess(fusionState,fusionState.activePlayerId,unit.id,'facility').reasons.length===0;
    const teleports=getV39TeleportEntries(unit);
    const castInfo=describeV39Cast(cast,state?.timeline?.turnNumber??window.getV39TimelineState?.()?.turnNumber);
    const castHtml=fieldActions&&cast?.aimAfterCast?`<section class="v39-cast-status"><strong>${escapeHtml(cast.skillName)} / ${castInfo.label}</strong><div>${castInfo.ready?'<button type="button" data-v39-cast-release title="位置を指定して発動">発動</button>':''}<button type="button" data-v39-cast-cancel title="詠唱解除・AP返還なし">解除</button></div></section>`:'';
    const activeHtml = castHtml+sortedSkillMarkup(activeRows.filter(row=>!interactive||(!parseV39TeleportEffect(techniqueSource(row))&&(!/^(召喚|呼集)_/.test(String(techniqueSource(row)?.効果 || ''))||!fieldActions&&isV39MountedSummonSkill(techniqueSource(row)))&&String(techniqueSource(row)?.効果||'')!=='合体')).map(renderTechnique))
      +(fieldActions&&teleports.length?`<button type="button" class="technique-card action-technique" data-v39-teleport-open="${escapeHtml(unit.id)}"><span class="technique-summary"><b class="technique-name">転移</b><small>${teleports.length}スキル / 地点を選ぶ</small></span></button>`:'')
      +(fieldActions&&(fusionSkills.length||fusionFacility)?`<button type="button" class="technique-card action-technique" data-v39-fusion-open="${escapeHtml(unit.id)}" data-fusion-mode="${fusionSkills.length?'skill':'facility'}"><span class="technique-summary"><b class="technique-name">合体</b><small>${fusionSkills.length?'素材を選ぶ':'魔術工房'}</small></span></button>`:'')
      +(fieldActions&&summons.length?`<button type="button" class="technique-card action-technique" data-v39-technique-name="召喚" data-v39-summon-open="${escapeHtml(unit.id)}"><span class="technique-summary"><span class="technique-icon technique-icon-neutral">${techniqueIconMarkup({効果:"召喚"},unit,[]).markup}</span><b class="technique-name">召喚</b><small>候補${summons.length}</small></span></button>`:'')
      +(fieldActions&&calls.length?`<button type="button" class="technique-card action-technique" data-v39-technique-name="呼集" data-v39-call-open="${escapeHtml(unit.id)}"><span class="technique-summary"><span class="technique-icon technique-icon-neutral"><span class="technique-icon-glyph">↪</span></span><b class="technique-name">呼集</b><small>自軍の呼び寄せ</small></span></button>`:'');
    const passiveHtml = passiveRows.length||unimplementedRows.length
      ? `<div class="technique-passive-divider">パッシブ</div>${sortedSkillMarkup(passiveRows.map(renderTechnique))}${unimplementedRows.map(row=>renderUnimplementedSkill(row,unit)).join("")}`
      : "";
    const holdTurns=normalizeV39SkillCounterHoldTurns(window.getV39GameSettings?.()?.skillCounterHoldTurns);
    const counters=describeV39SkillCounters(unit,holdTurns);
    const counterHtml=counters.length?`<section class="v39-skill-counter-status"><strong>発動中のスキル</strong><div>${counters.map(({name,count,remainingTurns})=>
      `<span>${escapeHtml(name)} ${count}${remainingTurns===null?'':`（残り${remainingTurns}T）`}</span>`).join('')}</div></section>`:'';
    return counterHtml || castHtml || activeRows.length || passiveHtml || fusionSkills.length || fusionFacility
      ? counterHtml + activeHtml + passiveHtml
      : '<div class="squad-empty">行動データなし</div>';

}
