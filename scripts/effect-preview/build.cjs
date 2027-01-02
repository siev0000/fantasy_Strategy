// Both the local editor and the Pages build use this entry point.
const fs=require("node:fs"),path=require("node:path");
const root=path.resolve(__dirname,"../..");
const pages=process.argv.includes("--pages");
const base=pages?"/fantasy_Strategy/":"/api/battle-game/";
const effects=pages?base+"assets/effect/":"/api/battle-effect/";
const esbuild=require(require.resolve("esbuild",{paths:[root]}));
function catalog(dirs){
 const files={};
 for(const folder of dirs){
  for(const name of fs.readdirSync(path.join(root,"assets/effect",folder))){
   if(!name.endsWith(".webp"))continue;
   const key=[folder,name].filter(Boolean).join("/");
   files["../../../../assets/effect/"+key]=effects+key;
  }
 }
 return JSON.stringify(files);
}
const plugin={name:"preview",setup(build){
 build.onResolve({filter:/^battle-clock$/},()=>({path:path.join(__dirname,"battle-clock.mjs")}));
 build.onLoad({filter:/\.(?:js|mjs)$/},({path:file})=>{
  const timed=["v39-effect-player.js","v39-area-effect-player.js","phaser-effect-player.mjs"].includes(path.basename(file));
  if(!timed&&!file.startsWith(path.join(root,"frontend")))return;
  let contents=fs.readFileSync(file,"utf8");
  // Import the isolated match without mounting any game UI in the editor.
  // The editor submits commands directly and never opens the in-game spell picker.
  if(file.endsWith("v39-magic-list-dialog.js"))return {contents:"export function openV39MagicListDialog(){}"};
  if(file.endsWith("v39-combat.js"))contents=contents.replace("createV39CombatRuntime(window,document).install();","");
  if(file.endsWith("v39-notification-rail.js"))contents=contents.replace(/^install\(\);/m,"");
  if(timed){
   contents='import {later as setTimeout,repeat as setInterval,cancel as clearTimeout,cancel as clearInterval,now as previewNow} from "battle-clock";\n'
     +contents.replace(/(?:Date|performance)\.now\(\)/g,"previewNow()");
  }
  // Supply the Vite glob imports used by combat. Unrelated artwork is not loaded.
  contents=contents.replace(/import\.meta\.glob\([\s\S]*?\}\s*\)/g,glob=>{
   if(file.endsWith("game-data-registry.js")){
    const dir="../../../data/source/export/json/";
    return "{"+fs.readdirSync(path.resolve(path.dirname(file),dir)).filter(n=>n.endsWith(".json")).map(n=>{
     const key=JSON.stringify(dir+n);
     return key+":require("+key+")";
    }).join(",")+"}";
   }
   if(glob.includes("/effect/ground/"))return catalog(["ground","beam"]);
   if(glob.includes(".playback.json")){
    const prefix="../../../../assets/effect/sheets/";
    return "{"+fs.readdirSync(path.resolve(path.dirname(file),prefix)).filter(n=>n.endsWith(".playback.json")).map(n=>{
     const key=JSON.stringify(prefix+n);
     return key+":require("+key+")";
    }).join(",")+"}";
   }
   if(file.endsWith("v39-effect-player.js"))return catalog(glob.includes("追記")?["アニメーション追記"]:["sheets",""]);
   return "{}";
  });
  if(file.endsWith("v39-gacha-effects.js"))contents+="\nexport {fighterEffectGeometry};";
  return {contents};
 });
}};
esbuild.build({absWorkingDir:root,stdin:{resolveDir:root,contents:`
 export {resolveV39DrawMargin} from "./frontend/src/lib/v39-sheet-playback.js";
 export {createAreaPreview,previewAttributeColors} from "./scripts/effect-preview/area.mjs";
 export {createBattlePreview,shakeCues,screenCues,screenPulses} from "./scripts/effect-preview/runtime.mjs";
 export * as previewClock from "battle-clock";
 import Phaser from "phaser/dist/phaser.min.js";
 export {Phaser};
 export {projectV39GachaEffectCamera,fighterEffectGeometry} from "./frontend/src/v39/combat/v39-gacha-effects.js";
 export {gachaGroundLayout,GACHA_GROUND_FRONT} from "./frontend/src/lib/v39-gacha-field-artwork.js";
 export {fitGachaFighters,fitGachaFighterImage,gachaBodySize,V39_GACHA_FIELD_TILES,V39_GACHA_LAYERS} from "./frontend/src/lib/v39-gacha-field-rules.js";
 export {skillData} from "./frontend/src/lib/game-data-registry.js";
 export {resolveEffectSheetLayout} from "./配布用/アニメーション再生機能/phaser-effect-player.mjs";
 `},plugins:[plugin],loader:{".svg":"empty",".css":"empty"},define:{"import.meta.env":JSON.stringify({BASE_URL:base})},bundle:true,format:"esm",minify:true,write:false})
 .then(result=>{
  const code=result.outputFiles[0].contents;
  if(!pages)return process.stdout.write(code);
  const output=path.join(root,"web-vue-dist","battle-runtime.js");
  fs.mkdirSync(path.dirname(output),{recursive:true});
  fs.writeFileSync(output,code);
 }).catch(()=>process.exitCode=1);
