// 派生画像の正本。4列×3行の左上から1〜12。通常と同じファイルなら番号だけ指定。
// 未確定の枠は「保留」に記録し、候補にはしない。専用個体の名前・レシピは出現敵を優先。
export const 動物画像設定 = Object.freeze({
  // 通常動物
  ホーク:{file:'ホーク・スネーク_ユニット集.webp',通常:1,雷:2,風:3,光:4,スケルトン:5,ゾンビ:6},
  スネーク:{file:'ホーク・スネーク_ユニット集.webp',通常:7,毒:8,闇:9,水:10,スケルトン:11,ゾンビ:12},
  クロコダイル:{file:'クロコダイル・タイガー_ユニット集.webp',通常:1,水:2,地:3,毒:4,スケルトン:5,ゾンビ:6},
  タイガー:{file:'クロコダイル・タイガー_ユニット集.webp',通常:7,雷:8,地:9,太陽:10,スケルトン:11,ゾンビ:12},
  ベア:{file:'ベア・ボア_ユニット集.webp',通常:1,地:2,氷:3,闇:4,スケルトン:5,ゾンビ:6},
  ボア:{file:'ベア・ボア_ユニット集.webp',通常:7,地:8,毒:9,炎:10,スケルトン:11,ゾンビ:12},
  ウルフ:{file:'狼・馬_ユニット集.webp',通常:1,月:2,氷:3,闇:4,スケルトン:5,ゾンビ:6},
  ホース:{file:'狼・馬_ユニット集.webp',通常:7,ユニコーン:8,バイコーン:9,月:10,スケルトン:11,ゾンビ:12},
  ディア:{file:'ディア・タートル_ユニット集.webp',通常:1,風:2,太陽:3,氷:4,スケルトン:5,ゾンビ:6},
  タートル:{file:'ディア・タートル_ユニット集.webp',通常:7,水:8,地:9,氷:10,スケルトン:11,ゾンビ:12},
  ライオン:{file:'ライオン・ライノセラス_ユニット集.webp',通常:1,炎:2,太陽:3,地:4,スケルトン:5,ゾンビ:6},
  ライノセラス:{file:'ライオン・ライノセラス_ユニット集.webp',通常:7,地:8,雷:9,氷:10,スケルトン:11,ゾンビ:12},
  エレファント:{file:'エレファント・アルマジロ_ユニット集.webp',通常:1,地:2,水:3,雷:4,スケルトン:5,ゾンビ:6},
  アルマジロ:{file:'エレファント・アルマジロ_ユニット集.webp',通常:7,地:8,風:9,月:10,スケルトン:11,ゾンビ:12},
  ラット:{file:'鼠・狐_ユニット集.webp',通常:1,毒:2,闇:3,地:4,スケルトン:5,ゾンビ:6},
  フォックス:{file:'鼠・狐_ユニット集.webp',通常:7,炎:8,氷:9,闇:10,スケルトン:11,ゾンビ:12},
  リザード:{file:'蜥蜴・蛙_ユニット集.webp',通常:1,水:2,毒:3,地:4,スケルトン:5,ゾンビ:6},
  フロッグ:{file:'蜥蜴・蛙_ユニット集.webp',通常:7,水:8,毒:9,月:10,スケルトン:11,ゾンビ:12},
  レイブン:{file:'鴉・蝙蝠_ユニット集.webp',通常:1,闇:2,月:3,風:4,スケルトン:5,ゾンビ:6},
  バット:{file:'鴉・蝙蝠_ユニット集.webp',通常:7,闇:8,月:9,毒:10,スケルトン:11,ゾンビ:12},
  ラビット:{file:'スラッグ・ラビット_ユニット集.webp',通常:7,風:8,月:9,光:10,スケルトン:11,ゾンビ:12},

  // 古代種。マンモスの2番は独立したインペリアルマンモス。
  ティラノサウロス:{file:'ティラノサウルス・ディノサウルス.webp',通常:1,牙:2,翼:3,炎:4,スケルトン:5,ゾンビ:6},
  ヴェロキラプトル:{file:'ティラノサウルス・ディノサウルス.webp',通常:7,爪:8,翼:9,雷:10,スケルトン:11,ゾンビ:12},
  アンキロサウルス:{file:'アンキロサウルス・ステゴサウルス.webp',通常:1,尾:2,装甲:3,地:4,スケルトン:5,ゾンビ:6},
  ステゴサウルス:{file:'アンキロサウルス・ステゴサウルス.webp',通常:7,尾:8,毛皮:9,雷:10,スケルトン:11,ゾンビ:12},
  スピノサウルス:{file:'スピノサウルス・プテラノドン.webp',通常:1,爪:2,装甲:3,水:4,スケルトン:5,ゾンビ:6},
  プテラノドン:{file:'スピノサウルス・プテラノドン.webp',通常:7,翼:8,爪:9,風:10,スケルトン:11,ゾンビ:12},
  トリケラトプス:{file:'トリケラトプス・ブラキオサウルス_.webp',通常:1,角:2,装甲:3,地:4,スケルトン:5,ゾンビ:6},
  ブラキオサウルス:{file:'トリケラトプス・ブラキオサウルス_.webp',通常:7,装甲:8,尾:9,光:10,スケルトン:11,ゾンビ:12},
  パキケファロサウルス:{file:'パキケファロサウルス・ケツァルコアトルス.webp',通常:1,ジャイアントフォーム:2,装甲:3,雷:4,スケルトン:5,ゾンビ:6},
  ケツァルコアトルス:{file:'パキケファロサウルス・ケツァルコアトルス.webp',通常:7,翼:8,角:9,太陽:10,スケルトン:11,ゾンビ:12},
  マンモス:{file:'マンモス・サーベルタイガー.webp',通常:1,毛皮:3,氷:4,スケルトン:5,ゾンビ:6},
  インペリアルマンモス:{file:'マンモス・サーベルタイガー.webp',通常:2},
  サーベルタイガー:{file:'マンモス・サーベルタイガー.webp',通常:7,牙:8,爪:9,闇:10,スケルトン:11,ゾンビ:12},
  モササウルス:{file:'モササウルス・メガロドン.webp',通常:1,牙:2,尾:3,水:4,スケルトン:5,ゾンビ:6},
  メガロドン:{file:'モササウルス・メガロドン.webp',通常:7,牙:8,尾:9,闇:10,スケルトン:11,ゾンビ:12},

  // 蟲。スラッグは吸血鬼画像がないためゾンビのみ。
  アンケグ:{蟲:true,file:'アンケグ・スコーピオン_ユニット集.webp',通常:1,牙:2,装甲:3,翼:4,ヴァンパイア:5,ゾンビ:6},
  サソリ:{蟲:true,file:'アンケグ・スコーピオン_ユニット集.webp',通常:7,爪:8,尾:9,装甲:10,ヴァンパイア:11,ゾンビ:12},
  アリ:{蟲:true,file:'アント・ビー_ユニット集.webp',通常:1,牙:2,装甲:3,翼:4,ヴァンパイア:5,ゾンビ:6},
  ハチ:{蟲:true,file:'アント・ビー_ユニット集.webp',通常:7,尾:8,翼:9,装甲:10,ヴァンパイア:11,ゾンビ:12},
  ビートル:{蟲:true,file:'カブトムシ・クワガタ_ユニット集.webp',通常:1,角:2,翼:3,装甲:4,ヴァンパイア:5,ゾンビ:6},
  クワガタ:{蟲:true,file:'カブトムシ・クワガタ_ユニット集.webp',通常:7,牙:8,翼:9,装甲:10,ヴァンパイア:11,ゾンビ:12},
  クモ:{蟲:true,file:'スパイダー・センチピード_ユニット集.webp',通常:1,牙:2,爪:3,翼:4,ヴァンパイア:5,ゾンビ:6},
  ムカデ:{蟲:true,file:'スパイダー・センチピード_ユニット集.webp',通常:7,牙:8,爪:9,装甲:10,ヴァンパイア:11,ゾンビ:12},
  フライ:{蟲:true,file:'フライ・バタフライ_ユニット集.webp',通常:1,翼:2,感知:3,爪:4,ヴァンパイア:5,ゾンビ:6},
  バタフライ:{蟲:true,file:'フライ・バタフライ_ユニット集.webp',通常:7,翼:8,感知:9,毒:10,ヴァンパイア:11,ゾンビ:12},
  カマキリ:{蟲:true,file:'マンティス・グラスホッパー_ユニット集.webp',通常:1,爪:2,翼:3,機動力:4,ヴァンパイア:5,ゾンビ:6},
  グラスホッパー:{蟲:true,file:'マンティス・グラスホッパー_ユニット集.webp',通常:7,機動力:8,翼:9,牙:10,ヴァンパイア:11,ゾンビ:12},
  スラッグ:{蟲:true,file:'スラッグ・ラビット_ユニット集.webp',通常:1,毒:2,地:3,デヴィル:4,ゾンビ:6},

  // ワームの派生先は独立した出現敵。属性アニマルへの読み替えは行わない。
  ワーム:{file:'ワーム_ユニット集.webp',通常:1,ゾンビ:11},
  ワイバーン:{file:'ワイバーン_ユニット集.webp',通常:1,炎:2,氷:3,雷:4,光:5,闇:6,ゾンビ:7,スケルトン:8,装甲:9,尾:10,角:11,モンスターキング:12},
  ドレイク:{file:'ドレイク_ユニット集.webp',通常:1,炎:2,氷:3,雷:4,光:5,闇:6,ゾンビ:7,スケルトン:8,装甲:9,尾:10,角:11,モンスターキング:12}
});

