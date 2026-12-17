import assert from 'node:assert/strict';
import {createServer} from 'vite';
const vite=await createServer({root:'frontend',configFile:false,server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true,include:[]}});
try{
  const [exp,derived]=await Promise.all([vite.ssrLoadModule('/src/lib/v39-unit-experience.js'),vite.ssrLoadModule('/src/v39/unit/v39-character-derived-rules.js')]);
  const create=(levels,extra={})=>{
    const level=Object.values(levels).reduce((sum,lv)=>sum+lv,0);
    const unit=derived.applyV39DerivedCharacterData({id:'bicorne',name:'バイコーン',race:'ホース',className:'デヴィル',level,
      unitType:'通常ユニット',state:'生存',equipment:[],fusionGrowth:{recipeName:'バイコーン',levelsByClass:levels,baseLevel:levels.ホース,
        baseExp:0,baseNeed:exp.resolveV39UnitExpNeed(levels.ホース),classExp:{},...extra},
      prerequisiteClassLevels:Object.fromEntries(Object.entries(levels).filter(([name])=>!['ホース','デヴィル'].includes(name)))});
    assert(unit.derivedCharacter?.ok);
    return {...unit,hp:unit.maxHp,currentHp:unit.maxHp};
  };
  const grow=(unit,amount)=>exp.grantV39UnitExperience(unit,amount).unit;
  const levels=unit=>unit.fusionGrowth.levelsByClass;
  const u=create({ホース:10,デヴィル:2,'エヴォリューション・ホーン':2},{classExp:{}});
  const before=JSON.stringify(u);
  const v=grow(u,2000);
  assert.equal(levels(v).ホース,10);
  assert(levels(v).デヴィル>2);
  assert(levels(v)['エヴォリューション・ホーン']>2);
  assert.equal(JSON.stringify(u),before);
  assert.equal(Object.values(levels(v)).reduce((a,b)=>a+b,0),v.level);
  const old=JSON.parse(JSON.stringify(create({ホース:16,デヴィル:9,'エヴォリューション・ホーン':1})));
  const next=grow(old,3000);
  assert.equal(levels(next).ホース,16);
  assert.equal(levels(next).デヴィル,10);
  assert(levels(next)['エヴォリューション・ホーン']>1);
  assert(levels(next)['エヴォリューション・ホーン']<=10);
  const edge=create({ホース:9,デヴィル:9,'エヴォリューション・ホーン':1});
  const crossed=grow(edge,5000);
  assert.equal(levels(crossed).ホース,10);
  assert.equal(levels(crossed).デヴィル,10);
  assert(levels(crossed)['エヴォリューション・ホーン']>1);
  assert(levels(crossed)['エヴォリューション・ホーン']<=10);
  const capped=create({ホース:10,デヴィル:10,'エヴォリューション・ホーン':10});
  assert.equal(exp.resolveV39UnitExpDisplay(capped).atLimit,false);
  const overflow=grow(capped,5000);
  assert(levels(overflow).ホース>10);
  assert.equal(levels(overflow).デヴィル,10);
  assert.equal(levels(overflow)['エヴォリューション・ホーン'],10);
  const legacy=create({ホース:15,デヴィル:2},{baseExp:600,classExp:{}});
  const redirected=grow(legacy,100);
  assert(levels(redirected).デヴィル>2);
  assert.equal(levels(redirected).ホース,15);
  const stopped=grow(create({ホース:100,デヴィル:10,'エヴォリューション・ホーン':10}),100000);
  assert.equal(stopped.level,120);
  const retired=create({ホース:15,デヴィル:2,'エヴォリューション・ホーン':10},{priorSpecies:['エヴォリューション・ホーン']});
  assert.equal(levels(grow(retired,2000))['エヴォリューション・ホーン'],10);
  console.log('Fusion class EXP: caps, alternate owned classes, old save, overflow, large awards, former species and total Lv passed.');
}finally{await vite.close();}
