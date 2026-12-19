import {isSoulClass} from "./v39-soul-classes.js";
import defaults from '../../../config/v39-fusion-defaults.json';

export const V39_FUSION_MATERIAL_GROUPS = defaults.materialGroups || {};
const materialCategories = new Set(['動物','蟲','魔獣','魔蟲','傀儡','生物']);
const kinds = new Map([['分類','category'],['職業系統','profession'],['素養','trait'],['結果名','result']]);

function expression(text,depth=0){
  text=text.trim();
  if(!text||depth>12)return null;
  if(!text.startsWith('(')){
    if(/[()&/]/u.test(text))return null;
    const parts=text.split(/[:：]/u);
    const name=parts.at(-1).trim();
    if(!name||parts.length>2)return null;
    if(parts.length===1)return {kind:name==='死体'?'corpse':'class',name};
    const kind=kinds.get(parts[0]);
    if(!kind||kind==='category'&&!materialCategories.has(name))return null;
    return {kind,name};
  }
  if(!text.endsWith(')'))return null;
  const body=text.slice(1,-1),terms=[];
  let start=0,balance=0,op='';
  for(let i=0;i<body.length;i++){
    const char=body[i];
    if(char==='(')balance++;
    else if(char===')')balance--;
    else if(!balance&&(char==='/'||char==='&')){
      if(op&&op!==char)return null;
      op=char;
      terms.push(expression(body.slice(start,i),depth+1));
      start=i+1;
    }
    if(balance<0)return null;
  }
  terms.push(expression(body.slice(start),depth+1));
  if(balance||!op||terms.some(term=>!term))return null;
  return {kind:op==='/'?'any':'all',terms};
}

function parseMaterial(token) {
  const match=/^([^\[\]]+?)_([1-9]\d*)((?:\[[^\[\]]+\])*)$/u.exec(token.trim());
  if(!match)return null;
  const [,source,amount,suffix]=match,node=expression(source),count=Number(amount);
  if(!node||!Number.isSafeInteger(count))return null;
  const row={name:source.trim(),count};
  if(node.kind==='category'){row.category=node.name;row.name=node.name;}
  if(node.kind!=='class'&&node.kind!=='category')row.condition=node;
  for(const [,clause] of suffix.matchAll(/\[([^\]]+)\]/gu)){
    if(clause==='異種'){
      if(row.distinct||node.kind!=='any'||count<2)return null;
      row.distinct=true;
      continue;
    }
    const limit=/^(総合Lv|クラスLv|Tier)\s*>=\s*([1-9]\d*)$/u.exec(clause);
    if(!limit||!Number.isSafeInteger(Number(limit[2])))return null;
    const field={総合Lv:'minLevel',クラスLv:'minClassLevel',Tier:'minTier'}[limit[1]];
    if(row[field])return null;
    row[field]=Number(limit[2]);
  }
  return row;
}

// A slash inside (A/B)_1 is a single slot. Only slashes outside a slot
// separate recipes; preserve complete groups when combining alternatives.
export function expandV39FusionRoutes(value){
  function split(text,separators){
    const parts=[];
    let start=0,depth=0;
    for(let i=0;i<text.length;i++){
      const char=text[i];
      if(char==='(')depth++;
      else if(char===')')depth--;
      else if(!depth&&separators.includes(char)){
        parts.push(text.slice(start,i).trim());
        start=i+1;
      }
      if(depth<0||depth>12)return [];
    }
    parts.push(text.slice(start).trim());
    return depth||parts.includes('')?[]:parts;
  }
  function expand(text){
    const choices=split(text,'/');
    if(!choices.length)return [];
    if(choices.length>1){
      const routes=[];
      for(const choice of choices){
        const group=expand(choice);
        if(!group.length||routes.length+group.length>128)return [];
        routes.push(...group);
      }
      return routes;
    }
    const slots=split(text,',、，\n');
    if(!slots.length)return [];
    if(slots.length>1){
      let routes=[''];
      for(const slot of slots){
        const group=expand(slot);
        if(!group.length||routes.length*group.length>128)return [];
        routes=routes.flatMap(prefix=>group.map(item=>prefix?prefix+','+item:item));
      }
      return routes;
    }
    if(text.startsWith('(')&&text.endsWith(')'))return expand(text.slice(1,-1).trim());
    return [text];
  }
  return [...new Set(expand(String(value??'').trim().replace(/<br\s*\/?>\s*$/i,'')))];
}

export function parseV39FusionMaterials(value) {
  return String(value??'').replace(/<br\s*\/?>(?:\s*)$/i,'').split(/[,、\n]/)
    .map(token=>token.trim()).filter(Boolean).map(parseMaterial);
}

export function describeV39FusionMaterial(requirement) {
  const {name,category,minLevel,minClassLevel,minTier,distinct}=requirement;
  const limits=[minLevel&&'総合Lv'+minLevel+'以上',minClassLevel&&'クラスLv'+minClassLevel+'以上',
    minTier&&'Tier'+minTier+'以上',distinct&&'異種'].filter(Boolean);
  return (category?'分類:'+category:name)+(limits.length?'（'+limits.join('・')+'）':'');
}

export function matchesV39FusionMaterialCategory(row,category,baseRow) {
  if (isSoulClass(row?.名前) && (category==='魔獣'||category==='魔蟲')) {
    const baseKinds=String(baseRow?.種類??'').split('/').map(kind=>kind.trim());
    return Number(row.Tier??row.Tire)>=2 && baseKinds.includes(category==='魔獣'?'動物':'蟲');
  }
  const kinds=String(row?.種類??'').split('/').map(kind=>kind.trim());
  if (kinds.includes(category)) return true;
  const tier=Number(row?.Tier??row?.Tire);
  return tier>=2 && (category==='魔獣'&&kinds.includes('動物') || category==='魔蟲'&&kinds.includes('蟲'));
}

export function isV39ElementalMaterialFamily(name) {
  return /^(?:フレイム|ウォーター|エア|アース)エレメンタル$/u.test(name);
}

export function matchesV39ElementalMaterialFamily(candidate,name) {
  return ['','アーク','グレーター','エルダー'].some(prefix=>candidate===prefix+name);
}
export function resolveV39FusionRequirementNames(name) {
  return V39_FUSION_MATERIAL_GROUPS[name] || [name];
}
