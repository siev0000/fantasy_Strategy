import {createV39GachaMatch} from "../../frontend/src/v39/combat/v39-gacha-match.js";
import {resolveAttackRange,resolveAttackRawRange,resolveSplashSpec,resolveV39GachaAreaType as resolveAreaType,isV39SupportSkill} from "../../frontend/src/lib/v39-combat-engine.js";
import {areaPreviewColor,squareAttackEffectGeometry} from "../../frontend/src/lib/v39-attack-area.js";
import {V39_FOG_BALANCE,V39_SQUAD_MOVEMENT_BALANCE} from "../../frontend/src/lib/v39-gameplay-balance.js";

import {isV39LineWall} from "../../frontend/src/lib/v39-defense-rules.js";
import {isV39ExplicitSelfTarget} from "../../frontend/src/lib/v39-unit-guarding.js";

import {getV39EffectAttributes} from "../../frontend/src/lib/v39-effect-attribute-settings.js";
import {getV39EffectCategories} from "../../frontend/src/lib/v39-effect-category-settings.js";
import {resolveV39AttackAttribute,resolveV39CombatEffect} from "../../frontend/src/lib/v39-combat-effect-rules.js";

// Return both the candidate attribute and the actual choice. Dedicated artwork
// bypasses the automatic gradient without erasing the setting being inspected.
export function previewAttributeColors(skill,id){
  const attributes=getV39EffectAttributes();
  if(!skill)return {attributes,name:"",source:"none"};
  const attribute=resolveV39AttackAttribute(skill,attributes);
  const effect=resolveV39CombatEffect(skill,{},getV39EffectCategories(),attributes,{previewSheet:{id}});
  const source=effect.reason==="魔法別設定"?"spell":effect.attributeName?"attribute":
    effect.reason==="スキル指定"?"explicit":"original";
  return {attributes,name:attribute?.name??"",source};
}

// The tile chosen by the range resolver is the limit, not a new point to
// shoot down at. Keep the original torso-to-torso slope up to that column.
export function clippedBeamTorso(center,from,to,targetCenter){
  if(!from||!to)return center;
  const dx=to.x-from.x;
  const y=Math.abs(dx)>.001?from.y+(to.y-from.y)*(center.x-from.x)/dx
    :center.y+to.y-targetCenter.y;
  return {...center,y};
}

const shapes={single:"単体",ground:"円",circle:"炸裂",all:"全体",around:"周囲",line:"直線",
  fan:"放射",front:"前方",column:"縦",row:"横",segment:"ライン"};
const unit=id=>({id,name:id,SIZ:170,hp:100,maxHp:100,status:{SIZ:170,HP:100}});

// Only this private two-unit match moves. Never edit the shared skill table.
export function createAreaPreview(){
  const match=createV39GachaMatch([unit("caster")],"caster",unit("defender"),()=>{});
  const actor=match.active(0),enemy=match.active(1),map=match.map;
  const step=V39_SQUAD_MOVEMENT_BALANCE.moveStatPerTile;
  function place(unit,{x,z}){
    Object.assign(unit,{x,position:[x,0]});
    map.gachaAltitudes[unit.id]=z;
  }
  function range(skill){
    return skill?resolveAttackRange(skill,actor,map,match.state):null;
  }
  function resolve(skill,caster,target,{shape="auto",reach,radius=1,start}={}){
    place(actor,caster);
    place(enemy,target);
    const manual=Object.hasOwn(shapes,shape);
    const aim={...target,y:0};
    const basic={cells:[{...aim,scale:1}],geometry:{aimedTile:aim,attackArea:false},hit:true};
    if(!manual&&!skill)return {...basic,label:"単体（スキル未指定）"};
    // Use the game's area-test hook so overrides never change the actual skill,
    // including for breaths whose default area is derived from their name.
    const row=manual?{
      名前:"範囲プレビュー",行動:"A",対象:"敵",攻撃タイプ:"独立",攻撃手段:"独立攻撃",判定:"攻撃",打撃:10,
      範囲検証:shape==="circle"?"single":shape,範囲:shapes[shape],炸裂:shape==="circle"?radius*step:0,
      射程:reach!=null?reach*step/map.attackRangeMultiplier:skill?resolveAttackRawRange(skill,actor,match.state):map.w*step/map.attackRangeMultiplier
    }:skill;
    const tiles=range(row);
    const splash=resolveSplashSpec(row).value;
    const type=resolveAreaType(row);
    const height=["pillar","front"].includes(type)&&row.高さ>0?row.高さ:0;
    const fog=row.名前==="覆い隠す霧"&&row.効果==="霧";
    const label=[fog?"地点設置・霧"+(row.効果時間||V39_FOG_BALANCE.defaultDurationTurns+"t"):splash&&(!row.範囲||row.範囲==="単体"||row.範囲==="炸裂")?"":row.範囲||"単体",
      splash?"炸裂半径"+splash+"マス":"",height?"高さ"+height+"マス":"","射程"+tiles+"マス"].filter(Boolean).join(" ／ ");
    if(!manual&&isV39ExplicitSelfTarget(row)){
      const self={...caster,y:0};
      return {label:"自身",cells:[{...self,scale:1}],geometry:{aimedTile:self,attackArea:false},self:true,hit:false};
    }
    if(!manual&&isV39SupportSkill(row,actor)&&!isV39LineWall(row))return {...basic,label:"支援効果"};
    const startTile=type==="segment"&&start?{...start,y:0}:undefined;
    let area=match.previewArea(0,row,target.x,target.z,startTile);
    // A retained formation can be wider than the next spell's reach. Retarget
    // only the preview aim, never the units or the game's actual range.
    let redirected=false;
    if(!area.size&&!manual&&!isV39LineWall(row)){
      const ground=type==="ground"||row.範囲==="円";
      const dx=target.x-caster.x,dz=target.z-caster.z;
      const distance=Math.max(Math.abs(dx),Math.abs(dz),1);
      for(let n=distance;n>0;n--){
        const x=caster.x+Math.round(dx*n/distance),z=ground?0:caster.z+Math.round(dz*n/distance);
        if(x===target.x&&z===target.z)continue;
        const candidate=match.previewArea(0,row,x,z,startTile);
        if(!candidate.size)continue;
        redirected=true;
        if(!candidate.cells){
          const tile={x,y:0,z};
          return {label,cells:[{...tile,scale:1}],geometry:{aimedTile:tile,attackArea:false},redirected,hit:false};
        }
        area=candidate;
        break;
      }
    }
    if(!area.size){
      const reason=(type==="ground"||row.範囲==="円")&&target.z!==0?"地上を指定してください":
        type==="segment"?"射程内の異なる始点と終点を指定してください":"射程外または対象外";
      return {cells:[],label,error:reason,hit:false,previewOnly:!manual};
    }
    if(!area.cells)return {...basic,label};
    const geometry=squareAttackEffectGeometry(area);
    const cells=Array.from(area.cells.values(),cell=>({...cell,color:areaPreviewColor(cell.scale,cell.blocked)}));
    return {label,cells,geometry,redirected,placementOnly:fog||isV39LineWall(row),pillar:type==="pillar",ground:type==="ground",hit:area.footprintScale(enemy)>0};
  }
  return {resolve,range,nativePillars:true,isSegment:skill=>!!skill&&resolveAreaType(skill)==="segment"};
}
