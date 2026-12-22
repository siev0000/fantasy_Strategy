export const V39_GACHA_FIELD_TILES=12;
// Keep the coordinates of an in-progress battle, including walls and pending targets.
export const gachaFieldTiles=(multiBattle,savedWidth)=>multiBattle
  ?(savedWidth===24?24:18):V39_GACHA_FIELD_TILES;
export const V39_GACHA_DEPLOY_LIMIT=3;
const tileWidthRatio=.7;

export function gachaFootprint(siz) {
  if(siz>=1050)return 4;
  if(siz>=700)return 3;
  return siz>=300?2:1;
}

// Even-sized units use the left of the two middle tiles as their position.
export const gachaFootprintLeftOffset=width=>Math.floor((width-1)/2);

export function canV39GachaReachBody(a,b) {
  const bounds=({tiles,imageSize})=>{
    // Occupied tiles use cell-center coordinates. Even-width units retain their
    // integer left-middle save anchor; only the body is centered on the footprint.
    const center=(tiles[0].x+tiles.at(-1).x)/2;
    // A single-cell unit cannot extend melee range through artwork padding.
    // Multi-cell bodies retain the existing occupation/overhang rule.
    const imageHalf=tiles.length===1?.5:imageSize/(2*tileWidthRatio);
    return {
      left:Math.min(tiles[0].x-.5,center-imageHalf),
      right:Math.max(tiles.at(-1).x+.5,center+imageHalf)
    };
  };
  const left=bounds(a),right=bounds(b);
  const gap=Math.max(left.left-right.right,right.left-left.right);
  // An adjacent attack covers the next cell. An overhang can enter that cell.
  return gap<1-1e-6;
}

export function getV39GachaPositionCells(allyTiles,enemyTiles,length=V39_GACHA_FIELD_TILES) {
  const allyFront=Math.max(-1,...allyTiles);
  const enemyFront=Math.min(length,...enemyTiles);
  return Array.from({length},(_,tile)=>{
    if(allyTiles.includes(tile))return {side:'ally',occupied:true};
    if(enemyTiles.includes(tile))return {side:'enemy',occupied:true};
    const allyReached=tile<=allyFront;
    const enemyReached=tile>=enemyFront;
    return {side:allyReached===enemyReached?'neutral':allyReached?'ally':'enemy',occupied:false};
  });
}

export function fitGachaFighters(fighters,width,height,groundLine=height) {
  // Measure the sprite bounds in tile-height units to keep the artwork square.
  const spans=fighters.map(({tile,width:tiles,imageSize})=>{
    const center=(tile+tiles/2)*tileWidthRatio;
    const half=Math.max(imageSize,tiles*tileWidthRatio)/2;
    return {left:center-half,right:center+half};
  });
  const left=Math.min(...spans.map(span=>span.left));
  const right=Math.max(...spans.map(span=>span.right));
  const visibleWidth=Math.max(3*tileWidthRatio,right-left+tileWidthRatio);
  const tallest=Math.max(...fighters.map(fighter=>fighter.imageSize+(fighter.hover??0)));
  const tileHeight=Math.min(width/visibleWidth,height/(tallest*1.025+1.1),
    tallest>0?groundLine/(tallest*1.025):Infinity);
  const tileWidth=tileHeight*tileWidthRatio;
  const offset=width/2-(left+right)*tileHeight/2;
  return {tileWidth,tileHeight,offset};
}
