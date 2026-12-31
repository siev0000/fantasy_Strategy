import { escapeHtml as esc } from "../../lib/escape-html.js";
import {getGameAudioController} from "../../lib/audio-player.js";
import {assignV39RecipeMaterials,checkV39DistinctFusionMaterials,isV39CorpseRecipe,getV39FusionRecipes,getV39FusionSkills,inspectV39MonsterFusion,inspectV39FusionMaterial,executeV39MonsterFusion,isV39FusionTerritoryScope,resolveV39FusionMaterialRadius,getV39FusionMaterials} from '../../lib/v39-monster-fusion.js';
import {getV39AvailableGachaFusionRecipes,getV39AvailableGachaMutationTargets,getV39FusionMainClassFailure,getV39GachaFusionRecipeList,matchV39SharedFusionClasses,matchesV39FusionRecipeSlot,V39_GACHA_EXP_FUSION_ID,V39_GACHA_MUTATION_FUSION_ID} from '../../lib/v39-monster-fusion.js';
import {describeV39FusionMaterial} from '../../lib/v39-fusion-material-types.js';
import {getV39EvolutionFusionOutcomes,hasV39DiscoveredFusion,v39FusionResultKey,V39_EVOLUTION_FUSION_ID,withV39FusionPickerData} from '../../lib/v39-monster-fusion.js';
import {collectV39FusionClassLevels,experienceFusionProgress} from '../../lib/v39-monster-fusion-growth.js';
import {getV39NewSkillNames} from '../../lib/v39-unit-experience.js';
import {getV39FusionLevelFailure} from '../../lib/v39-fusion-level-requirements.js';
import {getV39PickerRecipeRequirement,getV39PickerOutcomeRequirement} from '../../lib/v39-monster-fusion.js';
import {getGameDataRows} from '../../lib/game-data-registry.js';
import {bindFusionList} from '../ui/v39-fusion-list-controls.js';
import {gachaEvolutionKey} from '../../lib/v39-gacha-fusion-history.js';
import {resolveUnitArtwork} from '../../lib/map-entity-artwork.js';
import {resolveMonsterSheetArtwork} from '../../lib/monster-sheet-artwork.js';
import {renderV39AuraPortrait} from './v39-attribute-aura-view.js';
import {renderV39UnitAbility,renderV39DetailTabs,renderV39UnitEquipment,renderV39UnitGrowth} from './v39-unit-detail.js';
import {renderV39UnitSkills} from './v39-unit-skills.js';
import {getV39GrowthSkillSchedule} from './v39-character-derived-rules.js';
import {playV39FusionMesh} from './v39-fusion-mesh.js';
import {playV39FusionParticles} from './v39-fusion-particles.js';
import {renderV39RitualSeal} from '../ui/v39-ritual-seal.js';
import {renderV39UnitCard} from './v39-unit-card.js';
import {createV39RosterPicker} from './v39-roster-picker.js';
import {renderV39UnitHeading} from './v39-unit-heading.js';
import {renderV39ItemListScreen3,showV39RecipeDetail} from '../ui/v39-item-list-screen-3.js';
import {updateV39RetainedMarkup} from '../ui/v39-retained-markup.js';
import defaults from '../../../../config/v39-fusion-defaults.json';
import {getV39GachaEvolutionGuides} from '../../lib/v39-gacha-fusion-recipes.js';

let session=null,lock=null,timer=null;
let fusionInversionEnabled=true;
const fusionConvergeMs=defaults.animationGatherMs;
const fusionRevealMs=defaults.animationMs-fusionConvergeMs;
const currentState=()=>session?.source?session.source.getState():window.getV39GameState({includeWorlds:false});
const usingExpFusion=()=>session?.mode==='prebattle'&&session.recipeId===V39_GACHA_EXP_FUSION_ID;
const choosingExpSubs=()=>usingExpFusion()&&session.pickingSlot&&session.activeSlot>0;
const usingEvolution=()=>session?.recipeId===V39_EVOLUTION_FUSION_ID;
const unknownResult=(check,key)=>!session.source&&!hasV39DiscoveredFusion(check.faction,key);
const gachaGroups={recipe:'レシピ合成',evolve:'派生進化',exp:'経験値合成'};
const selectedGroup=()=>usingExpFusion()?'exp':session.group||'recipe';
const gachaTabs=()=>`<div class="fusion-kind-tabs">${Object.entries(gachaGroups).map(([key,label])=>
  `<button type="button" data-gacha-group="${key}" aria-pressed="${selectedGroup()===key}">${label}</button>`).join('')}</div>`;
