import assert from "node:assert/strict";
import {mkdir,mkdtemp,readFile,rmdir,unlink,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import express from "express";
import groundSettings from "../server/v39-gacha-ground-settings.cjs";

const root=await mkdtemp(join(tmpdir(),"v39-gacha-ground-"));
const configFolder=join(root,"config");
const file=join(configFolder,"v39-gacha-field.json");
const original={
  names:["平地"],shrineNames:["黄昏の樹・内部"],
  visuals:{"黄昏の樹・内部":{terrainFormat:"png",groundSurfaceY:257}}
};
await mkdir(configFolder);
await writeFile(file,JSON.stringify(original));
const app=express();
groundSettings.installV39GachaGroundSettings(app,{root,enabled:true});
const server=app.listen(0,"127.0.0.1");
try{
  await new Promise((resolve,reject)=>server.once("listening",resolve).once("error",reject));
  const url=`http://127.0.0.1:${server.address().port}/api/local/gacha-ground-settings`;
  const put=(body,headers={"X-V39-Local-Editor":"1"})=>fetch(url,{
    method:"PUT",headers:{"Content-Type":"application/json",...headers},body:JSON.stringify(body)
  });
  const before=await (await fetch(url)).json();
  assert.deepEqual(before.values,{"黄昏の樹・内部":257});
  const changes={field:"黄昏の樹・内部",groundSurfaceY:263,revision:before.revision};
  assert.equal((await put(changes,{})).status,403);
  for(const invalid of [{...changes,field:"未登録"},{...changes,groundSurfaceY:385},{...changes,groundSurfaceY:12.5}]){
    assert.equal((await put(invalid)).status,400);
  }
  assert.deepEqual(JSON.parse(await readFile(file,"utf8")),original);
  const response=await put(changes);
  assert.equal(response.status,200);
  assert.deepEqual((await response.json()).values,{"黄昏の樹・内部":263});
  assert.equal((await put(changes)).status,409);
  const expected=structuredClone(original);
  expected.visuals["黄昏の樹・内部"].groundSurfaceY=263;
  assert.deepEqual(JSON.parse(await readFile(file,"utf8")),expected);
  console.log("Gacha ground JSON read, write, input checks and conflict handling verified");
}finally{
  if(server.listening)await new Promise(resolve=>server.close(resolve));
  await unlink(file);
  await rmdir(configFolder);
  await rmdir(root);
}
