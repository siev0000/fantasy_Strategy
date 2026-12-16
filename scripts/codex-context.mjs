// Read-only, dependency-free, bounded task and handoff lookup.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const sources=[
  {scope:'tasks',file:'docs/ALL_TASKS_UNIFIED.md'},
  {scope:'chat',file:'docs/tasks/CHATGPT_TASKS.md'},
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
function preview(text,query,max=240){
  const a=Array.from(text);if(a.length<=max)return text;
  const i=query?text.toLowerCase().indexOf(query.toLowerCase()):-1;
  const start=i<0?0:Math.max(0,Array.from(text.slice(0,i)).length-60);
  return (start?"…":"")+a.slice(start,start+max).join("")+(start+max<a.length?"…":"");
}
const load=file=>fs.readFileSync(path.join(root,file),'utf8').split(/\r?\n/);
const usage='node scripts/codex-context.mjs [--search "keyword" | --headings | --open | --read "path" START END] [--scope tasks|chat|handoff|all] [--history] [--limit 1..100] [--offset N]';
function fail(msg){throw new Error(msg+'\n'+usage);}
function int(raw,min,max){if(!/^\d+$/.test(raw??''))fail('Invalid integer: '+raw);const v=Number(raw);if(!Number.isSafeInteger(v)||v<min||v>max)fail('Out of range: '+raw);return v;}
try{
  const args=process.argv.slice(2);let mode='',query='',scope='all',history=false,limit=20,offset=0,read;
  for(let i=0;i<args.length;i++){
    const arg=args[i];
    if(arg==='--help'){console.log(usage);process.exit(0);}
    if(['--search','--headings','--open','--read'].includes(arg)){
      if(mode)fail('Choose one mode');mode=arg.slice(2);
      if(mode==='search'){query=args[++i];if(!query||query.startsWith('--'))fail('Search keyword required');}
      if(mode==='read'){const file=args[++i],start=int(args[++i],1,Number.MAX_SAFE_INTEGER),end=int(args[++i],start,Number.MAX_SAFE_INTEGER);if(end-start>=100)fail('Read at most 100 lines');read={file,start,end};}
    }else if(arg==='--scope'){scope=args[++i];if(!['all','tasks','chat','handoff'].includes(scope))fail('Invalid scope');}
    else if(arg==='--history')history=true;
    else if(arg==='--limit')limit=int(args[++i],1,100);
    else if(arg==='--offset')offset=int(args[++i],0,Number.MAX_SAFE_INTEGER);
    else fail('Unknown argument: '+arg);
  }
  if(mode==='read'){
    if(![...sources,...archives].some(x=>x.file===read.file))fail('Read path must be a known task or handoff source');
    const lines=load(read.file);if(read.start>lines.length)fail('Start past end of file');
    console.log(read.file+' (preview, max 1600 characters per line; use targeted local read for omitted text)');
    for(let i=read.start-1;i<Math.min(read.end,lines.length);i++)console.log((i+1)+': '+preview(lines[i],'',1600));
  }else{
    const selected=[...sources,...(history?archives:[])].filter(x=>scope==='all'||scope===x.scope);
    if(!mode){console.log(usage);for(const x of selected)console.log(x.file+' | '+fs.statSync(path.join(root,x.file)).size+' bytes');}
    else{
      const matches=[];
      for(const x of selected){
        const rows=selectRows(load(x.file),mode,query);
        console.log(x.file+' | '+rows.length+' matches'+(x.archive?' (historical, may be superseded)':''));
        for(const r of rows)matches.push({...r,file:x.file});
      }
      for(const r of matches.slice(offset,offset+limit)){
        console.log(r.file+':'+r.line+' | '+preview(r.text,query));
        if(r.heading&&r.heading!==r.text.trim())console.log('  section: '+preview(r.heading,'',140));
      }
      console.log('Shown '+Math.min(limit,Math.max(0,matches.length-offset))+' / '+matches.length+' matches; offset '+offset+'.');
      if(offset+limit<matches.length)console.log('More: repeat with --offset '+(offset+limit)+' or narrow the scope/keyword.');
      if(mode==='open')console.log('Unchecked checklist candidates only; verify current status and dependencies in the source/issue.');
      if(!history)console.log('Historical handoffs excluded; add --history when needed.');
      if(!matches.length)console.log('No match is not proof of absence; refine the search and check authoritative sources.');
    }
  }
}catch(err){console.error(err.message);process.exitCode=1;}
