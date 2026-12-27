import { text, pathFileName, pathStem, lookupKey } from "./artwork-path.js";
import {withArtworkFlip, withMonsterArtworkFlip} from "./artwork-flip.js";
import { enemyCatalogData as monsterArtworkRows, getGameDataRows } from "./game-data-registry.js";
import { resolveAnimalArtworkReference, resolveV39AnimalMutationArtworkReference, getArtworkClassNames, resolveKingArtwork, getArtworkUndeadClass, 動物画像設定 } from "./animal-artwork-config.js";
import {resolveUndeadArtworkReference} from './undead-artwork-config.js';
import {migrateRetiredMonsterArtwork} from './retired-monster-artwork.js';
import {resolveYokaiArtworkReference} from './yokai-artwork-config.js';
import {resolveBeastArtworkReference} from './beast-artwork-config.js';
import {parseV39EnemyClassColumn} from './v39-enemy-class-composition.js';

const MONSTER_SHEET_COLUMNS = 4;
const MONSTER_SHEET_ROWS = 3;
const NIGHTSHADE_ARTWORK = {fileName:'ナイトシェイド.webp',slotNumber:1,grid:{columns:3,rows:3}};
export function monsterSheetColumns(fileName,format) {
  const value=text(format).normalize("NFKC").replace(/[xX]/g,"×");
  if(value==="3×3")return 3;
  if(value==="4×3")return 4;
  return pathStem(text(fileName))==="ナイトシェイド"?3:MONSTER_SHEET_COLUMNS;
}
export const NIGHTSHADE_ARTWORK_ENTRIES = [
  "ナイトウォーカー","ナイトクロウラー","ナイトウィング",
  "ナイトウェーヴ","ナイトスキッター","ナイトホーント",
  "ナイトスイマー","アンブラエクス","ナイトドラゴン"
].map((name,index)=>({...NIGHTSHADE_ARTWORK,name,slotNumber:index+1}));
const nightshadeByName = new Map(NIGHTSHADE_ARTWORK_ENTRIES.map(row=>[row.name,row]));
const MONSTER_ARTWORK_LEVEL_SIZE_THRESHOLDS = Object.freeze({
  medium:15,
  large:30,
  extraLarge:45
});

const rawMonsterSheetModules = import.meta.glob(
  "../../../assets/images/units/1ファイルまとめ/*.{png,jpg,jpeg,webp,avif,gif}",
  {
    eager:true,
    import:"default"
  }
);

function integer(value) {
  const number = Number(value);
  return Number.isInteger(number) ? number : null;
}

// 精霊シートは1行が同系統の通常・アーク・グレーター・エルダー。
// 出現敵の旧「画像サイズ連動」が残っていても、個体Lvや変更後の名前は使わない。
function elementalSlot(fileName,slotNumber,identity) {
  if (!/^(?:精霊_ユニット一覧|エレメンタル_ユニット集)\d+\./.test(pathFileName(fileName))) return null;
  const species=text(identity).split('_')[0];
  if (!species.endsWith('エレメンタル')) return null;
  const column=species.startsWith('エルダー')?3:species.startsWith('グレーター')?2:species.startsWith('アーク')?1:0;
  return slotNumber-(slotNumber-1)%4+column;
}

function levelSizeOffset(levelValue) {
  const level = Math.max(1, integer(levelValue) ?? 1);
  if (level >= MONSTER_ARTWORK_LEVEL_SIZE_THRESHOLDS.extraLarge) return 3;
  if (level >= MONSTER_ARTWORK_LEVEL_SIZE_THRESHOLDS.large) return 2;
  if (level >= MONSTER_ARTWORK_LEVEL_SIZE_THRESHOLDS.medium) return 1;
  return 0;
}

function legacySheetFileName(sheetNumber) {
  return `魔獣_ユニット集${sheetNumber}.webp`;
}

const monsterSheets = Object.entries(rawMonsterSheetModules)
  .map(([path, src]) => ({
    src:text(src),
    sourcePath:path,
    fileName:pathFileName(path),
    stem:pathStem(path)
  }))
  .filter(row => row.src && row.fileName);

const monsterSheetByFileName = new Map(
  monsterSheets.map(row => [lookupKey(row.fileName), row])
);
const monsterSheetByStem = new Map(
  monsterSheets.map(row => [lookupKey(row.stem), row])
);

function findSheet(fileNameValue) {
  const value = text(fileNameValue);
  if (!value) return null;
  return monsterSheetByFileName.get(lookupKey(value))
    || monsterSheetByStem.get(lookupKey(pathStem(value)))
    || null;
}

