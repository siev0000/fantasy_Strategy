import audioFiles from "../../../config/v39-audio-catalog.json";
import officialSeDefaults from "../../../config/v39-se-defaults.json";

function buildAudioPath(folder, filename) {
  return `${import.meta.env?.BASE_URL || "/"}assets/audio/${folder}/${filename.split("/").map(encodeURIComponent).join("/")}`;
}

const battleTrack = "戦闘用/桜の剣士.mp3";
const bossTrack = "戦闘用/最強の竜人.mp3";
const gachaTrack = id => "決定BGM/"+id+".m4a";

// Scene keys remain independent even when two scenes share the same initial track.
const gachaBgmFields = [
  ["gachaHome","通常画面",gachaTrack("HOME01")],
  ["gachaPlain","平地",gachaTrack("EXP01")], ["gachaForest","森",gachaTrack("EXP02")],
  ["gachaWaste","荒野",gachaTrack("EXP03")], ["gachaMountain","山岳",gachaTrack("EXP03")],
  ["gachaSnow","雪山",gachaTrack("EXP04")], ["gachaCave","洞窟",gachaTrack("EXP04")],
  ["gachaVolcano","火山",gachaTrack("EXP05")], ["gachaSea","海域",gachaTrack("EXP06")],
  ["gachaFaction","勢力戦",battleTrack],
  ["gachaFactionStrong","勢力強敵戦",bossTrack],
  ["gachaShrine","神域・道中",gachaTrack("SHR01")],
  ["gachaGuardian1","四神戦①（青龍・玄武）",gachaTrack("BOSS02_巨神の進撃")],
  ["gachaGuardian2","四神戦②（白虎・朱雀）",gachaTrack("BOSS04_紅蓮の激闘")],
  ["gachaFinal","最終決戦",gachaTrack("BOSS07_闇の竜王・絶望の対峙")]
];
function gachaBgmScene(region) {
  if(region==="神域")return "gachaShrine";
  const name = region === "山" ? "山岳" : region === "海辺" ? "海域" : region;
  return gachaBgmFields.find(([,label])=>label===name)?.[0] ?? "gachaHome";
}

function gachaEncounterBgmScene(encounter,shrine) {
  if(encounter.final)return "gachaFinal";
  if(!shrine && encounter.faction)return encounter.threat>0?"gachaFactionStrong":"gachaFaction";
  // 深度導入前の神域戦はすべて四神戦。
  if(!shrine || (encounter.shrineDepth??shrine.stages.length)!==shrine.stages.length)return null;
  if(shrine.id==="seiryu" || shrine.id==="genbu")return "gachaGuardian1";
  if(shrine.id==="byakko" || shrine.id==="suzaku")return "gachaGuardian2";
  return null;
}

const defaultSounds = {
  bgm: {
    ...Object.fromEntries(gachaBgmFields.map(([key,,track])=>[key,track])),
    title: "著作権フリーBGM 【たそがれて】ゲーム音楽   オープニングBGM.mp3",
    field: "古の世界地図.mp3",
    battle: battleTrack,
    boss: bossTrack,
    shrine: "戦闘用/天地砲哮.mp3"
  },
  se: {
    button: "se-confirm.mp3",
    invalid: "se-cancel.mp3",
    summonStart: "se-confirm.mp3",
    confirm: "se-confirm.mp3",
    cancel: "se-cancel.mp3",
    actionCancel: "se-cancel.mp3",
    equipmentChange: "se-change.mp3",
    open: "se-open.mp3",
    change: "se-change.mp3",
    namedWeapon: "se-confirm.mp3",
    damage: "se-damage.wav",
    gachaReveal: "se-gacha-reveal.wav",
    gachaRare: "se-gacha-rare.wav",
    fusionGather: "",
    fusionSuccess: ""
  }
};

