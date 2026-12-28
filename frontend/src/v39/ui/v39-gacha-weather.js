import {gachaCloudTextures} from "../../lib/v39-gacha-field-artwork.js";

// none と auto は戦場設定側の選択肢。名前は保存済みの戦闘と共通。
const weatherTypes={
  曇り:{cover:"gray",veil:true},
  霧:{veil:true},
  毒霧:{veil:true,flow:"spores",counts:[34,18,8]},
  強風:{cover:"wind",flow:"wind",counts:[24,18,13]},
  雨:{cover:"gray",flow:"rain",counts:[142,78,32],wind:.15},
  雷雨:{cover:"storm",flow:"rain",counts:[224,130,55],wind:.39,bolt:"ground"},
  暴風雨:{cover:"storm",veil:true,flow:"rain",counts:[247,161,67],wind:.87},
  大嵐:{cover:"storm",veil:true,flow:"wind",counts:[37,28,18],vortex:true},
  雪:{cover:"snow",flow:"snow",counts:[138,85,31]},
  雪景色:{cover:"snow",veil:true,flow:"snow",counts:[97,50,17],gentle:true},
  吹雪:{cover:"snow",veil:true,flow:"snow",counts:[233,142,58],gale:true},
  地吹雪:{veil:true,flow:"drift",counts:[95,58,29]},
  砂嵐:{veil:true,flow:"sand",counts:[107,65,38]},
  砂塵暴風:{veil:true,flow:"sand",counts:[187,108,52],gale:true},
  雷雲:{cover:"storm",veil:true,bolt:"cloud"},
  巨大積乱雲:{cover:"storm",veil:true,bolt:"cell"}
};
export const battleWeatherNames=Object.keys(weatherTypes).sort((a,b)=>a.localeCompare(b,"ja"));

function mistLayer(layer){
  const textures=gachaCloudTextures(import.meta.env.BASE_URL);
  const mist=document.createElement("div");
  mist.className="v39-weather-haze";
  for(const url of [textures.far,textures.clouds]){
    const band=document.createElement("div");
    band.style.maskImage='url("'+url+'")';
    mist.append(band);
  }
  layer.append(mist);
  return mist;
}

// 乱数は見た目専用。ユニットの行動・命中判定とは独立させる。
function weatherRandom(){
  let seed=0x3ed97b;
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
}

// 稲妻は発生時にだけ枝を作り、奥の空で光らせる。戦闘スキルの落雷とは別。
function strike(layer,random,mode){
  const cloud=mode==="cloud";
  const x=110+420*random(),slope=(random()-.5)*125;
  const height=260+random()*93;
  let px=cloud?x*.35+30:x,py=cloud?175:40,main="M"+px+" "+py,branches="";
  for(let i=1;i<=26;i++){
    const y=cloud?170+Math.sin(i*.49)*18+random()*23:40+height*i/26;
    const next=cloud?x*.35+30+i*14:x+slope*i/26+(random()-.5)*24+Math.sin(i*.68)*11;
    if(i%6===2){
      let bx=px,by=py;
      const direction=random()<.5?-1:1;
      branches+="M"+bx+" "+by;
      for(let j=0;j<7;j++){
        bx+=direction*(random()*21-3);
        by+=cloud?(random()-.52)*20:random()*17;
        branches+="L"+bx+" "+by;
      }
    }
    px=next;
    py=y;
    main+="L"+px+" "+py;
  }
  if(mode==="cell"){
    for(const sign of [-1,1]){
      let bx=x,by=155;
      branches+="M"+bx+" "+by;
      for(let j=0;j<22;j++){
        bx+=sign*(5+random()*9);
        by+=random()*28-9;
        branches+="L"+bx+" "+by;
      }
    }
  }
  layer.style.setProperty("--bolt-x",x/6.4+"%");
  layer.innerHTML=`<svg viewBox="0 0 640 400" preserveAspectRatio="none" fill="none" stroke-linejoin="round">
    <path d="${branches}" stroke="#bed4ff" stroke-width="1.5"/>
    <path d="${main}" stroke="#879fff" stroke-width="7" opacity=".45"/>
    <path d="${main}" stroke="#f6faff" stroke-width="3.1"/>
  </svg>`;
}

