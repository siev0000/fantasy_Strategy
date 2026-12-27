export function resolveV39TerrainNameAt(mapData, x, y, unit) {
  // マス自体の地形は保持し、召喚バトルで飛行中の個体だけ地形条件から外す。
  if (unit && mapData?.isGachaAirborne?.(unit)) return "";
  if (x === null || x === undefined || x === "" || y === null || y === undefined || y === "") return "";
  const nx = Math.floor(Number(x));
  const ny = Math.floor(Number(y));
  if (!mapData?.grid || !Number.isFinite(nx) || !Number.isFinite(ny)) return "";
  if (!mapData.grid[ny]?.[nx]) return "";
  if (mapData.lavaMap?.[ny]?.[nx]) return "溶岩";
  return String(mapData.specialMap?.[ny]?.[nx] || mapData.grid[ny][nx]).trim();
}
