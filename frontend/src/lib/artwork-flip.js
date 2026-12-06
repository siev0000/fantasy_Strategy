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
