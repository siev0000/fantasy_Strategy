import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdtempSync,rmSync,statSync,utimesSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {parseV39UpdateHistory,generateV39UpdateHistory,V39_HISTORY_SOURCE} from "./generate-v39-update-history.mjs";
import {groupV39UpdateHistory,V39_UPDATE_CATEGORIES} from "../frontend/src/v39/ui/v39-update-history-data.mjs";
const history = parseV39UpdateHistory(readFileSync(V39_HISTORY_SOURCE,"utf8"));
const marked = "- [x] **編成画面を改善（2026-12-14）**。内部詳細 <!-- update-history: UI改善 -->";
const earlier = "- [x] **戦闘を改善（2026-12-11）** <!-- update-history: 不具合修正 -->";
const fixture = [earlier, marked.replace("[x]","[ ]"), "- [x] 内部作業", "~~~md", marked, "~~~", marked].join("\n");
assert.deepEqual(parseV39UpdateHistory(fixture),[
  {date:"2026-12-14",category:"UI改善",description:"編成画面を改善"},
  {date:"2026-12-11",category:"不具合修正",description:"戦闘を改善"}
]);
assert.deepEqual(parseV39UpdateHistory(""),[]);
assert.throws(()=>parseV39UpdateHistory(marked.replace("2026-12-14","2026-02-30")),/無効な実装日/);
assert.throws(()=>parseV39UpdateHistory(marked.replace("UI改善","不明")),/無効な分類/);
assert.throws(()=>parseV39UpdateHistory(marked.replace("（2026-12-14）","")),/日付付き/);
assert.throws(()=>parseV39UpdateHistory(marked+"\n"+marked),/重複/);
const temp = mkdtempSync(join(tmpdir(),"v39-update-history-"));
try {
  const source=join(temp,"tasks.md"),output=join(temp,"history.json");
  writeFileSync(source,fixture,"utf8");
  const generated=generateV39UpdateHistory({source,output});
  assert.deepEqual(JSON.parse(readFileSync(output,"utf8")),generated);
  utimesSync(output,1,1);
  const mtime=statSync(output).mtimeMs;
  generateV39UpdateHistory({source,output});
  assert.equal(statSync(output).mtimeMs,mtime,"unchanged JSON is not rewritten");
  writeFileSync(source,"","utf8");
  assert.deepEqual(generateV39UpdateHistory({source,output}),[]);
  assert.deepEqual(JSON.parse(readFileSync(output,"utf8")),[]);
} finally {
  rmSync(temp,{recursive:true,force:true});
}
const first = {date:"2026-12-11",category:"UI改善",description:"先"};
const second = {...first,description:"後"};
const newest = {...first,date:"2026-12-14"};
const input = [first,newest,second,{...first,date:"2026-02-30"},{...first,category:"不明"},{...first,description:" "},null];
assert.deepEqual(groupV39UpdateHistory(input),[{date:newest.date,entries:[newest]},{date:first.date,entries:[first,second]}]);
assert.deepEqual(groupV39UpdateHistory([]),[]);
assert.deepEqual(groupV39UpdateHistory(null),[]);
assert.equal(input[0],first);
assert.equal(groupV39UpdateHistory(history).flatMap(group=>group.entries).length,history.length);
assert.equal(new Set(history.map(row=>JSON.stringify(row))).size,history.length);
assert.equal(V39_UPDATE_CATEGORIES.length,5);
console.log("update history: OK");
