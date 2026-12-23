// The title needs the saved text size before the map settings panel is loaded.
export const displayStorageKey = "v39-display-settings-v1";
export function readV39DisplayPreferences(){
  let saved;
  try { saved=JSON.parse(localStorage.getItem(displayStorageKey))||{}; }
  catch { saved={}; }
  const percent=Number(saved.fontScalePercent??Number(saved.fontScale)*100);
  return {...saved,fontScalePercent:Number.isFinite(percent)?Math.max(80,Math.min(140,percent)):100};
}
const initial=readV39DisplayPreferences();
document.documentElement.dataset.v39FontScale=String(initial.fontScalePercent/100);
document.documentElement.classList.toggle("v39-reduce-motion",!!initial.reduceMotion);

function applyViewportScale(){
  const vv=window.visualViewport;
  const w=Math.max(320,Math.floor(vv?.width||window.innerWidth||1280));
  const h=Math.max(480,Math.floor(vv?.height||window.innerHeight||720));

  // 390x844 smartphone = 1.0.
  // PC grows more strongly in font size, while touch targets grow more mildly.
  const widthScale=w/390;
  const heightScale=h/844;
  const compact=Math.min(widthScale,heightScale);

  let uiScale;
  let touchScale;

  if(w<700){
    uiScale=Math.max(.84,Math.min(1.05,compact));
    touchScale=Math.max(.92,Math.min(1.06,compact));
  }else if(w<1200){
    uiScale=Math.max(1.00,Math.min(1.18,w/980));
    touchScale=Math.max(1.00,Math.min(1.10,w/1050));
  }else{
    uiScale=Math.max(1.10,Math.min(1.42,w/1450));
    touchScale=Math.max(1.05,Math.min(1.25,w/1550));
  }

  const userFontScale=Number(document.documentElement.dataset.v39FontScale||1);
  // 基準文字サイズはCSSでPC15px・スマホ12px。設定倍率だけを掛ける。
  const fontScale=Math.max(.8,Math.min(1.4,Number.isFinite(userFontScale)?userFontScale:1));

  document.documentElement.style.setProperty("--ui-scale",uiScale.toFixed(3));
  document.documentElement.style.setProperty("--font-scale",fontScale.toFixed(3));
  document.documentElement.style.setProperty("--touch-scale",touchScale.toFixed(3));
  document.documentElement.style.setProperty("--viewport-w",w+"px");
  document.documentElement.style.setProperty("--viewport-h",h+"px");
}
applyViewportScale();
window.addEventListener("resize",applyViewportScale);
window.visualViewport?.addEventListener("resize",applyViewportScale);
