import {planV39SlimeSplit,splitCountLimit} from '../../lib/v39-slime-split.js';
import {V39_SIZ_STATUS_BALANCE} from '../../lib/v39-gameplay-balance.js';

export function openV39ReabsorbDialog(row,targets,{confirm,cancel}){
  if(!targets.length||document.getElementById('v39-split-dialog'))return false;
  const dialog=document.createElement('dialog');
  dialog.id='v39-split-dialog';
  dialog.className='v39-gacha-reward-choice';
  dialog.innerHTML='<h2></h2><form method="dialog"><button>取消</button></form>';
  dialog.querySelector('h2').textContent=row.名前+'する分裂体を選択';
  const form=dialog.querySelector('form');
  for(const target of targets){
    const button=document.createElement('button');
    button.type='button';
    button.textContent=target.name+' · HP '+target.hp+'/'+target.maxHp+' · SIZ '+target.status.SIZ;
    button.onclick=()=>{dialog.close('confirm');confirm(target.id);};
    dialog.insertBefore(button,form);
  }
  dialog.onclose=()=>{dialog.remove();if(dialog.returnValue!=='confirm')cancel();};
  document.body.append(dialog);
  dialog.showModal();
  return true;
}

export function openV39SplitDialog(unit,row,{places=Infinity,reserve=false,confirm,cancel}){
  const limit=Math.min(places,splitCountLimit(unit,row));
  if(!limit||document.getElementById('v39-split-dialog'))return false;
  const hp=Math.floor(unit.hp??unit.currentHp);
  const dialog=document.createElement('dialog');
  dialog.id='v39-split-dialog';
  dialog.className='v39-gacha-reward-choice v39-gacha-batch-dialog';
  dialog.setAttribute('aria-labelledby','v39-split-title');
  dialog.innerHTML=`<h2 id="v39-split-title"></h2>
    <div class="v39-gacha-batch-count"><label>生成数 <select></select></label><span>現在HP ${hp}</span></div>
    <div data-shares></div><output aria-live="polite"></output>
    <small>${reserve?'この戦闘の控えに追加':'次に隣接する空きマスを選択'}。分裂体は次ターンから行動できます。</small>
    <div class="v39-gacha-batch-actions"><button type="button">取消</button><button type="button">${reserve?'分裂する':'配置先を選ぶ'}</button></div>`;
  dialog.querySelector('h2').textContent=row.名前+' · HP配分';
  const select=dialog.querySelector('select'),fields=dialog.querySelector('[data-shares]');
  for(let i=1;i<=limit;i++)select.add(new Option(i+'体',i));
  const [back,ok]=dialog.querySelectorAll('button');
  const shares=()=>Array.from(fields.querySelectorAll('input'),el=>el.valueAsNumber);
  const summary=p=>'HP '+p.hp+'/'+p.maxHp+' · SIZ '+p.siz;
  function refresh(){
    const plan=planV39SlimeSplit(unit,row,shares());
    ok.disabled=!plan;
    dialog.querySelector('output').textContent=plan?'本体　'+summary(plan):
      '本体を含め、各HP1以上・SIZ'+V39_SIZ_STATUS_BALANCE.minimumSiz+'以上が必要です。';
    fields.querySelectorAll('small').forEach((el,i)=>el.textContent=plan?summary(plan.parts[i]):'');
  }
  function reset(){
    const count=Number(select.value),base=Math.floor(hp/(count+1)),extra=hp%(count+1);
    fields.innerHTML=Array.from({length:count},(_,i)=>`<label>分裂体${i+1}のHP
      <input type="number" inputmode="numeric" min="1" max="${hp-count}" value="${base+(i+1<extra?1:0)}"></label><small></small>`).join('');
    refresh();
  }
  select.onchange=reset;
  fields.oninput=refresh;
  back.onclick=()=>dialog.close();
  ok.onclick=()=>{
    const values=shares();
    if(!planV39SlimeSplit(unit,row,values))return;
    dialog.close('confirm');
    confirm(values);
  };
  dialog.onclose=()=>{
    dialog.remove();
    if(dialog.returnValue!=='confirm')cancel?.();
  };
  reset();
  document.body.append(dialog);
  dialog.showModal();
  return true;
}
