import assert from 'node:assert/strict';
import {createServer} from 'vite';

globalThis.HTMLElement=class {};
globalThis.window={addEventListener(){},dispatchEvent(){},setTimeout(){}};
globalThis.document={getElementById:()=>null,addEventListener(){},querySelector:()=>null};
const vite=await createServer({configFile:false,root:'frontend',server:{middlewareMode:true,hmr:false},
  optimizeDeps:{noDiscovery:true,include:[]},appType:'custom'});
try {
  const [{createV39GachaMatch},{buildV39UnitEntity}]=await Promise.all([
    vite.ssrLoadModule('/src/v39/combat/v39-gacha-match.js'),
    vite.ssrLoadModule('/src/lib/v39-unit-creation-rules.js')
  ]);
  const recruit=(id,race)=>buildV39UnitEntity({id,name:race,race,className:race,level:10,raceOnly:true,isNamed:false});
  const skill=(name,fields)=>({name,source:{名前:name,行動:'A',対象:'相手',AP消費:30,射程:15,判定:'攻撃',...fields}});
  const fire=skill('検証・炎',{炎:200});
  const ice=skill('検証・氷',{氷:85});
  const heal=skill('検証・回復',{対象:'自身',回復:80,射程:0});
  const start=(techniques,positions=[4,6],options={})=>{
    const ally=recruit('target','ライオン'),enemy=recruit('opponent','ウルフ');
    const match=createV39GachaMatch([ally],ally.id,enemy,()=>{},options);
    Object.assign(match.active(0),{x:positions[0],position:[positions[0],0],resistances:{炎耐性:100}});
    Object.assign(match.active(1),{x:positions[1],position:[positions[1],0],techniques,bodyWeaponLevels:{}});
    return match;
  };

  const tiers=start([]);
  const fighter=tiers.active(1);
  fighter.gachaRarity=4;
  assert.equal(tiers.opponentAiLevel,1, 'summon rarity does not set AI level');
  fighter.derivedCharacter.prerequisiteClassLevels={ミシカルビースト:3};
  assert.equal(tiers.opponentAiLevel,3);
  fighter.derivedCharacter.prerequisiteClassLevels={デュナミス:1};
  assert.equal(tiers.opponentAiLevel,5);
  const resumed=createV39GachaMatch([tiers.active(0)],tiers.active(0).id,fighter,()=>{},{savedMatch:tiers.snapshot()});
  assert.equal(resumed.opponentAiLevel,5);

  const healthy=start([fire,ice,heal]);
  const chosen=[];
  await healthy.opponentTurn(()=>{chosen.push(healthy.active(1).lastUsedAttack);return false;});
  assert.deepEqual(chosen,[ice.name],'AI picks effective damage over a resisted attack');
  assert.equal(healthy.opponentTurn(),false,'AI does not replay its turn');

  const wounded=start([fire,ice,heal]);
  Object.assign(wounded.active(1),{hp:5,currentHp:5});
  await wounded.opponentTurn(()=>false);
  assert(wounded.active(1).hp>5,'AI can heal at low HP');

  const strike=skill('検証・近接',{貫通:45,射程:0,効果:'必中'});
  const events=[];
  const distant=start([strike],[3,6],{
    onMovement:side=>{if(side===1)events.push('move');},
    onCombatLog:({skillName})=>{if(skillName===strike.name)events.push('attack');}
  });
  await distant.opponentTurn(()=>{});
  assert.deepEqual(events.slice(0,2),['move','attack'],'AI moves and then attacks in the same turn');

  const stopped=start([ice]);
  Object.assign(stopped.active(1),{ap:0,currentAp:0,actionPoint:0});
  const before=structuredClone(stopped.active(1));
  assert.equal(stopped.opponentTurn(),false);
  assert.deepEqual(stopped.active(1),before,'AI leaves the fighter unchanged when it cannot act');

  console.log('Gacha AI resistance, healing, movement and turn limits verified');
} finally {
  await vite.close();
}
