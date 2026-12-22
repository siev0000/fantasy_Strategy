export function text(value) {
  return String(value ?? "").trim();
}

export function normalizedPath(value) {
  return text(value).replace(/\\/g, "/");
}

export function pathFileName(value) {
  const path = normalizedPath(value);
  return path.split("/").pop() || "";
}

export function pathStem(value) {
  const fileName = pathFileName(value);
  const dot = fileName.lastIndexOf(".");
  return dot > 0 ? fileName.slice(0, dot) : fileName;
}

export function lookupKey(value) {
  return text(value)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s　_\-・=./\\]+/g, "");
}

// 専用シートの一覧と名前検索。別シートの個別指定は一覧には含めない。
export function createMonsterSheetLookup(sheets, extra = []) {
  const entries = Object.freeze(Object.entries(sheets).flatMap(([fileName,names]) =>
    names.map((name,index) => Object.freeze({name,fileName,slotNumber:index+1,sizeByLevel:false}))));
  const byName = new Map(entries.map(row => [row.name,row]));
  for (const row of extra) byName.set(row.name,Object.freeze({...row,sizeByLevel:false}));

  function resolve(unit = {}) {
    const names = [unit.strongFusionResultName,unit.fusionGrowth?.recipeName,
      unit.種族名,unit.speciesName,unit.enemyName,unit.name,unit.displayName,
      unit.race,unit.種族,unit.raceName,unit.className,unit.サブクラス];
    for (const name of names) {
      const reference = byName.get(text(name));
      if (reference) return reference;
    }
    return null;
  }
  return {entries,resolve};
}
