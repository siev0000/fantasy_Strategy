import "./v39-gacha-sky.css";

export const skyControls=`<details class="v39-sky-settings" hidden>
  <summary>空と光の調整</summary>
  <div data-sun-controls>
    <label><span data-body-name>太陽</span><input data-sky-part="sun" type="checkbox" checked></label>
    <label>本体の発光<input data-sky-level="light" type="range" value="48"></label>
    <label>光輪の強さ<input data-sky-level="halo" type="range" value="88"></label>
    <label>天体の高さ<input data-sky-level="altitude" type="range" min="20" max="90" value="71"></label>
    <label>明滅<input data-sky-pulse type="checkbox" checked></label>
    <label data-sea-controls>雲海<input data-sky-part="sea" type="checkbox" checked></label>
  </div>
  <label data-star-controls>流星<input data-sky-part="meteor" type="checkbox" checked></label>
  <label data-night-controls>星空<input data-sky-part="stars" type="checkbox" checked></label>
  <label data-far-controls><span data-far-name>遠くの雲</span><input data-sky-part="far" type="checkbox" checked></label>
  <label><span data-cloud-name>薄雲</span><input data-sky-part="clouds" type="checkbox" checked></label>
  <label><span data-density-name>雲の濃さ</span><input data-sky-level="cloud" type="range" value="100"></label>
  <label>流れる速さ<input data-sky-speed type="range" value="40"></label>
  <label>天候の濃さ<input data-sky-weather type="range" value="78"></label>
</details>`;

// 通常の雨・雪シートには雲も含まれる。空を分けた景観では降水だけを描く。
function precipitation(layer,snow,reducedMotion){
  const canvas=document.createElement("canvas");
  const pen=canvas.getContext("2d");
  if(!pen)return;
  layer.append(canvas);
  const drops=Array.from({length:310},()=>({
    x:Math.random(),y:Math.random(),depth:.48+Math.random()*.78,phase:Math.random()*Math.PI*2
  }));
  let frame=0,last=0;
  const start=performance.now();
  function draw(now){
    if(!reducedMotion.matches)frame=requestAnimationFrame(draw);
    if(last&&now-last<30)return;
    last=now;
    const t=(now-start)/1000,w=canvas.width,h=canvas.height;
    pen.clearRect(0,0,w,h);
    pen.strokeStyle="#e5f5ff";
    pen.fillStyle="#fff";
    pen.lineCap="round";
    for(const {x,y,depth,phase} of drops){
      const left=x-t*depth*(snow ? 0.017 : 0.225)+(snow?Math.sin(t*1.6+phase)*.024:0);
      const px=(left-Math.floor(left))*w;
      const py=((y+t*depth*(snow ? 0.16 : 1.12))%1)*(h+40)-20;
      pen.globalAlpha=depth*(snow ? 0.63 : 0.45);
      pen.beginPath();
      if(snow){
        pen.arc(px,py,depth*2,0,Math.PI*2);
        pen.fill();
      }else{
        pen.lineWidth=depth*1.25;
        pen.moveTo(px,py);
        pen.lineTo(px+depth*4,py-depth*20);
        pen.stroke();
      }
    }
  }
  function restart(){
    cancelAnimationFrame(frame);
    canvas.height=650;
    canvas.width=Math.round(650*layer.clientWidth/Math.max(1,layer.clientHeight));
    last=0;
    draw(performance.now());
  }
  const observer=new ResizeObserver(restart);
  observer.observe(layer);
  reducedMotion.addEventListener("change",restart);
  return ()=>{
    cancelAnimationFrame(frame);
    observer.disconnect();
    reducedMotion.removeEventListener("change",restart);
    canvas.remove();
  };
}

// 星の並びは固定し、戦闘の乱数を消費しない。
function starField(layer){
  // 夜も溶岩の赤や海の青が反転しないように、遠景はRGB別に減光する。
  layer.parentElement.insertAdjacentHTML("afterbegin",`<svg width="0" height="0" style="position:absolute"><defs>
    <filter id="v39-moonlight" color-interpolation-filters="sRGB">
      <feColorMatrix values=".42 .03 .02 0 .02  .04 .42 .04 0 .05  .04 .13 .53 0 .10  0 0 0 1 0"/>
    </filter>
  </defs></svg>`);
  const canvas=document.createElement("canvas");
  canvas.width=1024;
  canvas.height=640;
  const ctx=canvas.getContext("2d");
  if(!ctx)return;
  let seed=417;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let i=0;i<990;i++){
    const x=random()*canvas.width,y=random()*canvas.height,r=random()**5;
    ctx.fillStyle=i%5?"#dfedff":"#ffe6ba";
    ctx.globalAlpha=.4+r*.6;
    ctx.beginPath();
    ctx.arc(x,y,.55+r*1.35,0,Math.PI*2);
    ctx.fill();
    if(r>.9){
      ctx.globalAlpha=.56;
      ctx.fillRect(x-.5,y-4,1,8);
      ctx.fillRect(x-4,y-.5,8,1);
    }
  }
  layer.append(canvas);
}

const bodyLayers='<div class="sky-halo"></div><div class="sky-disk"></div><div class="sky-glow"></div>';

function skyWeather(part,weather){
  if(["雨","雪","曇り","雷雨","雷雲","吹雪","大嵐","暴風雨","巨大積乱雲"].includes(weather)){
    part("overcast");
  }
  if(weather==="雷雨"||weather==="雷雲"){
    part("lightning").innerHTML='<svg viewBox="0 0 120 200" fill="none" stroke="#e5edff" stroke-width="1.4"><path d="M28 0l11 27-4 10 19 23-7 19 13-4 17 30-9 10 13 13-6 15 24 51"/><path stroke-width=".7" d="M53 60l22 7 7 10 25 7M72 119l-20 6-3 12-25 14"/></svg>';
  }
}

