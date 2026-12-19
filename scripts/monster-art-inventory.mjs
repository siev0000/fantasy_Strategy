// Emit only portrait metadata. Use the same Vite imports as the game, without a listening server.
import {createServer} from "vite";
import {fileURLToPath} from "node:url";

process.chdir(fileURLToPath(new URL("../",import.meta.url)));
globalThis.HTMLElement=class {};
globalThis.window={addEventListener(){},dispatchEvent(){},setTimeout(){}};
globalThis.document={getElementById:()=>null,addEventListener(){},querySelector:()=>null};
console.log=console.error;
const vite=await createServer({configFile:false,root:"frontend",logLevel:"error",
  server:{middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true,include:[]},appType:"custom"});
try {
  const load=name=>vite.ssrLoadModule("/src/lib/"+name+".js");
  const {getGameDataRows}=await load("game-data-registry");
  const {getV39GachaTierTicketLineup,getV39GachaTierTicketBox}=await load("v39-gacha-tier-tickets");
  const {v39GachaTicketGroups}=await vite.ssrLoadModule("/src/v39/ui/v39-gacha-tier-preview.js");
  const {resolveUnitArtwork,resolveEnemyArtwork}=await load("map-entity-artwork");
  const {BEAST_ARTWORK_ENTRIES}=await load("beast-artwork-config");
  const {NIGHTSHADE_ARTWORK_ENTRIES,monsterSheetColumns}=await load("monster-sheet-artwork");
  const {YOKAI_ARTWORK_ENTRIES}=await load("yokai-artwork-config");
  const {動物画像一覧}=await load("animal-artwork-config");
  const {アンデッド画像対応}=await load("undead-artwork-config");
  const {INSECT_ARTWORK}=await load("insect-artwork-config");
  const dedicated=[
    ...BEAST_ARTWORK_ENTRIES,...YOKAI_ARTWORK_ENTRIES,...NIGHTSHADE_ARTWORK_ENTRIES,
    ...動物画像一覧.map(row=>({name:row.対象.replace(/^通常/,""),fileName:row.ファイル,slotNumber:row.番号})),
    ...Object.entries(アンデッド画像対応).map(([name,ref])=>({name,...ref})),
    ...Object.entries(INSECT_ARTWORK).map(([name,[fileName,slotNumber]])=>({name,fileName,slotNumber}))
  ];
  const registered=[];
  {
    for(const row of getGameDataRows("出現敵")){
      const source=row.出現地形?"出現敵・地形あり":"出現敵・地形なし";
      const name=String(row.種族名??"").trim().normalize("NFC");
      if(name)registered.push({name,source,composition:!!row.種族,fileName:row.画像ファイル,
        columns:monsterSheetColumns(row.画像ファイル,row.画像形式),slotNumber:row.画像番号,byLevel:row.画像サイズ連動===true});
    }
  }
  const lineup=getV39GachaTierTicketLineup(), portraits=new Map();
  for(const {id,label,tiers} of v39GachaTicketGroups)for(const tier of tiers){
    const box=getV39GachaTierTicketBox(lineup,id,tier);
    for(const band of [box.normal,box.hit]){
      if(!(band.probability>0))continue;
      for(const candidate of band.candidates)for(const unit of candidate.variants){
        // Match renderUnitPortrait in v39-gacha-screen.js, including its icon fallback.
        const primary=resolveUnitArtwork(unit);
        const art=primary?.src&&primary.type!=="icon"?primary:resolveEnemyArtwork(unit)||primary;
        const frame=art?.sheetFrame;
        const item={name:candidate.name,level:unit.level,type:art?.type??"none",path:art?.sourcePath,
          fileName:frame?.fileName,slotNumber:frame?.slotNumber,columns:frame?.columns,rows:frame?.rows};
        const key=JSON.stringify(item);
        if(!portraits.has(key))portraits.set(key,{...item,boxes:[]});
        portraits.get(key).boxes.push(label+"★"+tier+(band===box.normal?"通常":"当たり"));
      }
    }
  }
  if(!registered.length||!portraits.size)throw Error("出現敵またはガチャ画像の取得件数が0です。前回結果を保持します。");
  process.stdout.write(JSON.stringify({registered,dedicated,portraits:[...portraits.values()]}));
}finally{
  await vite.close();
}
