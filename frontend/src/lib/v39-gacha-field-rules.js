import {resolveV39Siz} from './v39-siz-status-rules.js';

export const V39_GACHA_FIELD_TILES=12;
export const V39_GACHA_LAYERS=4;

export function gachaVerticalGap(a,heightA,b,heightB){
  return Math.max(0,b-a-heightA+1,a-b-heightB+1);
}
export const V39_GACHA_DEPLOY_LIMIT=3;
export const V39_GACHA_FRONT_GAP=2;
// Allow six units up to four columns wide plus the central gap.
const maxFieldWidth=2*(V39_GACHA_DEPLOY_LIMIT*4+V39_GACHA_FRONT_GAP);
export function gachaFieldTiles(multiBattle,savedWidth,occupied=0){
  if(!multiBattle)return V39_GACHA_FIELD_TILES;
  // Preserve in-progress coordinates, including the old 24-tile layout.
  if(Number.isInteger(savedWidth)&&savedWidth>=18&&savedWidth<=maxFieldWidth&&savedWidth%2===0)return savedWidth;
  return Math.max(18,2*Math.ceil(occupied/2)+2*V39_GACHA_FRONT_GAP);
}
const tileWidthRatio=.7;

// Total cells for an unclassified body. Four cells occupy two columns and two rows.
export function gachaFootprint(siz) {
  if(siz>=1050)return 4;
  if(siz>=700)return 3;
  return siz>=300?2:1;
}

// Each entry is [width, height]. Two ground layers leave two for flight.
const bodySizeLimits=[150,300,700,1050,1500,Infinity];
const bodySizes=new Map([
  ['標準',[[1,1],[1,1],[2,1],[2,2],[2,2],[3,2]]],
  ['直立',[[1,1],[1,2],[2,2],[2,2],[2,2],[3,2]]],
  ['四足',[[1,1],[2,1],[2,1],[3,1],[3,2],[4,2]]],
  ['蛇',  [[1,1],[2,1],[3,1],[4,1],[4,1],[4,1]]],
  ['巨大',[[1,1],[2,1],[2,2],[2,2],[2,2],[3,2]]]
]);

export function gachaBodySize(siz,shape){
  const sizes=bodySizes.get(String(shape??"").trim().replace(/型$/u,""));
  if(!sizes){
    const cells=gachaFootprint(siz);
    return cells===4?{width:2,height:2}:{width:cells,height:1};
  }
  const effectiveSiz=resolveV39Siz(siz);
  const [width,height]=sizes[bodySizeLimits.findIndex(limit=>effectiveSiz<limit)];
  return {width,height};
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
