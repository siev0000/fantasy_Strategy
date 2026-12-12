import {FACTION_UNIT_ARTWORK_SLOTS} from "../../constants/factionUnitArtwork.js";
import {lookupKey, pathStem, text} from "../../lib/artwork-path.js";
import {resolveBeastArtworkReference} from "../../lib/beast-artwork-config.js";
import {resolveAnimalArtworkReference, 動物属性クラス対応, 属性ホース名称} from "../../lib/animal-artwork-config.js";
import {getInsectEvolutionParts, INSECT_EVOLUTION_CLASSES} from "../../lib/insect-artwork-config.js";
import {hasV39MonsterSheetFrame} from "../../lib/monster-sheet-artwork.js";
import {escapeHtml} from "../../lib/escape-html.js";
import {classData, enemySpawnData, getGameDataRows, raceData} from "../../lib/game-data-registry.js";
import {resolveEnemyArtwork, resolveUnitArtwork, resolveUnitImageArtwork} from "../../lib/map-entity-artwork.js";
import {getV39GachaAdditionalFusionRecipes, getV39GachaTargetCatalog} from "../../lib/v39-gacha-fusion-recipes.js";
import {isV39InvalidDataToken, V39_BASE_CLASS_NAMES} from "../../lib/v39-class-rules.js";
import {resolveV39NamedUnitArtwork} from "../../lib/v39-named-unit-artwork.js";
import {resolveV39SummonCatalogComposition} from "../../lib/v39-summon-rules.js";
import {parseV39EnemyClassColumn} from "../../lib/v39-enemy-class-composition.js";
import "./v39-monster-catalog.css";

const sourceLabels = {fusion:"合成", summon:"召喚"};
const monsterFamilies = ["精霊", "天使", "悪魔", "粘体", "不死者", "魔蟲", "魔獣", "動物", "虫", "傀儡", "その他"];
const families = ["主要種族", ...monsterFamilies, "動物進化", "蟲進化"];
const monsterKinds = new Set([...monsterFamilies, "恐竜", "蟲", "魔族", "亜人", "機械"]);
const summonFamilies = new Map([["エレメンタル","精霊"], ["セレスチャル","天使"], ["デヴィル","悪魔"], ["アンデッド","不死者"]]);
const dinosaurSheets = new Set(["アンキロサウルス・ステゴサウルス", "スピノサウルス・プテラノドン",
  "ティラノサウルス・ディノサウルス", "トリケラトプス・ブラキオサウルス_", "パキケファロサウルス・ケツァルコアトルス"]);
const pageSize = 48;

function classifyMonster(entry, classRow, summonFamily, recipeFamily) {
  const kind = text(classRow?.種類);
  const explicitFamily = kind === "恐竜" ? "動物" : monsterFamilies.find(family => family === kind && family !== "その他");
  if (explicitFamily || summonFamily) return explicitFamily || summonFamily;
  for (const row of entry.artworkUnits) {
    const sheet = pathStem(row.画像ファイル);
    if (dinosaurSheets.has(sheet) || row.name === "モササウルス") return "動物";
    if (sheet.startsWith("粘体_")) return "粘体";
    if (sheet.startsWith("エレメンタル_") || sheet.startsWith("精霊_")) return "精霊";
    if (sheet.startsWith("アンデッド")) return "不死者";
    if (sheet === "魔獣_ユニット集3" || sheet === "魔獣_ユニット集4") return "魔蟲";
    if (sheet === "ゴーレム_ユニット集") return "傀儡";
  }
  if (kind === "蟲") return "虫";
  if (recipeFamily) return recipeFamily;
  if (classRow?.体分類 === "精霊体") return "精霊";
  if (classRow?.体分類 === "人造" || kind === "機械" || entry.name.endsWith("ゴーレム")) return "傀儡";
  if (entry.name === "エンジェル") return "天使";
  if (entry.name === "デヴィル") return "悪魔";
  if (resolveBeastArtworkReference({name:entry.name})) return "魔獣";
  return "その他";
}

