import {resolveV39AnimalMutationArtworkReference} from './animal-artwork-config.js';
import {hasV39MonsterSheetFrame} from './monster-sheet-artwork.js';

export const V39_AURA_FRAMES=31;
export const V39_AURA_FPS=12;
export const V39_AURA_FRAME_SIZE=128;
export const V39_AURA_ATTRIBUTES=Object.freeze({
  フレイムアニマル:'炎',フロストアニマル:'氷',ウィンドアニマル:'風',
  スパークアニマル:'雷',ポイズンアニマル:'毒霧',シーアニマル:'水',
  ストーンアニマル:'岩・砂',ソルアニマル:'光',ムーンアニマル:'闇',フォレストアニマル:'植物・木枝',
  フレイムエレメンタル:'炎',フロストエレメンタル:'氷',ウォーターエレメンタル:'水',
  エアエレメンタル:'風',アースエレメンタル:'岩・砂',サンダーエレメンタル:'雷',
  ポイズンエレメンタル:'毒霧',プラントエレメンタル:'植物・木枝'
});
const files=import.meta.glob('../../../assets/effect/sheets/*オーラ・回転（*面）.webp',{eager:true,query:'?url',import:'default'});
const urls=new Map(Object.entries(files).map(([path,url])=>[path.split('/').at(-1),url]));
const undead=new Set(['ゾンビ','スケルトン','ゴースト','動死体','骸骨','ヴァンパイア','吸血鬼']);
export const v39AuraFrameAt=ms=>Math.floor(Math.max(0,ms)*V39_AURA_FPS/1000)%V39_AURA_FRAMES;

export function resolveV39UnitAttributeAura(unit,art){
  if(!unit||!art?.src||art.type==='icon'||unit.undeadOrigin||unit.state==='死亡'||Number(unit.currentHp??unit.hp)<=0)return null;
  const growth=unit.fusionGrowth;
  const levels=growth?.levelsByClass;
  const held=new Set(levels?Object.entries(levels).filter(([,lv])=>Number(lv)>0).map(([name])=>name):
    [unit.className,...Object.entries(unit.prerequisiteClassLevels||{}).filter(([,lv])=>Number(lv)>0).map(([name])=>name)]);
  if([...held].some(name=>undead.has(name)))return null;
  const matches=[...held].filter(name=>Object.hasOwn(V39_AURA_ATTRIBUTES,name)&&
    (name.endsWith('アニマル')||growth?.inheritedClassNames?.includes(name)));
  if(matches.length!==1)return null;
  const name=matches[0],attribute=V39_AURA_ATTRIBUTES[name];
  const race=growth?.recipeName||unit.race||unit.種族||unit.raceName;
  const dedicated=resolveV39AnimalMutationArtworkReference({race,prerequisiteClassLevels:{[name]:1}},hasV39MonsterSheetFrame);
  if(dedicated&&art.sheetFrame?.fileName===dedicated.fileName&&Number(art.sheetFrame.slotNumber)===Number(dedicated.slotNumber))return null;
  const back=urls.get(attribute+'オーラ・回転（背面）.webp');
  const front=urls.get(attribute+'オーラ・回転（前面）.webp');
  return back&&front?{attribute,back,front}:null;
}
