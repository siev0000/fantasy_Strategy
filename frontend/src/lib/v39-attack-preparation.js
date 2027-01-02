import {classPassive} from './v39-class-effects.js';
import {DAMAGE_TYPE_FIELDS,SKILL_STATE_KEYS,SKILL_LEVEL_FIELDS} from "../constants/unitCommon.js";
import {hasAttackMethod,matchesAttackMethod,isV39Shot} from "./v39-attack-methods.js";
import {collectAttackGrants} from "./v39-attack-grants.js";
import {getV39UnitTestSkillRows} from "./v39-test-skill-rules.js";
import {resolveV39AttackCountSpec,resolveV39SkillAttackCount} from "./v39-attack-count-rules.mjs";
import {abilityDamageTarget} from "./v39-ability-damage.js";
import {resolveV39ChargeSpec} from "./v39-charge-rules.js";

const grants=[...DAMAGE_TYPE_FIELDS,...SKILL_STATE_KEYS.filter(key=>key!=="精神"),"燃焼","体幹","呪い","威力","全威力"];
const modifiers=["命中","Cr率","Cr威力"];
const attackStats=["SIZ","攻撃","精神","耐性貫通","速度"];
const lossKeys=new Set(["攻撃","防御","魔力","精神","速度","命中","再生","移動","装甲","物理軽減","魔法軽減","遠隔軽減","Cr率耐性","Cr威力耐性",...SKILL_LEVEL_FIELDS]);
const lossEffects=new Set(["腐敗促進","凍える指先","壊死の傷痕","魂魄侵食","毒血付与"]);
const fields=[...grants,...modifiers,...attackStats,"射程補正","回復量低下",...[...lossKeys].map(key=>key+"ダメージ")];
const lossEntries=row=>Object.entries(row).filter(([key,value])=>key.endsWith("ダメージ")&&lossKeys.has(key.slice(0,-4))&&Number(value)>0);
const isLossEffect=(row,token)=>lossEffects.has(token)||token==="回復阻害"&&Number(row.回復量低下)>0
  ||token.endsWith("ダメージ")&&Number(row[token])>0&&lossKeys.has(token.slice(0,-4));
const percent=value=>/^[+-]?\d+(?:\.\d+)?[%％]$/u.test(value)?parseFloat(value):0;
const list=value=>String(value??"").split(/[\/／]/).map(part=>part.trim()).filter(Boolean);

// 旧出力では単独の配分100が実数のまま残った。再変換済みの補正はそのまま読む。
export function hasPendingPreparationAllocation(row){
  return row?.行動==="Q"&&Number(row.Tier)===2&&Number(row.AP消費)===20
    &&(Number(row.精神)===100||Number(row.射程補正)===100);
}

const areas=new Set(["単体","放射","扇","直線","前方","円","周囲","全体","ライン"]);
const attackEffects=new Set(["不意打ち","凍結","天使の祝福","浄化の波動","全浄化","吸血","ドレイン","恐怖","睡眠","APダメージ","組み付き","突撃","貫通","転倒","打ち倒し","燃焼","回復阻害","吹き飛ばし"]);
const effectName=token=>token.split("_")[0];
function addsSplash(row){
  if(row.炸裂方式)return row.炸裂方式==="加算";
  // 旧JSONは数値化で符号が落ちるため、同じ値の詳細記法に限って復元する。
  const old=String(row.詳細??"").match(/(?:^|\s)炸裂:?\+(\d+)(?=\s|$)/);
  return String(row.炸裂).startsWith("+")||!!old&&Number(old[1])===Number(row.炸裂);
}