function openGachaGroup(group,mutationMainId='',viewingAdditionalRecipes=false){
  clearTimeout(timer);timer=null;
  const exp=group==='exp';
  // 経験値合成は一覧を経由しないため、戻り先の一覧を保持する。
  if(!exp)session.group=group;
  Object.assign(session,{recipeId:exp?V39_GACHA_EXP_FUSION_ID:undefined,pickingRecipe:!exp,pickingSlot:exp,
    mutationMainId,mutationRecipe:null,viewingAdditionalRecipes,materialIds:[],outcomeId:'',appearanceClass:'',
    activeSlot:0,candidateId:'',expSubPrevious:null,confirming:false,created:null,originalMain:null,animationMaterials:[],
    animating:false,busy:false,detailSource:'material',expandedSkillName:'',lastDetailKey:null,message:''});
  render();
}
function backToGachaList(){
  const mainId=session.mutationRecipe&&!session.created?session.materialIds[0]:'';
  openGachaGroup(session.group||'recipe',mainId,session.viewingAdditionalRecipes);
}
const fusionKindTabs=()=>session.source?'':`<div class="fusion-kind-tabs" role="tablist" aria-label="合体の種類">
  <button type="button" role="tab" data-fusion-kind="recipe" aria-selected="${!usingEvolution()}">レシピ合成</button>
  <button type="button" role="tab" data-fusion-kind="evolution" aria-selected="${usingEvolution()}">派生進化</button>
</div>`;
function fusionMethodControls(check){
  if(session.source)return '';
  const skills=session.mode==='skill'?getV39FusionSkills(check.actor):[];
  return `<label><span>方法</span><select data-fusion-mode aria-label="合成方法"><option value="skill"${session.mode==='skill'?' selected':''}>スキル</option><option value="facility"${session.mode==='facility'?' selected':''}>施設</option></select></label>
    ${skills.length>1?`<label><span>スキル</span><select data-fusion-skill>${skills.map(row=>`<option value="${esc(row.名前)}"${check.skill?.名前===row.名前?' selected':''}>${esc(row.名前)}</option>`).join('')}</select></label>`:''}`;
}
function matchesSlot(unit,required,recipe){
  if(!required)return false;
  if(usingEvolution())return unit.id===session.materialIds[session.activeSlot];
  if(session.mutationRecipe){
    const options=session.mutationRecipe.subIdsBySlot??[session.mutationRecipe.subIds];
    return session.activeSlot===0?unit.id===session.materialIds[0]:options[session.activeSlot-1]?.includes(unit.id);
  }
  return usingExpFusion()||matchesV39FusionRecipeSlot(recipe,unit,session.activeSlot,required);
}
function close(){document.getElementById('v39-recipe-detail')?.close();clearTimeout(timer);timer=null;document.getElementById('v39-fusion-modal')?.remove();session=null;if(lock!==null)window.endV39MapInputLock?.(lock);lock=null;}
function leaveFusionSlot(cancel){
  if(cancel&&usingExpFusion()&&!session.materialIds[0]){
    backToGachaList();return;
  }
  if(cancel&&session.expSubPrevious)session.materialIds=session.expSubPrevious;
  session.expSubPrevious=null;
  session.pickingSlot=false;
  session.candidateId=session.materialIds[session.activeSlot]||'';
  session.detailSource='result';session.message='';render();
}
function backFromRecipePicker(){
  if(usingEvolution()){
    if(session.outcomeId){session.pickingRecipe=false;render();return;}
    if(session.materialIds.length){session.materialIds.pop();render();return;}
    close();return;
  }
  if(session.viewingAdditionalRecipes){session.viewingAdditionalRecipes=false;render();return;}
  if(session.mutationMainId){session.mutationMainId='';render();return;}
  if(!session.recipeId){close();return;}
  session.pickingRecipe=false;
  render();
}
const fusionArtwork=unit=>unit?(resolveMonsterSheetArtwork(unit)||resolveUnitArtwork(unit)):null;
function portrait(unit,silhouette=false){
  const art=fusionArtwork(unit),frame=art?.sheetFrame;
  const style=art?`background-image:url('${esc(art.src)}');background-size:${frame?`${frame.columns*100}% ${frame.rows*100}%`:'contain'};background-position:${frame?`${frame.column/(frame.columns-1)*100}% ${frame.row/(frame.rows-1)*100}%`:'center'};`:'';
  const composite=!silhouette&&renderV39AuraPortrait(unit,art,style);
  return `<div class="fusion-portrait${silhouette?' silhouette':''}${composite?' v39-aura-composite':''}" style="${composite?'':style}${art?.flipX ? "scale:-1 1;" : ""}" aria-label="${esc(silhouette?'未作成の合体結果':unit?.name||'画像なし')}">${composite||(art?'':'?')}</div>`;
}
function renderFusionVortex(materials){
  if(session.source){
    const group=selectedGroup();
    return `<div class="fusion-seal" aria-hidden="true">${renderV39RitualSeal('fusion')}</div>
    <div class="fusion-vortex" data-fusion-particles="${group}" aria-hidden="true">
      <canvas class="fusion-particle-canvas"></canvas>
      ${group==='evolve'?portrait(session.originalMain||materials[0]):''}
      ${group==='recipe'?'<span class="fusion-vortex-spiral"></span>':''}
      <span class="fusion-vortex-flash"></span>
    </div>`;
  }
  const portraits=materials.map((unit,index)=>{
    const angle=180+index*360/materials.length;
    return `<div class="fusion-vortex-material" style="--fusion-angle:${angle}deg">${portrait(unit)}</div>`;
  });
  return `<div class="fusion-vortex" aria-hidden="true">
    <i class="fusion-vortex-center"></i>
    <span class="fusion-vortex-spiral"></span>
    <canvas class="fusion-vortex-mesh"></canvas>
    ${portraits.join('')}
    <span class="fusion-vortex-flash"></span>
  </div>`;
}
function candidateReasons(state,check,unit){
  const corpse=isV39CorpseRecipe(check.recipe);
  const reasons=inspectV39FusionMaterial(state,session.playerId,check.actor,unit,defaults,session.mode,{corpse});
  const selection=[...(check.materials??[])];
  selection[session.activeSlot]=unit;
  if(!checkV39DistinctFusionMaterials(check.recipe,selection))reasons.push('別の種類を選んでください');
  if(session.activeSlot===Math.max(0,check.levelRequirement?.mainSlot??0)){
    if(!corpse&&state.gachaExploration&&unit.state==='死亡')reasons.push('戦闘不能の個体はサブ素材にのみ使用できます');
    const failure=getV39FusionMainClassFailure(check.mainClassRequirement,unit);
    if(failure)reasons.push(failure);
  }
  const otherSlot=choosingExpSubs()?session.materialIds[0]===unit.id
    :session.materialIds.some((id,index)=>index!==session.activeSlot&&id===unit.id);
  if(otherSlot)reasons.push('別の素材枠で選択済み');
  if(session.mutationRecipe?.distinctSubSpecies&&session.activeSlot>0){
    const other=check.materials[session.activeSlot===1?2:1];
    if(other&&other.id!==unit.id&&other.race===unit.race)reasons.push('別の属性を選んでください');
  }
  return reasons;
}
function mainMaterial(check){
  if(session.created)return session.originalMain;
  const index=usingExpFusion()||usingEvolution()||session.mutationRecipe?0:Math.max(0,check.levelRequirement?.mainSlot??0);
  return check.materials?.[index];
}
function renderFusionExp(main,result){
  if(!main)return '';
  const before=experienceFusionProgress(main),after=result?experienceFusionProgress(result):before;
  const label=p=>'Lv'+p.level+' '+(p.need?Math.floor(p.exp)+'/'+p.need:'上限');
  const gain=Math.max(0,Math.floor(after.total-before.total));
  const percent=p=>p.need?Math.min(100,100*p.exp/p.need):100;
  return `<div class="fusion-exp-progress"><span>${label(before)} → ${label(after)}</span><b>EXP +${gain}</b>
    <progress aria-label="合成前の経験値" max="100" value="${percent(before)}"></progress>
    <progress aria-label="合成後の経験値" max="100" value="${percent(after)}"></progress></div>`;
}
function changedClassLevels(main,result){
  if(!main||!result)return [];
  const before=collectV39FusionClassLevels(main)??main.fusionGrowth?.levelsByClass;
  const after=result.fusionGrowth?.levelsByClass??collectV39FusionClassLevels(result);
  if(!before||!after)return [];
  return Object.entries(after).flatMap(([name,level])=>{
    const previous=before[name]??0, diff=level-previous;
    return diff?[{name,previous,diff}]:[];
  });
}
function renderRecipeAllocation(unit,check){
  const levels=unit.fusionGrowth?.levelsByClass||{};
  const names=Object.keys(levels);
  if(!names.length)return '';
  const selected=names.includes(session.recipeSkillClass)?session.recipeSkillClass:names[0];
  const schedule=getV39GrowthSkillSchedule(unit,selected,{race:selected===unit.race,level:levels[selected]});
  const inherited=new Set(unit.fusionGrowth.inheritedClassNames||[]);
  const bounds=check.growth?.boundsByClass||{};
  return `<section class="fusion-recipe-allocation"><h4>自動Lv配分</h4>
    <div>総合Lv ${esc(unit.level)}${check.growth?.recipeAllocation?` / 最低Lv ${esc(check.growth.minimumLevel)} / 上限Lv ${esc(check.growth.recipeCap)}`:''}</div>
    <div class="fusion-toolbar" style="flex-wrap:wrap">${names.map(name=>`<button type="button" data-fusion-recipe-skill-class="${esc(name)}" aria-pressed="${name===selected}">${esc(name)} Lv${esc(levels[name])}${bounds[name]?` / ${esc(bounds[name].max)}`:''}${inherited.has(name)?' 継承':''}</button>`).join('')}</div>
    <h4>${esc(selected)} の習得スキル</h4>
    <div class="technique-list">${schedule.length?schedule.map(skill=>`<div class="fusion-recipe-skill-row">Lv${esc(skill.level)}　${esc(skill.name)}　<span>${levels[selected]>=skill.level?'習得済み':'未習得'}</span></div>`).join(''):'習得スキルなし'}</div></section>`;
}
function detail(unit,check,growthOpenClass){
  if(!unit)return '<div class="squad-empty">素材を選択すると詳細を表示します</div>';
  const display={state:null,mapData:null,showMaxHp:true,
    compareUnit:session.detailSource==='result'?mainMaterial(check):undefined};
  const recipeAllocation=unit.fusionGrowth?.recipeAllocationVersion===1;
  const content=session.detailTab==='allocation'&&recipeAllocation?renderRecipeAllocation(unit,check):session.detailTab==='skills'?`<div class="technique-list">${renderV39UnitSkills(unit,{...display,expandedName:session.expandedSkillName})}</div>`
    :session.detailTab==='equipment'?renderV39UnitEquipment(unit)
    :session.detailTab==='growth'?renderV39UnitGrowth(unit,{openClassName:growthOpenClass}):renderV39UnitAbility(unit,display);
  const growth=check.growth;
  const allocation=session.detailSource==='result'&&growth?.ok&&!session.source?`<details><summary>合成Lvの計算</summary><p>最高Lv${growth.highestLevel} ＋ 残りLv${growth.sourceLevel-growth.highestLevel} × 20% ＝ ${growth.rawLevel??growth.targetValue}${growth.rawLevel>growth.recipeCap?` → 上限Lv${growth.recipeCap}`:''}</p><p>${growth.recipeAllocation?'出現敵のクラスごとに最低必要Lvを確保し、残りを上限まで均等に配分。':'条件・獲得クラスは最低Lv1。残りは元のLv比率で配分。'}</p><p>端数EXP ${growth.baseProgress.exp.toFixed(1)}</p></details>`:'';
  return `<div class="squad-detail-header">${renderV39UnitHeading(unit,{skillSort:session.detailTab==='skills'})}${unit.soulStored?'<span>魂</span>':''}</div>
    ${renderV39DetailTabs([['status','能力'],['skills','スキル'],['equipment','装備'],['growth','成長'],...(recipeAllocation?[['allocation','配分']]:[])],session.detailTab,'data-fusion-detail-tab')}
    <div class="squad-detail-tab-content"><div class="squad-detail-tab-panel" data-fusion-detail-scroll>${content}${allocation}</div></div>`;
}
function recipeOutline(recipe){
  return {name:recipe?.合成結果,race:recipe?.composition?.race||recipe?.requirements?.[0]?.name,
    className:recipe?.composition?.className,
    fusionGrowth:{recipeName:recipe?.合成結果,gachaCatalogName:recipe?.catalog?.名称},
    fusionAppearanceClass:recipe?.requirements?.find(row=>['エンジェル','デヴィル'].includes(row?.name))?.name};
}

