import {getV39GrowthSkillSchedule} from "./v39-character-derived-rules.js";
import {normalizeV39RaceName} from "../../lib/v39-race-definitions.js";
import { escapeHtml } from "../../lib/escape-html.js";
import {inspectV39Restraint,getV39RestraintPenalty,resolveV39RestraintRecovery} from '../../lib/v39-restraint.js';
import {V39_NUMERIC_STATUSES,readV39NumericStatus,resolveV39FatigueApLoss,resolveV39MaxAp} from '../../lib/v39-control-status.js';
import {resolveV39PassiveStatusCondition} from '../../lib/v39-passive-rules.js';
import {getV39UnitFootprintDistance} from '../../lib/v39-unit-footprint.js';
import {resolveAttackRange,applyV39ActiveCombatEffects} from '../../lib/v39-combat-engine.js';
import {describeV39Bleeding} from '../../lib/v39-bleeding.js';
import {resolveV39CurrentUnitAbilities,resolveV39UnitAbilityDisplay} from '../../lib/v39-current-unit-abilities.js';
import {resolveV39PeriodicDamage} from '../../lib/v39-periodic-status.js';
import {V39_BODY_WEAPON_BALANCE} from '../../lib/v39-gameplay-balance.js';
import {bodyEnhancementEntries} from '../../lib/v39-body-enhancements.js';
import {v39SustainCost} from '../../lib/v39-sustained-effects.js';
import {getV39EffectiveEquipment,getV39GeneratedWeapon} from '../../lib/v39-generated-weapon.js';
import { RESISTANCE_FIELDS } from "../../constants/unitCommon.js";
import { formatResistanceValue, getResistanceIconSrc, resistanceValueTone } from "../../lib/resistance-display.js";
import "./v39-unit-detail.css";
import {resolveUnitArtwork} from "../../lib/map-entity-artwork.js";
import {renderV39AuraPortrait} from "./v39-attribute-aura-view.js";
import {canV39ChangeUnitEquipmentSlot} from '../../lib/v39-equipment-rules.js';
import {EQUIPMENT_SLOT_KEYS} from '../../constants/unitCommon.js';
import {renderV39EquipmentDisplayRow} from '../ui/v39-equipment-display.js';
import {resolveV39UnitWeatherMovement} from '../../lib/v39-terrain-traversal.js';
import {V39_UNIT_ACHIEVEMENT_FIELDS} from '../../lib/v39-unit-achievements.js';
import {resolveV39SpatialDistortionPercent} from '../../lib/v39-spatial-distortion.js';
import {describeV39SkillCounters} from '../../lib/v39-skill-counters.js';
import {normalizeV39SkillCounterHoldTurns} from '../../lib/v39-combat-settings.js';
import {getGameDataRows} from '../../lib/game-data-registry.js';
import {getV39TestSkillRows} from '../../lib/v39-test-skill-rules.js';
import {parseV39TurnCount,remainingV39Turns} from '../../lib/v39-turn-timing.js';

// 項目・表示名・順序はフィールドと自キャラ画面で共有する。
const STATUS_FIELDS = [
  ["攻撃", "攻撃", "detailAtk"], ["防御", "防御", "detailDef"],
  ["魔力", "魔力", "detailMatk"], ["精神", "精神", "detailMdef"],
  ["命中", "命中", "detailHit"], ["速度", "速度", "detailSpd"],
  ["SIZ", "SIZ", "detailSiz"], ["APP", "APP", "detailApp"],
  ["移動", "移動", "detailMov"], ["飛行", "飛行", "detailFlight"]
];

const BODY_FIELDS = ['角','牙','爪','尾','翼','装甲'];

export function renderV39DetailSection(label, content, {empty = false, action = ""} = {}) {
  return `<details class="squad-detail-section" data-v39-detail-section="${escapeHtml(label.replace(/ Lv\d+$/,''))}"${empty?' data-v39-empty-section':' open'}><summary class="squad-detail-section-title">${escapeHtml(label)}${action}</summary><div class="squad-detail-section-body">${content}</div></details>`;
}

