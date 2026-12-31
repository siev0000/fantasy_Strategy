import {escapeHtml} from "../../lib/escape-html.js";
import "./v39-ritual-seal.css";

const manifests=import.meta.glob("../../../../assets/images/background/scenery/interior/laboratory/seals/*/motion.json",{eager:true,import:"default"});
const images=import.meta.glob("../../../../assets/images/background/scenery/interior/laboratory/seals/*/*.webp",{eager:true,import:"default",query:"?url&no-inline"});

// The editor exports a padded square. Keep this framing outside the animated layers
// so their pivots stay in the original coordinate system, even on a tilted floor.
const framing={summon:1.72,fusion:1.76,formation:1.78,selected:2.05};
function track(content,kind,motion){
  if(!motion)return content;
  const {pivot,durationMs,delayMs,loop}=motion;
  const value=kind==="rotate"?motion.degrees+"deg":motion.amount;
  return `<span class="v39-seal-${kind}" style="transform-origin:${pivot[0]*100}% ${pivot[1]*100}%;--motion:${value};animation-duration:${durationMs}ms;animation-delay:${delayMs}ms;animation-iteration-count:${loop?"infinite":1};animation-timing-function:${motion.easing||"linear"}">${content}</span>`;
}
function animate(content,motion){
  return track(track(content,"pulse",motion.pulse),"rotate",motion.rotate);
}

const seals=new Map();
for(const [path,manifest] of Object.entries(manifests)){
  const name=path.split("/").at(-2);
  const {layers,global}=manifest;
  const content=layers.map(layer=>{
    const src=images[path.replace(/motion\.json$/,layer.file)];
    const image=`<img src="${escapeHtml(src)}" alt="" draggable="false">`;
    return `<span style="transform:scale(${layer.scale.join(",")});mix-blend-mode:${layer.blend}">${animate(image,layer)}</span>`;
  }).join("");
  seals.set(name,`<span class="v39-ritual-seal" data-seal="${name}" aria-hidden="true"><span class="v39-seal-plane" style="opacity:${global.opacity};width:${framing[name]*100}%">${animate(content,global)}</span></span>`);
}

export function renderV39RitualSeal(name){
  return seals.get(name)||"";
}

export function renderV39FormationSeal(selected=false){
  return renderV39RitualSeal("formation")+(selected?renderV39RitualSeal("selected"):"");
}
