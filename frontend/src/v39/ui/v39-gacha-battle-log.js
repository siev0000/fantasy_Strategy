import {formatGrantLog} from '../../lib/v39-attack-grants.js';
import {resolveV39CombatPopup} from '../../lib/v39-combat-popup-rules.js';
import {resolveV39HitOutcome} from '../../lib/v39-combat-engine.js';

const popupText=p=>resolveV39CombatPopup(p.popupType,p.amount,p.popupLabel)?.text||p.popupLabel;

// 履歴には表示用の文字列だけを残し、戦闘オブジェクトは保存しない。
export function gachaBattleLog(detail,turn,actorName){
  const {skillName,apCost,summary,entries=[],actionResult={}}=detail;
  if(!skillName)return {message:`T${turn} ${summary}`,short:summary};
  const targets=entries.filter(e=>e.targetId!=null&&!e.popupType);
  const names=[...new Map(targets.map(e=>[e.targetId,e.targetName])).values()];
  const hits=targets.flatMap(e=>e.hitResults??[]);
  const landed=hits.filter(h=>h.hit);
  const damage=entries.reduce((sum,e)=>sum+Number(e.total??e.damage??0),0)+(actionResult.groundDamage||0);
  const effects=targets.flatMap(e=>e.statusPopups??[]);
  const applied=effects.find(p=>p.popupType!=='resisted');
  const resisted=effects.some(p=>p.popupType==='resisted');
  const guarded=hits.some(h=>h.guardAbsorbed>0||h.shieldAbsorbed>0||h.barrierAbsorbed>0);
  const critical=landed.some(h=>h.critical);
  const passives=new Set(targets.flatMap(e=>e.detail?.appliedPassiveSkillNames??[]));
  for(const hit of landed)for(const grant of hit.grants??[])if(grant.source)passives.add(grant.source);
  const count=names.length||actionResult.supportCount||0;
  const result=damage>0?`${damage}ダメージ`
    :targets.some(e=>e.illusionCheck)?targets.filter(e=>e.illusionCheck).map(e=>e.targetName+(e.illusionCheck.fooled?'：誤認':'：看破')).join('・')
    :actionResult.placed?'設置'
    :detail.castStarted?detail.castLabel||'詠唱開始'
    :detail.illusionReveal?'幻影に空振り・看破'
    :detail.obstruction?'遮断'
    :actionResult.support?actionResult.support
    :hits.length&&!landed.length?'回避'
    :applied?applied.popupType==='state'?applied.popupLabel+'付与':popupText(applied)
    :guarded?'0ダメージ'
    :resisted||targets.some(e=>e.hitResults?.some(h=>resolveV39HitOutcome(h,e.detail)==='耐性軽減'))?'耐性軽減'
    :hits.length?'命中':'';
  const short=[skillName,result,guarded?'🛡':'',critical?'💥':'',
    count>1?count+'体':hits.length>1&&landed.length>0?landed.length+'Hit':'',apCost!=null?'AP'+apCost:''].filter(Boolean).join('  ');
  const actor=detail.attackerName||actorName;
  const target=names.length>1?names.length+'体':names[0];
  const message=[`T${turn}`,actor,target?'→ '+target:''].filter(Boolean).join(' ');
  const lines=summary?[summary]:[];
  for(const entry of targets){
    const status=(entry.statusPopups??[]).map(popupText);
    const crits=(entry.hitResults??[]).flatMap((hit,i)=>hit.hit&&hit.critical?[i+1+'Hit目 💥クリティカル']:[]);
    const info=[entry.targetName,entry.total>0?entry.total+'ダメージ':'',...crits,...status].filter(Boolean);
    if(info.length>1)lines.push(info.join('　'));
    const grants=formatGrantLog([entry]);
    if(grants)lines.push(grants.slice(3));
    else if(entry.detail?.damageType&&entry.total>0)lines.push('主属性　'+entry.detail.damageType);
  }
  if(passives.size)lines.push('適用パッシブ　'+[...passives].join('、'));
  return {message,short,passiveCount:passives.size,lines};
}
