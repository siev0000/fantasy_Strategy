import {screenTimeline} from "./v39-screen-time.js";
import {shakeCues,shakeOffset,fadeWeight} from "./v39-screen-shake.js";

const kinds=["shake","dark","flash","invert","tint","mono","zoom","stop","slow"];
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
    const strength=Math.min(c.type==="shake"?25:c.type==="slow"?90:100,c.strength*gain*jitter(strengthRandom));
    pulses.push({...c,frame:start,strength,count:1});
    elapsed+=interval*jitter(intervalRandom);
    start=Math.max(start+1,c.frame+Math.round(elapsed*fps));
  }
  return pulses;
}

// Time presets in seconds and relative positions so a sheet can be re-exported at another FPS.
const presets={
  "thunder-thunder-rain":[
    {type:"flash",at:.14,seconds:.18,strength:27,fadeOut:.18,count:5,interval:.54,intervalRandom:26,seed:37}
  ],
  "utility-time-stop-v1":[
    {type:"invert",at:0,seconds:.22,strength:100,fadeOut:.13},
    {type:"mono",at:.09,untilEnd:true,strength:100,fadeIn:.1,fadeOut:.15}
  ],
  "magic-cs-386":[
    {type:"dark",target:"units",at:.04,untilEnd:true,strength:68,fadeIn:.48,fadeOut:.38}
  ],
  "magic-cs-357":[
    {type:"tint",target:"units",color:"#79b740",at:.10,untilEnd:true,strength:34,fadeIn:.48,fadeOut:.45}
  ],
  // Meteor impacts span 65–93% of the sheet. Group the nine hits into four beats.
  "magic-cs-509":[
    {type:"shake",at:.66,seconds:.24,strength:7,hz:8,axis:"xy",decay:true,count:4,interval:.33},
    {type:"flash",at:.66,seconds:.16,strength:15,fadeOut:.16,count:4,interval:.33}
  ]
};
export function hasScreenPreset(id){return Object.hasOwn(presets,id)}
function presetCues(sheet){
  if(!hasScreenPreset(sheet.screenPreset))return shakeCues(sheet).map(c=>({...c,type:"shake"}));
  return presets[sheet.screenPreset].map(({at,untilEnd,...c})=>{
    const frame=1+Math.ceil((sheet.frames-1)*at);
    if(untilEnd)c.seconds=Math.ceil((sheet.frames-frame+1)*100/(sheet.fps||12))/100;
    return {...c,frame};
  });
}