const wrap=value=>value-Math.floor(value);

// 動きとサイズを奥・中・手前でまとめ、画面全体の風向きは雲に合わせる。
function particleBands({counts=[],flow,wind}){
  const random=weatherRandom();
  const snow=flow==="snow",rain=flow==="rain";
  return counts.map((count,i)=>({
    size:snow?[1.05,1.9,3.5][i]:[.75,1.15,1.6][i],
    alpha:snow?[.62,.86,1][i]:[.27,.46,.62][i],
    speed:snow?[.07,.12,.19][i]:[.85,1.26,1.7][i]*(rain&&wind>.2?1.25:1),
    particles:Array.from({length:count},()=>({
      x:random(),y:random(),phase:random()*Math.PI*2,rate:.8+random()*.4,
      depth:(i+random())/3
    }))
  }));
}

function drawPrecipitation(pen,bands,profile,t,horizon,flash){
  const {width:w,height:h}=pen.canvas;
  const {flow,wind=0,gentle,gale}=profile;
  const snow=flow==="snow";
  const drift=t*wind+.055*Math.sin(t*1.45);
  const angle=wind+.08*Math.cos(t*1.45);
  pen.lineCap="round";
  pen.fillStyle="#fff";
  pen.strokeStyle=snow?"#f4fcff":"#e0f1ff";
  for(const {particles,speed,size,alpha} of bands){
    pen.globalAlpha=Math.min(1,alpha+flash*.28);
    pen.lineWidth=gale?size*.85:size;
    pen.beginPath();
    for(const {x,y,rate,phase,depth} of particles){
      const v=speed*rate;
      if(snow){
        const slide=gale?t*.62+.08*Math.sin(t*2+phase):t*.025+.037*Math.sin(t*1.35+phase)+.026*Math.sin(t*.83);
        const px=wrap(x+slide*v*h/w*6)*w;
        const py=wrap(y+t*v*(gale?2:gentle ? .54:1))*(h+12)-6;
        if(gale){
          pen.moveTo(px,py);
          pen.lineTo(px-size*6,py-size*2.6);
        }else{
          const r=size*rate*(gentle?1.35:1);
          pen.moveTo(px+r,py);
          pen.arc(px,py,r,0,Math.PI*2);
        }
      }else{
        const px=wrap(x+drift*v*h/w)*w;
        const bottom=h*(horizon+(1-horizon)*depth);
        const py=wrap(y+t*v)*(bottom+40)-22;
        const length=(wind>.2?16:12)*v;
        if(py<=bottom){
          pen.moveTo(px,py);
          pen.lineTo(px-length*angle,py-length);
        }else{
          const k=(py-bottom)/18,spread=depth*9*k,lift=depth*20*k*(1-k);
          pen.moveTo(px-spread,bottom-lift);
          pen.lineTo(px-spread-1,bottom-lift-1);
          pen.moveTo(px+spread,bottom-lift);
          pen.lineTo(px+spread+1,bottom-lift-1);
        }
      }
    }
    if(snow&&!gale)pen.fill();
    else pen.stroke();
  }
}