export function renderV39DetailTabs(tabs, active, attribute, action="") {
  return `<div class="squad-detail-tabs" style="--v39-detail-tab-count:${tabs.length}" role="tablist" aria-label="キャラクター詳細">${tabs.map(([key, label]) =>
    `<button type="button" class="squad-detail-tab${key === active ? " active" : ""}" ${attribute}="${escapeHtml(key)}" role="tab" aria-selected="${key === active}">${escapeHtml(label)}</button>`
  ).join("")}${action}</div>`;
}

export function renderV39GeneratedWeaponMove(unit) {
  const weapon=getV39GeneratedWeapon(unit);
  if (!weapon) return '';
  const label=weapon.slot ? `生成武器（${weapon.slot}）` : `${weapon.name}（浮遊）`;
  return `<div class="v39-generated-weapon-equipment"><span>${escapeHtml(label)}</span>
    <button type="button" data-v39-generated-weapon-move="${escapeHtml(unit.id)}">持ち替え</button></div>`;
}

export function renderV39UnitEquipment(unit,{readOnly=true,disabled=false}={}){
  const equipment=getV39EffectiveEquipment(unit);
  const moveControl=!readOnly&&!disabled ? renderV39GeneratedWeaponMove(unit) : '';
  return `<div class="v39-char-equipment-list">${moveControl}${EQUIPMENT_SLOT_KEYS.map(slot=>{
    const item=equipment.find(row=>row.slot===slot);
    const content=item?renderV39EquipmentDisplayRow(item,{slot,inline:true}):`<span>${escapeHtml(slot)}</span><b>なし</b>`;
    return readOnly?`<div class="v39-char-equipment-row">${content}</div>`
      :`<button type="button" class="v39-char-equipment-row" data-v39-character-equip-open="${escapeHtml(slot)}" data-v39-equip-hold-unit="${escapeHtml(unit.id)}"${disabled||!canV39ChangeUnitEquipmentSlot(unit,slot)?' disabled':''}>${content}</button>`;
  }).join('')}</div>`;
}

let growthListId = 0;
export function renderV39UnitGrowth(unit,{openClassName,catalogClasses}={}){
  const derived = unit?.derivedCharacter || {};
  const acquiredSkills = new Set(derived.acquiredSkillNames ?? unit?.acquiredSkillNames ?? []);
  const levelOf = value => Math.max(0, Math.floor(Number(value) || 0));
  const race = unit?.race || derived.race;
  const className = unit?.className || derived.className;
  const sameRaceClass = race && className && normalizeV39RaceName(race) === normalizeV39RaceName(className);
  const caps = derived.growthCaps;
  const branches = new Map();
  function addBranch(name, level, cap, isRace = false) {
    if (!name || branches.has(name)) return;
    branches.set(name, {name, level:levelOf(level), cap, isRace});
  }
  addBranch(race, levelOf(derived.raceLevels) + (sameRaceClass ? levelOf(derived.classLevels) : 0),
    sameRaceClass && caps ? caps.raceLevels + caps.classLevels : caps?.raceLevels || undefined, true);
  if (!sameRaceClass) addBranch(className, derived.classLevels, caps?.classLevels);
  for (const [name, level] of Object.entries(derived.prerequisiteClassLevels || {})) addBranch(name, level);
  addBranch(derived.secondClassName || unit?.secondClassName || unit?.subClassName, 1);
  addBranch(derived.strongAnimalClassName, derived.strongAnimalClassLevel);

  const group = `v39-growth-${++growthListId}`;
  const row = (label, value) => `<div class="v39-char-growth-row"><span>${escapeHtml(label)}</span><b>${escapeHtml(value)}</b></div>`;
  const totalLevel = Math.max(1, levelOf(unit?.level));
  const rows = [row('総合Lv', totalLevel)];
  for (const branch of branches.values()) {
    const {name, level, cap, isRace} = branch;
    const schedule = getV39GrowthSkillSchedule(unit, name, {race:isRace, level});
    const skills = schedule.map(skill => {
      const acquired = acquiredSkills.has(skill.name);
      return `<li class="${acquired ? 'v39-growth-skill-acquired' : 'v39-growth-skill-locked'}"><span>Lv${skill.level} ${escapeHtml(skill.name)}</span><small>${acquired ? '習得済み' : '未習得'}</small></li>`;
    }).join('');
    const source=catalogClasses?.get(name);
    const label=source?`${source.type}　${name}`:name;
    const value=source?`${level}${source.range?`（${source.range}）`:""}`:Number.isFinite(cap)?`${level} / ${cap}`:level;
    rows.push(`<details class="v39-growth-branch" data-v39-growth-class="${escapeHtml(name)}" name="${group}"${name===openClassName?' open':''}><summary class="v39-char-growth-row"><span>${escapeHtml(label)}</span><b>Lv${escapeHtml(value)}</b></summary><div class="v39-growth-skills">${skills ? `<ul>${skills}</ul>` : '習得スキルなし'}</div></details>`);
  }
  if(catalogClasses)for(const [name,source] of catalogClasses){
    if(!branches.has(name)&&source.range)rows.push(row(`${source.type}　${name}`,`未取得（Lv${source.range}）`));
  }
  if (unit?.fusionGrowth) {
    rows.push(row('合体・基礎EXP', `${Number(unit.fusionGrowth.baseExp || 0).toFixed(1)} / ${unit.fusionGrowth.baseNeed}`));
    for (const [name, exp] of Object.entries(unit.fusionGrowth.classExp || {})) rows.push(row(`${name} EXP`, Number(exp).toFixed(1)));
  }
  return `<div class="v39-char-growth-list">${rows.join('')}</div>`;
}

