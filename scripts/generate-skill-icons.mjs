import {execFileSync} from "node:child_process";
import {existsSync,mkdirSync,mkdtempSync,readFileSync,renameSync,rmSync,rmdirSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {fileURLToPath} from "node:url";

const root=fileURLToPath(new URL("../",import.meta.url));
const common=process.argv.includes("--common");
const race=process.argv.includes("--race");
const resistance=process.argv.includes("--resistance");
const useViews=race||resistance;
const icons=join(root,"assets/images/アイコン");
const originals=common?join(icons,"共通操作"):icons;
const output=join(icons,"シート");
const columns=useViews?6:common?4:8,rows=useViews?4:common?3:5,size=100;
// Keep existing numbers stable. Replace an empty slot with the new original's basename.
const names=resistance?[
  "防御","魔法","弓","切断耐性","貫通耐性","打撃耐性",
  "炎","氷","雷","毒","光","闇",
  "精神","盲目耐性","怯み耐性","出血耐性","拘束耐性","幻覚耐性",
  "Cr率耐性","Cr威力耐性",null,null,null,null
]:race?[
  "人間","只人","森人","土人","獣人","竜人",
  "鬼妖","大鬼","巨人","動物","竜","精霊",
  "天使","悪魔","骸骨","動死体","幽霊","吸血鬼",
  "戦士","格闘家","狩人","神官","魔道士",null
]:common?[
  "チケット","ガチャ","探索","合体",
  "部隊","装備","設計書","手持ち物資",
  "保存","タイトルへ","未編成","先発"
]:[
  "素手","牙","爪","角","翼","尾","吐息","眼",
  "弓","銃","武器","肉体","魔法","念動力","強化","回復",
  "防御","炎","氷","雷","毒","光","闇","水",
  "風","地","力場","蹴り","剣","槍","斧","鈍器",
  "針","弱体","召喚","声","音波","接触","装甲",null
];
const aliases=race?{魔導士:"魔道士"}:(common||resistance)?{}:{ブレス:"吐息",銃器:"銃",射撃:"銃",射撃攻撃:"銃",念動:"念動力",毛皮:"装甲"};
const basename=resistance?"耐性アイコン":race?"種族クラスアイコン":common?"共通操作アイコン":"スキルアイコン";
const filename=basename+".webp";
function magick(...args){
  try{return execFileSync("magick",args,{encoding:"utf8",windowsHide:true}).trim();}
  catch(error){
    if(error.code==="ENOENT")throw new Error("ImageMagick 7 の magick が必要です。");
    throw error;
  }
}
function generate(){
  const used=names.filter(Boolean);
  if(names.length!==columns*rows||new Set(used).size!==used.length)throw new Error("枠数または画像名の重複を確認してください。");
  const files=used.map(name=>join(originals,name+".webp"));
  const missing=files.filter(file=>!existsSync(file));
  if(missing.length)throw new Error("原本がありません\n"+missing.join("\n"));
  const numbers=Object.fromEntries(names.flatMap((name,index)=>name?[[name,index+1]]:[]));
  for(const [alias,name] of Object.entries(aliases)){
    if(!numbers[name]||numbers[alias])throw new Error("別名の指定を確認してください "+alias);
  }
  mkdirSync(output,{recursive:true});
  const tmp=mkdtempSync(join(output,".generate-"));
  const table=basename+".json";
  const outputs=[filename,table];
  try{
    const sheet=join(tmp,filename);
    const dimensions=size+"x"+size;
    const args=["-size",columns*size+"x"+rows*size,"xc:none"];
    for(const [name,n] of Object.entries(numbers)){
      const x=(n-1)%columns*size,y=Math.floor((n-1)/columns)*size;
      args.push("(",join(originals,name+".webp"),"+repage");
      // The gun has a baked white surround. Flood from outside to preserve the white weapon.
      if(name==="銃")args.push("-alpha","set","-fuzz","16%","-fill","none","-draw","alpha 0,0 floodfill","+fuzz");
      args.push("-resize",dimensions,
        "-background","none","-gravity","center","-extent",dimensions,")",
        "-gravity","NorthWest","-geometry","+"+x+"+"+y,"-composite");
    }
    magick(...args,"-strip","-define","webp:lossless=true",sheet);
    if(useViews){
      // Existing img and map consumers need a single URL per sprite. SVG images
      // cannot fetch an external WebP, so embed the atlas once for all views.
      const views=Object.values(numbers).map(n=>{
        const x=(n-1)%columns*size,y=Math.floor((n-1)/columns)*size;
        return `<view id="icon-${n}" viewBox="${x} ${y} ${size} ${size}"/>`;
      });
      const svg=basename+".svg";
      outputs.push(svg);
      writeFileSync(join(tmp,svg),[
        `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">`,
        ...views,
        `<image width="${columns*size}" height="${rows*size}" href="data:image/webp;base64,${readFileSync(sheet).toString("base64")}"/>`,
        "</svg>",""
      ].join("\n"));
    }
    writeFileSync(join(tmp,table),JSON.stringify({filename,columns,rows,size,numbers,aliases},null,2)+"\n");
    for(const file of outputs)renameSync(join(tmp,file),join(output,file));
    console.log(`${used.length}件 / ${columns*rows}枠　${output}`);
  }finally{
    for(const file of outputs)rmSync(join(tmp,file),{force:true});
    rmdirSync(tmp);
  }
}
try{generate();}catch(error){console.error(error.message);process.exitCode=1;}