export function buildV39MonsterCatalog() {
  const monsters = new Map();
  const classRows = new Map(classData.map(row => [lookupKey(row.名前),row]));
  const summonFamilyByName = new Map();
  const recipeFamilyByName = new Map();
  function addMonster(name, unit, source) {
    if (isV39InvalidDataToken(name)) return;
    const key = lookupKey(name);
    const entry = monsters.get(key) ?? {name:text(name), kind:"monster", sources:new Set(), artworkUnits:[], terms:new Set()};
    if (source) entry.sources.add(source);
    entry.artworkUnits.push(unit);
    for (const term of [unit.race, unit.className, unit.ルビ]) if (term) entry.terms.add(term);
    monsters.set(key, entry);
  }

  for (const row of [...getGameDataRows("モンスター画像参照"), ...enemySpawnData]) {
    const [base,extra] = parseV39EnemyClassColumn(row.種族);
    const sub = parseV39EnemyClassColumn(row.サブクラス)[0];
    const name = text(row.種族名 || base?.name), race = base?.name || name;
    const {画像:_legacyImage,...artwork}=row;
    addMonster(name, {...artwork, name, race, className:sub?.name || extra?.name || race});
  }
  for (const row of classData) {
    const creatureType = String(row.種類 || "").split("/").some(kind => monsterKinds.has(kind.trim()));
    if (Number(row.HP) > 0 && (creatureType || row.体分類 === "人造" || row.体分類 === "精霊体")) {
      addMonster(row.名前, {...row, name:row.名前, race:row.名前});
    }
  }
  for (const row of getGameDataRows("モンスター合成")) {
    if (row.状態 === "未定") continue;
    const name = row.合成結果;
    addMonster(name, {name,race:name,fusionGrowth:{recipeName:name}}, "fusion");
    const mainClass = text(row.素材).split(/[,、\n]/,1)[0].trim().replace(/_\d+$/, "");
    if (classRows.get(lookupKey(mainClass))?.種類 === "蟲") recipeFamilyByName.set(lookupKey(name), "魔蟲");
    else if (text(row.ボーナスクラス).split(/[,、\n]/).some(value => text(value) === "ミシカルビースト")) {
      recipeFamilyByName.set(lookupKey(name), "魔獣");
    }
  }
  for (const recipe of [...getV39GachaAdditionalFusionRecipes(), ...getV39GachaTargetCatalog()]) {
    const name = recipe.result.name;
    addMonster(name, {name,race:name,fusionGrowth:{recipeName:name}}, "fusion");
    if (recipe.group === "golem") recipeFamilyByName.set(lookupKey(name), "傀儡");
    if (recipe.group === "slime") recipeFamilyByName.set(lookupKey(name), "粘体");
  }
  for (const row of getGameDataRows("召喚モンスターリスト")) {
    const name = row.名称;
    const composition = resolveV39SummonCatalogComposition(row);
    addMonster(name, {name,race:composition?.race || name,className:composition?.className,level:Number(row.総Lv),
      summon:{catalogName:name}}, "summon");
    const family = summonFamilies.get(text(row.分類));
    if (family) summonFamilyByName.set(lookupKey(name), family);
  }
  for (const [key, entry] of monsters) {
    entry.family = classifyMonster(entry, classRows.get(key), summonFamilyByName.get(key), recipeFamilyByName.get(key));
  }

  const classes = new Set(classData.map(row => row.名前));
  const occupations = [...new Set([...V39_BASE_CLASS_NAMES,
    ...FACTION_UNIT_ARTWORK_SLOTS.map(slot => slot.aliases.find(name => classes.has(name)) || slot.artworkName)])];
  const units = raceData.filter(race => race.key).flatMap(race => occupations.map(className => ({
    name:`${race.name || race.key}・${className}`,
    kind:"unit", family:"主要種族", terms:[race.className,race.key === "只人" ? "人間" : race.name], unit:{race:race.key,className}
  })));
  const named = getGameDataRows("ネームドユニット").filter(row => !isV39InvalidDataToken(row.name)).map(row => ({
    name:row.name, kind:"unit", terms:["ネームド",row.requiredRace], named:true, unit:{namedUnit:{name:row.name}}
  }));
  const variants = [...monsters.values()].flatMap(entry => {
    const race = entry.name;
    const base = resolveAnimalArtworkReference({race});
    if (!base) return [];
    const insect = entry.family === "虫";
    if (!insect && entry.family !== "動物") return [];
    const classes = insect
      ? getInsectEvolutionParts({race}).map(part => INSECT_EVOLUTION_CLASSES[part]).filter(Boolean)
      : [...Object.keys(動物属性クラス対応), ...(race === "ホース" ? Object.keys(属性ホース名称) : [])];
    return classes.flatMap(className => {
      const unit = {race, className, fusionAppearanceClass:className, fusionGrowth:{gachaAppearance:className}};
      const art = resolveAnimalArtworkReference(unit);
      if (!art || (art.fileName === base.fileName && art.slotNumber === base.slotNumber) || !hasV39MonsterSheetFrame(art)) return [];
      const name = race === "ホース" && 属性ホース名称[className] ? 属性ホース名称[className] : `${race}（${className}）`;
      return [{name,kind:"monster",family:insect?"蟲進化":"動物進化",
        terms:[race,className],unit,sources:new Set(["fusion"]),artworkUnits:[],variant:true}];
    });
  });
  return [...monsters.values(), ...variants, ...units, ...named].sort((a,b) => a.name.localeCompare(b.name, "ja"));
}

function resolveMonsterPortrait(entry) {
  for (const unit of entry.artworkUnits) {
    const art = resolveEnemyArtwork(unit);
    if (art && art.type !== "icon") return art;
  }
  return resolveUnitImageArtwork({imageName:entry.name});
}

