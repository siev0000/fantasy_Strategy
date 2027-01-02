import assert from 'node:assert/strict';
import {createServer} from 'vite';
globalThis.HTMLElement=class {};
globalThis.window={addEventListener(){},dispatchEvent(){},setTimeout(){}};
globalThis.document={getElementById:()=>null,addEventListener(){},querySelector:()=>null};
globalThis.localStorage=window.localStorage={getItem(){return null},setItem(){}};
const vite=await createServer({configFile:false,root:'frontend',server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true,include:[]},appType:'custom'});
const originalRandom=Math.random;
try {
  const load=name=>vite.ssrLoadModule('/src/lib/'+name+'.js');
  const {createV39GachaMatch}=await vite.ssrLoadModule('/src/v39/combat/v39-gacha-match.js');
  const {buildV39UnitEntity}=await load('v39-unit-creation-rules');
  const build=id=>buildV39UnitEntity({id,race:'ウルフ',className:'ウルフ',raceOnly:true,level:10,isNamed:false});
  const rows=JSON.parse((await import('node:fs')).readFileSync('data/source/export/json/スキル一覧.json','utf8'));
  const r=name=>rows.find(x=>x.名前===name);
  const {resolveV39CurrentUnitAbilities:current}=await load('v39-current-unit-abilities');
  const setup=(...names)=>{
    const m=createV39GachaMatch([build('a')],'a',build('b'),()=>{},{});
    const u=m.active(0);
    u.techniques=names.map(name=>({source:r(name)}));
    u.status.精神=600;u.status.魔力=600;u.x=4;u.ap=u.currentAp=200;
    m.active(1).status.精神=0;m.active(1).x=6;m.active(1).hp=m.active(1).currentHp=5000;
    return m;
  };
  Math.random=()=>0.001;
  for(const name of '獄炎の大悪魔化 獄氷の大悪魔化 守護の光輪 天国の帳 凍結の魔眼 浄化の波動 星の調和 呪言・従え 天上なる言葉 天界の領域 天上の場 空間接続 影化（シャドウ） 影渡り 次元移動 獄雷の大悪魔化 悪魔の翼 地獄の棘尾 悪臭 転移空間封鎖 天国への門 凍りつく湖 地獄の牢獄 歪みの揺れ 魂吸の魔眼 大悪魔の現身 存在超越（ヘヴンエンジェル） 天使の祝福 死角接続 転移空間接続（アークデヴィル）'.split(' ')){
    {
      const m=setup(name,'影化の熟練（シャドウ）','影潜み（シャドウ）');
      const row=m.actions(0).find(t=>t.名前===name);
      if(name==='死角接続'){
        assert.equal(m.canAim(0,row),false);
        continue;
      }
      const target=row?.pointTeleport?2:row?.攻撃タイプ?6:4;
      let ok=row&&(m.attack(0,row,target));
      assert.ok(ok,name);
      if(ok&&m.state.players[0].factionState.combatRuntime.pendingActionsByUnitId?.a){m.nextTurn();ok=m.attack(0,row,target)}
      const u=m.active(0),v=m.active(1),a=current(u,{state:m.state,mapData:m.map});
      if(v?.mindControl){
        const move=m.actions(0).find(r=>r.名前==='支配・移動');
        const tile=[...m.range(0,move).values()].find(t=>t.x===7);
        assert.equal(tile.x,7);
        assert.ok(m.attack(0,move,tile.x));
        assert.equal(m.active(1).x,7);
        assert.ok(m.active(1).ap<100);
        assert.equal(m.active(0).id,'a');
      }
      assert.ok(ok,name);
      if(['天上なる言葉','呪言・従え'].includes(name))assert.equal(v.mindControl.caster,u.id);
      if(row.pointTeleport)assert.equal(u.x,target);
      if(name==='凍りつく湖')assert.equal(v.timeStopUntil,m.turn()+1);
      if(name==='地獄の牢獄')assert.equal(v.spaceLockUntil,m.turn()+4);
      if(name==='歪みの揺れ')assert.equal(v.knockedDown,true);
      if(name==='天界の領域')assert.equal(a.status.精神,u.status.精神+row.精神);
      if(name==='獄雷の大悪魔化')assert.equal(a.status.SIZ,2*u.status.SIZ);
      if(name==='空間接続')assert.ok(a.spatialConnection);
      if(name==='影化（シャドウ）')assert.equal(m.state.players[0].factionState.combatRuntime.activeEffectsByUnitId.a[0].expiresAtTurn,10);
      if(row.行動==='Q')assert.ok(u.attackPreparations.some(q=>q.名前===name));
    }
  }
  for(const name of ['浄化の波動','星の調和','天使の祝福']){
    const heal=setup(name,'軽傷治癒・範囲');
    const use=skill=>heal.attack(0,heal.actions(0).find(row=>row.名前===skill),4);
    Object.assign(heal.active(0),{currentHp:25,hp:25,abilityPoison:{攻撃:10},abilityCurses:{防御:10}});
    assert.ok(use(name));
    assert.ok(use('軽傷治癒・範囲'));
    if(heal.state.players[0].factionState.combatRuntime.pendingActionsByUnitId?.a){
      heal.nextTurn();
      assert.ok(use('軽傷治癒・範囲'));
    }
    if(name==='天使の祝福'){
      assert.ok(heal.state.players[0].factionState.combatRuntime.activeEffectsByUnitId.a?.some(e=>e.skillName===name));
    }else{
      assert.deepEqual(heal.active(0).abilityPoison,{});
      assert.deepEqual(heal.active(0).abilityCurses,{});
    }
  }
  const soul=setup('魂吸の魔眼','飽くなき食欲','魂の滋養');
  const gaze=soul.actions(0).find(r=>r.名前==='魂吸の魔眼');
  soul.active(0).hp=soul.active(0).currentHp=5;
  soul.active(1).hp=soul.active(1).currentHp=1;
  assert.ok(soul.attack(0,gaze,6));
  if(soul.state.players[0].factionState.combatRuntime.pendingActionsByUnitId?.a){
    soul.nextTurn();
    assert.ok(soul.attack(0,gaze,6));
  }
  assert.equal(soul.active(1).hp,0);
  assert.equal(soul.active(1).revivalBlockedUntil,soul.turn()+2);
  assert.equal(soul.active(0).soulKills,1);
  assert.ok(soul.active(0).hp>5);
  for(const row of rows.filter(r=>r.効果==='部隊支援'&&['金星の宣言','不屈の指揮','聖戦の指揮','聖戦の声','天軍の加護'].includes(r.名前))){
    const squad=setup(row.名前);
    const team=squad.state.players[0].factionState;
    team.units.push({...build('ally'),x:2});
    squad.state.gachaTeamSupport=true;
    const cmd=squad.actions(0).find(s=>s.名前===row.名前);
    assert.ok(cmd&&squad.attack(0,cmd,4),row.名前);
    const effects=squad.state.players[0].factionState.combatRuntime.activeEffectsByUnitId;
    assert.ok(effects.ally?.length&&!effects.a?.length,row.名前);
  }
  const engine=await load('v39-combat-engine');
  for(const name of ['不能の凝視','重圧の凝視','分解の凝視']){
    const match=setup(name);
    const action=match.actions(0).find(cmd=>cmd.名前===name);
    assert.ok(match.attack(0,action,6),name);
    const target=match.active(1);

    if(name==='不能の凝視'){
      assert.equal(target.hp,5000);
      assert.ok(target.ap<100&&!target.stunnedUntil&&!target.mindControl&&!target.numericStatuses?.疲労);
    }else if(name==='重圧の凝視'){
      assert.equal(action.系統,'重力');
      assert.ok(target.hp<5000&&target.restraint);
    }else{
      assert.equal(action.効果,'分解');
      const damage=(props,row=action)=>engine.computeAttackDamage({attacker:match.active(0),
        target:{...target,...props},skillRow:row,state:match.state,mapData:match.map}).total;
      const plain=damage({});
      assert.ok(plain>0);
      for(const props of [{bodyType:'人造'},{golemBuild:{}},{race:'ウッドゴーレム'},{structureKind:'壁'},{structureKind:'岩壁'}]){
        assert.equal(damage(props),plain*2);
        assert.equal(damage(props,{...action,効果:''}),plain);
      }
      assert.equal(damage({structureKind:'結界'}),plain);
    }
  }
  for(const kind of ['壁','岩壁']){
    const match=setup('分解の凝視');
    const action=match.actions(0).find(cmd=>cmd.名前==='分解の凝視');
    const wall={id:'test-wall',kind,x:6,y:0,hp:5000,maxHp:5000,tiles:[{x:6,y:0}]};
    match.map.defenseStructures.push(wall);
    match.active(1).x=10;
    assert.ok(match.attack(0,action,6));
    assert.ok(wall.hp<5000,kind);
  }
  const fx=await load('v39-class-effects');
  const {wishChoices}=engine;
  const m=setup('限られた願い');
  const choices=wishChoices(m.active(0));
  const bolt=choices.find(s=>s.wishSource==='力場弾');
  assert.ok(bolt&&!choices.find(s=>s.wishSource==='天国への門'||s.Rank>5));
  assert.equal(bolt.MP消費,Math.ceil(r('力場弾').MP消費*1.5));
  assert.equal(bolt.AP消費,r('力場弾').AP消費);
  assert.ok(m.attack(0,bolt,6));
  m.nextTurn();
  assert.ok(m.attack(0,bolt,6));
  assert.equal(m.state.players[0].factionState.combatRuntime.cooldownsByUnitId.a['限られた願い'],m.turn()+30);
  assert.equal(m.canAim(0,choices[2]),false);
  assert.ok(!m.active(0).techniques.some(t=>t.source.名前==='力場弾'));
  const field=setup('天上の場','天界の領域');
  const cast=name=>field.attack(0,field.actions(0).find(r=>r.名前===name),4);
  assert.ok(cast('天上の場'));
  const owner=field.active(0),state=field.state;
  const ally={...owner,id:'ally',x:6};
  const team=state.players[0].factionState;
  team.units.push(ally);
  const protectedHit=fx.surviveClassHit(state,ally,{},-5);
  assert.equal(protectedHit.hp,1);
  assert.equal(fx.surviveClassHit(state,{...ally,...protectedHit},{},0).hp,undefined);
  assert.equal(fx.surviveClassHit(state,owner,{},0).hp,1);
  owner.x=1;
  assert.equal(fx.classFields(state,ally).size,0);
  assert.equal(fx.surviveClassHit(state,ally,r('魂吸の魔眼'),0).revivalBlockedUntil,3);
  owner.x=4;
  assert.ok(cast('天界の領域'));
  assert.equal(fx.classFields(field.state,ally).has('天上の場'),false);
  assert.ok(fx.teleportBlocked(field.state,field.active(1),{x:14,y:0}));
  const shadow=setup('影化（シャドウ）','影化の熟練（シャドウ）');
  const sh=shadow.actions(0).find(r=>r.名前==='影化（シャドウ）');
  assert.deepEqual([sh.MP消費,sh.ST消費,sh.AP消費],[0,0,30]);
  assert.ok(shadow.attack(0,sh,4));
  const {collectV39MovementOccupancy}=await load('v39-movement-occupancy-rules');
  const occ=collectV39MovementOccupancy(shadow.state,['a'],shadow.map);
  assert.ok(!occ.blocked.has('6,0')&&occ.stopBlocked.has('6,0'));
  console.log('PASS: class skills');
}finally{Math.random=originalRandom;await vite.close()}