const seLabels = {
  "se-confirm.mp3":"決定音","se-cancel.mp3":"戻る音","se-open.mp3":"開く音","se-change.mp3":"切り替え音",
  "se-damage.wav":"ダメージ音","se-gacha-reveal.wav":"召喚通常音","se-gacha-rare.wav":"召喚大当たり音",
  "se-invalid.wav":"操作不可音","se-summon-awaken.wav":"四神の覚醒"
};
function catalogEntries(kind,files) {
  return files.map(id => ({
    id, src:buildAudioPath(kind,id),
    label:seLabels[id] ?? id.match(/【(.+?)】/)?.[1] ?? id.split("/").at(-1).replace(/\.(mp3|wav|ogg|flac|m4a|aac|opus|webm)$/i,"")
  }));
}
const audioCatalog = Object.fromEntries(Object.entries(audioFiles).map(([kind,files])=>[kind,catalogEntries(kind,files)]));
const soundUrls = Object.fromEntries(Object.entries(audioCatalog).map(([kind, files]) => [
  kind, new Map(files.map(file => [file.id,file.src]))
]));
for (const key of Object.keys(defaultSounds.se)) {
  const id = officialSeDefaults.se?.[key];
  if (id === "" || soundUrls.se.has(id)) defaultSounds.se[key] = id;
}
const audioAssetMap = Object.fromEntries(Object.entries(defaultSounds).map(([kind, entries]) => [
  kind, Object.fromEntries(Object.entries(entries).map(([key,id]) => [key,soundUrls[kind].get(id)]))
]));

const AUDIO_STORAGE_KEY = "fantasy_strategy.audio_settings.v1";

// Pausing alone does not stop an HTML media element from buffering.
function releaseAudio(audio) {
  if (!audio) return;
  audio.pause();
  audio.removeAttribute("src");
  audio.load();
}

class GameAudioController {
  constructor() {
    this.bgmAudio = null;
    this.bgmScene = "title";
    this.bgmSceneOverrides = new Map();
    this.bgmRequested = false;
    this.preview = null;
    this.seCache = new Map();
    this.activeSe = new Set();
    this.explicitSeCount = 0;
    this.sounds = {bgm:{...defaultSounds.bgm},se:{...defaultSounds.se}};
    this.soundOverrides = {bgm:{},se:{}};
    this.soundNotes = new Map();
    this.masterVolume = 0.25;
    this.bgmVolume = 0.10;
    this.seVolume = 0.5;
    this.muted = false;
    this.loadVolumeSettings();
  }

  clampVolume(value, fallback) {
    const raw = Number.isFinite(value) ? value : Number(value);
    const safe = Number.isFinite(raw) ? raw : fallback;
    return Math.max(0, Math.min(1, safe));
  }

  applyAudioVolumes() {
    for (const se of this.activeSe) se.volume = this.masterVolume * this.seVolume;
    if (this.bgmAudio) {
      this.bgmAudio.volume = this.masterVolume * this.bgmVolume;
      this.bgmAudio.muted = this.muted;
    }
    if (this.preview) {
      this.preview.audio.volume = this.masterVolume * (this.preview.kind === "bgm" ? this.bgmVolume : this.seVolume);
      this.preview.audio.muted = this.muted;
    }
  }

