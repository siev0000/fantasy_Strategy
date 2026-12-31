import { text, normalizedPath, pathStem, lookupKey } from "./artwork-path.js";
import {
  DEFAULT_ICON_NAME,
  DEFAULT_ICON_SRC,
  getIconSrcByName,
  hasIconName
} from "./icon-library.js";
import { MAP_SETTLEMENT_MARKER_CONFIG } from "./phaser-map-panel-config.js";
import { resolveVillageScaleDefinition } from "../composables/villageCoreUtils.js";
import { resolveFactionUnitArtworkName } from "../constants/factionUnitArtwork.js";
import { isV39SpawnArtworkSource, resolveEncounterArtwork, resolveMonsterSheetArtwork, withV39ArtworkFlip } from "./monster-sheet-artwork.js";
import {resolveUndeadArtworkReference} from './undead-artwork-config.js';
import { resolveFactionUnitSheetFrame, resolveUnitBaseArtworkClass } from "./unit-sheet-artwork.js";

const rawEnemyArtworkModules = import.meta.glob("../../../assets/images/illust/*.{png,jpg,jpeg,webp,avif,gif}", {
  eager: true,
  import: "default"
});
const rawUnitArtworkModules = import.meta.glob("../../../assets/images/units/**/*.{jpg,jpeg,webp,avif,gif}", {
  eager: true,
  import: "default"
});

export function getV39UnitArtworkBrightness(unit) {
  if(unit?.summon?.kind==='clone-test'&&unit.baseBodyType==='影体')return 0;
  return unit?.golemBuild?.craftedByGolemCrafter===true ? 1.1 : 1;
}

function pathWithoutExtension(value) {
  const path = normalizedPath(value);
  const slash = path.lastIndexOf("/");
  const folder = slash >= 0 ? path.slice(0, slash + 1) : "";
  return `${folder}${pathStem(path)}`;
}

function unique(values) {
  return [...new Set(values.map(text).filter(Boolean))];
}

function artworkRows(modules, rootFolder) {
  return Object.entries(modules).map(([path, src]) => {
    const normalized = normalizedPath(path);
    const rootAt = normalized.lastIndexOf(`/${rootFolder}/`);
    const relativePath = rootAt >= 0
      ? normalized.slice(rootAt + rootFolder.length + 2)
      : normalized.split("/").pop();
    // 図版が異なる場合は、検索名を維持してマップ用の絵を優先する。
    const mapVariant = rootFolder === "units" && path.endsWith(".webp")
      ? modules[path.slice(0, -5) + "_マップ.webp"] : null;
    return {
      src: text(mapVariant || src),
      relativePath: mapVariant ? relativePath.slice(0, -5) + "_マップ.webp" : relativePath,
      stem: pathStem(relativePath),
      relativeKey: lookupKey(pathWithoutExtension(relativePath)),
      stemKey: lookupKey(pathStem(relativePath))
    };
  }).filter(row => row.src && row.stem);
}

const enemyArtworkRows = artworkRows(rawEnemyArtworkModules, "illust");
const unitArtworkRows = artworkRows(rawUnitArtworkModules, "units");

function result(row, type) {
  if (!row) return null;
  return withV39ArtworkFlip({
    type,
    src: row.src,
    textureKey: `v39-${type}:${row.relativeKey}`,
    name: row.stem,
    sourcePath:`${type === "enemy" ? "illust" : "units"}/${row.relativePath}`
  });
}

function findByStem(rows, candidates) {
  for (const candidate of unique(candidates)) {
    const key = lookupKey(pathStem(candidate));
    if (!key) continue;
    const row = rows.find(entry => entry.stemKey === key);
    if (row) return row;
  }
  return null;
}

function findUnitByRaceAndName(raceName, candidates) {
  const raceKey = lookupKey(raceName);
  if (!raceKey) return null;
  for (const candidate of unique(candidates)) {
    const targetKey = lookupKey(`${raceName}/${candidate}`);
    const row = unitArtworkRows.find(entry => entry.relativeKey === targetKey);
    if (row) return row;
  }
  return null;
}

function iconArtwork(candidates) {
  const iconName = unique(candidates).find(hasIconName) || DEFAULT_ICON_NAME;
  const src = iconName ? getIconSrcByName(iconName, DEFAULT_ICON_NAME) : DEFAULT_ICON_SRC;
  if (!src) return null;
  return {
    type: "icon",
    src,
    textureKey: `v39-icon:${lookupKey(iconName || "default")}`,
    name: iconName || "アイコン"
  };
}

function resolveUnitSheetArtwork(unit) {
  const frame = resolveFactionUnitSheetFrame(unit);
  if (!frame?.src) return null;

  const sheetKey = lookupKey(frame.sourcePath || frame.raceName || "unit-sheet");
  return withV39ArtworkFlip({
    type:"unit-sheet",
    src:frame.src,
    textureKey:`v39-unit-sheet:${sheetKey}`,
    name:frame.artworkName || frame.className || frame.raceName,
    sourcePath:frame.sourcePath,
    sheetFrame:{
      frameKey:`unit-${sheetKey}-${frame.sheetIndex}`,
      slotNumber:Number(frame.sheetIndex) + 1,
      column:frame.column,
      row:frame.row,
      columns:frame.columns,
      rows:frame.rows
    }
  });
}

