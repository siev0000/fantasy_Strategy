import "./v39-gacha-sky.css";

export const skyControls=`<details class="v39-sky-settings" hidden>
  <summary>空と光の調整</summary>
  <div data-sun-controls>
    <label>太陽<input data-sky-part="sun" type="checkbox" checked></label>
    <label>本体の発光<input data-sky-level="light" type="range" value="48"></label>
    <label>光輪の強さ<input data-sky-level="halo" type="range" value="88"></label>
    <label>太陽の高さ<input data-sky-level="altitude" type="range" min="20" max="90" value="71"></label>
    <label>明滅<input data-sky-pulse type="checkbox" checked></label>
    <label>雲海<input data-sky-part="sea" type="checkbox" checked></label>
  </div>
  <label data-star-controls>流星<input data-sky-part="meteor" type="checkbox" checked></label>
  <label>薄雲<input data-sky-part="clouds" type="checkbox" checked></label>
  <label>雲の濃さ<input data-sky-level="cloud" type="range" value="100"></label>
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

export function createV39GachaSky(stage,settings,reducedMotion){
  const backdrop=stage.querySelector('[data-layer="background"]');
  const weather=stage.querySelector('[data-layer="weather"]');
  const controls=settings.querySelector(".v39-sky-settings");
  let frame,stopPrecipitation;
  function adjust(){
    if(!frame||!controls)return;
    for(const input of controls.querySelectorAll("[data-sky-part]")){
      const part=frame.querySelector(".sky-"+input.dataset.skyPart);
      if(part)part.hidden=!input.checked;
    }
    for(const input of controls.querySelectorAll("[data-sky-level]")){
      frame.style.setProperty("--sky-"+input.dataset.skyLevel,input.value+"%");
    }
    frame.classList.toggle("steady",!controls.querySelector("[data-sky-pulse]").checked);
    const rate=controls.querySelector("[data-sky-speed]").value/40;
    for(const cloud of frame.querySelectorAll(".sky-clouds,.sky-sea")){
      for(const animation of cloud.getAnimations())animation.playbackRate=rate;
    }
    weather.style.opacity=controls.querySelector("[data-sky-weather]").value/100;
  }
  controls?.addEventListener("input",adjust);
  function show(layers,period,precip){
    stopPrecipitation?.();
    stopPrecipitation=null;
    frame?.remove();
    frame=null;
    backdrop.classList.toggle("v39-layered-sky",Boolean(layers));
    weather.style.opacity=layers?"0.78":"";
    if(controls)controls.hidden=!layers;
    if(!layers)return;
    frame=document.createElement("div");
    frame.className="v39-sky-frame";
    frame.dataset.period=period;
    frame.dataset.sky=layers.sun?"summit":"crater";
    function part(name,image){
      const el=document.createElement("div");
      el.className="sky-"+name;
      if(image)el.style.backgroundImage='url("'+image+'")';
      frame.append(el);
      return el;
    }
    if(layers.sun){
      const sun=part("sun");
      sun.style.setProperty("--sky-sun",'url("'+layers.sun+'")');
      sun.innerHTML='<div class="sky-halo"></div><div class="sky-disk"></div><div class="sky-glow"></div>';
    }else{
      part("meteor");
    }
    part("clouds",layers.clouds);
    part("peaks",layers.peaks);
    if(layers.sea)part("sea",layers.sea);
    backdrop.append(frame);
    if(controls){
      controls.querySelector("[data-sun-controls]").hidden=!layers.sun;
      controls.querySelector("[data-star-controls]").hidden=Boolean(layers.sun);
      adjust();
    }
    if(precip==="雨"||precip==="雪")stopPrecipitation=precipitation(weather,precip==="雪",reducedMotion);
    return Boolean(stopPrecipitation);
  }
  return {show,dispose:()=>stopPrecipitation?.()};
}
