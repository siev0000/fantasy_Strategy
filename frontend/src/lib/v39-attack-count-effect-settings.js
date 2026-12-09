const STORAGE_KEY="v39-attack-count-effects-v1";
let settings;

export function v39AttackEffectMethod(method){
  const name=String(method??"").trim();
  return name==="吐息"?"ブレス":name;
}

function loadSettings(){
  if(settings)return settings;
  try {
    const value=JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY)??"{}");
    settings=value&&typeof value==="object"&&!Array.isArray(value)?value:{};
  }catch{settings={};}
  return settings;
}

export function getV39AttackCountEffect(method,count){
  const key=JSON.stringify([v39AttackEffectMethod(method),Number(count)]);
  const value=loadSettings()[key];
  return typeof value==="string"?value:"";
}

export function setV39AttackCountEffect(method,count,name){
  const type=v39AttackEffectMethod(method);
  if(!type||!Number.isSafeInteger(count)||count<1)return false;
  const next={...loadSettings()};
  const key=JSON.stringify([type,count]);
  if(name)next[key]=name;
  else delete next[key];
  try {
    globalThis.localStorage.setItem(STORAGE_KEY,JSON.stringify(next));
    settings=next;
    return true;
  }catch{return false;}
}