const monsterSheetReferenceByName = new Map();
const namedMonsterArtworkReferences = new Map();
const monsterSheetReferenceByRace = new Map();
const canonicalRaceReferences = new Set();
const monsterSheetReferenceByDefinitionId = new Map();
const fallbackFlipRules = getGameDataRows("画像反転");
const monsterFlipRules = [];

export function withV39ArtworkFlip(artwork) {
  return withArtworkFlip(artwork, fallbackFlipRules);
}

for (const row of monsterArtworkRows) {
  const name = text(row?.種族名);
  const definitionId = text(row?.ID);
  const fileName = text(row?.画像ファイル);
  const baseSlot = integer(row?.画像番号);
  if (!fileName || baseSlot === null || baseSlot < 1) continue;
  const fixedSlot = elementalSlot(fileName,baseSlot,name);
  const slotNumber = fixedSlot ?? baseSlot;
  const sizeByLevel = fixedSlot === null && row?.画像サイズ連動 === true;
  if(typeof row.反転表示==="boolean")monsterFlipRules.push(fixedSlot===null?row:
    {...row,画像番号:slotNumber,画像サイズ連動:false});
  const columns=monsterSheetColumns(fileName,row.画像形式);
  if (slotNumber < 1 || slotNumber > columns*MONSTER_SHEET_ROWS) continue;

  const [base,extra] = parseV39EnemyClassColumn(row.種族);
  const sub = parseV39EnemyClassColumn(row.サブクラス)[0];
  const reference = { fileName, slotNumber, sizeByLevel, race:base?.name || "", className:sub?.name || extra?.name || "",
    grid:{columns,rows:MONSTER_SHEET_ROWS} };
  // Canonical race can differ from the spawn display name (fire/flame elemental).
  // Variant rows must not replace the race's ordinary appearance.
  const canonical=name===reference.race;
  if (reference.race && !reference.className && (!monsterSheetReferenceByRace.has(reference.race)
    || canonical&&!canonicalRaceReferences.has(reference.race))) {
    monsterSheetReferenceByRace.set(reference.race, reference);
    if(canonical)canonicalRaceReferences.add(reference.race);
  }

  if (definitionId) {
    monsterSheetReferenceByDefinitionId.set(definitionId, reference);
  }

  if (!name) continue;
  if(!definitionId&&!namedMonsterArtworkReferences.has(name))namedMonsterArtworkReferences.set(name,reference);
  const existing = monsterSheetReferenceByName.get(name);
  if (!existing) {
    monsterSheetReferenceByName.set(name, reference);
    continue;
  }

  if (lookupKey(existing.fileName) !== lookupKey(fileName) || existing.slotNumber !== slotNumber) {
    console.warn(
      `[monster-sheet-artwork] 出現敵.json の画像指定が競合しています: ${name}`,
      existing,
      reference
    );
  }
}

const golemArtworkSlots=new Map([
  ['ウッドゴーレム',1],['クレイゴーレム',2],['ストーンゴーレム',3],['アイアンゴーレム',4],
  ['フレッシュゴーレム',5],['ボーンゴーレム',6],['クリスタルゴーレム',7],['アイスゴーレム',8],
  ['マグマゴーレム',9],['サンドゴーレム',10],['ミスリルゴーレム',11],['アダマンティンゴーレム',12],
  ['マッドゴーレム',10]
]);

const devilSummonSlots=new Map([
  ['レムレ',1],['レムレー',1],['インプ',2],['スパインド・デヴィル',3],
  ['ナイトメア',5],['ビアデッド・デヴィル',6],['バーブド・デヴィル',7],['ボーン・デヴィル',8],
  ['エリニュス',9],['アイス・デヴィル',10],['コントラクト・デヴィル',11],['ヘレシー・デヴィル',12]
]);
const angelSummonSlots=new Map([
  ['カッシシアン',1],['クルビ',2],['エンジェルズ',3],['イオファナイト',4],
  ['アークエンジェルズ',5],['エレリム',6],['プリンシパリティ',7],['バリッセ',8],
  ['モナディック・デーヴァ',9],['デュナミス',10],['モヴァニック・デーヴァ',11],['パワード',12]
]);

function getDefinitionIds(enemy) {
  return [enemy?.sourceDefinitionId,enemy?.definitionId,enemy?.spawnDefinitionId,enemy?.ID].map(text).filter(Boolean);
}

