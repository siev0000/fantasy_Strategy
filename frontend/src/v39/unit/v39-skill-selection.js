export function readV39SkillSelection(target,selectedAttackName="") {
  const card=target?.closest?.("[data-v39-technique-name],[data-v39-character-skill]");
  if(!card)return null;
  const name=card.dataset.v39TechniqueName??card.dataset.v39CharacterSkill;
  const attackName=card.dataset.v39AttackName||"";
  return {card,name,attackName,wasSelected:Boolean(attackName)&&attackName===selectedAttackName};
}