export const 動物属性クラス対応 = Object.freeze({
  フレイムアニマル:"炎",
  フロストアニマル:"氷",
  ウィンドアニマル:"風",
  スパークアニマル:"雷",
  ポイズンアニマル:"毒",
  シーアニマル:"水",
  ストーンアニマル:"地",
  ソルアニマル:"太陽",
  ムーンアニマル:"月"
});

export const 属性ホース名称 = Object.freeze({ エンジェル:"ユニコーン", デヴィル:"バイコーン" });

// Shared artwork does not make these classes interchangeable in recipe inheritance.
export const 動物派生画像属性 = Object.freeze({
  ...動物属性クラス対応, レイス:"闇", シャドウ:"闇", ホーリーソウル:"光", エンジェル:"光", デヴィル:"デヴィル"
});

export const BODY_EVOLUTION_CLASSES = Object.freeze({
  牙:'エヴォリューション・ファング',
  爪:'エヴォリューション・クロー',
  角:'エヴォリューション・ホーン',
  装甲:'エヴォリューション・アーマー',
  翼:'エヴォリューション・ウィング',
  尾:'エヴォリューション・テイル',
  毛皮:'エヴォリューション・ファー',
  感知:'エヴォリューション・センス',
  機動力:'エヴォリューション・レッグ'
});

