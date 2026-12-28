// 乱数は見た目専用。ユニットの行動・命中判定とは独立させる。
function weatherRandom(){
  let seed=0x3ed97b;
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
}

// 稲妻は発生時にだけ枝を作り、奥の空で光らせる。戦闘スキルの落雷とは別。
function strike(layer,random){
  const x=110+420*random(),slope=(random()-.5)*125;
  const height=260+random()*93;
  let px=x,py=40,main="M"+px+" "+py,branches="";
  for(let i=1;i<=26;i++){
    const y=40+height*i/26;
    const next=x+slope*i/26+(random()-.5)*24+Math.sin(i*.68)*11;
    if(i%6===2){
      let bx=px,by=py;
      const direction=random()<.5?-1:1;
      branches+="M"+bx+" "+by;
      for(let j=0;j<7;j++){
        bx+=direction*(random()*21-3);
        by+=random()*17;
        branches+="L"+bx+" "+by;
      }
    }
    px=next;
    py=y;
    main+="L"+px+" "+py;
  }
  layer.style.setProperty("--bolt-x",x/6.4+"%");
  layer.innerHTML=`<svg viewBox="0 0 640 400" preserveAspectRatio="none" fill="none" stroke-linejoin="round">
    <path d="${branches}" stroke="#bed4ff" stroke-width="1.5"/>
    <path d="${main}" stroke="#879fff" stroke-width="7" opacity=".45"/>
    <path d="${main}" stroke="#f6faff" stroke-width="3.1"/>
  </svg>`;
}

export function startBattleWeather(stage,layer,sky,kind,reducedMotion){
  if(!["雨","雷雨","雪"].includes(kind))return null;
  const canvas=document.createElement("canvas");
  const pen=canvas.getContext("2d");
  if(!pen)return null;
  const snow=kind==="雪",storm=kind==="雷雨";
  const random=weatherRandom();
  const bolt=storm?document.createElement("div"):null;
  if(bolt){
    bolt.className="v39-weather-bolt";
    (sky||layer).append(bolt);
  }
  layer.dataset.precipitation=kind;
  if(sky){
    sky.dataset.precipitation=kind;
    // 空を暗くしてから雲を描き、雨雲の陰影を残す。
    const cover=sky.querySelector(".sky-overcast");
    if(cover)sky.querySelector(".sky-far").before(cover);
  }
  layer.append(canvas);

  // 遠・中・近の3層をまとめて描き、粒ごとの描画命令と毎フレームの配列生成を避ける。
  const counts=snow?[138,85,31]:storm?[224,130,55]:[142,78,32];
  const bands=counts.map((count,i)=>({
    size:snow?[1.05,1.9,3.5][i]:[.75,1.15,1.6][i],
    alpha:snow?[.62,.86,1][i]:[.27,.46,.62][i],
    speed:snow?[.07,.12,.19][i]:[.85,1.26,1.7][i]*(storm?1.25:1),
    particles:Array.from({length:count},()=>({
      x:random(),y:random(),phase:random()*Math.PI*2,rate:.8+random()*.4,
      depth:(i+random())/3
    }))
  }));
  let frame=0,last=0,nextStrike=1.55,struck=-10,cssHeight=1;
  const start=performance.now();

  function draw(now){
    const still=reducedMotion.matches;
    if(!still)frame=requestAnimationFrame(draw);
    if(last&&now-last<30)return;
    last=now;
    const t=(now-start)*.001,w=canvas.width,h=canvas.height;
    pen.clearRect(0,0,w,h);
    if(layer.style.opacity==="0"){
      if(bolt)bolt.style.opacity="0";
      return;
    }
    let flash=0;
    if(bolt&&!still){
      if(t>=nextStrike){
        struck=t;
        nextStrike=t+4.1+random()*4.8;
        strike(bolt,random);
      }
      const age=t-struck;
      if(age<.52){
        flash=Math.exp(-age*5.4);
        bolt.style.opacity=String(Math.max(0,1-age*2.35)*(sky?Number(layer.style.opacity):1));
        pen.fillStyle="#dae6ff";
        pen.globalAlpha=flash*.38;
        pen.fillRect(0,0,w,h);
      }else if(bolt.style.opacity!=="0")bolt.style.opacity="0";
    }
    const wind=storm ? .39 : .15;
    const drift=t*wind+.055*Math.sin(t*1.45);
    const angle=wind+.08*Math.cos(t*1.45);
    const ground=snow?0:parseFloat(stage.style.getPropertyValue("--v39-gacha-ground-guide-y"));
    const horizon=Number.isFinite(ground)?Math.max(0,Math.min(1,ground/cssHeight)):.72;
    pen.lineCap="round";
    pen.fillStyle="#fff";
    pen.strokeStyle="#e0f1ff";
    for(const {particles,speed,size,alpha} of bands){
      pen.globalAlpha=Math.min(1,alpha+flash*.28);
      pen.lineWidth=size;
      pen.beginPath();
      for(const {x,y,rate,phase,depth} of particles){
        const v=speed*rate;
        const slide=snow?t*.025+.037*Math.sin(t*1.35+phase)+.026*Math.sin(t*.83):drift;
        const u=x+slide*v*h/w*(snow?6:1);
        const px=(u-Math.floor(u))*w;
        const cycle=(y+t*v)%1;
        if(snow){
          const py=cycle*(h+12)-6,r=size*rate;
          pen.moveTo(px+r,py);
          pen.arc(px,py,r,0,Math.PI*2);
        }else{
          const bottom=h*(horizon+(1-horizon)*depth);
          const py=cycle*(bottom+40)-22;
          const length=(storm?16:12)*v;
          if(py<=bottom){
            pen.moveTo(px,py);
            pen.lineTo(px-length*angle,py-length);
          }else{
            // 地面への着水時だけ小さな水しぶきを出す。
            const k=(py-bottom)/18;
            const spread=depth*9*k;
            const lift=depth*20*k*(1-k);
            pen.moveTo(px-spread,bottom-lift);
            pen.lineTo(px-spread-1,bottom-lift-1);
            pen.moveTo(px+spread,bottom-lift);
            pen.lineTo(px+spread+1,bottom-lift-1);
          }
        }
      }
      if(snow)pen.fill();
      else pen.stroke();
    }
  }

  function restart(){
    cancelAnimationFrame(frame);
    const width=layer.clientWidth;
    cssHeight=layer.clientHeight;
    if(!width||!cssHeight)return;
    const scale=Math.min(1.5,800/cssHeight,960/width,Math.sqrt(500000/(width*cssHeight)));
    canvas.width=Math.round(width*scale);
    canvas.height=Math.round(cssHeight*scale);
    if(bolt)bolt.style.opacity="0";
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
    bolt?.remove();
    canvas.remove();
    delete layer.dataset.precipitation;
    if(sky)delete sky.dataset.precipitation;
  };
}