function recipeReadiness(state,recipe,units){
  const request={...session,recipeId:recipe.id,materialIds:[]};
  const {slots=[],levelRequirement,mainClassRequirement}=inspectV39MonsterFusion(state,request);
  if(slots.length<2||slots.length>12)return '素材条件を確認';
  if(levelRequirement.issue)return levelRequirement.issue;
  const mainSlot=Math.max(0,levelRequirement.mainSlot);
  const mainClassHint=getV39FusionMainClassFailure(mainClassRequirement);
  if(recipe.sharedClasses?.length){
    let pairFound=false;
    let levelQualified=false;
    for(const main of units){
      if(!matchesV39FusionRecipeSlot(recipe,main,0,slots[0])||getV39FusionMainClassFailure(mainClassRequirement,main))continue;
      for(const sub of units){
        if(main.id===sub.id||matchV39SharedFusionClasses(recipe,[main,sub]).some(name=>!name))continue;
        pairFound=true;
        if(getV39FusionLevelFailure(levelRequirement,[main,sub]))continue;
        levelQualified=true;
        if(inspectV39MonsterFusion(state,{...request,materialIds:[main.id,sub.id]}).available)return '合成可能';
      }
    }
    if(levelQualified)return '素材あり・配置や発動条件を確認';
    return pairFound?getV39FusionLevelFailure(levelRequirement):mainClassHint||'条件を満たす2体が不足';
  }
  const candidates=slots.map((name,index)=>units.filter(unit=>matchesV39FusionRecipeSlot(recipe,unit,index,name)
    &&(index!==mainSlot||!getV39FusionMainClassFailure(mainClassRequirement,unit))));
  const match=assignV39RecipeMaterials(recipe,candidates,levelRequirement);
  if(!match){
    if(!candidates[mainSlot].length&&mainClassHint)return mainClassHint;
    const levelHint=getV39FusionLevelFailure(levelRequirement);
    return levelHint?`使用可能な素材が不足 · ${levelHint}`:'使用可能な素材が不足';
  }
  const materialIds=match.map(unit=>unit.id);
  return inspectV39MonsterFusion(state,{...request,materialIds}).available
    ?'合成可能':'素材あり・配置や発動条件を確認';
}

const classTiers=new Map(getGameDataRows('クラス').map(row=>[row.名前,Number(row.Tire??row.Tier)||0]));
function unitTier(unit){
  const levels=unit?.fusionGrowth?.levelsByClass??collectV39FusionClassLevels(unit);
  return Math.max(0,...[unit?.race,unit?.className,...Object.keys(levels||{})].map(name=>classTiers.get(name)||0));
}
function levelInfo(requirement){
  return {tier:requirement.tier,minimum:requirement.issue?0:requirement.minimum};
}

function renderRecipePicker(host,state,recipes,check){
  const additional=session.viewingAdditionalRecipes;
  const group=session.source?session.group||'recipe':'recipe';
  const history=session.source?new Set(check.faction.discoveredFusionKeys):null;
  const testMaterials=session.source?.testMaterials;
  const pool=getV39FusionMaterials(check.faction);
  const regular=pool.filter(unit=>!inspectV39FusionMaterial(state,session.playerId,check.actor,unit,defaults,session.mode).length);
  const rows=(group==='recipe'?recipes:[]).map(recipe=>{
    const materials=isV39CorpseRecipe(recipe)?pool.filter(unit=>
      !inspectV39FusionMaterial(state,session.playerId,check.actor,unit,defaults,session.mode,{corpse:true}).length):regular;
    const counts=recipe.sharedClasses?.length?[]:recipe.requirements.flatMap((requirement,index)=>{
      if(!requirement)return [];
      const {name,count}=requirement;
      const label=describeV39FusionMaterial(requirement);
      const slot=recipe.requirements.slice(0,index).reduce((sum,row)=>sum+(row?.count??0),0);
      const owned=materials.filter(unit=>matchesV39FusionRecipeSlot(recipe,unit,slot,name)).length;
      return [{label,owned,count}];
    });
    const testOnly=(!session.source||testMaterials&&!additional)&&['テスト専用','候補','未定'].includes(recipe.状態);
    const hidden=unknownResult(check,v39FusionResultKey(recipe.合成結果));
    const status=session.source&&(!testMaterials||additional)
      ?recipe.materialFailure||recipe.levelFailure||'合成可能':recipeReadiness(state,recipe,materials);
    const band=status==='合成可能'?status:recipe.levelFailure?'Lv不足':/不足/.test(status)?'素材不足':'条件を確認';
    const rank=status==='合成可能'?0:counts.some(row=>row.owned<row.count)||recipe.materialFailure&&band==='素材不足'?2:1;
    return {
      rank,...levelInfo(getV39PickerRecipeRequirement(state,session.mode,recipe)),
      created:history?history.has(v39FusionResultKey(recipe.合成結果)):!hidden,
      id:recipe.id, label:hidden?'？？？':recipe.合成結果, preview:portrait(recipeOutline(recipe),hidden),
      readOnly:!!(recipe.levelFailure||recipe.materialFailure),
      materials:counts,ready:status==='合成可能',sharedRequirement:recipe.sharedClasses?.join('・'),
      band,tone:band==='合成可能'?'leaf':band==='条件を確認'?'gold':'red',
      notes:[recipe.sharedClasses?.length?`メイン　${recipe.requirements[0].name}、2体で ${recipe.sharedClasses.join('、')}`:counts.length?'':'素材未設定',
        status===band?'':status,testOnly?'テスト限定':''].filter(Boolean)
    };
  });
  if(group==='evolve'){
    const targets=getV39AvailableGachaMutationTargets(state,session.playerId,undefined,{includeLevelBlocked:true});
    rows.push(...targets.map(({main,outcomes})=>{
      const ready=outcomes.some(row=>!row.levelFailure);
      return {
        id:`gacha-main:${main.id}`,label:main.name,subtitle:`Lv${main.level}`,preview:portrait(main),
        tier:unitTier(main),level:main.level,ready,searchNames:outcomes.map(row=>row.label),
        band:ready?`強化先 ${outcomes.length}件`:'条件不足',tone:ready?'leaf':'gold'
      };
    }));
  }else if(additional){
    rows.push(...evolutionGuideRows(recipes,history));
  }else if(session.source){
    rows.push({id:'gacha-additional-recipes',navigation:true,label:'追加レシピ',preview:'＋',band:'召喚バトル専用'});
  }
  const presetControls=testMaterials&&!additional?`<details class="fusion-test-materials"><summary>検証用の素材セットを追加</summary>
    <div class="fusion-toolbar">${testMaterials.presets.map(({id,label})=>
      `<button type="button" data-fusion-test-preset="${esc(id)}">${esc(label)}</button>`).join('')}</div>
    <output role="status">${esc(session.message)}</output></details>`:'';
  updateV39RetainedMarkup(host,renderV39ItemListScreen3({
    title:additional?'召喚バトル専用の追加レシピ':group==='evolve'?'派生進化':'レシピ合成',titleId:'fusion-recipe-title',
    closeAction:{attribute:'data-fusion-recipe-back',label:session.recipeId||session.source?'戻る':'閉じる'},
    recipes:rows,listMode:group,
    recipeAttribute:'data-fusion-pick-recipe',controls:(session.source?gachaTabs():fusionKindTabs())+presetControls,emptyText:'選べるレシピがありません。'
  }),{preserveDetails:section=>section.matches('.fusion-test-materials')});
}