// Qの攻撃手段・条件・判定は強化先を指定する。発動コマンド自身には継承しない。
export function preparationCommand(row){
  if(row?.行動!=="Q"||!row.名前||!Number.isInteger(Number(row.AP消費))||row.AP消費<=0
    ||hasPendingPreparationAllocation(row)
    ||row.対象&&!["自身","自分"].includes(row.対象)
    ||row.発動||row.未完成||Object.keys(row).some(key=>key.startsWith("条件")&&row[key]
      &&!["条件","条件範囲","条件系統","条件属性","条件効果"].includes(key)))return null;
  const effects=list(row.効果);
  if(effects.some(token=>!attackEffects.has(token)&&!isLossEffect(row,token)&&!abilityDamageTarget({効果:token})
      &&!/^ドレイン_\d+(?:\.\d+)?$/.test(token)&&!resolveV39ChargeSpec({効果:token}))
    ||row.範囲&&!areas.has(row.範囲)||row.炸裂!=null&&!(Number(row.炸裂)>0)
    ||resolveV39AttackCountSpec(row).kind==="unknown")return null;
  const loss=lossEntries(row).length||Number(row.回復量低下)>0;
  if(effects.some(token=>lossEffects.has(token))&&!loss)return null;
  const structural=row.攻撃回数||row.範囲||row.炸裂||effects.length||loss||Number(row.耐性貫通);
  if(!structural&&(!(Number(row.Tier)>0)||!fields.some(key=>Number(row[key]))&&!percent(row.威力)&&!percent(row.全威力)))return null;
  return {名前:row.名前,行動:"Q",対象:"自身",AP消費:Number(row.AP消費),CT:row.CT,preparation:row,
    ...(row.HP消費?{HP消費:row.HP消費,系統:row.系統}:{})};
}

export function preparationEffects(row,skill){
  const items=fields.flatMap(label=>{
    const raw=row[label],rate=percent(raw);
    if(!Number(raw)&&!rate)return [];
    const group=skill?.__attackGrants?.find(item=>item.key===label);
    const part=group?.parts?.find(item=>item.source===row.名前)??group;
    const n=rate||Number((part?.power??Number(raw)).toFixed(2));
    return [{label:label==="射程補正"?"射程":label,value:(n>0?"+":"")+n+(rate?"%":""),negative:n<0}];
  });
  const count=resolveV39AttackCountSpec(row);
  if(row.攻撃回数)items.push({label:"攻撃回数",value:({add:"+",multiply:"×",fixed:"="}[count.kind]??"")+count.value});
  if(row.範囲)items.push({label:"範囲",value:row.範囲});
  if(row.炸裂)items.push({label:"炸裂",value:(addsSplash(row)?"+":"=")+Number(row.炸裂)});
  if(row.効果)items.push({label:"効果",value:row.効果});
  return items;
}

export function preparationCommands(unit){
  const commands=new Map();
  for(const skill of [...(unit?.techniques??[]),...getV39UnitTestSkillRows(unit)]){
    let row=skill?.source??skill;
    if(row.名前==='転移空間接続（アークデヴィル）'&&classPassive(unit,'自在な空間'))row={...row,ST消費:0,射程補正:30};
    const command=preparationCommand(row);
    if(command&&!commands.has(command.名前))commands.set(command.名前,command);
  }
  return [...commands.values()];
}

export function clearAttackPreparations(unit){
  if(!unit?.attackPreparations)return unit;
  const {attackPreparations,...rest}=unit;
  return rest;
}

// すべて元の技・実際に使う武器で照合。別のQやPで増えた成分は判定に含めない。
export function isSpatialMelee(row){
  if(!row||isV39Shot(row)||Number(row.Rank)||row.攻撃タイプ==='魔法'||hasAttackMethod(row,'魔法')||['自身','味方','自分'].includes(row.対象))return false;
  return !!(row.装備攻撃||row.身体武器||matchesAttackMethod('肉体',row)||['武器','剣','槍','斧','斧槍','刀','槌','短剣'].includes(row.攻撃手段));
}
export function matchingPreparations(unit,action,base,weapon){
  if(!unit?.attackPreparations?.length||action.行動!=="A"||action.反撃||action.生成武器追撃
    ||action.__automaticAttack||["自分","自身","味方"].includes(action.対象)
    ||Number(unit.hp??unit.currentHp)<=0)return [];
  const hasAttribute=key=>Number(action[key])>0||Number(base?.[key])>0;
  const effects=list(action.効果).map(effect=>effect.split("_")[0]);
  if(effects.includes("設置")||effects.includes("ダメージ設置")
    ||!action.装備攻撃&&!base&&!grants.some(hasAttribute)&&!hasAttribute("精神攻撃"))return [];
  const systems=list(action.系統);
  const area=String(action.範囲??"").trim();
  const originalArea=["","-","なし","無し"].includes(area)?"単体":area;
  return unit.attackPreparations.filter(q=>
    (q.効果!=="毒血付与"||action.装備元?.generated&&action.装備元.系統==="血")
    &&(!q.攻撃手段||matchesAttackMethod(q.攻撃手段,action)||hasAttackMethod(q,"武器")&&weapon)
    &&(!q.条件||q.条件==="近接攻撃"&&isSpatialMelee(action)||q.条件==="空間接続中"&&unit.spatialConnection&&isSpatialMelee(action)||q.条件===action.名前||q.条件==="物理攻撃"&&["物理","打撃","切断","貫通","射撃"].some(hasAttribute))
    &&(!q.条件系統||systems.includes(q.条件系統)||hasAttribute(q.条件系統)
      ||q.条件系統==="貫通"&&isV39Shot(action))
    &&(!q.条件範囲||q.条件範囲===originalArea)
    &&(!q.条件属性||hasAttribute(q.条件属性))
    &&(!q.条件効果||effects.includes(q.条件効果)));
}

