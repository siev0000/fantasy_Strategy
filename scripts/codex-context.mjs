// Read-only, dependency-free, bounded task and handoff lookup.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {listV39HistorySources} from './generate-v39-update-history.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const sources=[
  ...listV39HistorySources(path.join(root,'docs/ALL_TASKS_UNIFIED.md')).map(file=>({scope:'tasks',file:path.relative(root,file).split(path.sep).join('/')})),
  {scope:'chat',file:'docs/tasks/CHATGPT_TASKS.md'},
  ...fs.readdirSync(path.join(root,'docs/tasks')).filter(name=>/^CHATGPT_TASKS_[A-Z0-9_]+\.md$/.test(name)).sort().map(name=>({scope:'chat',file:'docs/tasks/'+name})),
  {scope:'handoff',file:'引き継ぎ.txt'}
];
const historyDir=path.join(root,'docs/history');
const archives=fs.existsSync(historyDir)?fs.readdirSync(historyDir).filter(x=>/^handoff-\d{4}-\d{2}-\d{2}(?:[-_.][\w-]+)?\.txt$/.test(x)).sort().reverse().map(x=>({scope:'handoff',file:'docs/history/'+x,archive:true})):[];
function selectRows(lines,mode,query){
  const q=query.toLowerCase();let heading="",fence=null;const rows=[];
  for(let i=0;i<lines.length;i++){
    const line=lines[i],d=line.match(/^\s{0,3}(`{3,}|~{3,})/);
    if(d){const t=d[1];if(!fence)fence=t;else if(fence[0]===t[0]&&t.length>=fence.length&&line.trim()===t)fence=null;continue;}
    const h=!fence&&(/^\s{0,3}#{1,6}\s+\S/.test(line)||/^【[^】]+】\s*$/.test(line));
    if(h)heading=line.trim();
    if(mode==="headings"&&h||mode==="open"&&!fence&&/^\s*[-*+]\s+\[ \]\s+/.test(line)||mode==="search"&&line.toLowerCase().includes(q))rows.push({line:i+1,heading,text:line});
  }return rows;
}
// Sections include their descendants. Counts belong to the nearest heading only,
// so a parent and child do not count the same checklist item twice.
function sectionRows(lines){
  const headings=[];let fence=null;
  for(let i=0;i<lines.length;i++){
    const line=lines[i],d=line.match(/^\s{0,3}(`{3,}|~{3,})/);
    if(d){const t=d[1];if(!fence)fence=t;else if(fence[0]===t[0]&&t.length>=fence.length&&line.trim()===t)fence=null;continue;}
    if(fence)continue;
    const h=line.match(/^\s{0,3}(#{1,6})\s+(\S.*)$/);
    if(h){headings.push({line:i+1,level:h[1].length,text:line.trim(),open:0,done:0,end:lines.length});continue;}
    const current=headings[headings.length-1];
    if(current&&/^\s*[-*+]\s+\[ \]\s+/.test(line))current.open++;
    if(current&&/^\s*[-*+]\s+\[[xX]\]\s+/.test(line))current.done++;
  }
  for(let i=0;i<headings.length;i++){
    const after=headings.slice(i+1).find(x=>x.level<=headings[i].level);
    if(after)headings[i].end=after.line-1;
  }
  return headings;
}
function allowedFile(file){
  if(typeof file!=='string'||!file)return false;
  if([...sources,...archives].some(x=>x.file===file))return true;
  if(!/^docs\/(?:[^/]+\/)*[^/]+\.md$/i.test(file)||file.includes('\\')||file.split('/').some(x=>x==='.'||x==='..'))return false;
  const target=path.resolve(root,file);
  if(!fs.existsSync(target)||!fs.statSync(target).isFile())return false;
  const real=fs.realpathSync(target),docs=fs.realpathSync(path.join(root,'docs'));
  return real.startsWith(docs+path.sep);
}
// A specification root keeps legacy headings and explicit sibling-file routes.
// Read/section always targets one actual file; search and indexes include details.
function specificationFamily(file){
  const names=[...fs.readFileSync(path.join(root,file),'utf8').matchAll(/^<!-- spec-detail: ([A-Z0-9_]+\.md) -->[ \t]*$/gm)].map(m=>m[1]);
  if(new Set(names).size!==names.length)fail('Duplicate spec-detail marker: '+file);
  const dir=path.posix.dirname(file);
  const files=names.map(name=>dir+'/'+name);
  for(const detail of files){
    if(detail===file||!allowedFile(detail))fail('Invalid or missing specification detail: '+detail);
    if(/^<!-- spec-detail:/m.test(fs.readFileSync(path.join(root,detail),'utf8')))fail('Nested spec-detail: '+detail);
  }
  return [file,...files];
}
function preview(text,query,max=240){
  const a=Array.from(text);if(a.length<=max)return text;
  const i=query?text.toLowerCase().indexOf(query.toLowerCase()):-1;
  const start=i<0?0:Math.max(0,Array.from(text.slice(0,i)).length-60);
  return (start?"…":"")+a.slice(start,start+max).join("")+(start+max<a.length?"…":"");
}
const load=file=>fs.readFileSync(path.join(root,file),'utf8').split(/\r?\n/);
const usage='node scripts/codex-context.mjs [--search "keyword" | --headings | --open | --sections | --section LINE | --read "path" START END] [--file "docs/path.md" | --scope tasks|chat|handoff|all] [--history] [--limit 1..100] [--offset N]';
function fail(msg){throw new Error(msg+'\n'+usage);}
function int(raw,min,max){if(!/^\d+$/.test(raw??''))fail('Invalid integer: '+raw);const v=Number(raw);if(!Number.isSafeInteger(v)||v<min||v>max)fail('Out of range: '+raw);return v;}
try{
  const args=process.argv.slice(2);let mode='',query='',scope='all',history=false,limit=20,offset=0,read,file,sectionLine;
  for(let i=0;i<args.length;i++){
    const arg=args[i];
    if(arg==='--help'){console.log(usage);process.exit(0);}
    if(['--search','--headings','--open','--read','--sections','--section'].includes(arg)){
      if(mode)fail('Choose one mode');mode=arg.slice(2);
      if(mode==='search'){query=args[++i];if(!query||query.startsWith('--'))fail('Search keyword required');}
      if(mode==='section')sectionLine=int(args[++i],1,Number.MAX_SAFE_INTEGER);
      if(mode==='read'){const file=args[++i],start=int(args[++i],1,Number.MAX_SAFE_INTEGER),end=int(args[++i],start,Number.MAX_SAFE_INTEGER);if(end-start>=100)fail('Read at most 100 lines');read={file,start,end};}
    }else if(arg==='--file'){file=args[++i];if(!file)fail('File required');}
    else if(arg==='--scope'){scope=args[++i];if(!['all','tasks','chat','handoff'].includes(scope))fail('Invalid scope');}
    else if(arg==='--history')history=true;
    else if(arg==='--limit')limit=int(args[++i],1,100);
    else if(arg==='--offset')offset=int(args[++i],0,Number.MAX_SAFE_INTEGER);
    else fail('Unknown argument: '+arg);
  }
  if(file&&!allowedFile(file))fail('File must be a known task/handoff source or existing docs Markdown file');
  if(file&&(scope!=='all'||history||mode==='read'))fail('--file cannot be combined with --scope, --history or --read');
  if(mode==='section'&&!file)fail('--section requires --file');
  if(mode==='read'){
    if(!allowedFile(read.file))fail('Read path must be a known task/handoff source or existing docs Markdown file');
    const lines=load(read.file);if(read.start>lines.length)fail('Start past end of file');
    console.log(read.file+' (preview, max 1600 characters per line; use targeted local read for omitted text)');
    let used=0;
    for(let i=read.start-1;i<Math.min(read.end,lines.length);i++){
      const row=(i+1)+': '+preview(lines[i],'',1600);
      if(used+row.length>12000){console.log('Output budget reached; resume at line '+(i+1)+'.');break;}
      console.log(row);used+=row.length;
    }
  }else if(mode==='section'){
    const lines=load(file),section=sectionRows(lines).find(x=>x.line===sectionLine);
    if(!section)fail('Use a heading line returned by --sections');
    console.log(file+':'+section.line+'-'+section.end+' | '+section.text);
    const start=section.line-1+offset,end=Math.min(section.end,start+limit);
    let used=0,i=start;
    for(;i<end;i++){
      const row=(i+1)+': '+preview(lines[i],'',1600);
      if(used+row.length>12000)break;
      console.log(row);used+=row.length;
    }
    if(i<section.end)console.log('More: repeat --section '+sectionLine+' --file "'+file+'" --offset '+(i-section.line+1)+'.');
    console.log('Preview only; inspect omitted text, governing rules and dependent sections as needed.');
  }else{
    const selected=file?specificationFamily(file).map(file=>({file,scope:'file'})):[...sources,...(history?archives:[])].filter(x=>scope==='all'||scope===x.scope);
    if(!mode){console.log(usage);for(const x of selected)console.log(x.file+' | '+fs.statSync(path.join(root,x.file)).size+' bytes');}
    else{
      const matches=[];
      for(const x of selected){
        const lines=load(x.file);
        const rows=mode==='sections'?sectionRows(lines):selectRows(lines,mode,query);
        console.log(x.file+' | '+rows.length+' matches'+(x.archive?' (historical, may be superseded)':''));
        for(const r of rows)matches.push({...r,file:x.file});
      }
      for(const r of matches.slice(offset,offset+limit)){
        console.log(r.file+':'+r.line+(mode==='sections'?'-'+r.end:'')+' | '+preview(r.text,query)+(mode==='sections'?' | direct checklist: open '+r.open+', done '+r.done:''));
        if(r.heading&&r.heading!==r.text.trim())console.log('  section: '+preview(r.heading,'',140));
      }
      console.log('Shown '+Math.min(limit,Math.max(0,matches.length-offset))+' / '+matches.length+' matches; offset '+offset+'.');
      if(offset+limit<matches.length)console.log('More: repeat with --offset '+(offset+limit)+' or narrow the scope/keyword.');
      if(mode==='open'||mode==='sections')console.log('Checklist counts are candidates, not verified task status; check source/issue. Section counts exclude child headings.');
      if(!history)console.log('Historical handoffs excluded; add --history when needed.');
      if(!matches.length)console.log('No match is not proof of absence; refine the search and check authoritative sources.');
    }
  }
}catch(err){console.error(err.message);process.exitCode=1;}
