import {hasAttackMethod} from "./v39-attack-methods.js";
// 旧データでは通常・拡散が同じ「放射」または「縦」。唾などの個別指定は範囲マスタに委ねる。
export function resolveV39BreathArea(row){
  if(!hasAttackMethod(row,"吐息")&&!hasAttackMethod(row,"ブレス"))return null;
  const name=String(row.名前??"");
  if(name.includes("唾"))return null;
  const area=String(row.範囲??"").trim();
  if(name.includes("拡散")||area==="扇")return "fan";
  if(["放射","縦","直線"].includes(area))return "line";
  return null;
}