const aliases = Object.freeze({
  スコーピオン:'サソリ',ジャイアントスコーピオン:'サソリ',
  アント:'アリ',ビー:'ハチ',ワスプ:'ハチ',カブトムシ:'ビートル',スタッグビートル:'クワガタ',
  スパイダー:'クモ',センチピード:'ムカデ',センティピード:'ムカデ',マンティス:'カマキリ',
  ハエ:'フライ',チョウ:'バタフライ',バッタ:'グラスホッパー'
});


// ファイル指定、部位、属性、不死化の照合は候補判定と実際の描画で共用する。
// 既存の蟲画像検査が扱う、吸血鬼とゾンビの両方を持つ6枠組。
export const INSECT_ARTWORK=Object.freeze(Object.fromEntries(Object.entries(動物画像設定)
  .filter(([,row])=>row.蟲&&row.ヴァンパイア&&row.ゾンビ)
  .map(([race,row])=>[race,[row.file,row.通常]])));

const bodyByClass=new Map(Object.entries(BODY_EVOLUTION_CLASSES).map(([part,name])=>[name,part]));
const undeadAliases={動死体:'ゾンビ',骸骨:'スケルトン',吸血鬼:'ヴァンパイア'};
const speciesNames=unit=>[unit?.race,unit?.種族,unit?.raceName,unit?.speciesName,unit?.種族名,unit?.name]
  .map(value=>String(value??'').trim()).map(name=>aliases[name]||name);
