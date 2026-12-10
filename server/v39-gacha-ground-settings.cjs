const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");
const express = require("express");
const {localRequest} = require("./v39-effect-local-draft.cjs");

function installV39GachaGroundSettings(app,{root,enabled}){
  const route="/api/local/gacha-ground-settings";
  const file=path.join(root,"config","v39-gacha-field.json");
  const revisionOf=text=>crypto.createHash("sha256").update(text).digest("hex");
  const validY=value=>Number.isInteger(value)&&value>=0&&value<=384;
  const fieldsOf=config=>new Set([...config.names,...config.shrineNames]);
  const valuesOf=config=>Object.fromEntries([...fieldsOf(config)].flatMap(name=>{
    const value=config.visuals?.[name]?.groundSurfaceY;
    return validY(value)?[[name,value]]:[];
  }));
  async function read(){
    const text=await fs.readFile(file,"utf8");
    return {config:JSON.parse(text),revision:revisionOf(text)};
  }
  let saving=false;
  app.use(route,(req,res,next)=>{
    res.set("Cache-Control","no-store");
    if(!enabled||!localRequest(req)||(req.method==="PUT"&&req.get("x-v39-local-editor")!=="1")){
      return res.status(403).json({error:"接地位置はローカル開発サーバーで保存できます。"});
    }
    next();
  });
  app.get(route,async (_req,res)=>{
    try{
      const {config,revision}=await read();
      res.json({revision,values:valuesOf(config)});
    }catch{res.status(500).json({error:"地形設定のJSONを読み込めません。"});}
  });
  app.put(route,express.json({limit:"2kb",strict:true}),async (req,res)=>{
    const {field,groundSurfaceY,revision}=req.body??{};
    if(typeof field!=="string"||!validY(groundSurfaceY)||typeof revision!=="string"||!/^[0-9a-f]{64}$/.test(revision)){
      return res.status(400).json({error:"地形と接地位置（0〜384）を確認してください。"});
    }
    if(saving)return res.status(409).json({error:"別の保存が進行中です。"});
    saving=true;
    const temp=file+"."+crypto.randomUUID()+".tmp";
    try{
      const before=await read();
      if(before.revision!==revision)return res.status(409).json({error:"地形設定が更新されました。読み込み直してから保存してください。"});
      const {config}=before;
      if(!fieldsOf(config).has(field))return res.status(400).json({error:"指定の地形がありません。"});
      config.visuals[field]={...config.visuals[field],groundSurfaceY};
      const text=JSON.stringify(config,null,2)+"\n";
      await fs.writeFile(temp,text,{encoding:"utf8",flag:"wx"});
      await fs.rename(temp,file);
      res.json({revision:revisionOf(text),values:valuesOf(config)});
    }catch{
      res.status(500).json({error:"地形設定のJSONを保存できません。"});
    }finally{
      await fs.unlink(temp).catch(()=>{});
      saving=false;
    }
  });
}

module.exports={installV39GachaGroundSettings};