function evolutionLabel(check,outcome){
  return outcome?.replaceBaseClass&&unknownResult(check,outcome.key)?'種族進化 · ？？？':outcome?.label||'進化先を選ぶ';
}

function renderEvolutionPicker(host,state,check){
  const [main,sub]=check.materials;
  const materials=getV39FusionMaterials(check.faction);
  const available=materials.filter(unit=>
    !inspectV39FusionMaterial(state,session.playerId,check.actor,unit,defaults,session.mode).length);
  const standardIds=new Set(available.map(unit=>unit.id));
  const outcomes=(target,material)=>getV39EvolutionFusionOutcomes(state,target,material,{sizeFormsOnly:!standardIds.has(target.id)});
  let title='1 進化させる個体を選ぶ',rows;
  if(main&&sub){
    title='3 進化先を選ぶ';
    rows=check.outcomes.map(outcome=>{
      const result=inspectV39MonsterFusion(state,{...session,outcomeId:outcome.id});
      const validPreview=result.preview?.derivedCharacter?.ok;
      return {id:`evolution-outcome:${outcome.id}`,label:evolutionLabel(check,outcome),
        ...levelInfo(getV39PickerOutcomeRequirement(state,session.mode,main,outcome)),
        ready:result.available,created:hasV39DiscoveredFusion(check.faction,outcome.key),searchNames:[main.name,sub.name],
        preview:portrait(result.preview,unknownResult(check,outcome.key)),
        band:validPreview?`Lv${main.level} → Lv${result.preview.level}`:'条件を確認',notes:validPreview?[]:result.reasons,readOnly:!validPreview};
    });
  }else{
    if(main)title=`2 素材を選ぶ · ${main.name}`;
    const candidates=main?available.filter(unit=>unit.id!==main.id)
      :materials.filter(unit=>!unit.facilityStored&&!unit.soulStored
        &&!inspectV39FusionMaterial(state,session.playerId,check.actor,unit,defaults,session.mode,{retainedMain:true}).length);
    rows=candidates.flatMap(unit=>{
      let count=0;
      const base=main||unit;
      const ready=(main?[unit]:available).some(material=>{
        if(material.id===base.id)return false;
        const options=outcomes(base,material);
        count+=options.length;
        if(check.accessReasons.length)return count>0;
        return options.some(option=>!getV39FusionLevelFailure(getV39PickerOutcomeRequirement(state,session.mode,base,option),[base,material]));
      })&&!check.accessReasons.length;
      return count?[{id:`evolution-unit:${unit.id}`,label:unit.name,subtitle:`Lv${unit.level}`,preview:portrait(unit),
        tier:unitTier(unit),level:unit.level,ready,tone:ready?'leaf':'gold',
        band:!ready?'条件不足':main?`進化先 ${count}件`:'進化可能',notes:main&&unit.facilityStored?[`格納 · ${unit.facilityStored.name}`]:main&&unit.soulStored?['魂']:[]}]:[];
    });
  }
  const accessReason=check.accessReasons.join(' / ');
  const controls=`<div>${fusionKindTabs()}<div class="fusion-toolbar">${fusionMethodControls(check)}</div>
    ${accessReason?`<p class="fusion-picker-status" role="status">${esc(accessReason)}</p>`:''}</div>`;
  updateV39RetainedMarkup(host,renderV39ItemListScreen3({title,titleId:'fusion-evolution-title',
    closeAction:{attribute:'data-fusion-recipe-back',label:'戻る'},controls,
    recipes:rows,listMode:'evolve',recipeAttribute:'data-fusion-pick-recipe',
    emptyText:main&&sub?check.reasons.filter(reason=>!check.accessReasons.includes(reason)).join(' / '):'条件を満たす候補がありません。'}));
}

function evolutionGuideRows(recipes,history){
  return getV39GachaEvolutionGuides(recipes).map(({result,materialLabels})=>{
    const name=result.name;
    return {
      id:'gacha-evolution-guide',label:name,preview:portrait(result),band:'派生進化へ',rank:1,
      created:history.has(v39FusionResultKey(name)),searchNames:materialLabels,
      notes:[`派生進化でメインを選び、強化先「${name}」を選択`,...materialLabels]
    };
  });
}