function portrait(entry) {
  const artwork = entry.named ? resolveV39NamedUnitArtwork(entry.unit, {normal:true})
    : entry.unit ? resolveUnitArtwork(entry.unit)
      : resolveMonsterPortrait(entry);
  if (!artwork || artwork.type === "icon") return '<div class="v39-catalog-portrait v39-catalog-missing">画像未登録</div>';
  const src = escapeHtml(artwork.src);
  const frame = artwork.sheetFrame;
  const flip = artwork.flipX === true ? ' data-v39-artwork-flip="true"' : "";
  if (!frame) return `<img class="v39-catalog-portrait"${flip} src="${src}" alt="" loading="lazy" decoding="async">`;
  const x = frame.column / Math.max(1, frame.columns - 1) * 100;
  const y = frame.row / Math.max(1, frame.rows - 1) * 100;
  return `<div class="v39-catalog-portrait"${flip} aria-hidden="true" style="background-image:url(&quot;${src}&quot;);background-size:${frame.columns * 100}% ${frame.rows * 100}%;background-position:${x}% ${y}%"></div>`;
}

export function openV39MonsterCatalog() {
  if (document.getElementById("v39-monster-catalog")) return;
  const dialog = document.createElement("dialog");
  dialog.id = "v39-monster-catalog";
  dialog.setAttribute("aria-labelledby", "v39-monster-catalog-title");
  dialog.innerHTML = `
    <header><h2 id="v39-monster-catalog-title">モンスター図鑑</h2><button type="button" data-catalog-close autofocus>タイトルに戻る</button></header>
    <div class="v39-catalog-controls">
      <div class="v39-catalog-filters" role="group" aria-label="種類">
        <button type="button" data-kind="all" aria-pressed="true">すべて</button>
        <button type="button" data-kind="monster" aria-pressed="false">モンスター</button>
        <button type="button" data-kind="unit" aria-pressed="false">ユニット</button>
      </div>
      <label>系統<select data-catalog-family><option value="">すべて</option>
        ${families.map(family => `<option>${family}</option>`).join("")}</select></label>
      <label>入手経路<select data-catalog-source><option value="">すべて</option><option value="fusion">合成</option><option value="summon">召喚</option></select></label>
      <input type="search" aria-label="名前で検索" placeholder="名前で検索">
    </div>
    <div class="v39-catalog-scroll"><ul class="v39-catalog-grid"></ul><p data-catalog-empty hidden>該当するユニットがありません。</p></div>
    <footer><button type="button" data-catalog-prev>前へ</button><output role="status"></output><button type="button" data-catalog-next>次へ</button></footer>`;
  const entries = buildV39MonsterCatalog().map(entry => ({
    ...entry, search:lookupKey([entry.name,...entry.terms].join(" "))
  }));
  const filters = dialog.querySelector(".v39-catalog-filters");
  const family = dialog.querySelector("[data-catalog-family]");
  const source = dialog.querySelector("[data-catalog-source]");
  const search = dialog.querySelector('input[type="search"]');
  const scroll = dialog.querySelector(".v39-catalog-scroll");
  const grid = dialog.querySelector("ul");
  const previous = dialog.querySelector("[data-catalog-prev]");
  const next = dialog.querySelector("[data-catalog-next]");
  let kind = "all", page = 0;
  function render() {
    const query = lookupKey(search.value);
    const matches = entries.filter(entry => (kind === "all" || entry.kind === kind)
      && (!family.value || entry.family === family.value)
      && (!source.value || entry.sources?.has(source.value)) && (!query || entry.search.includes(query)));
    const start = page * pageSize;
    const pageEntries = matches.slice(start, start + pageSize);
    grid.innerHTML = pageEntries.map(entry => {
      const labels = [entry.family,...[...(entry.sources || [])].map(key => sourceLabels[key])].filter(Boolean);
      return `<li>${portrait(entry)}<strong>${escapeHtml(entry.name)}</strong>
        ${labels.length ? `<small>${labels.join(" · ")}</small>` : ""}</li>`;
    }).join("");
    dialog.querySelector("[data-catalog-empty]").hidden = matches.length > 0;
    dialog.querySelector("output").textContent = matches.length
      ? `${start + 1}–${start + pageEntries.length} / ${matches.length}件` : "0件";
    previous.disabled = page === 0;
    next.disabled = start + pageSize >= matches.length;
    scroll.scrollTop = 0;
  }
  function resetPage() { page = 0; render(); }
  filters.addEventListener("click", event => {
    const button = event.target.closest("[data-kind]");
    if (!button) return;
    kind = button.dataset.kind;
    filters.querySelectorAll("[data-kind]").forEach(option => option.setAttribute("aria-pressed", String(option === button)));
    source.disabled = kind === "unit";
    if (source.disabled) source.value = "";
    if (kind === "unit" && family.value !== "主要種族") family.value = "";
    if (kind === "monster" && family.value === "主要種族") family.value = "";
    resetPage();
  });
  source.addEventListener("change", resetPage);
  family.addEventListener("change", resetPage);
  search.addEventListener("input", resetPage);
  previous.addEventListener("click", () => { page--; render(); });
  next.addEventListener("click", () => { page++; render(); });
  dialog.querySelector("[data-catalog-close]").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => dialog.remove(), {once:true});
  render();
  document.body.append(dialog);
  dialog.showModal();
}
