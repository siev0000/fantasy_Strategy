import {shrines} from "../../../../config/v39-gacha-exploration.json";
import field from "../../../../config/v39-gacha-field.json";
import {resolveV39GachaFieldArtwork} from "../../lib/v39-gacha-field-artwork.js";
import {renderV39CompactHeader} from "./v39-screen-layout.js";
import {renderSummonAtmosphere} from "./v39-summon-theme.js";
import "./v39-summon-title.css";

// The four guardians share the second row of 妖怪_ユニット集2. Keep the
// monster registry and battle runtime lazy until the player enters the game.
const guardianColumns = ["青龍", "白虎", "朱雀", "玄武"];
export function chooseSummonScene(previous, random = Math.random) {
  const choices = shrines.filter(shrine => shrine.id !== previous);
  const shrine = choices[Math.floor(random() * choices.length)];
  const art = resolveV39GachaFieldArtwork(field, shrine.name, import.meta.env.BASE_URL);
  return {
    ...shrine, column:guardianColumns.indexOf(shrine.guardian),
    layers:[art.skyLayers?.peaks, art.skyLayers?.peaks && art.skyLayers.clouds, art.background].filter(Boolean),
    ground:art.ground
  };
}

export function renderSummonTitle({title,updates,settings,tests}) {
  return `<section class="v39-summon-title" role="dialog" aria-modal="true" aria-labelledby="v39-play-mode-title">
    <div class="summon-landscape" aria-hidden="true"></div>
    <div class="summon-toolbar">
      ${updates}
      <details class="summon-menu"><summary data-v39-quick-settings aria-label="設定" aria-haspopup="dialog">⚙</summary><div class="summon-sheet">${settings}</div></details>
    </div>
    <div class="summon-logo">
      <div aria-hidden="true">SUMMON BATTLE</div>
      ${renderV39CompactHeader({title,titleId:"v39-play-mode-title",settings:false})}
      <span aria-hidden="true"></span>
    </div>
    <div class="summon-stage" aria-hidden="true">
      <div class="summon-ground"></div>
      ${renderSummonAtmosphere()}
      <div class="summon-guardian v39-gacha-idle"></div>
    </div>
    <div class="summon-actions">
      <div class="summon-legend"><span></span><b></b></div>
      <button type="button" data-audio-se="summonStart" data-v39-start-gacha><span class="summon-pulse" aria-hidden="true"></span>ゲーム開始</button>
      <button type="button" data-v39-start-monster-catalog>モンスター図鑑</button>
      <details class="summon-menu"><summary>検証メニュー</summary>
        <div class="summon-sheet v39-play-mode-options">${tests}</div>
      </details>
    </div>
  </section>`;
}

export function bindSummonTitle(root) {
  const stage = root.querySelector(".v39-summon-title");
  const menus = [...stage.querySelectorAll("details")];
  function collapse(except) {
    for (const menu of menus) if (menu !== except) menu.open = false;
  }
  stage.addEventListener("click", event => collapse(event.target.closest("details")));
  stage.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    const open = menus.find(menu => menu.open);
    if (open) {
      open.open = false;
      open.querySelector("summary").focus();
    }
  });
  return {
    refresh() {
      collapse();
      const scene = chooseSummonScene(stage.dataset.shrine);
      stage.dataset.shrine = scene.id;
      stage.querySelector(".summon-landscape").style.backgroundImage = scene.layers.map(url => `url("${url}")`).join(",");
      stage.querySelector(".summon-ground").style.backgroundImage = `url("${scene.ground}")`;
      const guardian = stage.querySelector(".summon-guardian");
      guardian.style.backgroundPosition = `${scene.column * 100 / 3}% 50%`;
      guardian.classList.toggle("v39-gacha-flying", ["青龍","朱雀"].includes(scene.guardian));
      stage.querySelector(".summon-legend span").textContent = scene.name;
      stage.querySelector(".summon-legend b").textContent = scene.guardian;
    },
    async start(launch) {
      if (root.inert) return;
      root.inert = true;
      let fade;
      try {
        stage.classList.add("is-awakening");
        if (stage.animate) {
          const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          fade = stage.animate([{opacity:1,offset:reduced ? 0 : .62},{opacity:0}],
            {duration:reduced ? 140 : 600,fill:"forwards"});
          await fade.finished.catch(()=>{});
        }
        await launch();
      } finally {
        fade?.cancel();
        stage.classList.remove("is-awakening");
        root.inert = false;
      }
    }
  };
}
