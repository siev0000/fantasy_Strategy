import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync,writeFileSync,mkdtempSync,rmSync,statSync,utimesSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {parseV39UpdateHistory,generateV39UpdateHistory,V39_HISTORY_SOURCE,checkNewV39CompletedTasks,expandV39HistoryMarkdown,readV39HistoryMarkdown,listV39HistorySources} from "./generate-v39-update-history.mjs";
import {groupV39UpdateHistory,V39_UPDATE_CATEGORIES} from "../frontend/src/v39/ui/v39-update-history-data.mjs";
const history = parseV39UpdateHistory(readV39HistoryMarkdown());
const marked = "- [x] **編成画面を改善（2026-12-14）**。内部詳細 <!-- update-history: UI改善 -->";
const earlier = "- [x] **戦闘を改善（2026-12-11）** <!-- update-history: 不具合修正 -->";
const fixture = [earlier, marked.replace("[x]","[ ]"), "- [x] 内部作業", "~~~md", marked, "~~~", marked].join("\n");
assert.deepEqual(parseV39UpdateHistory(fixture),[
  {date:"2026-12-14",category:"UI改善",description:"編成画面を改善"},
  {date:"2026-12-11",category:"不具合修正",description:"戦闘を改善"}
]);
assert.deepEqual(parseV39UpdateHistory(""),[]);
assert.deepEqual(parseV39UpdateHistory("  "+marked),parseV39UpdateHistory(marked));
assert.deepEqual(parseV39UpdateHistory("\t* "+marked.slice(2)),parseV39UpdateHistory(marked));
assert.throws(()=>parseV39UpdateHistory("  "+marked+"\n"+marked),/重複/);
assert.throws(()=>checkNewV39CompletedTasks("", "- [x] 掲載漏れ"),/分類タグ/);
assert.doesNotThrow(()=>checkNewV39CompletedTasks("- [x] 旧内部作業", "- [x] 旧内部作業\n  "+marked));
assert.doesNotThrow(()=>checkNewV39CompletedTasks("", "- [x] 内部作業 <!-- update-history-skip: 内部リファクタリング -->"));
assert.doesNotThrow(()=>checkNewV39CompletedTasks("", "~~~md\n- [x] 例\n~~~\n- [ ] 未完了"));
assert.throws(()=>checkNewV39CompletedTasks("", "- [x] 内部作業 <!-- update-history-skip:  -->"),/分類タグ/);
const base=process.env.V39_UPDATE_HISTORY_BASE;
if(base && !/^0+$/.test(base)) {
  if(!/^[0-9a-f]{40}$/i.test(base)) throw new Error("Invalid history base SHA");
  const readAtBase=name=>execFileSync("git",["show",base+":docs/"+name],{encoding:"utf8",maxBuffer:16*1024*1024});
  const before=expandV39HistoryMarkdown(readAtBase("ALL_TASKS_UNIFIED.md"),readAtBase);
  checkNewV39CompletedTasks(before,readV39HistoryMarkdown());
}
assert.throws(()=>parseV39UpdateHistory(marked.replace("2026-12-14","2026-02-30")),/無効な実装日/);
assert.throws(()=>parseV39UpdateHistory(marked.replace("UI改善","不明")),/無効な分類/);
assert.throws(()=>parseV39UpdateHistory(marked.replace("（2026-12-14）","")),/日付付き/);
assert.throws(()=>parseV39UpdateHistory(marked+"\n"+marked),/重複/);
const detailName="ALL_TASKS_UNIFIED_FIXTURE.md";
const detailMarker="<!-- task-detail: "+detailName+" -->";
const splitFixture=[earlier,detailMarker].join("\n");
assert.deepEqual(parseV39UpdateHistory(expandV39HistoryMarkdown(splitFixture,()=>marked)),parseV39UpdateHistory([earlier,marked].join("\n")));
assert.throws(()=>expandV39HistoryMarkdown(detailMarker+"\n"+detailMarker,()=>marked),/Duplicate/);
assert.throws(()=>expandV39HistoryMarkdown(detailMarker,()=>undefined),/Missing/);
assert.throws(()=>expandV39HistoryMarkdown(detailMarker,()=>detailMarker),/Nested/);
assert.throws(()=>checkNewV39CompletedTasks("",expandV39HistoryMarkdown(detailMarker,()=>"- [x] 掲載漏れ")),/分類タグ/);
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
  writeFileSync(source,splitFixture,"utf8");
  writeFileSync(join(temp,detailName),marked,"utf8");
  assert.deepEqual(listV39HistorySources(source),[source,join(temp,detailName)]);
  assert.deepEqual(generateV39UpdateHistory({source,output}),parseV39UpdateHistory([earlier,marked].join("\n")));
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
