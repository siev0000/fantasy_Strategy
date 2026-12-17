// レシピ合体専用の純粋な配分・継承選択検証。クラス分類・最低Lv・上限は正本から解決した呼出元が渡す。
// 現行の派生進化、経験値合成、抽選配分を変更しない。未配分中は確定不可。
export function createV39RecipeFusionAllocation({totalLevel,classes,levelsByClass,requireComplete=false}={}) {
  const fail=(reason)=>({ok:false,reason});
  if(!Number.isSafeInteger(totalLevel)||totalLevel<1||!Array.isArray(classes)||!classes.length)return fail('invalid-input');
  const rows=new Map();
  for(const entry of classes){
    const {name,min,max}=entry??{};
    if(typeof name!=='string'||!name.trim()||name.trim()!==name||rows.has(name)||!Number.isSafeInteger(min)||!Number.isSafeInteger(max)||min<0||max<min)return fail('invalid-class-bounds');
    rows.set(name,{name,min,max});
  }
  const minimum=[...rows.values()].reduce((sum,row)=>sum+row.min,0);
  const maximum=[...rows.values()].reduce((sum,row)=>sum+row.max,0);
  if(!Number.isSafeInteger(minimum)||!Number.isSafeInteger(maximum)||minimum>totalLevel)return fail('insufficient-level-budget');
  if(maximum<totalLevel)return fail('insufficient-class-capacity');
  if(levelsByClass!==undefined&&(levelsByClass===null||typeof levelsByClass!=='object'||Array.isArray(levelsByClass)))return fail('invalid-allocation');
  const entries=levelsByClass===undefined?[...rows.values()].map(row=>[row.name,row.min]):Object.entries(levelsByClass);
  if(entries.length!==rows.size||entries.some(([name,level])=>!rows.has(name)||!Number.isSafeInteger(level)||level<rows.get(name).min||level>rows.get(name).max))return fail('invalid-allocation');
  const used=entries.reduce((sum,[,level])=>sum+level,0);
  if(!Number.isSafeInteger(used)||used>totalLevel)return fail('excess-level-budget');
  const remaining=totalLevel-used;
  if(requireComplete&&remaining!==0)return fail('unallocated-level-budget');
  return {ok:true,totalLevel,minimum,used,remaining,complete:remaining===0,levelsByClass:Object.fromEntries(entries)};
}

export function changeV39RecipeFusionAllocation({totalLevel,classes,levelsByClass,name,delta}={}){
  const current=createV39RecipeFusionAllocation({totalLevel,classes,levelsByClass});
  if(!current.ok)return current;
  if(typeof name!=='string'||!Object.hasOwn(current.levelsByClass,name)||!Number.isSafeInteger(delta))return {ok:false,reason:'invalid-adjustment'};
  return createV39RecipeFusionAllocation({totalLevel,classes,levelsByClass:{...current.levelsByClass,[name]:current.levelsByClass[name]+delta}});
}

export function selectV39RecipeFusionInheritance({baseClasses,candidates,selectedNames}={}){
  const fail=reason=>({ok:false,reason});
  if(!Array.isArray(baseClasses)||!baseClasses.length||!Array.isArray(candidates)||!Array.isArray(selectedNames))return fail('invalid-selection');
  const valid=row=>typeof row?.name==='string'&&!!row.name.trim()&&row.name.trim()===row.name&&Array.isArray(row.groups)&&row.groups.every(g=>typeof g==='string'&&!!g.trim());
  if(!baseClasses.every(valid)||!candidates.every(valid))return fail('invalid-class');
  const base=new Set(baseClasses.map(row=>row.name)),available=new Map();
  if(base.size!==baseClasses.length)return fail('duplicate-base-class');
  for(const candidate of candidates){
    if(available.has(candidate.name)||base.has(candidate.name))return fail('duplicate-candidate');
    available.set(candidate.name,candidate);
  }
  const occupied=new Set(baseClasses.flatMap(row=>row.groups));
  const selected=new Set(),entries=[];
  for(const name of selectedNames){
    const candidate=available.get(name);
    if(!candidate||selected.has(name))return fail('invalid-selected-class');
    if(candidate.groups.some(group=>occupied.has(group)))return fail('exclusive-class-conflict');
    selected.add(name);
    candidate.groups.forEach(group=>occupied.add(group));
    entries.push(candidate);
  }
  return {ok:true,classes:[...baseClasses,...entries]};
}

// 最低必要Lvを確保してから余剰を均等配分する。上限到達後は残りのクラスに再配分。
export function autoV39RecipeFusionAllocation({totalLevel,classes}={}){
  const initial=createV39RecipeFusionAllocation({totalLevel,classes});
  if(!initial.ok)return initial;
  const levelsByClass={...initial.levelsByClass};
  let remaining=initial.remaining;
  // Distribute only the surplus; stable caller order breaks indivisible ties.
  while(remaining>0){
    const available=classes.filter(row=>levelsByClass[row.name]<row.max);
    if(!available.length)return {ok:false,reason:'insufficient-class-capacity'};
    const share=Math.max(1,Math.floor(remaining/available.length));
    for(const row of available){
      const gain=Math.min(share,row.max-levelsByClass[row.name],remaining);
      levelsByClass[row.name]+=gain;
      remaining-=gain;
      if(!remaining)break;
    }
  }
  return createV39RecipeFusionAllocation({totalLevel,classes,levelsByClass,requireComplete:true});
}
