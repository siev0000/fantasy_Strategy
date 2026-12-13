export const V39_UPDATE_CATEGORIES = Object.freeze(["機能追加","仕様変更","UI改善","バランス調整","不具合修正"]);

export function groupV39UpdateHistory(entries) {
  const grouped = new Map();
  for (const entry of Array.isArray(entries) ? entries : []) {
    if (!entry || typeof entry.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(entry.date)
      || !V39_UPDATE_CATEGORIES.includes(entry.category) || typeof entry.description !== "string" || !entry.description.trim()) continue;
    const date = new Date(entry.date+"T00:00:00Z");
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0,10) !== entry.date) continue;
    if (!grouped.has(entry.date)) grouped.set(entry.date, []);
    grouped.get(entry.date).push(entry);
  }
  return [...grouped].sort(([a],[b]) => b.localeCompare(a)).map(([date,entries]) => ({date,entries}));
}
