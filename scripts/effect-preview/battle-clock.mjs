// Shared by the three effect modules in the preview bundle only.
// Phaser rendering, editor UI and the game's own build keep their native clocks.
const timers=new Set();
let time=0;
export const now=()=>time;
function add(callback,delay,repeat){
 const ms=Math.max(1,Number(delay)||0);
 const timer={callback,at:time+ms,interval:repeat?ms:0};
 timers.add(timer);
 return timer;
}
export const later=(fn,ms)=>add(fn,ms,false);
export const repeat=(fn,ms)=>add(fn,ms,true);
export const cancel=timer=>timers.delete(timer);
export function reset(){timers.clear();time=0;}
export function advance(ms,keepGoing){
 const end=time+ms;
 // Yield to pending texture loads and promise continuations between playback phases.
 for(let count=0;count<512&&keepGoing();count++){
  let next;
  for(const timer of timers)if(!next||timer.at<next.at)next=timer;
  if(!next||next.at>end){if(Number.isFinite(end))time=end;return;}
  time=next.at;
  // A seek stops on the body's frame callback. Finish the other tracks
  // scheduled for that exact instant before asking whether to keep going.
  for(const timer of timers){
   if(timer.at!==time)continue;
   if(timer.interval)timer.at+=timer.interval;
   else timers.delete(timer);
   timer.callback();
  }
 }
}
