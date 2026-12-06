import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
// The root package is CommonJS; load this standalone ESM helper as ESM on Node 18+.
const source = readFileSync(new URL("../frontend/src/lib/artwork-flip.js",import.meta.url),"utf8");
const {resolveArtworkFlip,withArtworkFlip,resolveMonsterArtworkFlip,withMonsterArtworkFlip} = await import("data:text/javascript;base64,"+Buffer.from(source).toString("base64"));
const row = (file, slot, flip) => ({画像ファイル:file, 画像番号:slot, 反転表示:flip});
const art = (slot = 0) => ({type:"unit-sheet",sourcePath:"../../../assets/images/units/1ファイルまとめ/例.webp",...(slot ? {sheetFrame:{slotNumber:slot,column:1,row:0}} : {})});
assert.equal(resolveArtworkFlip(art(), []), false);
assert.equal(resolveArtworkFlip(art(), [row("例.webp",0,true)]), true);
assert.equal(resolveArtworkFlip(art(2), [row("例.webp",0,true),row("例.webp",2,false)]), false);
assert.equal(resolveArtworkFlip(art(3), [row("例.webp",2,true)]), false);
assert.equal(resolveArtworkFlip(art(2), [row("例.webp",2,true)]), true);
assert.equal(resolveArtworkFlip(art(2), [row("例.webp",2,"TRUE")]), false);
assert.equal(resolveArtworkFlip(art(2), [row("例.webp",2,true),row("units/1ファイルまとめ/例.webp",2,false)]), false);
assert.equal(resolveArtworkFlip({...art(),type:"icon"}, [row("例.webp",0,true)]), false);
assert.equal(withArtworkFlip(null, []), null);
assert.deepEqual(withArtworkFlip(art(2), [row("例.webp",2,true)]), {...art(2),flipX:true});
assert.equal(resolveMonsterArtworkFlip(art(2), []), null);
assert.equal(resolveMonsterArtworkFlip(art(2), [row("例.webp",2,true)]), true);
assert.equal(resolveMonsterArtworkFlip(art(2), [row("例.webp",2,false),row("例.webp",2,true)]), true);
assert.equal(resolveMonsterArtworkFlip(art(2), [row("例.webp",2,false)]), false);
assert.equal(resolveMonsterArtworkFlip(art(3), [row("例.webp",2,true)]), null);
assert.equal(resolveMonsterArtworkFlip(art(4), [{...row("例.webp",1,true),画像サイズ連動:true}]), true);
assert.equal(resolveMonsterArtworkFlip(art(5), [{...row("例.webp",1,true),画像サイズ連動:true}]), null);
assert.equal(resolveMonsterArtworkFlip(art(2), [{画像ファイル:"例.webp",画像番号:2}]), null);
assert.equal(withMonsterArtworkFlip(art(2), [row("例.webp",0,true)], [{画像ファイル:"例.webp",画像番号:2}]).flipX,true);
assert.equal(withMonsterArtworkFlip(art(2), [row("例.webp",0,true)], [row("例.webp",2,false)]).flipX,false);
assert.equal(withMonsterArtworkFlip(art(2), [row("例.webp",0,false)], [row("例.webp",2,true)]).flipX,true);
assert.equal(withMonsterArtworkFlip(null, [], []),null);
assert.equal(withMonsterArtworkFlip(art(2), [], [row("例.webp",3,true)]).flipX,false);
const read = name => JSON.parse(readFileSync(new URL("../data/source/export/json/"+name+".json",import.meta.url),"utf8"));
const primary = [...read("出現敵"),...read("モンスター画像参照")];
const fallback = read("画像反転");
const makeArt = (file,slot) => ({type:"enemy-sheet",sourcePath:"../../../assets/images/units/1ファイルまとめ/"+file,sheetFrame:{fileName:file,slotNumber:slot,column:(slot-1)%4,row:Math.floor((slot-1)/4),columns:4,rows:3}});
const checked = new Set();
for(const entry of primary.filter(r=>r.反転表示===true)) {
  for(let offset=0;offset<=(entry.画像サイズ連動===true?3:0);offset++){
    const slot=entry.画像番号+offset;
    const input=makeArt(entry.画像ファイル,slot);
    const output=withMonsterArtworkFlip(input,fallback,primary);
    assert.equal(output.flipX,true,entry.画像ファイル+"#"+slot);
    assert.deepEqual(output.sheetFrame,input.sheetFrame);
    checked.add(entry.画像ファイル+"#"+slot);
  }
}
for(const entry of fallback.filter(r=>r.反転表示===true)){
  // All current supplemental monster sheets are 4x3. Whole-sheet rules
  // are verified across their 12 frames; a primary explicit false wins.
  for(const slot of entry.画像番号===0?Array.from({length:12},(_,i)=>i+1):[entry.画像番号]){
    const input=makeArt(entry.画像ファイル,slot);
    if(resolveMonsterArtworkFlip(input,primary)===false||!resolveArtworkFlip(input,fallback))continue;
    assert.equal(withMonsterArtworkFlip(input,fallback,primary).flipX,true);
    checked.add(entry.画像ファイル+"#"+slot);
  }
}
console.log("artwork flip: 23 unit checks passed; "+checked.size+" registered file/frame orientations verified");