function renderMutationOutcomePicker(host,state){
  const [target]=getV39AvailableGachaMutationTargets(state,session.playerId,session.mutationMainId,{includeLevelBlocked:true});
  const faction=state.players.find(player=>player.id===session.playerId)?.factionState;
  const materials=new Map((faction?.units||[]).map(unit=>[unit.id,unit]));
  const history=new Set(faction?.discoveredFusionKeys);
  const rows=(target?.outcomes||[]).map(outcome=>{
    const slots=outcome.subIdsBySlot??[outcome.subIds];
    const counts=outcome.distinctSubSpecies
      ?[{label:'異属性スライム',owned:slots[0].length,count:2}]
      :slots.map(ids=>{
        const first=materials.get(ids[0]);
        const sameRace=first?.race&&ids.every(id=>materials.get(id)?.race===first.race);
        return {label:ids.length===1?first?.name||'素材':sameRace?first.race:'候補素材',owned:ids.length,count:1};
      });
    return {
    id:`gacha-outcome:${outcome.id}`,label:outcome.label,preview:portrait(outcome.preview),
    ...levelInfo(getV39PickerOutcomeRequirement(state,session.mode,target.main,outcome)),
    searchNames:[target.main.name,...slots.flat().map(id=>materials.get(id)?.name)],
    created:history.has(gachaEvolutionKey(target.main,outcome)),
    materials:counts,ready:!outcome.levelFailure,
    readOnly:!!outcome.levelFailure,band:outcome.levelFailure?'Lv不足':'進化可能',tone:outcome.levelFailure?'red':'leaf',
    notes:[outcome.levelFailure||(outcome.distinctSubSpecies?'異なる属性のスライムを2体選ぶ':outcome.subIdsBySlot?outcome.subIdsBySlot.map(ids=>materials.get(ids[0])?.race).join(" ＋ "):outcome.subIds.length===1
      ?`素材 ${materials.get(outcome.subIds[0])?.name} Lv${materials.get(outcome.subIds[0])?.level}`
      :`選べる素材 ${outcome.subIds.length}体`)]
    };
  });
  updateV39RetainedMarkup(host,renderV39ItemListScreen3({
    title:target?`2 強化先を選ぶ · ${target.main.name}`:'2 強化先を選ぶ',
    titleId:'fusion-outcome-title',listMode:'evolve',closeAction:{attribute:'data-fusion-recipe-back',label:'戻る'},
    recipes:rows,controls:gachaTabs(),recipeAttribute:'data-fusion-pick-recipe',emptyText:'使える強化先がありません。'
  }));
}

function renderGachaOutcomeControls(check){
  if(!check.outcomes?.length)return '';
  const outcomes=check.outcomes.map(row=>
    `<option value="${esc(row.id)}"${check.outcome?.id===row.id?' selected':''}>${esc(row.label)}</option>`).join('');
  const appearances=check.appearanceClasses.map(name=>
    `<option value="${esc(name)}"${check.appearance===name?' selected':''}>${esc(name)}</option>`).join('');
  return `${session.mutationRecipe||check.outcomes.length<2?'':`<label>合成結果<select data-fusion-outcome><option value="">結果を選ぶ</option>${outcomes}</select></label>`}
    ${check.appearanceClasses.length>1?`<label>外見<select data-fusion-appearance>${appearances}</select></label>`:''}`;
}

