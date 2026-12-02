function gachaBackgroundUrl(parts,baseUrl) {
  const base=baseUrl.endsWith("/")?baseUrl:baseUrl+"/";
  return base+"assets/images/background/"+parts.map(encodeURIComponent).join("/");
}

export function resolveV39GachaFieldArtwork(config,name,baseUrl="/") {
  const {terrain=name,object1,object2,weather}=config.visuals?.[name]??{};
  const period=config.period??"昼";
  const url=parts=>gachaBackgroundUrl(parts,baseUrl);
  const terrainLayer=layer=>url(["terrain",period,`${terrain}_${layer}.webp`]);
  const sceneryLayer=selection=>{
    if(!selection)return null;
    const parts=selection.split("/");
    const filename=parts.pop();
    return url(["scenery",...parts,`${filename}_設置物1.webp`]);
  };
  return {
    background:terrainLayer("背景"),
    ground:terrainLayer("地面"),
    object1:sceneryLayer(object1),
    object2:sceneryLayer(object2),
    weather:weather?url(["weather",`${weather}.webp`]):null
  };
}

export function resolveV39GachaLayerAnimation(config,name,layer,metadata,baseUrl="/") {
  const selection=config.visuals?.[name];
  const prefix=layer==="weather"&&selection?.weather?"weather/"+selection.weather
    :layer==="background"&&selection?.backgroundAnimation?"scenery/"+selection.backgroundAnimation:"";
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
