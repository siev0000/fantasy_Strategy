import "./v39-gacha-idle.css";
import "./v39-summon-theme.css";

// Keep decorative particles deterministic and independent of gameplay RNG.
export function renderSummonAtmosphere(count=12) {
  return `<div class="summon-atmosphere" aria-hidden="true">${Array.from({length:count},(_,i)=>
    `<i style="--x:${(i*37+4)%100}%;--delay:-${i*.73}s;--duration:${5+i%4}s"></i>`).join("")}</div>`;
}