export function resolveInsectSpecies(unit){
  return speciesNames(unit).find(name=>動物画像設定[name]?.蟲)||'';
}
export function getEvolutionParts(race){
  const row=動物画像設定[aliases[race]||race];
  return row?Object.keys(BODY_EVOLUTION_CLASSES).filter(part=>row[part]):[];
}
function frame(row,key){
  const slot=row?.[key];
  const [fileName,slotNumber]=Array.isArray(slot)?slot:[row?.file,slot];
  return fileName&&Number.isInteger(slotNumber)&&slotNumber>=1&&slotNumber<=12
    ?{fileName,slotNumber,sizeByLevel:false}:null;
}
export function getAnimalMutationFrame(race,className){
  const row=動物画像設定[aliases[race]||race];
  const key=undeadAliases[className]||動物派生画像属性[className]||bodyByClass.get(className)
    ||(['ゾンビ','ヴァンパイア','スケルトン','ジャイアントフォーム','モンスターキング'].includes(className)?className:null);
  if(!row||!key)return null;
  const ref=frame(row,key),base=frame(row,'通常');
  return ref&&base&&(ref.fileName!==base.fileName||ref.slotNumber!==base.slotNumber)?ref:null;
}
export function getAnimalUndeadClasses(race){
  return ['ゾンビ','スケルトン','ヴァンパイア'].filter(name=>getAnimalMutationFrame(race,name));
}

// 画像点検用の一覧も同じ定義から作る。旧「影」の画像名は維持する。
export const 動物画像一覧=Object.freeze(Object.entries(動物画像設定).flatMap(([race,row])=>
  Object.keys(row).flatMap(key=>{
    const ref=frame(row,key);
    if(!ref)return [];
    const 対象=Object.values(属性ホース名称).includes(key)?key:(key==='闇'?'影':key)+race;
    return [{対象,ファイル:ref.fileName,番号:ref.slotNumber}];
  })));

export function getArtworkClassNames(unit={}) {
  const levels=[unit.prerequisiteClassLevels,unit.fusionGrowth?.levelsByClass,
    unit.derivedCharacter?.prerequisiteClassLevels];
  return [unit.className,unit.クラス,unit.fusionAppearanceClass,unit.strongAnimalClassName,
    unit.subClass,unit.subclass,unit.サブクラス,
    ...levels.flatMap(map=>Object.entries(map||{}).filter(([,lv])=>Number(lv)>0).map(([name])=>name))]
    .map(value=>String(value||'').trim()).filter(Boolean);
}

export function getArtworkUndeadClass(unit={}) {
  return getArtworkClassNames(unit).map(name=>undeadAliases[name]||name)
    .find(name=>['ゾンビ','スケルトン','ヴァンパイア'].includes(name))||'';
}

export function resolveKingArtwork(unit){
  const race=unit?.race||unit?.種族||unit?.raceName;
  if(!動物画像設定[race]?.モンスターキング||!getArtworkClassNames(unit).includes('モンスターキング'))return null;
  return getAnimalMutationFrame(race,'モンスターキング');
}

export function resolveV39AnimalMutationArtworkReference(enemy={},hasFrame=()=>true){
  const race=String(enemy.race||enemy.種族||enemy.raceName||'').trim();
  const undead=getArtworkUndeadClass(enemy);
  const king=!undead&&resolveKingArtwork(enemy);
  if(king&&hasFrame(king))return king;
  const classes=undead?[undead]:[enemy.fusionGrowth?.gachaAppearance,...getArtworkClassNames(enemy)];
  for(const name of classes){
    if(!name)continue;
    const ref=getAnimalMutationFrame(race,name);
    if(ref&&hasFrame(ref))return ref;
  }
  return null;
}

export function resolveAnimalArtworkReference(enemy={},hasFrame=()=>true){
  const race=speciesNames(enemy).find(name=>Object.hasOwn(動物画像設定,name));
  if(!race)return null;
  const row=動物画像設定[race];
  const undead=getArtworkUndeadClass(enemy);
  if(undead&&row.蟲&&!row[undead])return null;
  if(race==='ホース'&&!undead&&!enemy.fusionGrowth?.gachaAppearance){
    const catalog=enemy.fusionGrowth?.gachaCatalogName;
    const key=Object.values(属性ホース名称).includes(catalog)?catalog:
      getArtworkClassNames(enemy).map(name=>属性ホース名称[name]).find(Boolean);
    const horse=frame(row,key);
    if(horse&&hasFrame(horse))return horse;
  }
  const variant=resolveV39AnimalMutationArtworkReference({...enemy,race},hasFrame);
  if(variant)return variant;
  const base=frame(row,'通常');
  return base&&hasFrame(base)?base:null;
}
