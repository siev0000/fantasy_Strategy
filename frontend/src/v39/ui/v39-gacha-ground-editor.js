import {resolveV39GachaGroundSurfaceY} from "../../lib/v39-gacha-field-artwork.js";

export const groundEditorMarkup=`<section class="v39-gacha-ground-editor" data-v39-ground-editor hidden>
  <header><h3>接地位置を調整</h3><button type="button" data-v39-ground-done>調整を終了</button></header>
  <strong data-v39-ground-field></strong>
  <label>接地位置 <input type="range" min="0" max="384" step="1" data-v39-ground-slider></label>
  <label>画像上端から <input type="number" min="0" max="384" step="1" inputmode="numeric" data-v39-ground-number> px</label>
  <button type="button" data-v39-ground-save disabled>JSONに保存</button>
  <output data-v39-ground-status role="status"></output>
</section>`;

export function createV39GachaGroundEditor(panel,config,fieldSelect,onPreview,onToggle){
  const section=panel.querySelector("[data-v39-ground-editor]");
  const toggle=panel.querySelector("[data-v39-ground-toggle]");
  const slider=section.querySelector("[data-v39-ground-slider]");
  const input=section.querySelector("[data-v39-ground-number]");
  const save=section.querySelector("[data-v39-ground-save]");
  const output=section.querySelector("[data-v39-ground-status]");
  const fieldLabel=section.querySelector("[data-v39-ground-field]");
  const drafts=new Map();
  let saved={},revision="",saving=false,loading=null;
  const savedY=field=>saved[field]??resolveV39GachaGroundSurfaceY(config,field);
  const surfaceY=()=>drafts.get(fieldSelect.value)??savedY(fieldSelect.value);
  const valid=value=>Number.isInteger(value)&&value>=0&&value<=384;
  const updateSaveButton=()=>{
    save.disabled=saving||!revision||!valid(input.valueAsNumber)||surfaceY()===savedY(fieldSelect.value);
  };
  function sync(){
    fieldLabel.textContent=fieldSelect.selectedOptions[0]?.textContent??"";
    slider.value=input.value=String(surfaceY());
    updateSaveButton();
  }
  async function request(options){
    const response=await fetch(import.meta.env.BASE_URL+"api/local/gacha-ground-settings",{cache:"no-store",...options});
    if(!response.headers.get("content-type")?.includes("application/json")){
      throw new Error("ローカル開発サーバーでJSONに保存できます。");
    }
    const result=await response.json();
    if(!response.ok){
      const error=new Error(result.error||"JSONを更新できませんでした。");
      error.conflict=response.status===409;
      throw error;
    }
    ({revision,values:saved}=result);
  }
  function load(){
    if(loading)return loading;
    output.textContent="地形設定を読み込み中…";
    loading=request().then(()=>{
      output.textContent="";
      sync();
      onPreview();
      return true;
    }).catch(error=>{
      output.textContent=error.message;
      return false;
    }).finally(()=>{loading=null;});
    return loading;
  }
  function activate(active){
    toggle.checked=active;
    section.hidden=!active;
    onToggle(active);
    if(active){
      sync();
      if(!revision)void load();
    }
  }
  function apply(value){
    if(!valid(value)){updateSaveButton();return;}
    drafts.set(fieldSelect.value,value);
    slider.value=input.value=String(value);
    output.textContent=revision&&value!==savedY(fieldSelect.value)?"未保存の変更":"";
    updateSaveButton();
    onPreview();
  }
  slider.addEventListener("input",()=>apply(slider.valueAsNumber));
  input.addEventListener("input",()=>apply(input.valueAsNumber));
  input.addEventListener("blur",sync);
  toggle.addEventListener("change",()=>{
    activate(toggle.checked);
    if(toggle.checked){
      toggle.closest("dialog").close();
      slider.focus({preventScroll:true});
    }
  });
  section.querySelector("[data-v39-ground-done]").addEventListener("click",()=>activate(false));
  save.addEventListener("click",async()=>{
    if(save.disabled||section.hidden)return;
    const field=fieldSelect.value,groundSurfaceY=surfaceY();
    saving=true;
    updateSaveButton();
    output.textContent="保存中…";
    try{
      await request({method:"PUT",headers:{"Content-Type":"application/json","X-V39-Local-Editor":"1"},
        body:JSON.stringify({field,groundSurfaceY,revision})});
      if(drafts.get(field)===groundSurfaceY)drafts.delete(field);
      output.textContent=`${config.visuals?.[field]?.label??field}の接地位置をJSONに保存しました。`;
    }catch(error){
      if(error.conflict){
        const loaded=await load();
        if(loaded)output.textContent="最新の設定を読み込みました。値を確認してもう一度保存してください。";
      }else output.textContent=error.message;
    }finally{
      saving=false;
      sync();
      onPreview();
    }
  });
  return {surfaceY,sync,load};
}