export function resolveUnitImageArtwork(unit) {
  const raceName = text(unit?.race || unit?.raceName || unit?.種族);
  const className = text(unit?.className || unit?.class || unit?.クラス);
  const explicitNames = isV39SpawnArtworkSource(unit) ? [] : unique([
    unit?.imageName,
    unit?.image,
    unit?.illustrationName,
    unit?.画像
  ]);
  const factionArtworkName = resolveFactionUnitArtworkName(resolveUnitBaseArtworkClass(unit));
  const generatedNames = unique([
    factionArtworkName,
    raceName && factionArtworkName ? `${raceName}_${factionArtworkName}` : "",
    raceName && factionArtworkName ? `${raceName}${factionArtworkName}` : "",
    raceName && className ? `${raceName}_${className}` : "",
    raceName && className ? `${raceName}${className}` : "",
    raceName === "只人" ? factionArtworkName : "",
    raceName === "只人" ? className : "",
    raceName
  ]);
  const row = raceName
    ? findUnitByRaceAndName(raceName, [...explicitNames, ...generatedNames])
    : (findByStem(unitArtworkRows, explicitNames) || findByStem(unitArtworkRows, generatedNames));
  // Some ticket portraits are filed by family rather than by race.
  const catalogName=text(unit?.fusionGrowth?.gachaCatalogName);
  if(!row&&catalogName&&catalogName===raceName&&!unit.undeadOrigin&&!unit.fusionGrowth.gachaAppearance){
    const key=lookupKey(catalogName);
    const matches=unitArtworkRows.filter(entry=>entry.stemKey===key);
    if(matches.length===1)return result(matches[0],"unit");
  }
  return result(row, "unit");
}

export function resolveUnitArtwork(unit) {
  const encounter=resolveEncounterArtwork(unit);
  if(encounter)return encounter;
  const raceName = text(unit?.race || unit?.raceName || unit?.種族);
  const className = text(unit?.className || unit?.class || unit?.クラス);
  if(unit?.reincarnationGrowthStart||unit?.reincarnationHistory?.length){
    const primary=resolveUnitSheetArtwork(unit);
    if(primary)return primary;
  }
  return (isV39SpawnArtworkSource(unit) || unit?.画像ファイル || unit?.summon?.catalogName || unit?.id === 'summon-preview' || unit?.fusionGrowth || unit?.strongFusionResultName || unit?.fusionAppearanceClass || resolveUndeadArtworkReference(unit) ? resolveMonsterSheetArtwork(unit) : null)
    || resolveUnitSheetArtwork(unit)
    || resolveMonsterSheetArtwork(unit)
    || resolveUnitImageArtwork(unit)
    || iconArtwork([
      unit?.iconName,
      unit?.subIconName,
      className,
      raceName,
      unit?.name
    ]);
}

// Match the gacha portrait fallback, but never count a generic icon as a portrait.
export function hasV39MonsterPortrait(unit,{enemyOnly=false}={}) {
  const valid=art=>Boolean(art?.src&&art.type!=="icon");
  return (!enemyOnly&&valid(resolveUnitArtwork(unit)))||valid(resolveEnemyArtwork(unit));
}

export function resolveEnemyArtwork(enemy) {
  const sheetArtwork = resolveMonsterSheetArtwork(enemy);
  if (sheetArtwork) return sheetArtwork;

  const row = findByStem(enemyArtworkRows, [
    ...(!isV39SpawnArtworkSource(enemy) ? [enemy?.imageName,enemy?.image,enemy?.illustrationName,enemy?.画像] : []),
    enemy?.name,
    enemy?.displayName,
    enemy?.race,
    enemy?.className
  ]);
  return result(row, "enemy") || iconArtwork([
    enemy?.iconName,
    enemy?.subIconName,
    enemy?.race,
    enemy?.className,
    enemy?.name
  ]);
}

export function resolveSettlementArtwork(settlement) {
  const definition = resolveVillageScaleDefinition(settlement);
  const imageName = text(definition?.imageName) || "村";
  const artwork = iconArtwork([imageName]);
  return artwork ? {
    ...artwork,
    type: "settlement",
    textureKey: `v39-settlement:${lookupKey(imageName)}`,
    sizePx: Number(definition?.displaySize) || MAP_SETTLEMENT_MARKER_CONFIG.iconSize
  } : null;
}

export function resolveNestArtwork(nest) {
  const imageName = text(nest?.imageName || nest?.image || nest?.画像 || nest?.nestType || nest?.type);
  if (!imageName || !hasIconName(imageName)) return null;
  const artwork = iconArtwork([imageName]);
  return artwork ? {
    ...artwork,
    type:"nest",
    textureKey:`v39-nest:${lookupKey(imageName)}`
  } : null;
}
