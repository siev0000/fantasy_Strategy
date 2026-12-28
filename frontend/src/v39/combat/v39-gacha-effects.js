import {getGameAudioController} from "../../lib/audio-player.js";
import {resolveV39DefenseKind} from "../../lib/v39-defense-rules.js";
import {HEX_TILE_CONFIG} from "../../lib/phaser-map-panel-config.js";
import {MAP_ENTITY_SIZE_RULES,resolveV39GachaFighterImageSize} from "../../lib/map-entity-size-rules.js";
import {V39AreaEffectPlayer} from "../../lib/v39-area-effect-player.js";
import {playV39MapEffect,resolveV39GachaStormLayout} from "./v39-effect-player.js";
import {showV39CombatEntryPopups,showDelayedHpBar,showOutcomePopup} from "./v39-combat-feedback.js";

// The overlay shares the battlefield camera, with the hex effect origin above the tile row.
export function projectV39GachaEffectCamera({tileWidth,tileHeight,groundHeight=tileHeight,offset,verticalOffset=0,height}) {
  const zoomX=tileWidth/HEX_TILE_CONFIG.width;
  const zoomY=tileHeight/HEX_TILE_CONFIG.width;
  return {
    zoomX,zoomY,
    scrollX:-offset/zoomX,
    scrollY:HEX_TILE_CONFIG.height/2-(height-groundHeight-tileHeight*.5+verticalOffset)/zoomY
  };
}

const referenceSize=resolveV39GachaFighterImageSize({SIZ:MAP_ENTITY_SIZE_RULES.unit.previewSiz});

// Fractions of the right-facing sprite, measured from its bottom left.
function mouthAnchor(unit){
  const race=unit.derivedCharacter?.raceRow;
  const name=race?.名前||unit.race||unit.name||"";
  if(race?.種類==="粘体"||/スライム/.test(name))return [.75,.4];
  if(/ドラゴン|ワイバーン|ドレイク|竜|龍/.test(name))return [.8,.7];
  if(Number(race?.脚数)>=4||race?.種類==="動物"||race?.種類==="蟲")return [.85,.55];
  return [.65,.85];
}

function fighterEffectGeometry(fighter,view){
  if(!(fighter?.imageHeight>0)||!(view?.tileWidth>0)||!(view.tileHeight>0))return;
  const {tile,width,imageWidth,imageHeight,unit}=fighter;
  const [x,y]=mouthAnchor(unit);
  // Match the trimmed artwork, including its foot inset and the stage mirror.
  const spriteHeight=HEX_TILE_CONFIG.width*imageHeight;
  const center=(tile+width/2)*HEX_TILE_CONFIG.width;
  const spriteWidth=HEX_TILE_CONFIG.width*imageWidth;
  const dx=(x-.5)*spriteWidth;
  const inset=(view.footInset??view.tileHeight*.07)/view.tileHeight;
  const bottom=HEX_TILE_CONFIG.height/2+(.5+inset-(fighter.hover??0))*HEX_TILE_CONFIG.width;
  return {
    occupancy:{x:tile,width,z:fighter.level,height:fighter.bodyHeight},
    mouthToward:target=>({x:center+Math.sign(target.x-center)*dx,y:bottom-y*spriteHeight}),
    torso:{x:center,y:bottom-spriteHeight/2},
    spriteWidth,spriteHeight,
    scale:Math.max(.5,Math.min(2,Math.max(imageWidth,imageHeight)/referenceSize))
  };
}

