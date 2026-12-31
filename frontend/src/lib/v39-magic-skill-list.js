import {hasAttackMethod} from "./v39-attack-methods.js";
import {getGameDataRows} from "./game-data-registry.js";

// Empty filter = all values, including skills without a Rank or school.
export const magicFilterValue=value=>String(value??"").trim()||"未設定";

export function getV39MagicSkillRows({name="",rank="",school=""}={},rows=getGameDataRows("スキル一覧")){
  const query=name.trim().normalize("NFKC").toLowerCase();
  return rows.filter(row=>row.行動==="A"&&!row.未完成&&hasAttackMethod(row,"魔法")
    &&(!rank||magicFilterValue(row.Rank)===String(rank))
    &&(!school||magicFilterValue(row.系統)===school)
    &&(!query||row.名前.normalize("NFKC").toLowerCase().includes(query)));
}