export function isV39SpawnArtworkSource(enemy) {
  return getDefinitionIds(enemy).some(id=>id.startsWith("出現敵:")||monsterSheetReferenceByDefinitionId.has(id));
}

// A stored explicit frame is respected if its image still exists.
function resolveDirectMonsterReference(enemy,fromSpawn) {
  const directFileName = text(
    fromSpawn ? enemy?.画像ファイル : enemy?.画像ファイル ?? enemy?.imageFile ?? enemy?.sheetFile
  );
  const legacySheetNumber = integer(
    enemy?.画像シート
    ?? enemy?.imageSheet
    ?? enemy?.sheetNumber
  );
  const directSlotNumber = integer(
    enemy?.画像番号
    ?? enemy?.imageIndex
    ?? enemy?.slotNumber
  );

  if (directSlotNumber !== null && directSlotNumber > 0) {
    const identity=enemy?.strongFusionResultName||enemy?.fusionGrowth?.recipeName||enemy?.fusionGrowth?.gachaCatalogName
      ||enemy?.summon?.catalogName||enemy?.種族名||enemy?.speciesName||enemy?.race||enemy?.種族||enemy?.name;
    const legacy=!fromSpawn&&legacySheetNumber!==null?legacySheetFileName(legacySheetNumber):null;
    for(const fileName of [directFileName,legacy]){
      if(!fileName)continue;
      const fixedSlot=elementalSlot(fileName,directSlotNumber,identity);
      const sizeByLevel=fixedSlot===null&&(enemy?.画像サイズ連動===true||enemy?.sizeArtworkByLevel===true);
      const reference={fileName,slotNumber:fixedSlot??directSlotNumber,sizeByLevel};
      if(hasV39MonsterSheetFrame(reference))return reference;
    }
  }

  return null;
}

// Named fusion results may have a material race different from their visible body.
// Only an explicit new inheritance record permits changing a distinct result's
// dedicated sprite. Resolve variants against the result identity, never the material.
function resolveRecipeMutationReference(enemy){
  const growth=enemy?.fusionGrowth;
  const result=text(growth?.recipeName);
  const race=text(enemy?.race||enemy?.種族||enemy?.raceName);
  if(!result||enemy?.undeadOrigin||growth?.gachaAppearance)return null;
  const inherited=Array.isArray(growth.inheritedClassNames)?growth.inheritedClassNames:null;
  if(result!==race&&!inherited)return null;
  const levels=growth.levelsByClass;
  const held=levels?Object.keys(levels).filter(name=>Number(levels[name])>0):getArtworkClassNames(enemy);
  const classes=inherited?held.filter(name=>inherited.includes(name)):held;
  const variant=resolveV39AnimalMutationArtworkReference({
    race:result,prerequisiteClassLevels:Object.fromEntries(classes.map(name=>[name,1]))
  },hasV39MonsterSheetFrame);
  if(variant)return variant;
  if(result===race||!inherited)return null;
  // Inherited mutations without compatible result art must not substitute a material
  // animal's sprite or a generic undead image for a dedicated named result.
  return [namedMonsterArtworkReferences.get(result),monsterSheetReferenceByName.get(result),
    resolveBeastArtworkReference({name:result}),resolveYokaiArtworkReference({name:result}),
    resolveAnimalArtworkReference({race:result},hasV39MonsterSheetFrame)]
    .find(ref=>ref&&hasV39MonsterSheetFrame(ref))||null;
}

// Ticket units retain the encounter identity even after the player renames them.
function resolveTicketReference(name) {
  const exact=monsterSheetReferenceByName.get(name)||resolveBeastArtworkReference({name});
  if(exact&&hasV39MonsterSheetFrame(exact))return exact;
  const elemental=/^(?:アーク|グレーター|エルダー)(.+エレメンタル)$/.exec(name);
  if(!elemental)return null;
  // Sand and magma have their own names. Flame is registered as ファイア.
  const base=monsterSheetReferenceByName.get(elemental[1])||monsterSheetReferenceByRace.get(elemental[1]);
  return base&&hasV39MonsterSheetFrame(base)?base:null;
}