// 照合用の元データは変更せず、照準と命中時の処理に同じ形状・効果を渡す。
export function mergePreparationAction(action,rows){
  if(action.__preparationSource||!rows.some(q=>q.範囲||q.炸裂||q.効果))return action;
  const skill={...action,__preparationSource:action};
  const effects=list(action.効果);
  // 効果省略時の精神攻撃が元から持つ恐怖も、追加効果で消さない。
  if(!effects.length&&Number(action.精神攻撃)>0&&rows.some(q=>list(q.効果).some(token=>!isLossEffect(q,token))))effects.push("恐怖");
  const names=new Set(effects.map(effectName));
  for(const row of rows){
    if(row.範囲){
      skill.範囲=row.範囲;
      skill.__preparationArea=true;
    }
    if(row.炸裂)skill.炸裂=Number(row.炸裂)+(addsSplash(row)?Number(skill.炸裂||0):0);
    for(const token of list(row.効果)){
      if(isLossEffect(row,token)||names.has(effectName(token)))continue;
      names.add(effectName(token));
      effects.push(token);
    }
  }
  if(effects.length)skill.効果=effects.join("/");
  if(skill.範囲==="周囲"&&Number(skill.炸裂)>0&&rows.some(q=>q.炸裂))skill.__impactSplash=true;
  return skill;
}

export function applyPreparations(action,unit,rows){
  // 判定・追加威力・命中計算用のコピー。元ユニットや防御側には書き戻さない。
  const status={...unit.status};
  for(const key of attackStats){
    const bonus=rows.reduce((sum,row)=>sum+(Number(row[key])||0),0);
    if(bonus)status[key]=Math.max(0,(Number(status[key])||0)+bonus);
  }
  const attacker={...unit,status};
  const skill={...mergePreparationAction(action,rows)};
  const extras=[];
  let powerPercent=0;
  for(const row of rows){
    const losses=lossEntries(row);
    if(losses.length||Number(row.回復量低下)>0||row.効果時間&&row.効果){
      (skill.__preparationLosses??=[]).push({row,losses});
    }
    // 各Qは独立した発動。P同士の重複減衰には混ぜず、耐性・Hit補正は共通処理へ渡す。
    extras.push(...collectAttackGrants(action,[row],attacker));
    if(row.攻撃回数){
      // Qは既に算出した1Hitを繰り返す。元の技や付与分を増えたHit数で再分配しない。
      skill.__preparationBaseHits??=skill.攻撃回数??1;
      skill.攻撃回数=resolveV39SkillAttackCount(row,skill.攻撃回数);
    }
    for(const key of modifiers){
      const field=key==="命中"?"__preparationAccuracy":key;
      if(Number(row[key]))skill[field]=(Number(skill[field])||0)+Number(row[key]);
    }
    powerPercent+=percent(row.威力)+percent(row.全威力);
  }
  if(powerPercent)skill.__passivePowerMultiplier=(skill.__passivePowerMultiplier??1)*Math.max(0,1+powerPercent/100);
  return {skill,extras,attacker};
}
