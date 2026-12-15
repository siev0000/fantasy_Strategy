import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const groups=JSON.parse(read("config/v39-terrain-groups.json"));
const terrains=JSON.parse(read("data/source/export/json/地形.json"));
const url=source=>"data:text/javascript;base64,"+Buffer.from(source).toString("base64");
const registry=url(`export const getGameDataRows=name=>({地形:${JSON.stringify(terrains)},地形グループ:${JSON.stringify(groups)}}[name]||[]);`);
const mocks={
  "./v39-reduction-keys.js":url("export const combineV39Resistance=(k,a,b)=>(a||0)+b,mergeV39Resistances=(a,b)=>({...a,...b}),normalizeV39ReductionKey=k=>k,normalizeV39ReductionFields=x=>({...x});"),
  "../constants/unitCommon.js":url("export const COMBAT_STATUS_FIELDS=[],SKILL_LEVEL_FIELDS=['隠密','索敵'],SKILL_FIELD_DEFS=[],RESISTANCE_FIELDS=[],DAMAGE_TYPE_FIELDS=[],SKILL_STATE_KEYS=[];"),
  "./game-data-registry.js":registry,
  "./skill-power.js":url("export const resolveSkillBasePower=()=>0,resolveSkillAllPowerMultiplier=()=>null;"),
  "./v39-terrain-location.js":url(read("frontend/src/lib/v39-terrain-location.js")),
  "./v39-squad-passive-context.js":url("export const isV39SquadPassive=()=>false;"),
  "./v39-test-skill-rules.js":url("export const getV39UnitTestSkillRows=()=>[];")
};
let source=read("frontend/src/lib/v39-passive-rules.js");
for(const [path,uri] of Object.entries(mocks))source=source.replaceAll('"'+path+'"',JSON.stringify(uri)).replaceAll("'"+path+"'",JSON.stringify(uri));
const {matchV39PassiveCondition:match,applyV39TerrainPassiveBonuses:apply,inspectV39Passive:inspect,resolveV39PassiveContext:context}=await import(url(source));
const row={名前:"検証・水辺",行動:"P",条件:"水辺",索敵:30,隠密:30};
const unit={x:0,y:0,status:{},skillLevels:{索敵:10,隠密:20},resistances:{},techniques:[{source:row}]};
const map={grid:[["平地","湖"]]};
assert.deepEqual(inspect(row),[]);
for(const name of ["湖","河川","大河","海","湿地"]){
  assert.ok(terrains.some(t=>t.地形===name));
  assert.equal(match(row,unit,null,{terrainName:name}).matches,true);
  const adjusted=apply(unit,name);
  assert.deepEqual(adjusted.skillLevels,{索敵:40,隠密:50});
  assert.deepEqual(context(adjusted,{名前:"通常"},{terrainName:name}).unit.skillLevels,adjusted.skillLevels);
}
for(const name of ["平地","森","溶岩","","水辺"]){
  assert.equal(match(row,unit,null,{terrainName:name}).matches,false);
  assert.deepEqual(apply(unit,name).skillLevels,unit.skillLevels);
}
assert.equal(match(row,unit,null,{mapData:map}).matches,false);
assert.equal(match(row,{...unit,x:1},null,{mapData:map}).matches,true);
assert.equal(match(row,{...unit,x:1},null,{mapData:{...map,lavaMap:[[false,true]]}}).matches,false);
assert.equal(match({...row,条件:"森"},unit,null,{terrainName:"森"}).matches,true);
console.log("terrain groups: membership, current tile, no double apply, single terrain regression passed");