// Both maps come from 出現敵. Prefer the result's identity over a material's saved ID.
export function resolveEncounterArtwork(enemy) {
  const king=!enemy?.undeadOrigin&&resolveKingArtwork(enemy);
  if(king&&!getArtworkUndeadClass(enemy)&&hasV39MonsterSheetFrame(king))return resolveReferenceArtwork(king,enemy);
  // Evolution keeps the original encounter ID, so resolve its selected frame first.
  const appearance=enemy?.fusionGrowth?.gachaAppearance;
  if(appearance&&!enemy.undeadOrigin){
    const variant=resolveV39AnimalMutationArtworkReference({race:enemy.race,className:appearance},hasV39MonsterSheetFrame);
    if(variant)return resolveReferenceArtwork(variant,enemy);
  }
  const result=text(enemy?.strongFusionResultName)||text(enemy?.fusionGrowth?.recipeName)
    ||text(enemy?.fusionGrowth?.gachaCatalogName)||text(enemy?.summon?.catalogName);
  const byId=getDefinitionIds(enemy).map(id=>monsterSheetReferenceByDefinitionId.get(id)).find(Boolean);
  const name=result||text(enemy?.種族名)||text(enemy?.speciesName)||text(enemy?.enemyName)
    ||text(enemy?.name)||text(enemy?.displayName);
  const reference=(!result&&byId)||namedMonsterArtworkReferences.get(name)||monsterSheetReferenceByName.get(name);
  // A lookup by the base species name must not hide its dedicated mutation frame.
  // Keep an explicit spawn frame and distinct named results ahead of the material race.
  const race=text(enemy?.race||enemy?.種族||enemy?.raceName);
  if(reference&&name===race&&!byId&&!enemy?.undeadOrigin&&!appearance){
    const direct=resolveDirectMonsterReference(enemy,false);
    const variant=direct||(enemy?.fusionGrowth?.recipeName
      ?resolveRecipeMutationReference(enemy)
      :resolveV39AnimalMutationArtworkReference(enemy,hasV39MonsterSheetFrame));
    if(variant)return resolveReferenceArtwork(variant,enemy);
  }
  return reference?resolveReferenceArtwork(reference,enemy):null;
}

