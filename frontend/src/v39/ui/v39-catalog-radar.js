import {resolveV39UnitAbilityDisplay} from "../../lib/v39-current-unit-abilities.js";

// Clockwise from the top. Leave space outside the grid for two-line labels.
const axes=[
  ["HP",120,13],["攻撃",204,45],["防御",219,131],["精神",164,202],
  ["魔力",76,202],["命中",21,131],["速度",36,45]
];
const step=100, rings=4, limit=step*rings;
const cx=120, cy=115, radius=79;
function point(index,fraction){
  const angle=index*2*Math.PI/axes.length;
  return [cx+radius*fraction*Math.sin(angle),cy-radius*fraction*Math.cos(angle)];
}
function values(unit){
  if(!unit)return null;
  const {current}=resolveV39UnitAbilityDisplay(unit,{state:null,mapData:null});
  return axes.map(([key])=>{
    const raw=key==="HP"?current.maxHp??current.status?.HP:current.status?.[key]??unit[key];
    return Number.isFinite(Number(raw))?Number(raw):null;
  });
}
const grid=Array.from({length:rings},(_,i)=>
  `<polygon points="${axes.map((_,j)=>point(j,(i+1)/rings)).join(" ")}"/>`).join("")+
  axes.map((_,i)=>{
    const [x,y]=point(i,1);
    return `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}"/>`;
  }).join("");

function series(stats,bound,selected){
  if(!stats||stats.includes(null))return "";
  const points=stats.map((v,i)=>point(i,Math.max(0,Math.min(1,v/limit))));
  const marks=points.map(([x,y],i)=>{
    if(stats[i]>limit){
      return `<path transform="translate(${x} ${y}) rotate(${360*i/axes.length})" d="M0 -6 L-4 2 H4 Z"/>`;
    }
    return selected?`<circle cx="${x}" cy="${y}" r="2.6"/>`:"";
  }).join("");
  return `<g class="catalog-radar-${bound}"><polygon points="${points.join(" ")}"/>${marks}</g>`;
}

export function renderV39CatalogRadar(minUnit,maxUnit,bound){
  const min=minUnit===maxUnit?null:values(minUnit);
  const max=values(maxUnit);
  const active=bound==="min"?min:max;
  if(!active)return '<span class="v39-catalog-missing">能力データなし</span>';
  const description=axes.map(([key],i)=>`${key} ${active[i]??"―"}`).join("、");
  const labels=axes.map(([key,x,y],i)=>
    `<text x="${x}" y="${y}">${key}<tspan x="${x}" dy="17">${active[i]??"―"}</tspan></text>`).join("");
  return `<svg class="catalog-radar" viewBox="0 0 240 225" role="img" aria-label="${description}">
    <title>1目盛${step}、外周${limit}。三角印は外周を超えた値</title>
    <text class="catalog-radar-scale" x="4" y="15">1目盛 ${step}</text>
    <g class="catalog-radar-grid">${grid}</g>
    ${series(max,"max",bound==="max")}${series(min,"min",bound==="min")}
    <g class="catalog-radar-labels catalog-radar-${bound}">${labels}</g>
  </svg>`;
}
