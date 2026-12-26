import {resolveV39SkillCooldownTurns} from "../../lib/v39-turn-timing.js";
import {v39OpeningAp} from "../../lib/v39-casting-rules.js";

// 使用可否は各戦闘の判定に従い、複数の理由があればターン制限を先に表示する。
export function skillBlockLabel(row,remaining,unit,cost,releaseCast) {
  if(row?.行動==="Q"&&unit?.attackPreparations?.some(q=>q.名前===row.名前))return "発動中";
  if(remaining>0)return resolveV39SkillCooldownTurns(row)>1?`残り${remaining}T`:"使用済";
  if(row&&!releaseCast&&Number(unit?.ap??unit?.currentAp??0)<v39OpeningAp(unit,cost))return "AP不足";
  return "条件不足";
}

export function readV39SkillSelection(target,selectedAttackName="") {
  const card=target?.closest?.("[data-v39-technique-name],[data-v39-character-skill]");
  if(!card)return null;
  const name=card.dataset.v39TechniqueName??card.dataset.v39CharacterSkill;
  const attackName=card.dataset.v39AttackName||"";
  return {card,name,attackName,wasSelected:Boolean(attackName)&&attackName===selectedAttackName};
}
