import {enemyCatalogData} from './game-data-registry.js';
import {applyV39SizChangeToDerived,resolveV39Siz} from './v39-siz-status-rules.js';
import {resolveV39TransformationPassiveSiz} from './v39-passive-rules.js';
import {resolveV39BodyType} from './v39-body-types.js';

const text=value=>String(value??'').trim();
const positive=value=>Number.isFinite(Number(value))&&Number(value)>0?Number(value):null;

export function resolveV39FormAppearance(form,rows){
  if(!form||!Array.isArray(rows))return null;
  const matches=rows.filter(row=>text(row?.種族名)===form);
  if(matches.length!==1)return null;
  const fileName=text(matches[0].画像ファイル);
  const slotNumber=Number(matches[0].画像番号);
  return fileName&&Number.isInteger(slotNumber)&&slotNumber>=1&&slotNumber<=12
    ?{form,fileName,slotNumber}:null;
}

export function resolveV39TransformationSpec(skillRow={},rows=enemyCatalogData) {
  if(!['変身','竜化'].includes(text(skillRow.系統)))return null;
  const token=text(skillRow.効果).split(/[\s,:：;；/／|｜、]+/u).find(value=>value==='変身'||value.startsWith('変身_'));
  if(!token)return null;
  const form=token==='変身'?'':token.slice(3);
  const fileName=text(skillRow.変身画像ファイル);
  const slotNumber=Number(skillRow.変身画像番号);
  const appearance=form&&fileName&&Number.isInteger(slotNumber)&&slotNumber>=1&&slotNumber<=12
    ?{form,fileName,slotNumber}:resolveV39FormAppearance(form,rows);
  const fixed=positive(skillRow.変身SIZ);
  const multiplier=positive(skillRow.変身SIZ倍率);
  const sizeSpec=fixed&&multiplier?null:fixed?{mode:'fixed',value:fixed}:multiplier?{mode:'multiplier',value:multiplier}:null;
  return {form,appearance,sizeSpec,bodyType:resolveV39BodyType(skillRow.変身体分類)};
}

export function resolveV39TransformedSiz(baseSiz,sizeSpec){
  const raw=Number(baseSiz??100);
  const base=resolveV39Siz(baseSiz===''||!Number.isFinite(raw)?100:raw);
  const size=sizeSpec?.mode==='fixed'?positive(sizeSpec.value)||base
    :sizeSpec?.mode==='multiplier'?Math.round(base*(positive(sizeSpec.value)||1)):base;
  return resolveV39Siz(size);
}

export function resolveV39TransformationSizeBonus(unit,effect){
  if(!effect)return 0;
  return (Number(effect.modifiers?.SIZ)||0)+resolveV39TransformationPassiveSiz(unit,effect.system);
}

export function resolveV39TransformationMaxHp(baseMaxHp,baseSiz,sizeSpec,sizeBonus=0){
  if(!sizeSpec&&!sizeBonus)return Math.max(1,Math.round(Number(baseMaxHp)||1));
  const nextSiz=resolveV39TransformedSiz(baseSiz,sizeSpec)+sizeBonus;
  return applyV39SizChangeToDerived({HP:Math.max(1,Number(baseMaxHp)||1)}, {},baseSiz,nextSiz).status.HP;
}

export function scaleV39TransformationHp(unit,newMaxHp){
  const oldMax=Math.max(1,Number(unit?.maxHp)||Number(unit?.status?.HP)||1);
  const maxHp=Math.max(1,Math.round(Number(newMaxHp)||oldMax));
  const hp=Math.max(0,Math.min(maxHp,Math.round((Number(unit?.hp??unit?.currentHp)||0)*maxHp/oldMax)));
  return {...unit,maxHp,hp,currentHp:hp};
}

export function replaceV39TransformationEffect(effects,nextEffect){
  return [...(Array.isArray(effects)?effects:[]).filter(effect=>effect?.stackGroup!=='transformation'&&effect?.skillName!==nextEffect.skillName),nextEffect];
}

export function resolveV39ActiveTransformationEffect(unit,state) {
  if(!unit?.id||!state)return null;
  const turn=Number(state.timeline?.turnNumber)||0;
  const effects=(state.players||[]).map(player=>player.factionState?.combatRuntime?.activeEffectsByUnitId?.[unit.id])
    .find(Boolean)||state.enemyCombatRuntime?.activeEffectsByEnemyId?.[unit.id]||[];
  return effects.find(effect=>effect.stackGroup==='transformation'&&Number(effect.expiresAtTurn)>turn)||null;
}

export function resolveV39ActiveTransformationAppearance(unit,state){
  return resolveV39ActiveTransformationEffect(unit,state)?.appearance||null;
}

export function resolveV39TransformedUnitSiz(unit,state){
  const base=unit?.status?.SIZ??unit?.SIZ??100;
  const effect=resolveV39ActiveTransformationEffect(unit,state);
  return resolveV39Siz(resolveV39TransformedSiz(base,effect?.sizeSpec)+resolveV39TransformationSizeBonus(unit,effect));
}

