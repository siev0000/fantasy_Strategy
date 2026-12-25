// Convert clip time to presentation time once, before drawing any frames.
// Stops hold a source frame. Overlapping slows use the lowest speed.
export function screenTimeline(cues,range,duration,fps,intensity=1){
  const step=duration/range.count;
  const boundaries=new Set([0,duration]),stops=new Map(),slows=[];
  for(const c of cues){
    const at=(c.frame-1-range.start)*step;
    if(at>=duration)continue;
    const length=c.seconds*fps*step;
    if(c.type==="stop"&&at>=0){
      stops.set(at,Math.max(stops.get(at)||0,length*intensity));
      boundaries.add(at);
    }else if(c.type==="slow"&&at+length>0){
      const from=Math.max(0,at),to=Math.min(duration,at+length);
      slows.push({from,to,rate:1-Math.min(.9,c.strength*.01*intensity)});
      boundaries.add(from);boundaries.add(to);
    }
  }
  if(!stops.size&&!slows.length)return;
  const times=[...boundaries].sort((a,b)=>a-b),segments=[];
  let wall=0;
  for(let i=0;i<times.length-1;i++){
    const start=times[i],end=times[i+1],hold=stops.get(start)||0;
    const speed=Math.min(1,...slows.filter(c=>c.from<=start&&start<c.to).map(c=>c.rate));
    const release=wall+hold,finish=release+(end-start)/speed;
    segments.push({start,end,wall,release,finish,speed});
    wall=finish;
  }
  return {
    length:wall,step,
    // An impact overlay may start halfway through a hold or a slow interval.
    follow(offset,clipLength,frameCount){
      const origin=this.sample(offset).elapsed;
      return {
        step:clipLength/frameCount,
        length:this.realAt(origin+clipLength)-offset,
        sample:ms=>{
          const {elapsed,rate}=this.sample(offset+ms);
          return {elapsed:elapsed-origin,rate};
        }
      };
    },
    realAt(ms){
      const s=segments.find(v=>ms<v.end);
      if(!s)return wall+ms-duration;
      return ms===s.start?s.wall:s.release+(ms-s.start)/s.speed;
    },
    sample(ms){
      const s=segments.find(v=>ms<v.finish);
      if(!s)return {elapsed:duration+ms-wall,rate:1};
      if(ms<s.release)return {elapsed:s.start,rate:0};
      return {elapsed:s.start+(ms-s.release)*s.speed,rate:s.speed};
    }
  };
}