export function renderV39UnitAchievements(unit){
  const number=value=>Math.max(0,Math.floor(Number(value)||0));
  const values=unit?.achievements||{};
  const rows=V39_UNIT_ACHIEVEMENT_FIELDS.map(row=>`<div class="v39-char-growth-row"><span>${escapeHtml(row.label)}</span><b>${row.connected?`${number(values[row.key])}${row.unit}`:'未接続'}</b></div>`).join('');
  return `<div class="v39-char-growth-list">${rows}</div>
    <p class="v39-char-note">記録開始後の累計です。転職・転生でリセットしません。過去の行動は遡って集計しません。</p>
    <details class="v39-char-note"><summary>集計ルール</summary><p>攻撃は範囲・連撃も1行動で1回。反撃も含みます。暗殺は系統「暗殺」の使用時に1回（撃破不要）。クリティカルは敵への物理攻撃で成立したヒット数です。治療は他者の実HP回復を対象ごとに記録。自己・自然回復は除外。状態異常解除の統合は未接続です。調査は完了したマス数、移動は実際に歩いた距離（転移・強制移動を除外）。強敵は自分以上のLvです。仲間を守る回数は、効果「守護」を自分以外の味方に使った対象数です。</p><p>破壊内訳：地形 ${number(values.terrain)} / 壁・結界 ${number(values.walls)} / 施設 未接続。土地/壁は壊れた時だけ記録します。</p><p>状態異常・施設破壊、クラス取得条件への使用は未接続です。</p></details>`;
}