export function screenCues(sheet){
  const list=Array.isArray(sheet.screenEffects)?sheet.screenEffects:
    presetCues(sheet);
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
    case "flash":
      if(tint&&typeof c.color==="string"&&/^#[\da-f]{6}$/i.test(c.color)&&c.color.toLowerCase()!=="#ffffff")return tint(c.color,a);
      return "invert(1) brightness("+(1-a)+") invert(1)";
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

// Scale the roots together, leaving the world's existing transform and the HUD untouched.
function cameraZoom(stage,scene,cues,focus,fps,scale){
  const layers=[...stage.children].filter(el=>el.matches("[data-layer],.v39-gacha-battle-world,.v39-gacha-battle-effects,#battleGrid,#battleUnits,#battleLayer"))
    .map(el=>({el,scale:el.style.scale,translate:el.style.translate}));
  const reset=()=>{for(const l of layers){l.el.style.scale=l.scale;l.el.style.translate=l.translate}};
  return {reset,draw(frame,translations){
    let amount=0,point;
    for(const cue of cues){
      const t=(frame-cue.frame)/fps;
      if(t<0||t>=cue.seconds)continue;
      const a=cue.strength*.01*fadeWeight(cue,t)*scale;
      if(a>amount){amount=a;point=focus[cue.focus||"target"]}
    }
    const camera=scene.cameras?.main;
    const x=point&&camera?(point.x-camera.scrollX)*camera.zoomX:stage.clientWidth/2;
    const y=point&&camera?(point.y-camera.scrollY)*camera.zoomY:stage.clientHeight/2;
    for(const l of layers){
      const {el}=l,offset=translations.get(el);
      if(!amount){
        el.style.scale=l.scale;
        if(!offset)el.style.translate=l.translate;
        continue;
      }
      const dx=(el.offsetLeft+el.offsetWidth/2-x)*amount+(offset?.[0]||0);
      const dy=(el.offsetTop+el.offsetHeight/2-y)*amount+(offset?.[1]||0);
      el.style.scale=String(1+amount);
      el.style.translate=dx+"px "+dy+"px";
    }
  }};
}

export function battleScreenEffects(scene,sheet,focus={}){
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
  const active=cues.filter(c=>!reduced||!["shake","flash","invert","zoom","stop","slow"].includes(c.type))
    .flatMap(c=>screenPulses(c,sheet.frames,sheet.fps));
  if(!active.length)return;
  const zooms=active.filter(c=>c.type==="zoom");
  const zoom=zooms.length?cameraZoom(stage,scene,zooms,focus,sheet.fps,scale):null;
  const timings=active.filter(c=>c.type==="stop"||c.type==="slow");
  const rates=new Map(),clocks=new Map();
  const colorsOnly=active.filter(c=>["dark","flash","invert","mono","tint"].includes(c.type));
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
    const layers=els.map(el=>({el,style:el.style,translate:el.style.translate,filter:el.style.filter}));
    return {layers,shakes:applicable.filter(c=>c.type==="shake"),colors:applicable.filter(c=>colorsOnly.includes(c))};
  }).filter(track=>track.layers.length);
  return {
    createTimeline:timings.length?(range,duration)=>screenTimeline(timings,range,duration,sheet.fps,scale):undefined,
    setRate(rate){
      if(rate!==1){
        // Only the dedicated battle scene is affected, never the field or page clock.
        for(const clock of [scene.tweens,scene.time]){
          if(Number.isFinite(clock?.timeScale)&&!clocks.has(clock))clocks.set(clock,clock.timeScale);
        }
        for(const el of stage.children){
          if(!el.matches(".v39-gacha-battle-world,[data-layer]"))continue;
          for(const anim of el.getAnimations?.({subtree:true})||[]){
            if(!rates.has(anim)&&anim.playState==="running")rates.set(anim,anim.playbackRate);
          }
        }
      }
      for(const [anim,normal] of rates){
        if(anim.playState!=="idle"&&anim.playbackRate!==normal*rate)anim.playbackRate=normal*rate;
      }
      for(const [clock,normal] of clocks)clock.timeScale=normal*rate;
      if(rate===1){rates.clear();clocks.clear()}
    },
    reset(){
      this.setRate(1);
      zoom?.reset();
      for(const {layers,shakes,colors} of tracks)for(const l of layers){
        if(shakes.length)l.style.translate=l.translate;
        if(colors.length)l.style.filter=l.filter;
      }
      for(const f of tints.values())f.remove();
      tints.clear();
    },
    draw(frame){
      const tile=parseFloat(stage.style.getPropertyValue("--v39-gacha-tile-width"))||0;
      const filters=new Map(),translations=zoom?new Map():null;
      for(const c of colorsOnly){
        filters.set(c,colorFilter(c,frame,sheet.fps,scale,(color,a)=>{
          if(!tints.has(c))tints.set(c,makeTint(stage.ownerDocument));
          return tints.get(c).mix(color,a);
        }));
      }
      for(const {layers,shakes,colors} of tracks){
        const [x,y]=shakeOffset(shakes,frame,sheet.fps,tile*scale);
        const filter=colors.map(c=>filters.get(c)).filter(Boolean).join(" ");
        for(const l of layers){
          if(zoom&&shakes.length)translations.set(l.el,[x,y]);
          if(shakes.length)l.style.translate=x||y?x+"px "+y+"px":l.translate;
          if(colors.length)l.style.filter=filter?[l.filter==="none"?"":l.filter,filter].filter(Boolean).join(" "):l.filter;
        }
      }
      zoom?.draw(frame,translations);
    }
  };
}
