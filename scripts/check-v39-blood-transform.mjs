import {readFileSync} from 'node:fs';
import {build} from 'esbuild';
async function moduleFor(path){
  const result=await build({entryPoints:[path],write:false,bundle:true,format:'esm',platform:'node'});
  return import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
}
const {addV39Blood,clearV39Blood,v39BloodCost,payV39BloodCost,advanceV39SkillCounters}=await moduleFor('frontend/src/lib/v39-skill-counters.js');
const {resolveV39TransformationSpec}=await moduleFor('frontend/src/lib/v39-transformation.js');
{
const actor={hp:21,skillCounters:{食事:{count:2}}}, row={系統:'血',HP消費:20};
const charged=addV39Blood(actor,3,1,true);
const paid=payV39BloodCost(charged,v39BloodCost(charged,row));
const next=advanceV39SkillCounters(JSON.parse(JSON.stringify(charged)),9,1);
const checks=[charged.skillCounters.血.count===3,addV39Blood(charged,9,1).skillCounters.血.count===10,paid.hp===16,!paid.skillCounters.血,actor.hp===21,paid.skillCounters.食事.count===2,next.skillCounters.血.count===3,!clearV39Blood(next).skillCounters.血,!v39BloodCost({...charged,hp:5},row).allowed,v39BloodCost({...charged,bloodPaymentPriority:'hp'},row).blood===0,v39BloodCost(charged,{...row,系統:'炎'})===null,v39BloodCost(charged,{...row,HP消費:10}).hp===0];
if(checks.includes(false))throw Error(checks);
}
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
