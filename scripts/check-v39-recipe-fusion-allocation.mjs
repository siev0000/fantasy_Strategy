import {createV39RecipeFusionAllocation,changeV39RecipeFusionAllocation,selectV39RecipeFusionInheritance,autoV39RecipeFusionAllocation} from '../frontend/src/lib/v39-recipe-fusion-allocation.mjs';
const suite=()=>{
 const check=(v,msg)=>{if(!v)throw Error(msg)};
 const classes=[{name:'種族',min:10,max:20},{name:'固有',min:1,max:10},{name:'属性',min:1,max:10},{name:'Lv0保持',min:0,max:0}];
 const initial=createV39RecipeFusionAllocation({totalLevel:24,classes});
 check(initial.ok&&initial.minimum===12&&initial.remaining===12&&initial.levelsByClass['Lv0保持']===0,'minimum and zero');
 const next=changeV39RecipeFusionAllocation({totalLevel:24,classes,levelsByClass:initial.levelsByClass,name:'固有',delta:9});
 check(next.ok&&next.remaining===3&&next.levelsByClass['固有']===10,'add');
 const final=changeV39RecipeFusionAllocation({totalLevel:24,classes,levelsByClass:next.levelsByClass,name:'属性',delta:3});
 check(final.ok&&final.complete&&final.used===24,'complete');
 check(createV39RecipeFusionAllocation({totalLevel:24,classes,levelsByClass:final.levelsByClass,requireComplete:true}).ok,'commit');
 check(!createV39RecipeFusionAllocation({totalLevel:24,classes,levelsByClass:initial.levelsByClass,requireComplete:true}).ok,'unallocated');
 check(!changeV39RecipeFusionAllocation({totalLevel:24,classes,levelsByClass:initial.levelsByClass,name:'種族',delta:-1}).ok,'minimum');
 check(!changeV39RecipeFusionAllocation({totalLevel:24,classes,levelsByClass:next.levelsByClass,name:'固有',delta:1}).ok,'maximum');
 check(!changeV39RecipeFusionAllocation({totalLevel:24,classes,levelsByClass:final.levelsByClass,name:'属性',delta:1}).ok,'budget');
 check(!createV39RecipeFusionAllocation({totalLevel:11,classes}).ok,'insufficient budget');
 check(!createV39RecipeFusionAllocation({totalLevel:41,classes}).ok,'insufficient capacity');
 check(!createV39RecipeFusionAllocation({totalLevel:24,classes,levelsByClass:{...initial.levelsByClass,unknown:0}}).ok,'unknown');
 check(!createV39RecipeFusionAllocation({totalLevel:24,classes,levelsByClass:{...initial.levelsByClass,属性:1.5}}).ok,'fractional');
 check(!createV39RecipeFusionAllocation({totalLevel:24,classes,levelsByClass:{種族:24}}).ok,'missing');
 check(!createV39RecipeFusionAllocation({totalLevel:24,classes:[...classes,classes[0]]}).ok,'duplicate');
 const baseClasses=[{name:'固有',groups:[]}],candidates=[{name:'炎',groups:['属性']},{name:'氷',groups:['属性']},{name:'爪',groups:['身体']},{name:'骨',groups:['状態']}];
 check(selectV39RecipeFusionInheritance({baseClasses,candidates,selectedNames:['炎','爪']}).ok,'independent groups');
 check(!selectV39RecipeFusionInheritance({baseClasses,candidates,selectedNames:['炎','氷']}).ok,'candidate conflict');
 check(!selectV39RecipeFusionInheritance({baseClasses:[{name:'固有',groups:['属性']}],candidates,selectedNames:['炎']}).ok,'base conflict');
 check(!selectV39RecipeFusionInheritance({baseClasses,candidates,selectedNames:['炎','炎']}).ok,'duplicate selection');
 check(!selectV39RecipeFusionInheritance({baseClasses,candidates,selectedNames:['不明']}).ok,'unknown selection');
 check(!selectV39RecipeFusionInheritance({baseClasses,candidates:[...candidates,{name:'固有',groups:[]}],selectedNames:[]}).ok,'duplicate base/candidate');
 check(initial.levelsByClass['固有']===1&&next.levelsByClass['属性']===1,'immutable');
 return 21;
};
console.log('recipe fusion allocation:',suite(),'checks passed');

const autoSuite=function autoSuite(){
  const check=(ok,msg)=>{if(!ok)throw Error(msg);};
  const classes=[{name:'種族',min:10,max:20},{name:'固有',min:1,max:10},{name:'属性',min:1,max:10},{name:'Lv0保持',min:0,max:0}];
  const run=(totalLevel,rows=classes)=>autoV39RecipeFusionAllocation({totalLevel,classes:rows});
  const a=run(24);
  check(a.ok&&a.complete&&a.minimum===12&&a.remaining===0,'complete');
  check(a.levelsByClass.種族===14&&a.levelsByClass.固有===5&&a.levelsByClass.属性===5,'equal surplus rather than equal final levels');
  check(a.levelsByClass.Lv0保持===0,'fixed zero');
  const b=run(25);
  check(b.ok&&b.levelsByClass.種族===15&&b.levelsByClass.固有===5&&b.levelsByClass.属性===5,'stable remainder');
  const c=run(30,[{name:'前提',min:10,max:10},{name:'固有',min:1,max:20},{name:'追加',min:1,max:3}]);
  check(c.ok&&c.levelsByClass.前提===10&&c.levelsByClass.固有===17&&c.levelsByClass.追加===3,'redistribute capped shares');
  check(run(12).ok&&run(12).levelsByClass.種族===10,'minimum exact');
  check(run(40).ok&&run(40).levelsByClass.固有===10&&run(40).levelsByClass.属性===10&&run(40).levelsByClass.種族===20,'capacity exact');
  check(!run(11).ok,'minimum failure');
  check(!run(41).ok,'capacity failure');
  check(!run(24,[...classes,classes[0]]).ok,'duplicate failure');
  check(!run(24,[{name:'bad',min:1,max:0}]).ok,'invalid bounds');
  check(classes[0].min===10&&classes[1].min===1,'immutable');
  // Compare with a simple one-point round robin reference across capped cases.
  for(let maxA=1;maxA<=7;maxA++)for(let maxB=1;maxB<=7;maxB++)for(let maxC=1;maxC<=7;maxC++){
    const rows=[{name:'A',min:1,max:maxA},{name:'B',min:1,max:maxB},{name:'C',min:1,max:maxC}];
    for(let total=3;total<=maxA+maxB+maxC;total++){
      const expected={A:1,B:1,C:1};let left=total-3;
      while(left){for(const row of rows){if(left&&expected[row.name]<row.max){expected[row.name]++;left--;}}}
      const actual=run(total,rows);
      check(actual.ok&&rows.every(row=>actual.levelsByClass[row.name]===expected[row.name]),'round robin reference');
    }
  }
  return 12;
};
console.log('recipe fusion automatic allocation:',autoSuite(),'checks/groups passed');
