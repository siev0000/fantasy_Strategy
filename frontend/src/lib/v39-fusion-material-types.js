import defaults from '../../../config/v39-fusion-defaults.json';

export const V39_FUSION_MATERIAL_GROUPS = defaults.materialGroups || {};
const materialCategories = new Set(['動物','蟲','魔獣','魔蟲']);

function parseMaterial(token) {
  const match = /^(分類[:：])?([^\[\]]+?)_([1-9]\d*)(?:\[総合Lv\s*>=\s*([1-9]\d*)\])?$/u.exec(token.trim());
  if (!match) return null;
  const [,categoryPrefix,name,count,minLevel] = match;
  if (!name.trim() || categoryPrefix && !materialCategories.has(name.trim())) return null;
  return {name:name.trim(),count:Number(count),...(categoryPrefix?{category:name.trim()}:{}),
    ...(minLevel?{minLevel:Number(minLevel)}:{})};
}

export function parseV39FusionMaterials(value) {
  return String(value??'').replace(/<br\s*\/?>(?:\s*)$/i,'').split(/[,、\n]/)
    .map(token=>token.trim()).filter(Boolean).map(parseMaterial);
}

export function describeV39FusionMaterial(requirement) {
  const {name,category,minLevel}=requirement;
  return (category?`分類:${category}`:name)+(minLevel?`（総合Lv${minLevel}以上）`:'');
}

export function matchesV39FusionMaterialCategory(row,category) {
  const kinds=String(row?.種類??'').split('/').map(kind=>kind.trim());
  if (kinds.includes(category)) return true;
  const tier=Number(row?.Tier??row?.Tire);
  return tier>=2 && (category==='魔獣'&&kinds.includes('動物') || category==='魔蟲'&&kinds.includes('蟲'));
}

export function isV39ElementalMaterialFamily(name) {
  return /^(?:フレイム|ウォーター|エア|アース)エレメンタル$/u.test(name);
}

export function matchesV39ElementalMaterialFamily(candidate,name) {
  return ['','アーク','グレーター','エルダー'].some(prefix=>candidate===prefix+name);
}
export function resolveV39FusionRequirementNames(name) {
  return V39_FUSION_MATERIAL_GROUPS[name] || [name];
}