export function renderV39UnitConditions(unit,{interactive=false,state:providedState}={}){
  const state=providedState===undefined
    ? globalThis.window?.getV39GameState?.({includeWorlds:false})
    : providedState;
  const buffs=[],debuffs=[],bleed=describeV39Bleeding(unit);
  const turn=Number(state?.timeline?.turnNumber)||1;
  const remaining=expires=>expires?'残り'+Math.max(0,Number(expires)-turn)+'T':'期限なし';
  const active=expires=>!expires||Number(expires)>turn;
  const durationLabel=(effect)=>{
    if(effect.sustained)return '持続';
    if(!effect.expiresAtTurn)return '';
    const left=remainingV39Turns(effect.expiresAtTurn,turn);
    const skill=effect.skillRow||(!effect.durationTurns&&effect.skillName
      ? getGameDataRows('スキル一覧').find(row=>row.名前===effect.skillName)
        || (unit?.testOnly?getV39TestSkillRows().find(row=>row.名前===effect.skillName):null)
      : null);
    const total=effect.durationTurns||parseV39TurnCount(skill?.効果時間)||(effect.stackGroup==='oneTurn'?1:0);
    return total>=left&&total>0?`${left}/${total}`:remaining(effect.expiresAtTurn);
  };
  const counterHoldTurns=normalizeV39SkillCounterHoldTurns(state?.gameSettings?.skillCounterHoldTurns ?? globalThis.window?.getV39GameSettings?.()?.skillCounterHoldTurns);
  for(const {name,count,remainingTurns} of describeV39SkillCounters(unit,counterHoldTurns)){
    if(Number(count)>0)buffs.push([`${name}カウンター`,`${count} / ${remainingTurns===null?'期限なし':`残り${remainingTurns}T`}`]);
  }
  const spatialPercent=resolveV39SpatialDistortionPercent(unit,state);
  if(spatialPercent!==null)(spatialPercent>100?buffs:debuffs).push([`空間歪曲 ${spatialPercent}%`,`移動AP・射程 ${spatialPercent}%`]);
  if(unit?.knockedDown)debuffs.push(['転倒','起き上がり 20AP / 回避 -25%']);
  if(Number(unit?.gachaChargeEvasion?.expiresAtTurn)>turn){
    debuffs.push(['突撃後の回避低下',`回避 -${unit.gachaChargeEvasion.percent}% / 次ターン開始まで`]);
  }
  if(unit?.staggeredTurn===turn&&Number(unit.ap??unit.currentAp)<=0)debuffs.push(['怯み','AP 0']);
  for(const kind of V39_NUMERIC_STATUSES){
    const value=readV39NumericStatus(unit,kind);
    if(!value)continue;
    const detail=kind==='疲労'?`最大AP -${resolveV39FatigueApLoss(unit)}`:kind==='麻痺'?`AP -${value}`:`感知・命中 -${value}`;
    debuffs.push([kind,`${value} / ${detail}`]);
  }
  const frenzyCondition=resolveV39PassiveStatusCondition(unit,'狂乱');
  const frenzyTurns=Math.max(0,Number(unit?.controlStatuses?.狂乱?.expiresAtTurn??0)-turn);
  if(frenzyCondition||frenzyTurns){
    const sources=[frenzyCondition,frenzyTurns?`残り${frenzyTurns}T`:''].filter(Boolean);
    debuffs.push(['狂乱',`${sources.join('・')} / 攻撃・速度+10% 命中−15% 物理・魔法軽減+10 自動追跡・攻撃 魔法・回復・支援不可`]);
  }
  for(const [kind,effect] of Object.entries(unit?.controlStatuses||{})){
    if(kind==='狂乱')continue;
    if(kind==='凍結'){
      debuffs.push([kind,`凍結値 ${effect.value} / 自然減少 10/T`]);
      continue;
    }
    const turns=Math.max(0,Number(effect.expiresAtTurn)-turn);
    const penalty=kind==='恐怖'&&turns?' / 付与者への接近AP+50% 命中・精神−20%':'';
    if(turns||effect.value)debuffs.push([kind,`${turns?`残り${turns}T / `:''}蓄積 ${effect.value}/100${penalty}`]);
  }
  for(const [bucket,label]of [['abilityDamage','能力ダメージ'],['abilityCurses','呪い'],['abilityPoison','毒による低下']])for(const [key,value]of Object.entries(unit?.[bucket]||{}))if(Number(value)>0)debuffs.push([label+'：'+key,'-'+value]);
  for(const kind of ['毒','燃焼']){
    const doses=(unit?.periodicDamage||[]).filter(effect=>effect.kind===kind&&effect.remainingTurns>0);
    if(!doses.length)continue;
    const receiver=kind==='毒'?resolveV39CurrentUnitAbilities(unit,{state}):unit;
    const nextDamage=Math.round(doses.reduce((sum,e)=>sum+resolveV39PeriodicDamage(e,receiver),0));
    const turns=Math.max(...doses.map(e=>e.remainingTurns));
    const stacks=doses.length>1?` / ${doses.length}件重複`:'';
    debuffs.push([kind,`次回 約${nextDamage}ダメージ / 残り${turns}T${stacks}`]);
  }
  const hold=inspectV39Restraint(unit),holdPenalty=getV39RestraintPenalty(unit,state);
  if(hold.value)debuffs.push(['拘束',hold.value+' / '+hold.cap+'（段階'+hold.stage+'） / 自然抵抗 '+resolveV39RestraintRecovery(resolveV39UnitAbilityDisplay(unit,{state}).current.status)+'/T']);
  if(holdPenalty)debuffs.push(['命中・速度','-'+Math.round(holdPenalty*1000)/10+'%'+(unit.restraint?.grapplerId?' / 組み付かれ中':'' )]);
  if(bleed)debuffs.push(['出血',`蓄積 ${Math.round(bleed.value)} / 次回 約${Math.round(bleed.damage)}ダメージ / 残り${bleed.remainingTurns}T`]);
  if(Number(unit?.guard)>0&&active(unit.guardExpiresAtTurn))buffs.push(['ガード',String(unit.guard),null,null,null,
    durationLabel({expiresAtTurn:unit.guardExpiresAtTurn,durationTurns:1})]);
  for(const [key,label]of [['shield','盾'],['barrier','障壁']]){
    const effect=unit?.[key];
    if(effect&&(key==='shield'||Number(effect.remaining)>0)&&active(effect.expiresAtTurn))buffs.push([effect.skillName||label,
      label+' '+effect.remaining+'/'+(effect.maximum??effect.remaining),null,null,null,durationLabel(effect)]);
  }
  if(unit?.guardedBy&&active(unit.guardedBy.expiresAtTurn)){
    const link=unit.guardedBy;
    const guardian=[...(state?.players||[]).flatMap(p=>p.factionState?.units||[]),...(state?.enemies||[]),...(state?.neutralVillages||[]).flatMap(v=>v.defenseUnits||[])].find(row=>row.id===link.guardianId);
    const map=globalThis.window?.__v39FieldRuntime?.mapData;
    const valid=guardian&&Number(guardian.hp??guardian.currentHp)>0&&(guardian.worldId||'surface')===(unit.worldId||'surface')
      &&getV39UnitFootprintDistance(unit,guardian,map,state)<=resolveAttackRange({射程:link.range},guardian,map);
    buffs.push(['守護',(guardian?.name||link.guardianId)+' / '+(valid?'有効':'無効（射程外・守護者不在）'),null,null,null,durationLabel(link)]);
  }
  const player=state?.players?.find(p=>p.factionState?.units?.some(row=>row.id===unit?.id));
  const rawEffects=player?.factionState?.combatRuntime?.activeEffectsByUnitId?.[unit?.id]||state?.enemyCombatRuntime?.activeEffectsByEnemyId?.[unit?.id]||[];
  const effects=rawEffects.filter(effect=>active(effect.expiresAtTurn));
  const canCancel=interactive&&player?.id===state?.activePlayerId&&!!player&&state?.timeline?.phase==='player'&&Number(unit?.hp??unit?.currentHp)>0;
  const weapon=getV39GeneratedWeapon(unit);
  if(weapon)buffs.push([weapon.name,`生成武器 / ${weapon.slot||'浮遊'}`,
    canCancel?'weapon':null,{AP消費:weapon.activationAp},weapon.name,'持続']);
  const maximum=applyV39ActiveCombatEffects({status:{},skillLevels:{},resistances:{}},effects.filter(effect=>!['oneTurn','transformation'].includes(effect.stackGroup)));
  const maxima={...maximum.status,...maximum.skillLevels,...maximum.resistances,装甲:(maximum.bodyWeaponLevels?.装甲??0)*V39_BODY_WEAPON_BALANCE.levelDivisor};
  for(const effect of effects){
    const stacked=['oneTurn','transformation'].includes(effect.stackGroup),positive=[],negative=[];
    const duration=durationLabel(effect);
    const enhancements=bodyEnhancementEntries(effect.skillRow);
    if(enhancements.length){
      const values=enhancements.map(([key,value])=>`${key==='射程補正'?'射程':key}${/^[+-]/.test(value)?'':'+'}${value}`);
      positive.push({label:`${effect.skillRow.攻撃手段}：${values.join(' ')}`,applied:true});
    }
    if(effect.skillRow?.攻撃手段==='武器'&&Number(effect.skillRow?.物理)>0){
      const amount=Number(effect.skillRow.物理)*(1+(Number(effect.judgeValue)||0)/100);
      positive.push({label:'武器攻撃時 物理+'+(Math.round(amount*10)/10),applied:true});
    }
    for(const [name,value]of Object.entries(effect.modifiers||{})){
      if(!Number(value))continue;
      const applied=stacked||Number(value)===Number(maxima[name]);
      const label=name+(Number(value)>0?'+':'')+value;
      (Number(value)>0?positive:negative).push({label,applied});
    }
    if(positive.length||effect.sustained){
      const owned=canCancel&&player.factionState.units.some(row=>row.id===(effect.sustainOwnerId||unit.id));
      buffs.push([effect.skillName||'継続強化',positive,effect.sustained&&owned?rawEffects.indexOf(effect):null,effect.skillRow,effect.skillName,duration]);
    }
    if(negative.length)debuffs.push([effect.skillName||'継続弱体',negative,null,null,null,duration]);
  }
  const section=(title,rows)=>renderV39DetailSection(title,rows.length?rows.map(([name,value,key,skill,skillName,duration])=>{
    const values=Array.isArray(value)?value.map(({label,applied})=>
      `<span class="v39-effect-value ${applied?'is-applied':'is-waiting'}" aria-label="${escapeHtml(label)} ${applied?'適用中':'待機中'}">${escapeHtml(label)}</span>`).join(''):escapeHtml(value);
    const content=`<small class="v39-status-effect-duration"${duration?'':' aria-hidden="true"'}>${escapeHtml(duration)}</small>
      <span class="v39-status-effect-body"><strong>${escapeHtml(name)}</strong>${values?`<span class="v39-status-effect-values">${values}</span>`:''}</span>`;
    const rowClass='v39-status-effect-row';
    if(key==null)return `<div class="${rowClass}">${content}</div>`;
    const {ap,hp}=v39SustainCost(skill);
    return `<details class="v39-sustained-effect" data-v39-detail-section="sustain-${escapeHtml(key)}-${escapeHtml(skillName)}">
      <summary class="${rowClass}">${content}</summary>
      <div>維持 AP ${ap}/T${hp?` / HP ${hp}/T`:''}
        <button type="button" data-v39-sustain-key="${escapeHtml(key)}" data-v39-sustain-unit="${escapeHtml(unit.id)}" data-v39-sustain-cancel="${escapeHtml(skillName)}">解除</button>
      </div></details>`;
  }).join(''):'<div class="squad-empty">なし</div>',{empty:!rows.length});
  return section('強化・保護',buffs)+section('状態異常・弱体',debuffs);
}

