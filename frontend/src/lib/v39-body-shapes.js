// Legacy data only. Explicit four-shape values always win, including sheet edits.
const legacyShapes=new Map([
  ['直立','縦長'],['標準','均整'],['四足','横長'],['蛇','長大'],['巨大','均整']
]);
// The old categories mixed scale, anatomy and proportions. These are the
// rows whose migration differed from the default for their old category.
const legacyOverrides=new Map([
  ...['ゴブリン','マンティス','がしゃどくろ'].map(name=>[name,'縦長型']),
  ...['ラット','プテラノドン','スピノサウルス','ティラノサウロス','ケツァルコアトルス','アント','スコーピオン','スラッグ','ワイバーン','メガロドン','スワンプドラゴン','アスピドケロン','ドラゴンタートル','ロック','ナイトウェーヴ','ナイトスキッター','カーバンクル'].map(name=>[name,'横長型']),
  ...['センティピード','モササウルス','応龍','青龍'].map(name=>[name,'長大型'])
]);

export function normalizeV39BodyShape(value,sourceName){
  const key=String(value??'').trim().replace(/型$/u,'');
  if(!key)return null;
  const legacy=legacyShapes.get(key);
  if(legacy)return legacyOverrides.get(sourceName)??legacy+'型';
  return key+'型';
}