function drawWind(pen,bands,{flow,gale,vortex},t,horizon){
  const {width:w,height:h}=pen.canvas;
  const spores=flow==="spores",sand=flow==="sand",drift=flow==="drift";
  const gust=t+.14*Math.sin(t*2);
  pen.strokeStyle=sand?"#ffda85":"#e7faff";
  pen.fillStyle=spores?"#d7ff9b":"#edc56c";
  for(const {particles,size,speed,alpha} of bands){
    pen.lineWidth=size;
    pen.globalAlpha=alpha*(flow==="wind" ? .92:1);
    pen.beginPath();
    for(const {x,y,rate,phase,depth} of particles){
      const wave=Math.sin(t*2.5+phase);
      if(spores){
        const px=w*wrap(x+t*.032+.02*wave);
        const py=h*(horizon+.25-wrap(y+t*rate*.14)*.53);
        const r=size*(1.2+.6*wave);
        pen.moveTo(px+r,py);
        pen.arc(px,py,r,0,Math.PI*2);
        continue;
      }
      const v=speed*rate;
      const px=(wrap(x+gust*v*(gale||vortex ? .74:.36))*1.42-.19)*w;
      if(sand||drift){
        const ground=horizon+(1-horizon)*y;
        const py=h*(drift?ground-.09*y-.08*depth+.026*wave:
          (gale?y:.24+.76*y)+.05*wave+.035*Math.sin(px/w*7+t));
        pen.moveTo(px,py);
        pen.lineTo(px-size*(drift?9:gale?7:2.5),py+wave*size);
      }else{
        const py=h*(y*.92+.04+.04*wave);
        const length=w*(vortex ? .18:.14)*rate;
        pen.moveTo(px,py);
        pen.quadraticCurveTo(px+length*.66,py+wave*length*.16,px+length,py-length*.07);

      }
    }
    if(spores)pen.fill();
    else pen.stroke();
    if(flow==="wind"&&size>1){
      pen.fillStyle=size>1.5?"#f1b44a":"#b2ce65";
      pen.strokeStyle="#55462b";
      pen.globalAlpha=.91;
      pen.lineWidth=.85;
      pen.beginPath();
      for(const {x,y,rate,phase} of particles){
        const px=(wrap(x+gust*speed*rate*(vortex ? .74:.36))*1.42-.19)*w;
        const py=h*(y*.92+.04+.04*Math.sin(t*2.5+phase));
        const angle=Math.sin(phase+t*5)*1.3;
        const r=size*5.5*rate,dx=r*Math.cos(angle),dy=r*Math.sin(angle);
        const tilt=.74*Math.sin(t*6+phase);
        pen.moveTo(px-dx,py-dy);
        pen.quadraticCurveTo(px-dy*tilt,py+dx*tilt,px+dx,py+dy);
        pen.quadraticCurveTo(px+dy*tilt,py-dx*tilt,px-dx,py-dy);
      }
      pen.fill();
      pen.stroke();
      pen.strokeStyle="#e7faff";
    }
  }
  if(vortex)drawVortex(pen,t,horizon);
}

// 大嵐は地面から雲へと広がる渦。半透明の帯の上を短い風の筋が回り込む。
function drawVortex(pen,t,horizon){
  const {width:w,height:h}=pen.canvas;
  const foot=w*(.48+.23*Math.sin(t*.64));
  const center=u=>foot+w*(.1*Math.sin(t*1.45+u*4)*u+.08*u);
  const radius=u=>w*(.024+.285*u*u);
  const top=u=>h*(horizon+.09-u*(horizon+.07));
  const shade=pen.createLinearGradient(0,top(0),0,top(1));
  shade.addColorStop(0,"#e5e9c200");
  shade.addColorStop(.15,"#cbd9de");
  shade.addColorStop(.73,"#576987");
  shade.addColorStop(1,"#263d5700");
  pen.fillStyle=shade;
  pen.globalAlpha=.11;
  for(let i=0;i<8;i++){
    pen.beginPath();
    for(let side=-1;side<=1;side+=2){
      for(let j=0;j<=26;j++){
        const u=side<0?j/26:1-j/26;
        const r=radius(u)*(.61+i*.085+.13*Math.sin(t*3+u*14+i));
        pen.lineTo(center(u)+r*side,top(u));
      }
    }
    pen.fill();
  }
  for(let i=0;i<68;i++){
    const u=wrap(i/68+t*.21),phase=t*4+i*2.4;
    const r=radius(u)*(.81+.18*Math.cos(i*5));
    const cx=center(u),cy=top(u);
    pen.strokeStyle=i%3?"#e5f6ff":"#2e3d54";
    pen.globalAlpha=(.13+.19*Math.cos(phase)**2)*Math.sin(u*Math.PI);
    pen.lineWidth=1+(i%4)*2+u*4;
    pen.beginPath();
    pen.ellipse(cx,cy,r,r*.17,-.14,phase,phase+1.1+i%3*.42);
    pen.stroke();
  }
}