function resolveReferenceFromEnemy(enemy) {
  // These results share one class, but each has a distinct frame independent of its material.
  if(!enemy?.undeadOrigin&&!enemy?.fusionGrowth?.gachaAppearance){
    const identity=text(enemy?.strongFusionResultName)||text(enemy?.fusionGrowth?.recipeName)
      ||text(enemy?.fusionGrowth?.gachaCatalogName)||text(enemy?.summon?.catalogName)
      ||text(enemy?.種族名)||text(enemy?.speciesName)||text(enemy?.enemyName)
      ||text(enemy?.name)||text(enemy?.displayName);
    const nightshade=nightshadeByName.get(identity);
    if(nightshade&&hasV39MonsterSheetFrame(nightshade)){
      return resolveDirectMonsterReference(enemy,isV39SpawnArtworkSource(enemy))||nightshade;
    }
  }
  const recipeMutation=resolveRecipeMutationReference(enemy);
  if(recipeMutation){
    const fromSpawn=isV39SpawnArtworkSource(enemy);
    return (!fromSpawn&&resolveDirectMonsterReference(enemy,false))||recipeMutation;
  }
  const summonName=text(enemy?.summon?.catalogName||enemy?.fusionGrowth?.gachaCatalogName||(enemy?.id==='summon-preview'?enemy?.name:''));
  // Catalog/result identity is independent of the unit's editable display name.
  // A real undead conversion or an explicit appearance change keeps its existing route.
  if(!enemy?.undeadOrigin&&!enemy?.fusionGrowth?.gachaAppearance){
    const ticketName=text(enemy?.fusionGrowth?.gachaCatalogName);
    if(ticketName&&ticketName===text(enemy.fusionGrowth.recipeName)){
      const ticket=resolveTicketReference(ticketName);
      if(ticket)return resolveDirectMonsterReference(enemy,false)||ticket;
    }
  }
  if(summonName==='ヘルハウンド')return resolveBeastArtworkReference({name:summonName});
  const devilSlot=devilSummonSlots.get(summonName);
  if(devilSlot)return {fileName:'デヴィル_召喚集.webp',slotNumber:devilSlot};
  const angelSlot=angelSummonSlots.get(summonName);
  if(angelSlot)return {fileName:'エンジェル_召喚集.webp',slotNumber:angelSlot};
  const undead=resolveUndeadArtworkReference(enemy);
  const yokaiReference=resolveYokaiArtworkReference(enemy);
  // Ghost/skeleton ingredients describe a fusion, not a resurrected corpse.
  const namedYokaiFusion=!enemy?.undeadOrigin&&yokaiReference
    &&(enemy?.fusionGrowth?.recipeName===yokaiReference.name||enemy?.strongFusionResultName===yokaiReference.name);
  const resultNames=[enemy?.strongFusionResultName,enemy?.fusionGrowth?.recipeName,
    enemy?.種族名,enemy?.speciesName,enemy?.enemyName,enemy?.name,enemy?.displayName].map(text).filter(Boolean);
  const baseRace=text(enemy?.race || enemy?.種族 || enemy?.raceName);
  const fusionName=text(enemy?.fusionGrowth?.recipeName||enemy?.strongFusionResultName);
  if(fusionName==='ナイトシェイド'&&!enemy?.undeadOrigin)return NIGHTSHADE_ARTWORK;
  const fusionReference=monsterSheetReferenceByName.get(fusionName);
  // A sheet-defined wolf + ghost beast is not itself a resurrected ghost.
  const namedGhostBeast=!enemy?.undeadOrigin&&baseRace!=='ゴースト'
    &&undead?.fileName==='アンデッド・霊体系_ユニット集.webp'&&undead.slotNumber===6
    &&getArtworkClassNames(enemy).includes('ゴースト')&&(fusionReference?.race===fusionName||resultNames.some(name=>{
      const ref=monsterSheetReferenceByName.get(name);
      return ref?.race===baseRace&&ref?.className==='ゴースト';
    }));
  if(undead&&!namedGhostBeast&&!namedYokaiFusion&&hasV39MonsterSheetFrame(undead))return undead;
  const definitionIds = getDefinitionIds(enemy);
  const fromSpawn = definitionIds.some(id=>id.startsWith("出現敵:")||monsterSheetReferenceByDefinitionId.has(id));
  for (const definitionId of definitionIds) {
    const reference = monsterSheetReferenceByDefinitionId.get(definitionId);
    if (reference&&hasV39MonsterSheetFrame(reference)) {
      // A named beast's confirmed sheet mapping supersedes legacy spawn image columns.
      const namedBeast=resolveBeastArtworkReference({name:definitionId.split(':')[2]});
      return !enemy?.undeadOrigin&&namedBeast&&hasV39MonsterSheetFrame(namedBeast) ? namedBeast : reference;
    }
  }
  if(enemy?.fusionGrowth?.gachaAppearance){
    const gachaAppearance=resolveAnimalArtworkReference(enemy,hasV39MonsterSheetFrame);
    if(gachaAppearance)return gachaAppearance;
  }
  if(fusionName==='ワイバーン')return resolveAnimalArtworkReference({race:fusionName},hasV39MonsterSheetFrame);
  const beastReference=resolveBeastArtworkReference(enemy);
  if(beastReference)return beastReference;
  const directReference=resolveDirectMonsterReference(enemy,fromSpawn);
  if(directReference)return directReference;

  if(!fusionName&&[
    baseRace,text(enemy?.className??enemy?.クラス),...resultNames
  ].includes('ナイトシェイド')){
    return NIGHTSHADE_ARTWORK;
  }

  if (yokaiReference) return yokaiReference;
  const golemName=baseRace||text(enemy?.種族名||enemy?.speciesName);
  const golemSlot=golemArtworkSlots.get(golemName);
  if (golemSlot&&(!fusionName||fusionName===golemName)) {
    return { fileName:'ゴーレム_ユニット集.webp', slotNumber:golemSlot };
  }

  // Fusion keeps its base race; resolve the result identity before that race's ordinary sprite.
  // Reuse the sheet-managed named references instead of maintaining a second slot table.
  for(const name of resultNames){
    if(name===baseRace)continue;
    const reference=monsterSheetReferenceByName.get(name);
    if(reference&&hasV39MonsterSheetFrame(reference))return reference;
  }

  const animalReference = resolveAnimalArtworkReference(enemy,hasV39MonsterSheetFrame);
  if (animalReference) return animalReference;

  for (const definitionId of definitionIds) {
    const reference = monsterSheetReferenceByDefinitionId.get(definitionId);
    if (reference&&hasV39MonsterSheetFrame(reference)) return reference;
  }

  const names = [
    enemy?.種族名,
    enemy?.speciesName,
    enemy?.enemyName,
    enemy?.name,
    enemy?.displayName,
    enemy?.raceName,
    enemy?.race,
    ...(!fromSpawn ? [enemy?.imageName,enemy?.image,enemy?.画像] : [])
  ].map(text).filter(Boolean);

  for (const name of names) {
    const reference = monsterSheetReferenceByName.get(name);
    if (reference&&hasV39MonsterSheetFrame(reference)) return reference;
  }

  for (const definitionId of definitionIds) {
    const parts = definitionId.split(":");
    const name = parts[0] === "出現敵" ? text(parts[2]) : "";
    const reference = name ? monsterSheetReferenceByName.get(name) : null;
    if (reference&&hasV39MonsterSheetFrame(reference)) return reference;
  }
  const raceReference = monsterSheetReferenceByRace.get(baseRace);
  if (raceReference&&hasV39MonsterSheetFrame(raceReference)) return raceReference;
  if (golemSlot && fusionName) {
    return { fileName:'ゴーレム_ユニット集.webp', slotNumber:golemSlot };
  }
  if (baseRace === 'サンダーエレメンタル') {
    return { fileName: 'エレメンタル_ユニット集1.webp', slotNumber: 9 };
  }
  return null;
}