function render(){
  if(!session)return;
  const state=currentState();
  if(state.activePlayerId!==session.playerId||state.timeline.turnNumber!==session.turn||state.activeWorldId!==session.world){close();return;}
  if(session.pickingRecipe)return withV39FusionPickerData(state,()=>renderFusionBody(state));
  renderFusionBody(state);
}
function renderFusionBody(state){
  let host=document.getElementById('v39-fusion-modal');
  if(!host){host=document.createElement('div');host.id='v39-fusion-modal';document.body.append(host);}
  host.toggleAttribute('data-fusion-lab',Boolean(session.source));
  const recipes=getV39FusionRecipes(state);
  if(!session.source&&!usingEvolution()&&session.recipeId&&!recipes.some(r=>r.id===session.recipeId)){
    Object.assign(session,{recipeId:undefined,materialIds:[],activeSlot:0,candidateId:'',confirming:false,pickingRecipe:true});
  }
  const check=inspectV39MonsterFusion(state,session),units=getV39FusionMaterials(check.faction),recipe=check.recipe;
  if(session.pickingRecipe){
    session.materialPicker=null;
    if(usingEvolution())renderEvolutionPicker(host,state,check);
    else if(session.viewingAdditionalRecipes)renderRecipePicker(host,state,
      getV39GachaFusionRecipeList(state,session.playerId,[],{additional:true}),check);
    else if(session.mutationMainId)renderMutationOutcomePicker(host,state);
    else renderRecipePicker(host,state,session.source&&!session.source.testMaterials&&(!session.group||session.group==='recipe')
      ?getV39GachaFusionRecipeList(state,session.playerId,session.source.getKnownRecipes?.()):recipes,check);
    const page=usingEvolution()?'evolution-'+session.materialIds.length:session.viewingAdditionalRecipes?'additional':
      session.mutationMainId?'outcome':session.group||'recipe';
    session.listSettings??={};
    bindFusionList(host,session.listSettings[page]??={});
    return;
  }
  const expFusion=usingExpFusion();
  const evolution=usingEvolution();
  const keepsMain=!!(expFusion||evolution||session.mutationRecipe);
  session.activeSlot=Math.min(session.activeSlot,Math.max(0,(check.slots?.length||1)-1));
  const required=check.slots?.[session.activeSlot],candidates=session.created?[]:units.filter(u=>matchesSlot(u,required,recipe));
  const stage=session.created?undefined:session.confirming?'confirm':session.pickingSlot?'candidate':'overview';
  const candidateHeading=choosingExpSubs()?'サブ素材（複数選択）':recipe?.sharedClasses?.length?(session.activeSlot===0?'メイン · '+required:'サブ'):keepsMain?required:`素材${session.activeSlot+1} · ${required||''}`;
  const materialOptions=unit=>({
    showPosition:false,
    selected:choosingExpSubs()?session.materialIds.slice(1).includes(unit.id):unit.id===session.candidateId,
    unavailableReason:(unit===candidate?reasons:candidateReasons(state,check,unit))[0],
    iconContext:unit.soulStored?'魂 / 合成専用':unit.facilityStored?`格納 · ${unit.facilityStored.name} (${unit.facilityStored.tileKey})`:'素材候補'
  });
  let picker;
  if(session.source&&stage==='candidate'){
    if(session.materialPicker?.slot!==session.activeSlot)session.materialPicker={slot:session.activeSlot};
    picker=createV39RosterPicker(candidates,{
      state:session.materialPicker,party:session.source.getPartyIds?.()??[],isDead:u=>u.hp<=0||u.state==='死亡',
      heading:candidateHeading,label:'素材候補',attribute:'data-fusion-candidate',gridAttribute:'data-fusion-candidates',
      options:materialOptions,emptyText:'条件を満たす種族・クラスがありません'
    });
  }else session.materialPicker=null;
  const visible=picker?.rows??candidates;
  if(!visible.some(u=>u.id===session.candidateId)){
    const stored=session.materialIds[session.activeSlot];
    session.candidateId=(!picker||visible.some(u=>u.id===stored)?stored:'')
      ||visible.find(u=>!candidateReasons(state,check,u).length)?.id||visible[0]?.id||'';
  }
  const candidate=visible.find(u=>u.id===session.candidateId),reasons=candidate?candidateReasons(state,check,candidate):['候補がありません'];
  if(stage==='overview'||stage==='confirm')session.detailSource='result';
  const result=session.created||check.preview,detailUnit=session.created||(session.detailSource==='result'?check.preview:candidate);
  const hidden=!session.created&&unknownResult(check,check.discoveryKey||v39FusionResultKey(recipe?.合成結果));
  const resultLabel=hidden?(evolution?evolutionLabel(check,check.outcome):'？？？'):result?.name||recipe?.合成結果||'レシピを選択';
  const outline=recipeOutline(recipe);
  const main=mainMaterial(check);
  const classChanges=hidden?[]:changedClassLevels(main,result);
  const levelSummary=classChanges.map(({name,diff})=>`${name}${diff>0?'＋':''}${diff}Lv`).join(' / ');
  const increasedClasses=classChanges.filter(change=>change.diff>0);
  const growthOpenClass=session.detailSource==='result'&&session.detailTab==='growth'
    ? (increasedClasses.find(change=>change.name===check.outcome?.className)
      ??increasedClasses.find(change=>change.previous===0)
      ??increasedClasses[0])?.name
    : undefined;
  const detailKey=`${session.detailSource}:${detailUnit?.id}:${session.activeSlot}:${session.detailTab}:${growthOpenClass??''}`;
  const newSkills=hidden?[]:getV39NewSkillNames(main,result);
  const animating=session.animating;
  const timing=animating?` style="--fusion-gather-ms:${fusionConvergeMs}ms;--fusion-reveal-ms:${fusionRevealMs}ms"`:'';
  const spentExp=session.confirming&&session.source&&!expFusion?check.materials.slice(keepsMain?1:0)
    .map(unit=>`${unit.name} ${unit.exp??unit.status?.exp??'—'}`).join(' / '):'';
  const preview=`<div class="fusion-preview fusion-result${animating?' animating':''}" data-fusion-preview${animating&&fusionInversionEnabled?" data-fusion-invert":""}${timing}>
    <span class="fusion-preview-label">${session.created?'合成完了':'合成後のユニット'}</span>
    ${animating?renderFusionVortex(session.animationMaterials):''}${portrait(result||outline,hidden||(session.source&&!result))}
    <h3>${esc(resultLabel)}</h3><b>${result?`Lv${result.level}`:'素材を選択してください'}</b>
    ${levelSummary?`<small>${esc(levelSummary)}</small>`:''}
    ${newSkills.length?`<small class="fusion-new-skills" data-fusion-acquired-skills>獲得スキル　${newSkills.map(esc).join('、')}</small>`:''}
    ${session.confirming?`<p class="fusion-confirm-warning">${keepsMain?'メイン以外の素材を消費し、メインを強化します。':'素材と素材の未使用EXPを消費します。'}元に戻せません。${spentExp?`<br>消費する未使用EXP　${esc(spentExp)}`:''}</p>`:''}</div>`;
  const toolbar=`${fusionKindTabs()}<div class="fusion-toolbar"><button type="button" data-fusion-recipe-open>${evolution?'個体を選び直す':session.mutationRecipe?'進化先を選び直す':expFusion?'メインを選び直す':session.source?'レシピを選び直す':'合成を選ぶ'}</button><span>${esc(session.mutationRecipe?.label||resultLabel)}</span>
    ${session.source?.testMaterials&&!keepsMain&&!session.confirming&&check.slots?.length>=2?'<button type="button" data-fusion-test-fill>素材をそろえる</button>':''}
    ${session.mutationRecipe?renderGachaOutcomeControls(check):''}
    ${fusionMethodControls(check)}</div>`;
  const slots=(check.slots||[]).map((name,index)=>{
    const label=recipe?.sharedClasses?.length?(index===0?'メイン '+name:'サブ'):keepsMain?name:`${index===check.levelRequirement?.mainSlot?'メイン':`素材${index+1}`} ${name}`;
    const unit=units.find(row=>row.id===session.materialIds[index]);
    return {
      id:index,selected:index===session.activeSlot,label,
      content:unit?renderV39UnitCard(unit,{layout:'tile',embedded:true,interactive:false,meta:label,
        snapshot:!!session.source,showVitals:false,showPosition:false}):''
    };
  });
  const rows=stage==='candidate'&&!picker?candidates.map(unit=>renderV39UnitCard(unit,{
    layout:'icon',attribute:'data-fusion-candidate',snapshot:false,...materialOptions(unit)
  })):[];
  const actions=session.created
    ? [{attribute:'data-fusion-done',label:session.animating?'演出をスキップ':'閉じる'},{attribute:'data-fusion-next',label:'続けて合成'}]
    : session.confirming
      ? [{attribute:'data-fusion-back',label:'戻る'},{attribute:'data-fusion-commit',label:'消費して合体する',disabled:!check.available}]
      : stage==='candidate'
        ? [{attribute:'data-fusion-slot-back',label:'戻る'},
          ...(!evolution?[{attribute:'data-fusion-choose',
            label:choosingExpSubs()?`${session.materialIds.length-1}体を選ぶ`:`${expFusion||session.mutationRecipe?required:`素材${session.activeSlot+1}`}に選ぶ`,
            disabled:choosingExpSubs()?session.materialIds.length<2:reasons.length>0}]:[])]
        : [{attribute:evolution?'data-fusion-evolution-back':session.mutationRecipe?'data-fusion-outcome-back':'data-fusion-recipe-open',label:'戻る'},
          {attribute:'data-fusion-confirm',label:'合体を確認',disabled:!check.available}];
  const status=session.created?(keepsMain?'メインを強化しました。':'新しいユニットを作成しました。'):session.message||
    (session.detailSource==='material'&&candidate&&reasons.length?reasons.join(' / '):check.reasons.join(' / ')||check.warnings?.join(' / ')||'合成内容を確認できます');
  const detailSource=stage!=='candidate'?'':`<div class="fusion-detail-source" role="tablist" aria-label="詳細の対象">
    <button data-fusion-source="material" aria-selected="${session.detailSource==='material'}">選択素材</button>
    <button data-fusion-source="result" aria-selected="${session.detailSource==='result'}">合成後</button>
  </div>`;
  const detailContent=hidden&&session.detailSource==='result'&&result
    ?renderV39UnitAbility(result,{state:null,mapData:null,statusOnly:true,hideIdentity:true,compareUnit:evolution?mainMaterial(check):undefined}):detail(detailUnit,check,detailKey!==session.lastDetailKey?growthOpenClass:undefined);
  updateV39RetainedMarkup(host,renderV39ItemListScreen3({
    title:session.source?gachaGroups[selectedGroup()]:'モンスター合成',titleId:'fusion-title',caption:session.source?'':session.mode==='facility'?'施設 / AP消費なし':`AP${check.cost}`,
    tabs:session.source?gachaTabs():'',
    closeAction:session.source?{attribute:'data-gacha-fusion-back',label:'戻る'}:{attribute:'data-fusion-close',label:'×',ariaLabel:'閉じる'},
    headerAction:{attribute:'data-fusion-warp',label:fusionInversionEnabled?'歪み ON':'歪み OFF',ariaLabel:'発光時の色反転',pressed:fusionInversionEnabled,disabled:animating},
    relationship:!!session.source,multipleMaterials:expFusion,
    preview:session.source&&!session.created?`<div class="v39-fusion-flow">↓　${slots.length}枠から${keepsMain?"メイン強化":"合成結果"}</div>`+preview:preview,controls:session.created?'':toolbar,slots:session.created?[]:slots,slotAttribute:'data-fusion-slot',
    candidateHeading,candidatePicker:picker?.render(),
    candidateScope:session.source?'自分のユニット':isV39FusionTerritoryScope(state,session.playerId,check.actor)?'自領全域':`周囲${resolveV39FusionMaterialRadius(check.actor)}マス`,
    candidates:rows,showCandidates:!session.created,
    emptyText:'条件を満たす種族・クラスがありません',
    detail:detailSource+detailContent,status,actions,stage,
    progress:expFusion?renderFusionExp(main,result):''
  }),{preserveInput:true,preserveDetails:section=>!section.hasAttribute('data-v39-empty-section')&&detailKey===session.lastDetailKey});
  picker?.bind(host.querySelector('.fusion-material-pane'),next=>{
    if(candidate?next.includes(candidate):!next.length)return false;
    // Only the preview changes. Keep checked EXP materials across searches.
    render();
    return true;
  });
  if(detailKey!==session.lastDetailKey)host.querySelector('[data-fusion-detail-scroll]')?.scrollTo(0,0);
  session.lastDetailKey=detailKey;
}
export function openV39FusionModal(actorId,mode='skill'){
  if(session||window.isV39MapInputLocked?.())return false;
  const state=currentState();window.cancelV39SelectedUnitAttack?.('fusion-selected');window.cancelV39SelectedUnitMove?.();
  session={playerId:state.activePlayerId,actorId,mode,turn:state.timeline.turnNumber,world:state.activeWorldId,materialIds:[],activeSlot:0,candidateId:'',detailSource:'material',detailTab:'status',message:'',pickingRecipe:true};
  lock=window.beginV39MapInputLock?.('fusion-modal')??null;render();return true;
}
export function closeV39PrebattleFusion(source){
  if(source&&session?.source===source)close();
}

