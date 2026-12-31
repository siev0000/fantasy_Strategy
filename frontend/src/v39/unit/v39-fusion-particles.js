import {makeV39FusionTexture} from './v39-fusion-mesh.js';

// One shared budget, even when five EXP donors are visible at once.
const particleLimit=960;
const tau=Math.PI*2;
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>t*t*(3-2*t);
const mix=(a,b,t)=>a+(b-a)*t;
const rgb=([r,g,b])=>'rgb('+r+','+g+','+b+')';

// Each occupied tile starts as the original artwork, then travels as its mean colour.
function sample(texture,budget,x,y,size){
  const n=texture.width,step=Math.ceil(n/Math.floor(Math.sqrt(budget)));
  const pixels=texture.getContext('2d').getImageData(0,0,n,n).data;
  const points=[];
  for(let sy=0;sy<n;sy+=step)for(let sx=0;sx<n;sx+=step){
    const w=Math.min(step,n-sx),h=Math.min(step,n-sy);
    let r=0,g=0,b=0,count=0;
    for(let row=sy;row<sy+h;row++)for(let col=sx;col<sx+w;col++){
      const i=4*(row*n+col);
      if(pixels[i+3]<48)continue;
      r+=pixels[i];g+=pixels[i+1];b+=pixels[i+2];count++;
    }
    if(!count)continue;
    const colour=[r,g,b].map(v=>Math.round(v/count));
    const u=(sx+w/2)/n-.5,v=(sy+h/2)/n-.5;
    const angle=Math.random()*tau,radius=.15+.85*Math.sqrt(Math.random());
    points.push({sx,sy,w,h,x:x+u*size,y:y+v*size,colour,ink:rgb(colour),
      distance:Math.hypot(u,v),angle,radius,delay:Math.random(),dot:Math.max(1.5,step*size/n*.72)});
  }
  if(!points.length)throw new Error('Empty fusion frame');
  return {texture,x,y,size,scale:size/n,points};
}

function scatter(ctx,x,y,size,ink){
  ctx.fillStyle=ink;
  ctx.fillRect(x-size/2,y-size/2,size,size);
}

function flash(ctx,x,y,size,t,colour){
  if(t<=0||t>=1)return;
  const radius=size*(.16+.66*t);
  const gradient=ctx.createRadialGradient(x,y,0,x,y,radius);
  gradient.addColorStop(0,'white');
  gradient.addColorStop(.32,colour);
  gradient.addColorStop(1,'transparent');
  ctx.globalCompositeOperation='lighter';
  ctx.globalAlpha=.85*Math.sin(Math.PI*t);
  ctx.fillStyle=gradient;
  ctx.fillRect(x-radius,y-radius,2*radius,2*radius);
  ctx.globalAlpha=1;
  ctx.globalCompositeOperation='source-over';
}

function drawSource(ctx,source,time,scene){
  const {x,y,size,texture,scale,points,start,end,kind}=source;
  const {cx,cy,radius,accent}=scene;
  if(time<=start){
    ctx.drawImage(texture,x-size/2,y-size/2,size,size);
    return;
  }
  if(kind==='donor'&&time>=end)return;
  for(const p of points){
    const delay=kind==='main'?p.distance*.72+p.delay*.12:p.delay*.36;
    const t=clamp(((time-start)/(end-start)-delay)/(1-delay));
    if(!t){
      const dw=p.w*scale,dh=p.h*scale;
      ctx.drawImage(texture,p.sx,p.sy,p.w,p.h,p.x-dw/2,p.y-dh/2,dw+.3,dh+.3);
      continue;
    }
    const k=ease(t);
    const arc=Math.sin(Math.PI*t);
    const dx=p.x-cx,dy=p.y-cy;
    if(kind==='donor'){
      const bend=(p.radius-.4)*radius*arc;
      const glow=t>.5+p.delay*.3;
      scatter(ctx,cx+dx*(1-k),cy+dy*(1-k)+bend,mix(p.dot,1.4,k),glow?accent:p.ink);
    }else{
      // A recipe spirals in from outside. Evolution breaks up from the core.
      const spin=kind==='recipe'?k*(2.8+p.delay*1.5):0;
      const a=p.angle+(k-1)*1.4;
      const r=p.radius*radius*(k+(kind==='main' ? .65 : .24)*arc);
      const px=cx+(dx*Math.cos(spin)-dy*Math.sin(spin))*(1-k)+Math.cos(a)*r;
      const py=cy+(dx*Math.sin(spin)+dy*Math.cos(spin))*(1-k)+Math.sin(a)*r;
      scatter(ctx,px,py,mix(p.dot,2.2,k),p.ink);
    }
  }
}

// Shuffle target tiles so the new outline forms all around, without a scan line.
function rebuildTiles(target,cloud){
  const tiles=target.points;
  for(let i=tiles.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [tiles[i],tiles[j]]=[tiles[j],tiles[i]];
  }
  return tiles.map((tile,i)=>{
    const from=cloud[Math.floor(i*cloud.length/tiles.length)];
    const colours=Array.from({length:9},(_,step)=>
      rgb(tile.colour.map((v,c)=>Math.round(mix(from.colour[c],v,step/8)))));
    return {tile,from,colours};
  });
}