function resolveReferenceArtwork(reference, enemy = null, grid = null) {
  reference = migrateRetiredMonsterArtwork(reference,動物画像設定);
  if (!reference) return null;
  const baseSlotNumber = integer(reference.slotNumber);
  const layout = grid ?? reference.grid ?? (monsterSheetColumns(reference.fileName)===3?NIGHTSHADE_ARTWORK.grid:null);
  const columns = layout?.columns ?? MONSTER_SHEET_COLUMNS;
  const rows = layout?.rows ?? MONSTER_SHEET_ROWS;
  const slotCount = columns * rows;
  if (baseSlotNumber === null || baseSlotNumber < 1 || baseSlotNumber > slotCount) return null;
  const slotNumber = reference.sizeByLevel === true
    ? baseSlotNumber + levelSizeOffset(enemy?.level)
    : baseSlotNumber;
  if (slotNumber < 1 || slotNumber > slotCount) return null;

  const sheet = findSheet(reference.fileName);
  if (!sheet) {
    console.warn(`[monster-sheet-artwork] 画像シートが見つかりません: ${reference.fileName}`);
    return null;
  }

  const zeroBasedIndex = slotNumber - 1;
  const column = zeroBasedIndex % columns;
  const row = Math.floor(zeroBasedIndex / columns);
  const sheetKey = lookupKey(sheet.fileName);
  const kind = grid ? "named-unit" : "enemy-sheet";

  const artwork = {
    type:kind,
    src:sheet.src,
    textureKey:`v39-${kind}:${sheetKey}`,
    name:`${sheet.stem}#${slotNumber}`,
    sourcePath:sheet.sourcePath,
    sheetFrame:{
      frameKey:`monster-${sheetKey}-${slotNumber}`,
      fileName:sheet.fileName,
      slotNumber,
      column,
      row,
      columns,
      rows,
      ...(layout ? {integerBounds:true} : {})
    }
  };
  return grid ? withV39ArtworkFlip(artwork)
    : withMonsterArtworkFlip(artwork, fallbackFlipRules, monsterFlipRules);
}

export function resolveMonsterSheetArtwork(enemy = {}) {
  return resolveEncounterArtwork(enemy)||resolveReferenceArtwork(resolveReferenceFromEnemy(enemy), enemy);
}

export function hasV39MonsterSheetFrame(reference) {
  const resolved=migrateRetiredMonsterArtwork(reference,動物画像設定);
  const slot=integer(resolved?.slotNumber);
  const columns=resolved?.grid?.columns??monsterSheetColumns(resolved?.fileName);
  return !!resolved&&slot!==null&&slot>=1&&slot<=columns*MONSTER_SHEET_ROWS&&!!findSheet(resolved.fileName);
}

export function resolveMonsterSheetFrame(fileNameOrSheetNumber, slotNumberValue) {
  const legacySheetNumber = integer(fileNameOrSheetNumber);
  const fileName = legacySheetNumber !== null
    ? legacySheetFileName(legacySheetNumber)
    : text(fileNameOrSheetNumber);
  return resolveReferenceArtwork({
    fileName,
    slotNumber:slotNumberValue
  });
}

export function resolveNamedUnitSheetFrame(fileName, slotNumber) {
  return resolveReferenceArtwork({fileName, slotNumber}, null, {columns:3, rows:3});
}

export function resolveNamedUnitSingleImage(fileName) {
  const sheet = findSheet(fileName);
  if (!sheet) return null;
  return withV39ArtworkFlip({
    type:"named-unit",
    src:sheet.src,
    textureKey:`v39-named-unit:${lookupKey(sheet.fileName)}`,
    name:sheet.stem,
    sourcePath:sheet.sourcePath
  });
}
