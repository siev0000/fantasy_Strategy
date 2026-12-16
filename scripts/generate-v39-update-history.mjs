import {readFileSync, writeFileSync, existsSync} from "node:fs";
import {resolve, dirname} from "node:path";
import {fileURLToPath} from "node:url";
import {V39_UPDATE_CATEGORIES} from "../frontend/src/v39/ui/v39-update-history-data.mjs";

export const V39_HISTORY_SOURCE = fileURLToPath(new URL("../docs/ALL_TASKS_UNIFIED.md", import.meta.url));
export const V39_HISTORY_OUTPUT = fileURLToPath(new URL("../config/v39-update-history.json", import.meta.url));

// The root retains legacy heading links. Detail markers preserve original task
// order; the generator and the CI baseline reader use the same expansion.
const DETAIL_PATTERN = /^<!-- task-detail: (ALL_TASKS_UNIFIED_[A-Z0-9_]+\.md) -->[ \t]*$/gm;
export function listV39HistoryDetailNames(markdown) {
  const names = [...String(markdown).matchAll(DETAIL_PATTERN)].map(m => m[1]);
  if (new Set(names).size !== names.length) throw new Error("Duplicate task-detail marker");
  return names;
}
export function expandV39HistoryMarkdown(markdown, readDetail) {
  listV39HistoryDetailNames(markdown);
  return String(markdown).replace(DETAIL_PATTERN, (_, name) => {
    const detail = readDetail(name);
    if (typeof detail !== "string") throw new Error("Missing task detail: " + name);
    if (listV39HistoryDetailNames(detail).length) throw new Error("Nested task detail: " + name);
    return detail + "\n";
  });
}
export function listV39HistorySources(source = V39_HISTORY_SOURCE) {
  return [source, ...listV39HistoryDetailNames(readFileSync(source, "utf8")).map(name => resolve(dirname(source), name))];
}
export function readV39HistoryMarkdown(source = V39_HISTORY_SOURCE) {
  return expandV39HistoryMarkdown(readFileSync(source, "utf8"), name => readFileSync(resolve(dirname(source), name), "utf8"));
}

function* completedTaskLines(markdown) {
  let fence = null;
  for (const [index,line] of String(markdown).split(/\r?\n/).entries()) {
    const delimiter = line.match(/^\s{0,3}(`{3,}|~{3,})/);
    if (delimiter) {
      const token = delimiter[1];
      if (!fence) fence = token;
      else if (token[0] === fence[0] && token.length >= fence.length && line.trim() === token) fence = null;
      continue;
    }
    if (!fence && /^[ \t]*[-*] \[[xX]\] /.test(line)) yield {line:line.trimStart(),index};
  }
}

export function checkNewV39CompletedTasks(before,after) {
  const existing=new Set([...completedTaskLines(before)].map(({line})=>line));
  for(const {line,index} of completedTaskLines(after)) {
    if(existing.has(line)) continue;
    const tagged=line.includes("<!-- update-history:");
    const skipped=/<!-- update-history-skip: [^<>\r\n]+ -->\s*$/.test(line);
    if(tagged && skipped || !tagged && !skipped) throw new Error(`ALL_TASKS_UNIFIED.md:${index+1}: 新規・変更完了行には分類タグまたは掲載対象外の理由が必要です`);
  }
}

export function parseV39UpdateHistory(markdown) {
  const rows = [], seen = new Set();
  for(const {line,index} of completedTaskLines(markdown)) {
    if (!line.includes("<!-- update-history:")) continue;
    const title = line.match(/^[-*] \[[xX]\] \*\*(.+?)（(\d{4}-\d{2}-\d{2})）\*\*/);
    const marker = line.match(/<!-- update-history: ([^<>]+?) -->\s*$/);
    const fail = message => { throw new Error(`ALL_TASKS_UNIFIED.md:${index+1}: ${message}`); };
    if (!title || !marker || line.split("<!-- update-history:").length !== 2) fail("更新情報には日付付き太字見出しと末尾の分類タグが必要です");
    const [,description,date] = title;
    const category = marker[1];
    const parsed = new Date(date+"T00:00:00Z");
    if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0,10)!==date) fail("無効な実装日");
    if (!V39_UPDATE_CATEGORIES.includes(category) || !description.trim()) fail("無効な分類または空の説明");
    const row = {date,category,description:description.trim()};
    const key = JSON.stringify(row);
    if (seen.has(key)) fail("更新情報の重複");
    seen.add(key);
    rows.push(row);
  }
  return rows.sort((a,b)=>b.date.localeCompare(a.date));
}

export function generateV39UpdateHistory({source=V39_HISTORY_SOURCE, output=V39_HISTORY_OUTPUT}={}) {
  const rows = parseV39UpdateHistory(readV39HistoryMarkdown(source));
  const json = JSON.stringify(rows,null,2)+"\n";
  if (!existsSync(output) || readFileSync(output,"utf8") !== json) writeFileSync(output,json,"utf8");
  return rows;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log("update history: "+generateV39UpdateHistory().length+" entries");
}