  loadVolumeSettings() {
    try {
      const raw = globalThis.window?.localStorage?.getItem(AUDIO_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      this.masterVolume = this.clampVolume(parsed?.masterVolume, this.masterVolume);
      this.bgmVolume = this.clampVolume(parsed?.bgmVolume, this.bgmVolume);
      this.seVolume = this.clampVolume(parsed?.seVolume, this.seVolume);
      this.muted = parsed?.muted === true;
      for (const [kind, entries] of Object.entries(this.sounds)) {
        for (const key of Object.keys(entries)) {
          const id = parsed?.sounds?.[kind]?.[key];
          if (kind==="bgm"&&typeof id==="string") this.soundOverrides.bgm[key]=id;
          if (id === "" || soundUrls[kind].has(id)) {
            entries[key] = id;
            this.soundOverrides[kind][key] = id;
          }
        }
      }
      for (const [key,note] of Object.entries(parsed?.soundNotes ?? {})) {
        if (typeof note === "string" && note.trim()) this.soundNotes.set(key,note);
      }
    } catch {
      // no-op
    }
  }

  saveVolumeSettings() {
    try {
      globalThis.window?.localStorage?.setItem(AUDIO_STORAGE_KEY, JSON.stringify({
        masterVolume: this.masterVolume,
        bgmVolume: this.bgmVolume,
        seVolume: this.seVolume,
        muted: this.muted,
        sounds: this.soundOverrides,
        soundNotes: Object.fromEntries(this.soundNotes)
      }));
    } catch {
      // no-op
    }
  }

  async refreshBgmCatalog() {
    if (this.catalogRequest) return this.catalogRequest;
    this.catalogRequest = this.fetchBgmCatalog().finally(()=>{ this.catalogRequest=null; });
    return this.catalogRequest;
  }

  async fetchBgmCatalog() {
    try {
      const response=await fetch((import.meta.env?.BASE_URL || "/")+"config/v39-audio-catalog.json",{cache:"no-store"});
      if (!response.ok) return;
      const {bgm}=await response.json();
      if (!Array.isArray(bgm)||!bgm.every(id=>typeof id==="string"&&!id.split("/").includes(".."))) return;
      audioCatalog.bgm=catalogEntries("bgm",bgm);
      soundUrls.bgm=new Map(audioCatalog.bgm.map(file=>[file.id,file.src]));
      const previous=this.sounds.bgm[this.activeBgmScene];
      for (const [key,base] of Object.entries(defaultSounds.bgm)) {
        const id=this.soundOverrides.bgm[key];
        this.sounds.bgm[key]=id===""||soundUrls.bgm.has(id)?id:base;
      }
      if (previous!==this.sounds.bgm[this.activeBgmScene]) this.refreshBgm();
    } catch {
      // Offline clients retain the catalog embedded at build time.
    }
  }

  ensureBgm() {
    if (this.muted) return null;
    if (this.bgmAudio) return this.bgmAudio;
    const src = soundUrls.bgm.get(this.sounds.bgm[this.activeBgmScene]);
    if (!src) return null;
    const audio = new Audio(src);
    audio.loop = true;
    audio.preload = "auto";
    this.bgmAudio = audio;
    this.applyAudioVolumes();
    return audio;
  }

  async startDefaultBgm() {
    this.bgmRequested = true;
    if (this.muted || this.preview?.kind === "bgm") return false;
    const audio = this.ensureBgm();
    if (!audio) return false;
    if (!audio.paused) return true;
    try {
      await audio.play();
      return true;
    } catch {
      return false;
    }
  }

  get activeBgmScene() {
    return Array.from(this.bgmSceneOverrides.values()).at(-1) ?? this.bgmScene;
  }

  setBgmScene(scene) {
    if (scene === this.bgmScene || !Object.hasOwn(this.sounds.bgm,scene)) return;
    const previous = this.activeBgmScene;
    this.bgmScene = scene;
    if (previous !== this.activeBgmScene) this.refreshBgm();
  }

  overrideBgmScene(scene) {
    const key = Symbol(scene);
    const previous = this.activeBgmScene;
    if (Object.hasOwn(this.sounds.bgm,scene)) this.bgmSceneOverrides.set(key,scene);
    if (this.sounds.bgm[previous] !== this.sounds.bgm[this.activeBgmScene]) this.refreshBgm();
    return () => {
      const current = this.activeBgmScene;
      if (this.bgmSceneOverrides.delete(key) && this.sounds.bgm[current] !== this.sounds.bgm[this.activeBgmScene]) this.refreshBgm();
    };
  }

  refreshBgm() {
    releaseAudio(this.bgmAudio);
    this.bgmAudio = null;
    if (this.bgmRequested && !this.muted) void this.startDefaultBgm();
  }

  stopBgm() {
    if (!this.bgmAudio) return;
    this.bgmAudio.pause();
    this.bgmAudio.currentTime = 0;
  }

  getSeAudio(key) {
    if (this.muted) return null;
    const src = soundUrls.se.get(this.sounds.se[key]);
    if (!src) return null;
    let base = this.seCache.get(src);
    if (!base) {
      base = new Audio(src);
      base.preload = "auto";
      base.volume = this.masterVolume * this.seVolume;
      this.seCache.set(src, base);
    }
    return base;
  }

  playSe(key, {fallback = false} = {}) {
    const sound = key === "select" ? "change" : key;
    if (!Object.hasOwn(this.sounds.se,sound)) return;
    if (!fallback) this.explicitSeCount++;
    const volume = this.masterVolume * this.seVolume;
    if (this.muted || volume <= 0) return;
    const base = this.getSeAudio(sound);
    if (!base) return;
    const se = base.cloneNode(true);
    const release = () => {
      this.activeSe.delete(se);
      se.removeEventListener("ended", release);
      se.removeEventListener("error", release);
    };
    se.volume = volume;
    se.addEventListener("ended", release);
    se.addEventListener("error", release);
    this.activeSe.add(se);
    try {
      Promise.resolve(se.play()).catch(release);
    } catch {
      release();
    }
  }

  getSoundSelection(kind,key) {
    return this.sounds[kind]?.[key] ?? "";
  }

  getSeAssignmentSnapshot() {
    return {se:{...this.sounds.se}};
  }

  resetSeAssignments() {
    this.sounds.se = {...defaultSounds.se};
    this.soundOverrides.se = {};
    this.saveVolumeSettings();
  }

  setSoundSelection(kind,key,id) {
    if (!Object.hasOwn(this.sounds,kind) || !Object.hasOwn(this.sounds[kind],key)
      || id !== "" && !soundUrls[kind].has(id) || this.sounds[kind][key] === id) return;
    this.sounds[kind][key] = id;
    this.soundOverrides[kind][key] = id;
    this.saveVolumeSettings();
    if (kind === "bgm" && key === this.activeBgmScene) this.refreshBgm();
  }

  getSoundNote(kind,id) {
    return this.soundNotes.get(`${kind}:${id}`) ?? "";
  }

  setSoundNote(kind,id,note) {
    if (!soundUrls[kind]?.has(id)) return;
    const key = `${kind}:${id}`;
    if (note.trim()) this.soundNotes.set(key,note);
    else this.soundNotes.delete(key);
    this.saveVolumeSettings();
  }

  async previewSound(kind,id) {
    const src = soundUrls[kind]?.get(id);
    if (this.muted || !src) return false;
    this.stopPreview({resumeBgm:kind !== "bgm"});
    if (kind === "bgm") this.bgmAudio?.pause();
    const audio = new Audio(src);
    const preview = {kind,audio};
    this.preview = preview;
    this.applyAudioVolumes();
    const finish = () => {
      if (this.preview === preview) this.stopPreview();
    };
    audio.addEventListener("ended",finish,{once:true});
    audio.addEventListener("error",finish,{once:true});
    try {
      await audio.play();
      return true;
    } catch {
      finish();
      return false;
    }
  }

  stopPreview({resumeBgm = true} = {}) {
    const preview = this.preview;
    if (!preview) return;
    this.preview = null;
    releaseAudio(preview.audio);
    if (resumeBgm && preview.kind === "bgm" && this.bgmRequested) void this.startDefaultBgm();
  }

  setMasterVolume(value) {
    this.masterVolume = this.clampVolume(value, this.masterVolume);
    this.applyAudioVolumes();
    this.saveVolumeSettings();
  }

  setBgmVolume(value) {
    this.bgmVolume = this.clampVolume(value, this.bgmVolume);
    this.applyAudioVolumes();
    this.saveVolumeSettings();
  }

  setSeVolume(value) {
    this.seVolume = this.clampVolume(value, this.seVolume);
    this.applyAudioVolumes();
    this.saveVolumeSettings();
  }

  setMuted(value) {
    const muted = value === true;
    if (this.muted === muted) return;
    this.muted = muted;
    if (muted) {
      this.stopPreview({resumeBgm:false});
      releaseAudio(this.bgmAudio);
      this.bgmAudio = null;
      for (const se of this.activeSe) releaseAudio(se);
      this.activeSe.clear();
      for (const se of this.seCache.values()) releaseAudio(se);
      this.seCache.clear();
    } else if (this.bgmRequested) {
      void this.startDefaultBgm();
    }
    this.saveVolumeSettings();
  }

  getVolumeSettings() {
    return {
      masterVolume: this.masterVolume,
      bgmVolume: this.bgmVolume,
      seVolume: this.seVolume,
      muted: this.muted
    };
  }
}

let sharedController = null;

function getGameAudioController() {
  if (!sharedController) {
    sharedController = new GameAudioController();
  }
  return sharedController;
}

function getButtonSound(button) {
  const assigned = button.dataset.audioSe;
  if (assigned === "off") return null;
  if (button.matches('[aria-disabled="true"]')) return "invalid";
  if (Object.hasOwn(audioAssetMap.se, assigned)) return assigned;
  if (button.matches("summary")) return button.parentElement.open ? "cancel" : "open";
  const label = (button.getAttribute("aria-label") || button.textContent).trim();
  const action = button.dataset.v39ItemListAction;
  if (action === "cancel" || /^(?:キャンセル|取消|取り消し|取り消す)/.test(label)) return "actionCancel";
  if (button.matches(".close,[data-close],[data-summon-close]") ||
      /^(戻る|閉じる|一覧に戻る|[×✕]$)/.test(label) ||
      ["back", "close"].includes(action)) return "cancel";
  if (button.hasAttribute("aria-haspopup") || action === "open" ||
      button.matches(".v39-gacha-base-actions > button,[data-v39-start-monster-catalog]") || /(?:を開く|を見る)$/.test(label)) return "open";
  if (button.matches('[role="tab"],[aria-pressed]') || /切り替え/.test(label)) return "change";
  if (button.matches('[type="submit"]') || /(?:確定|決定|開始|実行|合成する|召喚する|進化する|保存する|はい)$/.test(label)) return "confirm";
  return "button";
}

function bindGameAudioInteractions() {
  const audio = getGameAudioController();
  void audio.refreshBgmCatalog();
  const timers = new Set();
  const playTitle = () => audio.setBgmScene("title");
  const playField = () => audio.setBgmScene("field");
  const playTestField = () => {
    if (audio.bgmScene === "field" || !window.isV39TestMode?.()
      || document.getElementById("v39-play-mode-select")?.classList.contains("open")) return;
    const faction = window.getV39ActiveFactionState?.();
    const placed = faction?.settlements?.some(base => base.placed) || faction?.village?.placed;
    const deployed = faction?.units?.some(unit => Number.isInteger(unit.x) && unit.x >= 0
      && Number.isInteger(unit.y) && unit.y >= 0);
    if (placed || deployed) playField();
  };
  const sceneEvents = [
    ["v39:play-mode-opened",playTitle],
    ["v39:play-mode-closed",playTestField],
    ["v39:initial-placement-complete",playField],
    ["v39:multiplayer-game-started",playField],
    ["v39:save-loaded",playField],
    ["v39:game-state-changed",playTestField]
  ];
  const onInteraction = event => {
    if (!event.isTrusted) return;
    void audio.startDefaultBgm();
    if (event.type !== "click") return;
    const button = event.target?.closest?.('button, [role="button"], [role="tab"], .summon-menu > summary');
    if (!button || button.matches(":disabled") || button.closest("[inert]") || button.parentElement?.closest('[aria-disabled="true"]')) return;
    const sound = getButtonSound(button);
    if (!sound) return;
    // Start the awakening on the first user gesture, in sync with the frame flash.
    if (sound === "summonStart") {
      audio.playSe(sound);
      return;
    }
    const explicitSeCount = audio.explicitSeCount;
    // Give existing action handlers time to play their own sound.
    const timer = window.setTimeout(() => {
      timers.delete(timer);
      if (audio.explicitSeCount === explicitSeCount) audio.playSe(sound, {fallback:true});
    }, 0);
    timers.add(timer);
  };
  document.addEventListener("click", onInteraction, true);
  document.addEventListener("keydown", onInteraction, true);
  for (const [event,handler] of sceneEvents) window.addEventListener(event,handler);
  playTestField();
  return () => {
    document.removeEventListener("click", onInteraction, true);
    document.removeEventListener("keydown", onInteraction, true);
    for (const [event,handler] of sceneEvents) window.removeEventListener(event,handler);
    for (const timer of timers) window.clearTimeout(timer);
    audio.stopPreview({resumeBgm:false});
    audio.stopBgm();
  };
}

export {
  gachaBgmFields,
  gachaBgmScene,
  gachaEncounterBgmScene,
  audioAssetMap,
  audioCatalog,
  bindGameAudioInteractions,
  getGameAudioController
};