export function openV39PrebattleFusion(source){
  if(session)return false;
  const state=source.getState();
  session={source,playerId:state.activePlayerId,mode:'prebattle',turn:state.timeline.turnNumber,world:state.activeWorldId,materialIds:[],activeSlot:0,candidateId:'',detailSource:'material',detailTab:'status',message:'',pickingRecipe:true};
  render();return true;
}
window.openV39FusionModal=openV39FusionModal;
document.addEventListener('click',event=>{
  const el=event.target instanceof Element?event.target:null,trigger=el?.closest('[data-v39-fusion-open]');
  if(trigger){openV39FusionModal(trigger.dataset.v39FusionOpen,trigger.dataset.fusionMode||'skill');return;}
  if(!session||!el?.closest('#v39-fusion-modal'))return;
  if(session.source){
    const group=el.closest('[data-gacha-group]')?.dataset.gachaGroup;
    if(group){
      if(group!==selectedGroup()||session.created||(!usingExpFusion()&&(!session.pickingRecipe||session.mutationMainId||session.viewingAdditionalRecipes)))openGachaGroup(group);
      return;
    }
    if(el.closest('[data-gacha-fusion-back],[data-fusion-recipe-open],[data-fusion-outcome-back]')){
      if(session.confirming){session.confirming=false;render();}
      else if(usingExpFusion()&&el.closest('.fusion-toolbar'))openGachaGroup('exp');
      else backToGachaList();
      return;
    }
  }
  const testMaterials=session.source?.testMaterials;
  const preset=el.closest('[data-fusion-test-preset]');
  if(testMaterials&&preset){
    session.message=`${testMaterials.addPreset(preset.dataset.fusionTestPreset)}体追加しました。`;
    render();return;
  }
  if(testMaterials&&el.closest('[data-fusion-test-fill]')){
    const check=inspectV39MonsterFusion(currentState(),session);
    const result=testMaterials.fillSlots(check.slots??[],session.materialIds,Math.max(0,check.levelRequirement?.mainSlot??0),
      check.recipe?.sharedClasses,check.mainClassRequirement,check.recipe);
    if(result){
      Object.assign(session,{materialIds:result.materialIds,pickingSlot:false,detailSource:'result',confirming:false,
        message:result.added.length?`不足素材を${result.added.length}体追加しました。`:'所持ユニットから素材を選びました。'});
    }else session.message='このレシピの素材を補充できません。';
    render();return;
  }
  const kind=el.closest('[data-fusion-kind]')?.dataset.fusionKind;
  if(kind){
    const nextIsEvolution=kind==='evolution';
    session.pickingSlot=false;
    if(nextIsEvolution!==usingEvolution())Object.assign(session,{recipeId:nextIsEvolution?V39_EVOLUTION_FUSION_ID:undefined,materialIds:[],outcomeId:'',activeSlot:0,candidateId:'',detailSource:'material',confirming:false,message:''});
    session.pickingRecipe=true;render();return;
  }
  if(el.closest('[data-fusion-recipe-open]')){
    session.pickingSlot=false;
    if(usingEvolution()){session.materialIds=[];session.outcomeId='';session.confirming=false;}
    session.mutationMainId='';session.pickingRecipe=true;render();return;
  }
  if(el.closest('[data-fusion-evolution-back]')){
    session.outcomeId='';session.pickingRecipe=true;render();return;
  }
  if(el.closest('[data-fusion-recipe-back]')){backFromRecipePicker();return;}
  const recipeButton=el.closest('[data-fusion-pick-recipe],[data-recipe-detail]');
  if(recipeButton){
    const recipeId=recipeButton.dataset.fusionPickRecipe;
    if(recipeButton.hasAttribute('data-recipe-detail')){
      showV39RecipeDetail(recipeButton,recipeId?()=>selectRecipe(recipeId):null);
    }else selectRecipe(recipeId);
    return;
  }
  function selectRecipe(recipeId){
    session.pickingSlot=false;
    if(session.source&&recipeId==='gacha-additional-recipes'){
      session.viewingAdditionalRecipes=true;render();return;
    }
    if(session.source&&session.viewingAdditionalRecipes&&recipeId==='gacha-evolution-guide'){
      openGachaGroup('evolve');return;
    }
    const state=currentState();
    if(usingEvolution()){
      if(recipeId.startsWith('evolution-unit:')){
        session.materialIds.push(recipeId.slice('evolution-unit:'.length));
        const check=inspectV39MonsterFusion(state,session);
        if(!check.outcome||!check.preview?.derivedCharacter?.ok){render();return;}
        session.outcomeId=check.outcome.id;
      }else if(recipeId.startsWith('evolution-outcome:')){
        session.outcomeId=recipeId.slice('evolution-outcome:'.length);
      }else return;
      Object.assign(session,{activeSlot:1,candidateId:session.materialIds[1],pickingRecipe:false,detailSource:'result',confirming:false,message:''});
      render();return;
    }
    if(session.source&&recipeId.startsWith('gacha-main:')){
      session.mutationMainId=recipeId.slice('gacha-main:'.length);
      render();return;
    }
    if(session.source&&session.mutationMainId&&recipeId.startsWith('gacha-outcome:')){
      const [target]=getV39AvailableGachaMutationTargets(state,session.playerId,session.mutationMainId);
      const mutation=target?.outcomes.find(row=>row.id===recipeId.slice('gacha-outcome:'.length));
      if(!mutation)return;
      const options=mutation.subIdsBySlot??[mutation.subIds];
      const materialIds=[target.main.id,...options.map(ids=>ids.length===1?ids[0]:'')];
      const missing=materialIds.indexOf('');
      const activeSlot=missing<0?1:missing;
      Object.assign(session,{recipeId:V39_GACHA_MUTATION_FUSION_ID,mutationRecipe:mutation,materialIds,
        outcomeId:mutation.id,appearanceClass:mutation.appearanceClass,activeSlot,candidateId:materialIds[activeSlot],
        detailSource:missing<0?'result':'material',confirming:false,pickingRecipe:false,mutationMainId:'',message:''});
      render();return;
    }
    const allowed=(session.source&&!testMaterials
      ?getV39AvailableGachaFusionRecipes(state,session.playerId).some(recipe=>recipe.id===recipeId)
      :getV39FusionRecipes(state).some(recipe=>recipe.id===recipeId));
    if(!allowed)return;
    if(recipeId!==session.recipeId||session.mutationRecipe)Object.assign(session,{recipeId,mutationRecipe:null,materialIds:[],outcomeId:'',appearanceClass:'',activeSlot:0,candidateId:'',detailSource:'material',confirming:false,pickingSlot:recipeId===V39_GACHA_EXP_FUSION_ID,expSubPrevious:null,message:''});
    session.pickingRecipe=false;
    render();return;
  }
  if(el.closest('[data-fusion-close]')){close();return;}
  if(el.closest('[data-fusion-next]')&&session.created){
    if(session.source){openGachaGroup(selectedGroup());return;}
    clearTimeout(timer);timer=null;
    Object.assign(session,{created:null,animating:false,busy:false,confirming:false,pickingSlot:false,animationMaterials:[],originalMain:null,materialIds:[],mutationRecipe:null,outcomeId:'',appearanceClass:'',activeSlot:0,candidateId:'',detailSource:'material',expandedSkillName:'',message:'',lastDetailKey:null});
    if(usingEvolution())session.pickingRecipe=true;
    render();return;
  }
  if(el.closest('[data-fusion-done]')){if(session.animating){clearTimeout(timer);session.animating=false;render();}else close();return;}
  if(session.animating)return;
  if(el.closest('[data-fusion-warp]')){
    fusionInversionEnabled=!fusionInversionEnabled;
    render();
    return;
  }
  const source=el.closest('[data-fusion-source]'),tab=el.closest('[data-fusion-detail-tab]');
  if(source){session.detailSource=source.dataset.fusionSource;render();return;}
  if(tab){session.detailTab=tab.dataset.fusionDetailTab;render();return;}
  const recipeSkillClass=el.closest('[data-fusion-recipe-skill-class]');
  if(recipeSkillClass){session.recipeSkillClass=recipeSkillClass.dataset.fusionRecipeSkillClass;render();return;}
  const technique=el.closest('[data-v39-character-skill]');
  if(technique){session.expandedSkillName=session.expandedSkillName===technique.dataset.v39CharacterSkill?'':technique.dataset.v39CharacterSkill;render();return;}
  if(session.created||session.busy)return;
  const slot=el.closest('[data-fusion-slot]'),candidate=el.closest('[data-fusion-candidate]');
  if(slot){
    const index=Number(slot.dataset.fusionSlot);
    if(usingExpFusion()&&index>0&&!session.materialIds[0])return;
    session.activeSlot=usingExpFusion()&&index>0?1:index;
    session.candidateId=session.materialIds[index]||'';
    if(usingExpFusion()&&index>0)session.expSubPrevious=[...session.materialIds];
    session.detailSource='material';session.pickingSlot=true;session.confirming=false;session.message='';render();return;
  }
  if(el.closest('[data-fusion-slot-back]')){leaveFusionSlot(true);return;}
  if(candidate){
    const id=candidate.dataset.fusionCandidate;
    if(choosingExpSubs()){
      const state=currentState(),check=inspectV39MonsterFusion(state,session);
      const unit=getV39FusionMaterials(check.faction).find(row=>row.id===id);
      if(!unit||candidateReasons(state,check,unit).length)return;
      if(session.materialIds.includes(id))session.materialIds=session.materialIds.filter(entry=>entry!==id);
      else session.materialIds.push(id);
    }
    session.candidateId=id;session.detailSource='material';session.message='';render();return;
  }
  if(el.closest('[data-fusion-choose]')){
    if(choosingExpSubs()){if(session.materialIds.length>=2)leaveFusionSlot(false);return;}
    const state=currentState(),check=inspectV39MonsterFusion(state,session),unit=getV39FusionMaterials(check.faction).find(u=>u.id===session.candidateId);
    if(unit&&matchesSlot(unit,check.slots?.[session.activeSlot],check.recipe)&&!candidateReasons(state,check,unit).length){
      const slot=session.activeSlot;
      if(session.mutationRecipe)session.detailSource='result';
      else if(session.materialIds[slot]!==unit.id){session.outcomeId='';session.appearanceClass='';}
      session.materialIds[slot]=unit.id;
      session.message='';session.confirming=false;
      const next=(check.slots||[]).findIndex((_,i)=>!session.materialIds[i]);
      if(next>=0){session.activeSlot=next;session.candidateId='';}
      session.pickingSlot=usingExpFusion()&&slot===0&&next===1;
      if(session.pickingSlot)session.expSubPrevious=[...session.materialIds];
      session.detailSource=session.pickingSlot?'material':'result';
    }
    render();return;
  }
  if(el.closest('[data-fusion-confirm]')){if(inspectV39MonsterFusion(currentState(),session).available){session.pickingSlot=false;session.confirming=true;session.detailSource='result';render();}return;}
  if(el.closest('[data-fusion-back]')){session.confirming=false;render();return;}
  if(el.closest('[data-fusion-commit]')&&session.confirming){
    session.busy=true;
    const originalMain=mainMaterial(inspectV39MonsterFusion(currentState(),session));
    const result=executeV39MonsterFusion(currentState(),session);
    if(!result.ok){session.busy=false;session.confirming=false;session.message=result.reason;render();return;}
    const oldFaction=currentState().players.find(player=>player.id===session.playerId)?.factionState;
    const byId=new Map(getV39FusionMaterials(oldFaction).map(unit=>[unit.id,unit]));
    const materials=session.materialIds.map(id=>byId.get(id)).filter(Boolean);
    session.animationMaterials=usingExpFusion()?materials.slice(0,6):materials;
    session.originalMain=originalMain;
    Object.assign(session,{created:result.created,animating:true,confirming:false,detailSource:'result',detailTab:'status',expandedSkillName:''});
    if(session.source)session.source.commit(result.state,materials,{
      unitName:result.created.name,newSkillNames:getV39NewSkillNames(originalMain,result.created),expFusion:usingExpFusion()
    });
    else{
      window.setV39GameState({players:result.state.players},{reason:'monster-fusion-created'});
      window.refreshV39SquadDerivedUI?.();window.refreshV39MapEntities?.();
    }
    render();
    const current=session;
    const audio=getGameAudioController();
    audio.playSe('fusionGather');
    const vortex=document.querySelector('#v39-fusion-modal .fusion-vortex');
    if(vortex?.hasAttribute('data-fusion-particles')){
      void playV39FusionParticles(vortex,session.animationMaterials.map(fusionArtwork),
        fusionArtwork(session.created),fusionConvergeMs,fusionRevealMs);
    }else if(vortex){
      void playV39FusionMesh(vortex.querySelector('.fusion-vortex-mesh'),vortex.querySelector('.fusion-vortex-center'),
        session.animationMaterials.map(fusionArtwork),fusionConvergeMs);
    }
    timer=setTimeout(()=>{
      if(session!==current||!current.animating)return;
      audio.playSe('fusionSuccess');
      timer=setTimeout(()=>{
        if(session!==current||!current.animating)return;
        timer=null;
        current.animating=false;
        render();
      },fusionRevealMs);
    },fusionConvergeMs);
  }
});
document.addEventListener('change',event=>{
  const el=event.target;if(!session||session.created||!(el instanceof HTMLSelectElement)||!el.closest('#v39-fusion-modal'))return;
  if(el.matches('[data-list-option],[data-roster-filter],.technique-sort select'))return;
  if(el.matches('[data-fusion-skill]'))session.skillName=el.value;
  if(el.matches('[data-fusion-mode]')){session.mode=el.value;session.skillName='';}
  if(el.matches('[data-fusion-outcome]')){session.outcomeId=el.value;session.appearanceClass='';session.detailSource='result';}
  if(el.matches('[data-fusion-appearance]'))session.appearanceClass=el.value;
  session.confirming=false;session.message='';render();
});
window.addEventListener('keydown',event=>{
  if(event.key!=='Escape'||!session||document.getElementById('v39-recipe-detail')?.open)return;
  if(session.confirming){session.confirming=false;render();}
  else if(session.pickingRecipe)backFromRecipePicker();
  else if(session.source)backToGachaList();
  else if(session.pickingSlot)leaveFusionSlot(true);
  else close();
});
for(const name of ['v39:save-loaded','v39:field-generated'])window.addEventListener(name,close);
window.addEventListener('v39:game-state-changed',()=>{if(session)render();});
