// Rows 1–2 are open fences, rows 3–4 solid walls. Old saves carry the skill name only.
const defenseMaterials=[
  [/植物|茨|蔦|つる|棘/,1],[/骨/,2],[/溶岩|マグマ/,4],[/氷|凍/,5],
  [/樹木|大木|丸太|樹皮|樹壁/,6],[/泥|粘土/,7],[/^石$|岩石|石壁|石柵|岩壁|岩柵/,3]
];
export function resolveV39GachaDefenseFrame({kind,name,material}){
  const index=defenseMaterials.find(([pattern])=>pattern.test(material||name||""))?.[1]??0;
  return index+(kind==="壁"?8:0);
}

function gachaBackgroundUrl(parts,baseUrl) {
  const base=baseUrl.endsWith("/")?baseUrl:baseUrl+"/";
  return base+"assets/images/background/"+parts.map(encodeURIComponent).join("/");
}

export function resolveV39GachaGroundSurfaceY(config,name) {
  const value=config.visuals?.[name]?.groundSurfaceY;
  return Number.isFinite(value)?Math.min(384,Math.max(0,value)):304;
}

// Screen coordinates. The battle log (if present) sits below bottom.
export const GACHA_GROUND_FRONT=1;
const GACHA_GROUND_BACK=.5;
export function gachaGroundLayout(bottom,tileHeight,stageHeight=0){
  // メッセージ欄を含めた地面を戦場の35%以内にし、足元の前後比は維持する。
  const depth=GACHA_GROUND_FRONT+GACHA_GROUND_BACK;
  // 低い画面でも地面のタップ領域を残す。
  // 戦場の高さが決まれば足元は固定。高さを持たない素材単体の計算は従来のマス基準。
  const unit=stageHeight>0?Math.max(Math.min(24,bottom),bottom-stageHeight*.65)/depth:tileHeight;
  const surfaceY=bottom-depth*unit;
  const footY=bottom-GACHA_GROUND_FRONT*unit;
  return {surfaceY,footY,back:footY-surfaceY,front:bottom-footY};
}

// Project a single field-space reference through the same camera as the units.
export function gachaSceneryLayout(view,reference,footY,shrine){
  const scale=view.tileHeight/reference.tileHeight;
  const x=view.offset-reference.offset*scale;
  const y=footY*(1-scale);
  const back=shrine?0:GACHA_GROUND_BACK*view.tileHeight;
  return {scale,x,y,back,surfaceY:footY-back};
}

export function resolveV39GachaGroundHeight(config,name,tileHeight,surfaceY=resolveV39GachaGroundSurfaceY(config,name)) {
  // The 384px source is rendered 4.8 tiles tall, so 80 source pixels equal one tile.
  return (384-surfaceY)/80*tileHeight;
}

export function gachaCloudTextures(baseUrl="/"){
  const cloud=type=>gachaBackgroundUrl(["scenery","altitude","sky",type+".webp"],baseUrl);
  return {clouds:cloud("流れ雲"),far:cloud("遠い雲")};
}

export function resolveV39GachaFieldArtwork(config,name,baseUrl="/") {
  const {terrain=name,terrainBackground="背景",terrainFormat="webp",terrainObject1Format,sharedBackground,skyLayers,atmosphere,object1,object2}=config.visuals?.[name]??{};
  // 屋外は全時間帯で空を透過した昼の遠景と地面パネルを使う。
  const outdoor=config.openSkyFields?.includes(name);
  const period=outdoor?"昼":config.period??"昼";
  const url=parts=>gachaBackgroundUrl(parts,baseUrl);
  const terrainLayer=(layer,format=terrainFormat)=>url(["terrain",period,`${terrain}_${layer}.${format}`]);
  const groundPanels=period==="昼"&&config.names?.includes(name)
    ?Array.from("ACBDBADC",id=>terrainLayer((terrain==="平地"?"草原":"地面")+id,"webp")):null;
  const sceneryLayer=selection=>{
    if(!selection)return null;
    const parts=selection.split("/");
    const filename=parts.pop();
    return url(["scenery",...parts,`${filename}_設置物1.webp`]);
  };
  let sky=null;
  if(outdoor||atmosphere){
    sky={...gachaCloudTextures(baseUrl),...(outdoor?{outdoor:true}:{atmosphere})};
    // 神域選択には合成済みの背景を残し、戦闘では雲の前に透過遠景を重ねる。
    if(atmosphere&&atmosphere!=="galaxy")sky.scenery=url(["terrain","神域",name+"_透過遠景.webp"]);
  }else if(skyLayers){
    sky=Object.fromEntries(Object.entries(skyLayers).map(([key,suffix])=>
      [key,url(["terrain","神域",name+"_"+suffix+".webp"])]));
  }
  return {
    skyLayers:sky,
    background:sharedBackground?url(["terrain","神域",sharedBackground]):terrainLayer(terrainBackground),
    ground:config.shrineNames?.includes(name)
      ?url(["terrain","神域",name+"_地面.webp"])
      :groundPanels?.[0]??terrainLayer("地面"),
    groundPanels,
    object1:terrainObject1Format?terrainLayer("設置物1",terrainObject1Format):sceneryLayer(object1),
    object2:sceneryLayer(object2)
  };
}

export function resolveV39GachaLayerAnimation(config,name,layer,metadata,baseUrl="/") {
  const selection=config.visuals?.[name];
  const prefix=layer==="background"&&selection?.backgroundAnimation?"scenery/"+selection.backgroundAnimation:"";
  const source=prefix?metadata[prefix+"_animation.json"]:null;
  const file=source?.files?.[layer];
  if(!file)return null;
  const {columns,rows,frames,width,height,frameDurationMs,loop}=source;
  if(![columns,rows,frames].every(value=>Number.isInteger(value)&&value>0)
    ||frames>columns*rows||![width,height,frameDurationMs].every(value=>Number.isFinite(value)&&value>0))return null;
  const keyframes=Array.from({length:frames},(_,index)=>({
    offset:index/frames,easing:"steps(1,end)",
    backgroundPosition:[columns===1?0:index%columns/(columns-1)*100,rows===1?0:Math.floor(index/columns)/(rows-1)*100]
      .map(value=>value+"%").join(" ")
  }));
  keyframes.push({...keyframes.at(-1),offset:1});
  const folder=prefix.split("/").slice(0,-1);
  return {url:gachaBackgroundUrl([...folder,file],baseUrl),columns,rows,width,height,
    duration:frames*frameDurationMs,loop:loop!==false,keyframes};
}
