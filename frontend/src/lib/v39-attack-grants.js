import {DAMAGE_TYPE_FIELDS,SKILL_STATE_KEYS} from "../constants/unitCommon.js";
import {resolveSkillAllPowerMultiplier,resolveSkillPowerScale} from "./skill-power.js";
import {V39_PASSIVE_STACK_PERCENT} from "./v39-gameplay-balance.js";

const damageKeys=new Set(DAMAGE_TYPE_FIELDS.filter(key=>key!=="毒"));
const stateKeys=new Set([...SKILL_STATE_KEYS,"毒","燃焼","体幹"]);
stateKeys.delete("精神");
// CSの多段表と同じ。部隊人数による回数増加は含めない。
const perHit=[1,.6,.45,.35,.3,.25,.22,.2];

export function collectAttackGrants(action,rows,unit){
  if(!rows.length||!action||action.行動&&action.行動!=="A"||["自身","自分","味方"].includes(action.対象))return [];
  // 同名PはgetV39PassiveRowsで除外済み。数値の威力と全威力は同じ枠で比較する。
  const items=[];
  const best=new Map();
  for(const row of rows){
    let scale=row.判定!=null||row.追加威力!=null?undefined:1;
    for(const [key,raw] of Object.entries(row)){
      const flat=key==="威力"||key==="全威力";
      const damage=damageKeys.has(key);
      if(!flat&&!damage&&!stateKeys.has(key)&&!(row.行動==="Q"&&key==="呪い"))continue;
      const base=Number(raw);
      if(!Number.isFinite(base)||!base)continue; // %は本体との合算後に一度だけ適用
      if(!flat&&!damage&&base<0)continue;
      // P自身の参照だけで成長させる。毒・体幹等の状態付与には掛けない。
      if(flat||damage)scale??=Math.max(0,resolveSkillPowerScale(row,unit).multiplier);
      const value=flat||damage?base*scale:base;
      const item={key,base,value,source:row.名前,damage,flat};
      items.push(item);
      const group=flat?"威力":key;
      if(value>(best.get(group)?.value??0))best.set(group,item);
    }
  }
  // 同値なら最初の1件を満額にする。計算途中では丸めない。
  for(const item of items){
    if(item.value<=0||best.get(item.flat?"威力":item.key)===item)continue;
    item.stackPercent=V39_PASSIVE_STACK_PERCENT;
    item.value*=item.stackPercent/100;
  }
  return items;
}

// 固定成分を本体威力の成長計算から分離。状態は既存の発動判定にも渡す。
export function applyAttackGrants(action,grants){
  if(!grants?.length)return action;
  const hits=Math.max(1,Math.floor(Number(action.__preparationBaseHits??action.攻撃回数)||1));
  const rate=(resolveSkillAllPowerMultiplier(action)??perHit[Math.min(hits,perHit.length)-1])
    *(action.__passivePowerMultiplier??1)*(action.gachaChargePowerMultiplier??1);
  const result={...action};
  let flatPower=0;
  const extras=new Map();
  for(const grant of grants){
    // 無属性の威力は本体の属性を継承し、従来どおり各Hitに加える。
    if(grant.flat||grant.value<0){
      flatPower+=grant.value;
      continue;
    }
    if(!grant.value)continue;
    const power=grant.value*rate;
    const part={...grant,power};
    const total=extras.get(grant.key);
    if(!total)extras.set(grant.key,part);
    else{
      // 耐性と状態付与の判定は同じ成分をまとめて1回。強化一覧とログには個別の値を残す。
      if(!total.parts)total.parts=[{...total}];
      total.parts.push(part);
      total.value+=part.value;
      total.power+=part.power;
    }
  }
  if(flatPower)result.__passiveFlatPower=flatPower;
  if(extras.size){
    result.__attackGrants=[...extras.values()];
    for(const item of result.__attackGrants){
      if(!item.damage&&item.key!=="呪い")result[item.key]=(Number(action[item.key])||0)+item.power;
    }
  }
  return result;
}

export function scaledStateWithGrant(row,key,base,multiplier){
  const fixed=row?.__attackGrants?.find(item=>item.key===key)?.power??0;
  return Math.max(0,base-fixed)*multiplier+fixed;
}

const icons={炎:"🔥",氷:"❄",雷:"⚡",毒:"☠",光:"☀",闇:"🌙",打撃:"✊",貫通:"➶",切断:"⚔"};
export const grantIcon=key=>icons[key]??key;
export const grantValue=value=>"+"+Number(value.toFixed(2));

// 障壁・ガード・防御は本体と付与分の合計に一度だけ適用する。
// 耐性適用後の比率で配分し、累計を丸めて各Hitの表示合計を実ダメージに合わせる。
export function hitGrantAmounts(grants,totalPower,damage){
  let sum=0,rounded=0;
  const amounts=[];
  for(const group of grants){
    for(const item of group.parts??[group]){
      if(!item.damage){amounts.push(item);continue;}
      const resistedPower=group.parts&&group.power>0?group.resistedPower*item.power/group.power:group.resistedPower;
      if(totalPower>0)sum+=resistedPower/totalPower*damage;
      const amount=Math.round(sum)-rounded;
      rounded+=amount;
      amounts.push({...item,resistedPower,amount});
    }
  }
  return amounts;
}

export function grantPopup(hit){
  if(!hit?.hit||!hit.grants?.length)return "";
  return [...new Set(hit.grants.map(item=>item.key))].map(grantIcon).join("")+" ";
}

export function formatGrantLog(entries){
  const lines=[];
  for(const entry of entries??[]){
    const totals=new Map();
    for(const hit of entry.hitResults??[]){
      if(!hit.hit||!hit.grants?.length)continue;
      let base=hit.damage;
      for(const item of hit.grants){
        const label=item.key+"（"+item.source+"）";
        if(item.damage){
          totals.set(label,(totals.get(label)??0)+item.amount);
          base-=item.amount;
        }else totals.set(label,"付与威力"+grantValue(item.power));
      }
      const type=entry.detail?.damageType??"本体";
      if(base>0)totals.set(type,(totals.get(type)??0)+base);
    }
    if(totals.size)lines.push([entry.targetName,...[...totals].map(([key,value])=>key+" "+value)].filter(Boolean).join("　"));
  }
  return lines.length?" / "+lines.join(" / "):"";
}
