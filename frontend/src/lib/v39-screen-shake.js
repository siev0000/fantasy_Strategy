// Frame numbers are one-based. Strength is a percentage of the displayed tile.
export function shakeCues(sheet){
  if(Array.isArray(sheet?.shake))return sheet.shake.filter(c=>
    Number.isInteger(c?.frame)&&c.frame>=1&&c.frame<=sheet.frames&&
    Number.isFinite(c.seconds)&&c.seconds>0&&c.seconds<=10&&
    Number.isFinite(c.strength)&&c.strength>0&&c.strength<=25&&
    Number.isFinite(c.hz)&&c.hz>=1&&c.hz<=24&&["x","y","xy"].includes(c.axis));
  const pulse=(at,seconds,strength,hz,axis="y")=>({
    frame:1+Math.ceil((sheet.frames-1)*at),seconds,strength,hz,axis,decay:true
  });
  if(sheet?.shakePreset==="地震")return [pulse(.4,.54,8,8)];
  if(sheet?.shakePreset==="大地震")return [
    pulse(.30,.42,6,8),pulse(.48,.52,9,9,"xy"),pulse(.66,.78,13,8,"xy")
  ];
  return [];
}

export function shakeOffset(cues,frame,fps,tile){
  let x=0,y=0;
  for(const c of cues){
    const t=(frame-c.frame)/fps;
    if(t<0||t>=c.seconds)continue;
    const a=tile*c.strength/100*fadeWeight(c,t)*(c.decay===false?1:1-t/c.seconds);
    const phase=t*c.hz*2*Math.PI;
    if(c.axis==="x")x+=a*Math.cos(phase);
    if(c.axis==="xy")x+=.6*a*Math.sin(phase*.73);
    if(c.axis!=="x")y+=a*Math.cos(phase);
  }
  const scale=Math.min(1,tile*.25/(Math.hypot(x,y)||1));
  return [x*scale,y*scale];
}

export function fadeWeight(c,t){
  return Math.max(0,Math.min(1,c.fadeIn?t/c.fadeIn:1,c.fadeOut?(c.seconds-t)/c.fadeOut:1));
}
