import './check-v39-cost-substitution.mjs';
import {readFileSync} from 'node:fs';
import {createServer} from 'vite';

const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false},appType:'custom'});
try {
const {resolveV39TransformationSpec}=await server.ssrLoadModule('/frontend/src/lib/v39-transformation.js');

{
const enemyCatalogData=JSON.parse(readFileSync(new URL('../data/source/export/json/出現敵.json',import.meta.url),'utf8'));
const skill={系統:'変身',効果:'変身_ブラッドバット',変身SIZ:150};
const run=(rows=enemyCatalogData,over={})=>resolveV39TransformationSpec({...skill,...over},rows);
const bat=enemyCatalogData.find(x=>x.種族名==='ブラッドバット');
const checks=['ブラッドバット','クリムゾンバット','ノスフェラトゥバット'].map((name,i)=>run(enemyCatalogData,{効果:'変身_'+name}).appearance?.slotNumber===[1,5,9][i]);
checks.push(run().appearance?.fileName==='血の眷属_ユニット集.webp',!run([bat,bat]).appearance,!run([]).appearance,!run([{...bat,画像番号:0}]).appearance,!run([{...bat,画像ファイル:''}]).appearance,!run([bat],{効果:'変身_バット'}).appearance,run([],{変身画像ファイル:'old.webp',変身画像番号:2}).appearance?.fileName==='old.webp',run().sizeSpec.value===150,!run([bat],{効果:'変身'}).appearance);
if(checks.includes(false))throw Error(checks);
}
console.log('blood and transformation: OK');
} finally {
  await server.close();
}
