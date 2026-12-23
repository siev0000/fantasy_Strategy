// Test battles only. Keep terrain out of the combat map and saved unit altitude.
export const controls=`<div class="v39-test-terrain">
  <label>地面の形<select data-test-shape>
    <option value="flat">平地</option><option value="hill">丘陵</option><option value="valley">谷</option>
  </select></label>
  <label>最大段差<select data-test-steps>
    <option value="0">0マス</option><option value="1">1マス</option><option value="2">2マス</option>
  </select></label>
  <small>表示のみ。移動AP・攻撃判定は変わりません。</small>
</div>`;

export function bind(root,initial={shape:"flat",steps:0},onChange){
  const shape=root.querySelector("[data-test-shape]");
  const steps=root.querySelector("[data-test-steps]");
  const read=()=>({shape:shape.value,steps:Number(steps.value)});
  function set(value){
    shape.value=value.shape;
    steps.disabled=value.shape==="flat";
    steps.value=String(steps.disabled?0:value.steps);
  }
  set(initial);
  shape.onchange=()=>{
    set({shape:shape.value,steps:steps.disabled?1:Number(steps.value)});
    onChange?.(read());
  };
  steps.onchange=()=>onChange?.(read());
  return {read,set};
}

function profile(count,{shape,steps}){
  return Array.from({length:count},(_,x)=>{
    const edge=Math.min(x,count-1-x);
    const rise=Math.floor(edge*(steps+1)/Math.ceil(count/2));
    return shape==="valley"?steps-rise:rise;
  });
}

export function create(setup){
  let heights=[],world,maximum=0;
  // Air rows share a horizontal baseline above the highest ground in this field.
  const height=(tile,width=1,level=0)=>{
    if(level>0)return maximum;
    let top=0;
    for(let x=tile;x<tile+width;x++)top=Math.max(top,heights[x]??0);
    return top;
  };
  function projectEffect(request){
    const raise=tile=>Number.isFinite(tile?.z)?{...tile,z:tile.z+height(tile.x,1,tile.z)}:tile;
    return {...request,attackerTile:raise(request.attackerTile),aimedTile:raise(request.aimedTile),
      effectRangeEnd:raise(request.effectRangeEnd),effectAreaTiles:request.effectAreaTiles?.map(raise)};
  }
  function paint(){
    if(!world)return;
    for(const strip of world.querySelectorAll(".v39-test-step"))strip.remove();
    const ground=world.querySelector('[data-layer="ground"]');
    const count=heights.length;
    // Clip a copy of the original ground per continuous step, keeping texture alignment.
    for(let start=0,end;start<count;start=end){
      const rise=heights[start];
      end=start+1;
      while(end<count&&heights[end]===rise)end++;
      if(!rise)continue;
      const strip=document.createElement("div");
      strip.className="v39-test-step";
      const left=start?100*start/count+"%":"-100vw";
      const right=end<count?100*end/count+"%":"calc(100% + 100vw)";
      const bevel="var(--v39-gacha-tile-height) * .16";
      const top=`100% - var(--v39-gacha-ground-height) - var(--v39-gacha-tile-height) * ${rise}`;
      const a=heights[start-1]<rise?bevel:"0px";
      const b=heights[end]<rise?bevel:"0px";
      // Only trim exposed upper corners. The outside edges continue off camera.
      strip.style.clipPath=`polygon(
        ${left} 200%, ${left} calc(${top} + ${a}),
        calc(${left} + ${a}) calc(${top}), calc(${left} + ${a}) -100vh,
        calc(${right} - ${b}) -100vh, calc(${right} - ${b}) calc(${top}),
        ${right} calc(${top} + ${b}), ${right} 200%)`;
      const layer=ground.cloneNode(false);
      layer.style.bottom=`calc(var(--v39-gacha-tile-height) * ${rise})`;
      strip.append(layer);
      ground.after(strip);
    }
  }
  function attach(settings,container,count,refresh){
    world=container;
    function apply(value){
      heights=profile(count,value);
      maximum=Math.max(0,...heights);
      for(const cell of world.querySelectorAll("[data-v39-battle-tile]")){
        const rise=height(Number(cell.dataset.v39BattleTile),1,Number(cell.dataset.level));
        cell.style.translate=rise?`0 calc(var(--v39-gacha-tile-height) * ${-rise})`:"";
      }
      paint();
    }
    apply(setup.read());
    bind(settings,setup.read(),value=>{
      setup.set(value);
      apply(value);
      refresh();
    });
  }
  return {controls,attach,paint,height,projectEffect,get maximum(){return maximum;}};
}
