const aliases = new Map([
  ["マジックビースト","マジックソウル"], ["マジックインセクト","マジックソウル"],
  ["ホーリービースト","ホーリーソウル"], ["ホーリーインセクト","ホーリーソウル"],
  ["ミシカルビースト","ミシカルソウル"], ["フェイ","フェイソウル"],
  ["ディヴァインビースト","ディヴァインソウル"], ["ダイアビースト","ダイアソウル"]
]);
export const soulClassName = name => aliases.get(name) ?? name;
const souls = new Set([...aliases.values(),"アウェイクン・ソウル"]);
export const isSoulClass = name => souls.has(name);

// Master and encounter sheets may be exported separately.
export function createSoulResolver(rows) {
  const registered = new Set(rows.map(row=>row.名前));
  const resolved = new Map();
  for (const [oldName,newName] of aliases) {
    if (registered.has(newName)) resolved.set(oldName,newName);
    else if (registered.has(oldName) && !resolved.has(newName)) resolved.set(newName,oldName);
  }
  return name => resolved.get(name) ?? name;
}
