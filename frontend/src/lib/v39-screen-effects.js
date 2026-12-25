import {shakeCues,shakeOffset,fadeWeight} from "./v39-screen-shake.js";

const kinds=["shake","dark","flash","invert","tint","mono"];
function repeatOptions(c){
  const value=(n,min,max,fallback)=>Number.isFinite(n)?Math.min(max,Math.max(min,n)):fallback;
  return {
    count:Math.floor(value(c.count,1,32,1)),interval:value(c.interval,.01,10,.5),
    trend:["up","down"].includes(c.trend)?c.trend:"flat",
    intervalRandom:value(c.intervalRandom,0,100,0),strengthRandom:value(c.strengthRandom,0,100,0),
    seed:Number.isInteger(c.seed)?c.seed>>>0:1
  };
}

// Use the saved seed and absolute time so pausing and seeking never redraw the sequence.
// Independent samples keep timing unchanged when only strength variation is edited.
export function screenPulses(c,frames,fps){
  const {count,interval,trend,intervalRandom,strengthRandom,seed}=repeatOptions(c);
  if(count===1)return [c];
  const pulses=[];
  let state=seed,elapsed=0,start=c.frame;
  function jitter(percent){
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    return 1+(state/2147483648-1)*percent/100;
  }
  for(let i=0;i<count&&start<=frames;i++){
    const t=i/(count-1);
    const gain=trend==="up" ? .5+.5*t : trend==="down" ? 1-.5*t : 1;
    const strength=Math.min(c.type==="shake"?25:100,c.strength*gain*jitter(strengthRandom));
    pulses.push({...c,frame:start,strength,count:1});
    elapsed+=interval*jitter(intervalRandom);
    start=Math.max(start+1,c.frame+Math.round(elapsed*fps));
  }
  return pulses;
}

export function screenCues(sheet){
  const list=Array.isArray(sheet.screenEffects)?sheet.screenEffects:
    shakeCues(sheet).map(c=>({...c,type:"shake"}));
  return list.filter(c=>kinds.includes(c?.type)&&Number.isInteger(c.frame)&&c.frame>=1&&
    c.frame<=sheet.frames&&Number.isFinite(c.seconds)&&c.seconds>0&&c.seconds<=10&&
    Number.isFinite(c.strength)&&c.strength>0&&c.strength<=(c.type==="shake"?25:100)&&
    (c.type!=="shake"||shakeCues({...sheet,shake:[c]}).length)&&
    (c.type!=="tint"||typeof c.color==="string"&&/^#[\da-f]{6}$/i.test(c.color))&&
    [c.fadeIn??0,c.fadeOut??0].every(n=>Number.isFinite(n)&&n>=0&&n<=10)
  ).map(c=>({...c,...repeatOptions(c),target:["background","units"].includes(c.target)?c.target:"all"}));
}

export function colorFilter(c,frame,fps,scale,tint){
  const t=(frame-c.frame)/fps;
  if(t<0||t>=c.seconds||c.enabled===false)return "";
  const a=c.strength/100*scale*fadeWeight(c,t);
  if(!a)return "";
  switch(c.type){
    case "dark":return "brightness("+(1-a)+")";
    case "flash":return "invert(1) brightness("+(1-a)+") invert(1)";
    case "invert":return "invert("+a+")";
    case "mono":return "grayscale("+a+")";
    case "tint":return tint(c.color,a);
    default:return "";
  }
}

// Mix RGB with a solid color without adding opacity to transparent sprite pixels.
let serial=0;
function makeTint(doc){
  const node=name=>doc.createElementNS("http://www.w3.org/2000/svg",name);
  const svg=node("svg"),filter=node("filter"),matrix=node("feColorMatrix");
  filter.id="v39-tint-"+(++serial);
  filter.setAttribute("color-interpolation-filters","sRGB");
  svg.setAttribute("width","0");svg.setAttribute("height","0");
  svg.style.position="absolute";svg.setAttribute("aria-hidden","true");
  svg.append(filter);filter.append(matrix);doc.body.append(svg);
  return {remove:()=>svg.remove(),mix(hex,a){
    const [r,g,b]=hex.slice(1).match(/../g).map(v=>parseInt(v,16)*a/255),k=1-a;
    matrix.setAttribute("values",[k,0,0,0,r,0,k,0,0,g,0,0,k,0,b,0,0,0,1,0].join(" "));
    return "url(#"+filter.id+")";
  }};
}

export function battleScreenEffects(scene,sheet){
  if(!sheet?.frames||!sheet.fps)return;
  const cues=screenCues(sheet).filter(c=>c.enabled!==false);
  if(!cues.length)return;
  const stage=scene.sys?.game?.canvas?.closest?.(".v39-gacha-battle-stage,#battleBoard");
  if(!stage)return;
  const root=stage.ownerDocument?.documentElement;
  const scale=Number(root?.dataset?.v39ScreenIntensity??1);
  if(!scale)return;
  const reduced=root?.classList.contains("v39-reduce-motion")||
    globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const active=cues.filter(c=>!reduced||!["shake","flash","invert"].includes(c.type))
    .flatMap(c=>screenPulses(c,sheet.frames,sheet.fps));
  if(!active.length)return;
  const groups=[[],[],[]],tints=new Map();
  for(const el of stage.children){
    if(el.matches(".v39-gacha-battle-world")&&active.some(c=>c.target==="background")){
      for(const child of el.children)groups[child.matches("[data-layer],.v39-gacha-battle-grid")?0:1].push(child);
    }else if(el.matches("[data-layer],#battleGrid"))groups[0].push(el);
    else if(el.matches(".v39-gacha-battle-world,#battleUnits"))groups[1].push(el);
    else if(el.matches(".v39-gacha-battle-effects,#battleLayer"))groups[2].push(el);
  }
  const tracks=groups.map((els,i)=>{
    const applicable=active.filter(c=>!i||c.target==="all"||i===1&&c.target==="units");
    const layers=els.map(el=>({style:el.style,translate:el.style.translate,filter:el.style.filter}));
    return {layers,shakes:applicable.filter(c=>c.type==="shake"),colors:applicable.filter(c=>c.type!=="shake")};
  }).filter(track=>track.layers.length);
  return {
    reset(){
      for(const {layers,shakes,colors} of tracks)for(const l of layers){
        if(shakes.length)l.style.translate=l.translate;
        if(colors.length)l.style.filter=l.filter;
      }
      for(const f of tints.values())f.remove();
      tints.clear();
    },
    draw(frame){
      const tile=parseFloat(stage.style.getPropertyValue("--v39-gacha-tile-width"))||0;
      const filters=new Map();
      for(const c of active)if(c.type!=="shake"){
        filters.set(c,colorFilter(c,frame,sheet.fps,scale,(color,a)=>{
          if(!tints.has(c))tints.set(c,makeTint(stage.ownerDocument));
          return tints.get(c).mix(color,a);
        }));
      }
      for(const {layers,shakes,colors} of tracks){
        const [x,y]=shakeOffset(shakes,frame,sheet.fps,tile*scale);
        const filter=colors.map(c=>filters.get(c)).filter(Boolean).join(" ");
        for(const l of layers){
          if(shakes.length)l.style.translate=x||y?x+"px "+y+"px":l.translate;
          if(colors.length)l.style.filter=filter?[l.filter==="none"?"":l.filter,filter].filter(Boolean).join(" "):l.filter;
        }
      }
    }
  };
}