export function createV39GachaSky(stage,settings,reducedMotion){
  const backdrop=stage.querySelector('[data-layer="background"]');
  const weather=stage.querySelector('[data-layer="weather"]');
  const controls=settings.querySelector(".v39-sky-settings");
  let frame,stopPrecipitation;
  function adjust(){
    if(!frame||!controls)return;
    for(const input of controls.querySelectorAll("[data-sky-part]")){
      const name=input.dataset.skyPart;
      const part=frame.querySelector(name==="sun"?".sky-sun,.sky-moon":".sky-"+name);
      if(part)part.hidden=!input.checked;
    }
    for(const input of controls.querySelectorAll("[data-sky-level]")){
      frame.style.setProperty("--sky-"+input.dataset.skyLevel,input.value+"%");
    }
    frame.classList.toggle("steady",!controls.querySelector("[data-sky-pulse]").checked);
    const rate=controls.querySelector("[data-sky-speed]").value/40;
    for(const cloud of frame.querySelectorAll(".sky-clouds,.sky-sea,.sky-far")){
      for(const animation of cloud.getAnimations())animation.playbackRate=rate;
    }
    weather.style.opacity=controls.querySelector("[data-sky-weather]").value/100;
    frame.style.setProperty("--sky-weather",weather.style.opacity);
  }
  controls?.addEventListener("input",adjust);
  // 「動きを減らす」を解除するとアニメーションが作り直される。
  if(controls)reducedMotion.addEventListener("change",adjust);
  function show(layers,period,precip){
    stopPrecipitation?.();
    stopPrecipitation=null;
    frame?.remove();
    frame=null;
    const atmosphere=layers?.atmosphere;
    const outdoor=Boolean(layers?.outdoor);
    const celestial=outdoor||atmosphere==="mountain";
    const openAir=celestial||atmosphere==="grove"||atmosphere==="canopy";
    if(outdoor)stage.dataset.outdoor=period;
    else delete stage.dataset.outdoor;
    backdrop.classList.toggle("v39-layered-sky",Boolean(layers)&&!outdoor&&!layers.scenery);
    weather.style.opacity=layers?"0.78":"";
    if(controls)controls.hidden=!layers;
    if(!layers)return;
    frame=document.createElement("div");
    frame.className="v39-sky-frame";
    frame.dataset.period=period;
    frame.dataset.sky=celestial?"outdoor":atmosphere??(layers.sun?"summit":"crater");
    if(atmosphere)frame.dataset.atmosphere=atmosphere;
    function part(name,image){
      const el=document.createElement("div");
      el.className="sky-"+name;
      if(image)el.style.backgroundImage='url("'+image+'")';
      frame.append(el);
      return el;
    }
    if(layers.far){
      frame.classList.add("v39-flowing-sky");
      if((openAir&&period==="夜")||atmosphere==="astral"||atmosphere==="galaxy")starField(part("stars"));
      if(celestial)part(period==="夜"?"moon":"sun").innerHTML=bodyLayers;
      part("far",layers.far);
      part("clouds",layers.clouds);
      if(openAir)skyWeather(part,precip);
      // 遠景のズームや色補正は空にかけない。銀河だけは原画の前に薄い星雲を流す。
      if(atmosphere==="galaxy")backdrop.append(frame);
      else backdrop.before(frame);
    }else{
      if(layers.sun){
        const sun=part("sun");
        sun.style.setProperty("--sky-sun",'url("'+layers.sun+'")');
        sun.innerHTML=bodyLayers;
      }else{
        part("meteor");
      }
      part("clouds",layers.clouds);
      part("peaks",layers.peaks);
      if(layers.sea)part("sea",layers.sea);
      backdrop.append(frame);
    }
    if(controls){
      const night=celestial&&period==="夜";
      controls.querySelector("[data-sun-controls]").hidden=!celestial&&!layers.sun;
      controls.querySelector("[data-body-name]").textContent=night?"月":"太陽";
      controls.querySelector("[data-sea-controls]").hidden=!layers.sea;
      controls.querySelector("[data-night-controls]").hidden=!frame.querySelector(".sky-stars");
      controls.querySelector("[data-star-controls]").hidden=!frame.querySelector(".sky-meteor");
      const far=Boolean(layers.far);
      const label=({roots:"霞",caldera:"煙",astral:"星雲",galaxy:"星雲"})[atmosphere]??"雲";
      controls.querySelector("[data-far-controls]").hidden=!far;
      controls.querySelector("[data-far-name]").textContent="遠くの"+label;
      controls.querySelector("[data-cloud-name]").textContent=far?"手前の"+label:"薄雲";
      controls.querySelector("[data-density-name]").textContent=label+"の濃さ";
      adjust();
    }
    if(openAir&&(precip==="曇り"||precip==="雷雲"))return true;
    if(precip==="雨"||precip==="雪"||(openAir&&precip==="雷雨"))stopPrecipitation=precipitation(weather,precip==="雪",reducedMotion);
    return Boolean(stopPrecipitation);
  }
  return {show,dispose(){
    stopPrecipitation?.();
    controls?.removeEventListener("input",adjust);
    reducedMotion.removeEventListener("change",adjust);
  }};
}