function reconstruct(ctx,scene,t){
  const {cx,cy,radius,tiles,target}=scene;
  for(const {tile,from,colours} of tiles){
    const k=ease(clamp((t-.22*tile.delay)/.56));
    const a=from.angle+t*2.5;
    const r=radius*from.radius*(1+.24*Math.sin(t*Math.PI*2));
    const x=mix(cx+Math.cos(a)*r,tile.x,k);
    const y=mix(cy+Math.sin(a)*r,tile.y,k);
    scatter(ctx,x,y,mix(2.2,tile.dot*1.25,k),colours[Math.round(k*8)]);
  }
  ctx.globalAlpha=ease(clamp((t-.54)/.26));
  ctx.drawImage(target.texture,cx-target.size/2,cy-target.size/2,target.size,target.size);
  ctx.globalAlpha=1;
}

function prepare(mode,textures,result,width,height,size){
  const cx=width/2,cy=height/2;
  const recipe=mode==='recipe',exp=mode==='exp';
  const accent=recipe?'#bd95ff':exp?'#5bffe0':'#ff78c4';
  const radius=Math.min(cx*.7,cy*.7,size*.44);
  const sources=[],cloud=[];
  const count=textures.length-(recipe?0:1);
  const budget=Math.floor(particleLimit/(textures.length-(exp?1:0)));
  for(const [i,texture] of textures.entries()){
    if(recipe){
      const angle=Math.PI+i*tau/count;
      const x=count===1?cx:cx+Math.cos(angle)*cx*.62;
      const y=cy+Math.sin(angle)*cy*.57;
      const side=Math.min(width*.33,height*(count<=2 ? .86 : .4),160);
      const source=sample(texture,budget,x,y,side);
      sources.push({...source,kind:'recipe',start:.1,end:1});
      cloud.push(...source.points);
    }else if(i===0){
      if(exp)continue; // The DOM keeps the main, including its aura, on screen.
      const main=sample(texture,budget,cx,cy,size);
      sources.push({...main,kind:'main',start:.49,end:1});
      cloud.push(...main.points);
    }else{
      const index=i-1,side=index%2,rows=Math.ceil((count-side)/2);
      const x=cx+(side?1:-1)*cx*.72;
      const y=cy+(2*Math.floor(index/2)-rows+1)*height*.16;
      const donor=sample(texture,budget,x,y,Math.min(width*.22,height*(count<3 ? .66 : .3),112));
      const offset=count===1?0:index/(count-1);
      const end=exp ? 1-(count-1-index)*.12 : .55-.16*(1-offset);
      sources.push({...donor,kind:'donor',start:.06+offset*(exp ? .38 : .09),end});
    }
  }
  const target=exp?null:sample(result,particleLimit,cx,cy,size);
  const tiles=exp?[]:rebuildTiles(target,cloud);
  return {sources,target,tiles,cx,cy,radius,accent};
}

export async function playV39FusionParticles(layer,artwork,resultArt,gatherMs,revealMs){
  const mode=layer.dataset.fusionParticles;
  const canvas=layer.querySelector('canvas'),portrait=layer.nextElementSibling;
  const ctx=canvas?.getContext('2d');
  if(!ctx||!portrait||!artwork.length||globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
  const started=performance.now();
  const exp=mode==='exp';
  let scene;
  try{
    const load=art=>makeV39FusionTexture(art,art.flipX);
    const [result,...textures]=await Promise.all([exp?null:load(resultArt),
      ...artwork.map((art,i)=>exp&&i===0?null:load(art))]);
    if(!canvas.isConnected||performance.now()-started>gatherMs*.32)return;
    const width=layer.clientWidth,height=layer.clientHeight;
    const size=Math.min(portrait.offsetWidth,portrait.offsetHeight);
    if(!size||!width||!height)return;
    canvas.width=width;
    canvas.height=height;
    scene=prepare(mode,textures,result,width,height,size);
  }catch{
    return; // Loading, transparent or unreadable artwork retains the CSS reveal.
  }
  function draw(now){
    if(!canvas.isConnected||!layer.contains(canvas))return; // Skipped, closed or next synthesis.
    const gather=(now-started)/gatherMs;
    const reveal=(now-started-gatherMs)/revealMs;
    const {cx,cy,accent,sources}=scene;
    ctx.clearRect(0,0,canvas.width,canvas.height);
    if(exp&&gather>=1.12)return;
    if(!exp&&reveal>=.78){
      if(layer.dataset.particleState!=='done')layer.dataset.particleState='done';
    }else if(gather<1){
      for(const source of sources)drawSource(ctx,source,gather,scene);
    }else if(!exp){
      reconstruct(ctx,scene,reveal);
    }
    for(const source of sources){
      if(source.kind==='donor')flash(ctx,cx,cy,scene.radius*1.9,(gather-source.end+.09)/.21,accent);
    }
    if(!exp)flash(ctx,cx,cy,scene.radius*2.3,(reveal-.61)/.39,accent);
    if(reveal<1)requestAnimationFrame(draw);
  }
  layer.dataset.particleState='playing';
  draw(performance.now());
}