export function renderV39UnitAbility(unit, { mapData, state, fieldIds = false, compareUnit, showMaxHp = false, showMaxAp = false, hideIdentity = false, compactStats=hideIdentity, statusOnly = false, interactive = false, renderStatusGrid, statusAction } = {}) {
  const {current:adjusted,baseline,deltas}=resolveV39UnitAbilityDisplay(unit,{mapData,state,compareUnit});
  const deltaLabel=compareUnit?"合成前との差":"一時補正";
  const baselineWeather=resolveV39UnitWeatherMovement(baseline,mapData);
  const weatherMovement=resolveV39UnitWeatherMovement(adjusted,mapData);
  const id = value => fieldIds ? ` id="${value}"` : "";
  const valueHtml=(value,delta=0,fieldId='')=>{
    const amount=Math.round(Number(delta||0)*10)/10;
    const annotation=amount?(amount>0?'+':'')+amount:'';
    return '<span class="v39-ability-value"><b'+(fieldId?id(fieldId):'')+'>'+escapeHtml(value)+'</b>'+(annotation?'<small class="v39-ability-delta '+(amount>0?'is-up':'is-down')+'" aria-label="'+deltaLabel+' '+escapeHtml(annotation)+'">'+escapeHtml(annotation)+'</small>':'')+'</span>';
  };
  const fields=compactStats?STATUS_FIELDS.filter(([,key])=>key!=='APP'&&key!=='飛行')
    :[...(showMaxHp?[["最大HP","HP"]]:[]),...(showMaxAp?[["最大AP","AP"]]:[]),...STATUS_FIELDS];
  const stats = fields.map(([label, key, fieldId]) => {
    const raw = key==='HP'?adjusted?.maxHp??adjusted?.status?.HP
      :key==='AP'?resolveV39MaxAp(unit,unit?.maxAp??unit?.apMax??100)
      :key==='移動'&&(weatherMovement.movementReduction>0||weatherMovement.flightReduction>0||weatherMovement.coldWaveLoss>0||weatherMovement.gravityMovementLoss>0)?Math.max(0,Math.floor(weatherMovement.movement))
      :key==='飛行'&&(weatherMovement.flightReduction>0||weatherMovement.stormFlightLoss>0||weatherMovement.coldWaveLoss>0||weatherMovement.gravityFlightBlocked)?Math.round(weatherMovement.flight*10)/10
      :key === "移動"
      ? adjusted?.status?.移動 ?? adjusted?.movement ?? unit?.move ?? unit?.moveRange ?? unit?.移動
      : key === "飛行" ? adjusted?.skillLevels?.飛行 ?? adjusted?.status?.飛行 ?? unit?.飛行 ?? 0
      : adjusted?.status?.[key] ?? unit?.[key];
    const value=Number.isFinite(Number(raw))?Number(raw):'-';
    let delta=key==='飛行'?deltas.skillLevels?.飛行??deltas.status?.飛行:deltas.status?.[key];
    if(key==='移動'&&(weatherMovement.movementReduction>0||weatherMovement.flightReduction>0||weatherMovement.coldWaveLoss>0||weatherMovement.gravityMovementLoss>0))delta=Number(raw)-Math.max(0,Math.floor(baselineWeather.movement));
    if(key==='飛行'&&(weatherMovement.flightReduction>0||weatherMovement.stormFlightLoss>0||weatherMovement.coldWaveLoss>0||weatherMovement.gravityFlightBlocked))delta=Number(raw)-Math.round(baselineWeather.flight*10)/10;
    if(compareUnit&&key==='HP')delta=Number(raw)-Number(baseline.maxHp??baseline.status?.HP);
    if(compareUnit&&key==='移動')delta=Number(raw)-Number(baseline.status?.移動??baseline.movement??baseline.move??baseline.moveRange??baseline.移動);
    const cityBonus=Number(adjusted?.cityAuraDeltas?.status?.[key])||0;
    return `<div class="detail-stat"${cityBonus?` title="都市常時 ${cityBonus>0?'+':''}${cityBonus}"`:''}><span>${label}</span>${valueHtml(value,delta,fieldId)}</div>`;
  }).join("");
  const level=Math.max(1,Math.floor(Number(unit?.level??unit?.lv??unit?.Lv)||1));
  const identity=unit&&!hideIdentity?`<div class="v39-unit-lineage v39-unit-lineage-pair"><span>種族：${escapeHtml(unit.race||'-')}</span><span>クラス：${escapeHtml(unit.className||'-')}</span><span>体分類：${escapeHtml(adjusted.bodyType)}</span></div>`:'';
  const aura=!hideIdentity&&adjusted?.cityAuraSkillNames?.length?`<div class="v39-unit-lineage">都市常時：${escapeHtml(adjusted.cityAuraSkillNames.join(' / '))}</div>`:'';
  const art=unit&&!hideIdentity&&!statusOnly?resolveUnitArtwork(unit):null;
  const frame=art?.sheetFrame;
  const bodyStyle=art?.src?`background-image:url(&quot;${escapeHtml(art.src)}&quot;);${frame?`background-size:${frame.columns*100}% ${frame.rows*100}%;background-position:${frame.column/Math.max(1,frame.columns-1)*100}% ${frame.row/Math.max(1,frame.rows-1)*100}%`:'background-size:contain;background-position:center'}`:'';
  const auraPortrait=renderV39AuraPortrait(unit,art,bodyStyle);
  const portrait=auraPortrait?`<span class="v39-unit-detail-aura v39-aura-composite" style="${art.flipX?'scale:-1 1':''}" aria-hidden="true">${auraPortrait}</span>`:'';
  const grid=`<div class="squad-detail-stats v39-char-status-grid">${stats}</div>`;
  const status=renderV39DetailSection(unit&&!hideIdentity?`ステータス Lv${level}`:'ステータス', `${portrait}${identity}${aura}${renderStatusGrid?.(grid)??grid}`,{action:statusAction});
  if (statusOnly) return status;
  const skills = Object.entries(adjusted?.skillLevels || {})
    .filter(([key, value]) => key !== "飛行" && Number.isFinite(Number(value)) && Number(value) !== 0)
    .map(([name, value]) => `<div class="proficiency-item"><span>${escapeHtml(name)}</span>${valueHtml(Number(value),deltas.skillLevels?.[name])}</div>`).join("");
  const resistances = RESISTANCE_FIELDS.flatMap(key => {
    const value = Number(adjusted?.resistances?.[key]);
    if (!Number.isFinite(value) || value === 0) return [];
    const icon = getResistanceIconSrc(key);
    const current = formatResistanceValue(value);
    const delta = Number(deltas.resistances?.[key]) || 0;
    const detail = delta ? `基礎 ${formatResistanceValue(baseline.resistances?.[key] ?? 0)} / ${deltaLabel} ${formatResistanceValue(delta)}` : '';
    return [`<button type="button" class="v39-resistance-indicator ${resistanceValueTone(value)}" data-v39-resistance-label="${escapeHtml(key)}"${detail?` data-v39-resistance-detail="${escapeHtml(detail)}"`:''} aria-label="${escapeHtml(key)} ${escapeHtml(current)}">
      ${icon ? `<img src="${escapeHtml(icon)}" alt="" aria-hidden="true" class="v39-resistance-icon">` : '<span class="v39-resistance-icon-fallback" aria-hidden="true">?</span>'}
      <span class="v39-resistance-name">${escapeHtml(key)}</span><b>${escapeHtml(current)}</b></button>`];
  }).join("");
  const empty = message => `<div class="squad-empty">${message}</div>`;
  const bodyLevels=adjusted?.bodyWeaponLevels??unit?.derivedCharacter?.bodyWeaponLevels??{};
  const bodyStats=unit?BODY_FIELDS.flatMap(name=>{
    const value=Math.round((Number(bodyLevels[name])||0)*V39_BODY_WEAPON_BALANCE.levelDivisor*10)/10;
    const before=Number((baseline?.bodyWeaponLevels??baseline?.derivedCharacter?.bodyWeaponLevels)?.[name]??0)*V39_BODY_WEAPON_BALANCE.levelDivisor;
    return value===0?[]:[`<div class="detail-stat"><span>${name}</span>${valueHtml(value,value-before)}</div>`];
  }).join(''):'';
  return status
    + (bodyStats?renderV39DetailSection('肉体',`<div class="squad-detail-stats v39-char-status-grid">${bodyStats}</div>`):'')
    + renderV39DetailSection("技能", `<div class="proficiency-grid"${id("detailProficiencyList")}>${skills || empty("技能データなし")}</div>`,{empty:!skills})
    + renderV39DetailSection("軽減・耐性", `<div class="v39-resistance-grid"${id("detailResistanceList")}>${resistances || empty("軽減・耐性データなし")}</div>`,{empty:!resistances})
    + renderV39UnitConditions(unit,{interactive,state});
}

export function updateV39UnitAbility(host, unit, options) {
  if (!host) return;
  const markup = renderV39UnitAbility(unit, options);
  if (host.__v39AbilityMarkup === markup) return;
  const openStates = new Map(Array.from(host.querySelectorAll("details[data-v39-detail-section]:not([data-v39-empty-section])"),
    section => [section.dataset.v39DetailSection,section.open]));
  host.innerHTML = markup;
  host.__v39AbilityMarkup = markup;
  for (const section of host.querySelectorAll("details")) {
    if (!section.hasAttribute("data-v39-empty-section") && openStates.has(section.dataset.v39DetailSection)) section.open = openStates.get(section.dataset.v39DetailSection);
  }
}
