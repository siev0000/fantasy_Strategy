import {resolveV39Siz} from './v39-siz-status-rules.js';
import {normalizeV39BodyShape} from './v39-body-shapes.js';

export const V39_GACHA_FIELD_TILES=12;
export const V39_GACHA_LAYERS=5;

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

// [minimum SIZ, width, height]. Start a new band only when the footprint changes.
const unclassifiedSizes=[[0,1,1],[300,2,1],[700,3,1],[1050,2,2]];
const bodySizes=new Map([
  ['縦長型',[[0,1,1],[150,1,2],[300,2,2],[500,2,3],[1000,3,3],[1500,3,4],[3000,4,4]]],
  ['均整型',[[0,1,1],[150,2,1],[300,2,2],[500,3,2],[1000,3,3],[2000,4,4]]],
  ['横長型',[[0,1,1],[150,2,1],[300,2,2],[500,3,2],[1000,4,2],[1500,4,3],[3000,4,4]]],
  ['長大型',[[0,1,1],[150,2,1],[300,3,2],[500,4,2],[1000,4,3],[3000,4,4]]]
]);
const sizesForShape=shape=>bodySizes.get(shape)??bodySizes.get(normalizeV39BodyShape(shape))??unclassifiedSizes;

function bandIndex(sizes,siz){
  let index=0;
  while(index+1<sizes.length&&siz>=sizes[index+1][0])index++;
  return index;
}

export function gachaFootprint(siz,shape) {
  const {width,height}=gachaBodySize(siz,shape);
  return width*height;
}

export function gachaBodySize(siz,shape){
  const sizes=sizesForShape(shape);
  const [,width,height]=sizes[bandIndex(sizes,sizes===unclassifiedSizes?siz:resolveV39Siz(siz))];
  return {width,height};
}

export function formatGachaBodySize({shape,siz,width,height}){
  return `${shape||"体型未設定"}　SIZ${resolveV39Siz(siz)}　${width}×${height}マス`;
}

// Even-sized units use the left of the two middle tiles as their position.
export const gachaFootprintLeftOffset=width=>Math.floor((width-1)/2);

export function canV39GachaReachBody(a,b) {
  // Legacy image-based reach uses the original units, independent of the view.
  const tileWidthRatio=.7;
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

function fittedHeight([,width,height],aspect){
  return Math.min(height*(width>height?1.15:1),width*(height>width?1.15:1)/aspect);
}

export function fitGachaFighterImage(siz,shape,aspect=1){
  const sizes=sizesForShape(shape),size=Math.max(100,resolveV39Siz(siz));
  const index=bandIndex(sizes,size);
  const band=sizes[index],previous=sizes[index-1],next=sizes[index+1];
  const start=Math.max(100,band[0]);
  // Give the open-ended final band the same SIZ span as its predecessor.
  const end=(next?next[0]:start+(start-previous[0]))-1;
  const progress=Math.min(1,(size-start)/(end-start));
  const grow=(prior,limit)=>{
    const minimum=Math.max(prior,limit*.85);
    return minimum+(limit-minimum)*progress;
  };
  // Multi-cell bodies fill their main axis. Only compress the other axis
  // when preserving the aspect ratio would exceed its visual allowance.
  const [,width,height]=band;
  if(previous&&sizes===bodySizes.get("縦長型")){
    const imageHeight=grow(previous[2],height);
    return {imageWidth:Math.min(width<height?width+.5:width,imageHeight*aspect),imageHeight};
  }
  const elongated=sizes===bodySizes.get("長大型");
  if(previous&&(sizes===bodySizes.get("横長型")||elongated)){
    const imageWidth=grow(previous[1],width);
    const naturalHeight=imageWidth/aspect;
    // Coiled bodies may extend above their cells. Limit vertical compression to 15%.
    const allowance=elongated?Math.max(height,(width+1)/2,naturalHeight*.85):height+.5;
    return {imageWidth,imageHeight:Math.min(allowance,naturalHeight)};
  }
  let maximum=fittedHeight(band,aspect);
  // An unclassified body changes from 3x1 to 2x2. Limit the wider band in
  // advance so that even a very wide sprite fits both sides of that boundary.
  if(next&&next[1]<band[1])maximum=Math.min(maximum,fittedHeight(next,aspect));
  const prior=previous?Math.min(maximum,fittedHeight(previous,aspect)):0;
  const imageHeight=grow(prior,maximum);
  return {imageWidth:imageHeight*aspect,imageHeight};
}

export function fitGachaFighters(fighters,width,height,groundLine=height) {
  const spans=fighters.map(({tile,width:tiles,imageWidth,imageSize})=>{
    const center=tile+tiles/2;
    const half=Math.max(imageWidth??imageSize,tiles)/2;
    return {left:center-half,right:center+half};
  });
  const left=Math.min(...spans.map(span=>span.left));
  const right=Math.max(...spans.map(span=>span.right));
  const visibleWidth=Math.max(3,right-left+1);
  const tallest=Math.max(...fighters.map(fighter=>(fighter.imageHeight??fighter.imageSize)+(fighter.hover??0)));
  const tileHeight=Math.min(width/visibleWidth,height/(tallest*1.025+1.1),
    tallest>0?groundLine/(tallest*1.025):Infinity);
  const offset=width/2-(left+right)*tileHeight/2;
  return {tileWidth:tileHeight,tileHeight,offset};
}
