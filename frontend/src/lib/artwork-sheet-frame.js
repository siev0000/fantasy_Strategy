export function ensureArtworkSheetFrame(scene, artwork) {
  const frame = artwork?.sheetFrame;
  if (!frame || !scene?.textures?.exists?.(artwork.textureKey)) return "";

  const texture = scene.textures.get(artwork.textureKey);
  if (!texture) return "";

  const frameKey = String(
    frame.frameKey
    || `slot-${frame.sheetNumber ?? "sheet"}-${frame.slotNumber ?? 0}`
  );
  const hasFrame = typeof texture.has === "function"
    ? texture.has(frameKey)
    : Boolean(texture.frames?.[frameKey]);
  if (hasFrame) return frameKey;

  const source = texture.source?.[0];
  const sourceWidth = Math.max(1, Number(source?.width) || 1);
  const sourceHeight = Math.max(1, Number(source?.height) || 1);
  const {x,y,width,height}=artworkFrameRect(frame,sourceWidth,sourceHeight);
  texture.add(frameKey, 0, x, y, width, height);
  return frameKey;
}

export function artworkFrameRect(frame,sourceWidth,sourceHeight) {
  const columns = Math.max(1, Number(frame.columns) || 1);
  const rows = Math.max(1, Number(frame.rows) || 1);
  const width = sourceWidth / columns;
  const height = sourceHeight / rows;
  const x = Math.max(0, Number(frame.column) || 0) * width;
  const y = Math.max(0, Number(frame.row) || 0) * height;

  if (frame.integerBounds) {
    const left = Math.round(x), top = Math.round(y);
    return {x:left, y:top, width:Math.round(x + width) - left, height:Math.round(y + height) - top};
  }
  return {x,y,width,height};
}