export function createV39GachaEffects(host,onBusyChange,{mirrored=false,visualHp,resolveFighter,resolveTargetColumn,terrain,beforeAttack,onAttackRelease,afterAttack,playUnitMotion,onCombatMessage,react=()=>{}}={}) {
  let view;
  let game;
  let scene;
  let player;
  let ready;
  let finishBoot;
  let finishAnnouncement;
  let closed=false;
  let sleepPending=false;
  let queued=0;
  let tail=Promise.resolve();
  const jobsByEntries=new WeakMap();
  const unlinkedEffects=new Set();
  const scheduledEntries=new WeakSet();
  const tileCenter=({x,y})=>({x:(x+.5)*HEX_TILE_CONFIG.width,y:(y+.5)*HEX_TILE_CONFIG.height});

  function applyView() {
    if(!view||!scene)return;
    const {width,height}=view;
    if(game.scale.width!==width||game.scale.height!==height)game.scale.resize(width,height);
    const {zoomX,zoomY,scrollX,scrollY}=projectV39GachaEffectCamera(view);
    scene.cameras.main.setOrigin(0,0).setZoom(zoomX,zoomY).setScroll(scrollX,scrollY);
  }

  function ensureScene() {
    if(!ready)ready=import("phaser").then(module=>{
      if(closed||!host.isConnected||!view)return false;
      const Phaser=module.default||module;
      return new Promise(resolve=>{
        finishBoot=resolve;
        game=new Phaser.Game({
          type:Phaser.CANVAS,parent:host,width:view.width,height:view.height,transparent:true,
          input:{keyboard:false,mouse:false,touch:false,gamepad:false},
          scene:{create(){
            finishBoot=null;
            if(closed){resolve(false);return;}
            scene=this;
            if(mirrored)this.events.on("addedtoscene",object=>{
              if(object.type==="Text")object.setFlipX(true);
            });
            player=new V39AreaEffectPlayer(scene);
            applyView();
            resolve(true);
          }}
        });
      });
    });
    return ready;
  }

  function announceAttack({attacker,skillRow}) {
    if(!onCombatMessage||!attacker?.name||!skillRow?.名前)return;
    onCombatMessage(attacker.name+'は「'+skillRow.名前+'」を使った！');
    return new Promise(resolve=>{
      const timer=setTimeout(()=>finishAnnouncement(),350);
      finishAnnouncement=()=>{
        clearTimeout(timer);
        finishAnnouncement=null;
        resolve();
      };
    });
  }

  function enqueue(job) {
    if(closed)return;
    queued++;
    if(queued===1)onBusyChange(true);
    tail=tail.then(async()=>{
      unlinkedEffects.delete(job);
      const {request,context,detail}=job;
      const entries=detail?.entries??request?.hitEntries??[];
      let released=false;
      const release=()=>{
        if(released)return;
        released=true;
        if(!closed&&entries.length)visualHp?.release(entries);
      };
      let outcomeShown=false;
      const showOutcome=()=>{
        if(closed||outcomeShown||!detail?.summary)return;
        outcomeShown=true;
        onCombatMessage?.(detail.summary);
      };
      let damageSoundPlayed=false;
      const playDamageSound=()=>{
        if(closed||damageSoundPlayed||!entries.some(entry=>Number(entry.total??entry.damage)>0))return;
        damageSoundPlayed=true;
        getGameAudioController().playSe("damage");
      };
      try {
        if(closed)return;
        const stormLayout=request&&resolveV39GachaStormLayout(request);
        if(request){
          // Movement and hit entries are committed by the time the camera frames the action.
          await beforeAttack?.(request,entries,stormLayout);
          if(!closed)await announceAttack(request);
        }
        // Grounded structures play their own opening frames. Keep impacts and damage popups.
        const grounded=request?.groundWall||(request?.fitArea&&resolveV39DefenseKind(request.skillRow)==="結界");
        if(grounded)await onAttackRelease?.();
        if(grounded&&!entries.length&&!detail?.obstruction)return;
        if(closed||(!request&&!entries.length&&!detail?.obstruction)||!await ensureScene()||closed)return;
        game.loop.wake();
        const popups=[];
        const waitUntil=promise=>popups.push(promise);
        const points=entries.filter(entry=>Number.isFinite(entry.x)&&Number.isFinite(entry.y))
          .map(entry=>{
            const center=tileCenter(entry);
            if(terrain?.maximum){
              const target=resolveFighter?.(entry.targetId,entry.x);
              center.y-=terrain.height(target?.tile??entry.x,target?.width,target?.level)*HEX_TILE_CONFIG.width;
            }
            const column=resolveTargetColumn?.(entry.targetId);
            if(Number.isFinite(column))center.x=column*HEX_TILE_CONFIG.width;
            return {entry,center};
          });
        let impactShown=false;
        const showImpact=()=>{
          if(closed||impactShown)return;
          impactShown=true;
          showOutcome();
          playDamageSound();
          for(const {entry,center} of points)showV39CombatEntryPopups(scene,entry,center,waitUntil,react);
          const obstruction=detail?.obstruction;
          if(Number.isFinite(obstruction?.x)&&Number.isFinite(obstruction.y))
            showOutcomePopup(scene,tileCenter(obstruction),obstruction.message,waitUntil);
        };
        if(request&&!grounded){
          try{
            const attackerId=request.attacker?.id;
            const fighterGeometry=fighterEffectGeometry(resolveFighter?.(attackerId),view);
            const column=request.aimedTile?.x??request.tileX??request.x;
            // Prefer the actual recipient on the aimed column, including wide or stacked units.
            const recipients=[...entries,...(request.motionTargets??[])]
              .filter(entry=>entry.targetId!=null&&entry.targetId!==attackerId)
              .map(entry=>resolveFighter?.(entry.targetId)).filter(Boolean);
            // Keep an empty area aim on the chosen tile rather than following a splash victim.
            const target=recipients.find(f=>f.occupiedTiles.includes(column))
              ??(request.aimedTile?null:recipients[0])??resolveFighter?.(null,column);
            const targetGeometry=target?.unit.id!==attackerId?fighterEffectGeometry(target,view):undefined;
            const hitPoint=entry=>{
              const body=entry.targetId==null?null:fighterEffectGeometry(resolveFighter?.(entry.targetId),view);
              return body?{...body.torso,scale:body.scale}:undefined;
            };
            await playV39MapEffect({...request,onImpactLate:showImpact},{...context,player,playUnitMotion,onAttackRelease,stormLayout,
              fighterGeometry,targetGeometry,hitPoint,getScene:()=>closed?null:scene});
          }catch(error){
            console.warn("[v39 gacha] attack effect failed",error);
          }
        }
        if(closed)return;
        if(request)await onAttackRelease?.();
        if(closed)return;
        showImpact();
        for(const {entry,center} of points)showDelayedHpBar(scene,entry,center,waitUntil);
        release();
        await Promise.all(popups);
      }finally{
        try{showOutcome();playDamageSound();release();}
        finally{if(request&&!closed)await afterAttack?.(request);}
      }
    }).catch(error=>{
      console.warn("[v39 gacha] combat presentation failed",error);
    }).finally(()=>{
      queued--;
      if(!queued&&!closed){
        // Present the cleared canvas before pausing the overlay.
        if(game&&!sleepPending){
          sleepPending=true;
          game.events.once("postrender",()=>{
            sleepPending=false;
            if(!queued&&!closed)game.loop.sleep();
          });
        }
        onBusyChange(false);
      }
    });
    return tail;
  }

  function play(request,context){
    if(terrain?.maximum)request=terrain.projectEffect(request);
    const job={request,context};
    unlinkedEffects.add(job);
    if(Array.isArray(request.hitEntries)){
      jobsByEntries.set(request.hitEntries,job);
      for(const entry of request.hitEntries)scheduledEntries.add(entry);
    }
    return enqueue(job);
  }

  function presentLog(detail,context){
    const entries=detail.entries??[];
    visualHp?.hold(entries);
    const job=jobsByEntries.get(entries)??[...unlinkedEffects].find(({request})=>!entries.length
      &&detail.attackerId===request.attacker?.id&&detail.skillName===request.skillRow?.名前);
    if(job){
      unlinkedEffects.delete(job);
      job.detail=detail;
      for(const entry of entries)scheduledEntries.add(entry);
      return;
    }
    const remaining=entries.filter(entry=>!scheduledEntries.has(entry));
    enqueue({context,detail:{...detail,entries:remaining}});
  }

  return {
    play,presentLog,get busy(){return queued>0;},waitForIdle:()=>tail,
    setView(next){view=next;applyView();},
    destroy(){
      closed=true;
      finishAnnouncement?.();
      unlinkedEffects.clear();
      finishBoot?.(false);
      finishBoot=null;
      player?.destroy();
      if(game){game.loop.wake();game.destroy(true);}
      scene=null;
    }
  };
}
