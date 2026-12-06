// Correct source image orientation without changing the file or its crop.
// Frame-specific entries override whole-image settings, including explicit false.
function imagePath(value) {
  const path = String(value ?? "").trim().replace(/\\/g, "/");
  const marker = "assets/images/";
  const index = path.lastIndexOf(marker);
  return index < 0 ? path : path.slice(index + marker.length);
}

export function resolveArtworkFlip(artwork, rules = []) {
  if (!artwork || artwork.type === "icon") return false;
  const path = imagePath(artwork.sourcePath || artwork.sheetFrame?.fileName);
  if (!path) return false;
  const file = path.split("/").at(-1);
  const slot = artwork.sheetFrame?.slotNumber ?? 0;
  for (const index of [...new Set([slot, 0])]) {
    for (const key of [...new Set([path, file])]) {
      const match = rules.find(row => imagePath(row.画像ファイル) === key && row.画像番号 === index);
      if (match) return match.反転表示 === true;
    }
  }
  return false;
}

export function withArtworkFlip(artwork, rules) {
  return artwork ? {...artwork, flipX:resolveArtworkFlip(artwork, rules)} : artwork;
}

// Both generated enemy tables share the 出現敵 source sheet. Same physical
// frame is a single orientation even when several spawn definitions reuse it.
export function resolveMonsterArtworkFlip(artwork, rows = []) {
  const frame = artwork?.sheetFrame;
  const path = imagePath(artwork?.sourcePath || frame?.fileName);
  if (!path || !frame) return null;
  const file = path.split("/").at(-1);
  const slot = frame.slotNumber;
  const matched = rows.filter(row => {
    const key = imagePath(row.画像ファイル);
    const base = row.画像番号;
    return typeof row.反転表示 === "boolean"
      && (key === path || key === file) && Number.isInteger(base)
      && (slot === base || (row.画像サイズ連動 === true && slot > base && slot <= base + 3));
  });
  return matched.length ? matched.some(row => row.反転表示 === true) : null;
}

// Only explicit boolean values in the primary monster tables override the
// file/frame fallback. An empty cell must not cancel a supplemental rule.
export function withMonsterArtworkFlip(artwork, fallbackRules = [], monsterRows = []) {
  if (!artwork) return artwork;
  const result = withArtworkFlip(artwork, fallbackRules);
  const primary = resolveMonsterArtworkFlip(artwork, monsterRows);
  return primary === null ? result : {...result, flipX:primary};
}