export function startBattleWeather(stage,layer,sky,kind,reducedMotion){
  const profile=weatherTypes[kind];
  if(!profile)return null;
  layer.dataset.precipitation=kind;
  if(profile.cover)layer.dataset.cloudCover=profile.cover;
  let cover;
  if(sky&&profile.cover){
    sky.dataset.precipitation=kind;
    sky.dataset.cloudCover=profile.cover;
    cover=document.createElement("div");
    cover.className="sky-overcast";
    sky.querySelector(".sky-far").before(cover);
  }
  const mist=profile.veil?mistLayer(layer):null;
  const stop=profile.flow||profile.bolt?animateWeather(stage,layer,sky,profile,reducedMotion):null;
  return ()=>{
    stop?.();
    cover?.remove();
    mist?.remove();
    delete layer.dataset.precipitation;
    delete layer.dataset.cloudCover;
    if(sky){
      delete sky.dataset.precipitation;
      delete sky.dataset.cloudCover;
    }
  };
}

function animateWeather(stage,layer,sky,profile,reducedMotion){
  const canvas=document.createElement("canvas");
  const pen=canvas.getContext("2d");
  if(!pen)return;
  const random=weatherRandom();
  const bolt=profile.bolt?document.createElement("div"):null;
  if(bolt){
    bolt.className="v39-weather-bolt";
    (sky||layer).append(bolt);
  }
  layer.append(canvas);
  const bands=particleBands(profile);
  let frame=0,timer=0,last=0,nextStrike=1.55,struck=-10,cssHeight=1;
  const start=performance.now();

  function draw(now){
    const still=reducedMotion.matches;
    if(last&&now-last<30){
      if(!still)frame=requestAnimationFrame(draw);
      return;
    }
    last=now;
    const t=(now-start)*.001;
    // 降水がない雷雲・積乱雲では、閃光と次の放電の間は描画を休む。
    if(!still){
      if(!profile.flow&&t<nextStrike&&t-struck>.52){
        timer=setTimeout(()=>{frame=requestAnimationFrame(draw);},(nextStrike-t)*1000);
      }else frame=requestAnimationFrame(draw);
    }
    pen.clearRect(0,0,canvas.width,canvas.height);
    if(layer.style.opacity==="0"&&profile.flow){
      if(bolt)bolt.style.opacity="0";
      return;
    }
    let flash=0;
    if(bolt&&!still){
      if(t>=nextStrike){
        struck=t;
        nextStrike=t+(profile.bolt==="cell"?3.3:4.1)+random()*4.8;
        strike(bolt,random,profile.bolt);
      }
      const age=t-struck;
      if(age<.52){
        flash=Math.exp(-age*5.4);
        bolt.style.opacity=String(Math.max(0,1-age*2.35)*(sky?Number(layer.style.opacity):1));
        pen.fillStyle="#dae6ff";
        pen.globalAlpha=flash*(profile.bolt==="cloud" ? .1:.38);
        pen.fillRect(0,0,canvas.width,canvas.height);
      }else if(bolt.style.opacity!=="0")bolt.style.opacity="0";
    }
    if(!profile.flow)return;
    const ground=parseFloat(stage.style.getPropertyValue("--v39-gacha-ground-guide-y"));
    const horizon=Number.isFinite(ground)?Math.max(0,Math.min(1,ground/cssHeight)):.72;
    if(profile.flow==="snow"||profile.flow==="rain")drawPrecipitation(pen,bands,profile,t,horizon,flash);
    else drawWind(pen,bands,profile,t,horizon);
  }

  function restart(){
    cancelAnimationFrame(frame);
    clearTimeout(timer);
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
    clearTimeout(timer);
    observer.disconnect();
    reducedMotion.removeEventListener("change",restart);
    bolt?.remove();
    canvas.remove();
  };
}
