<script setup>
import BaseModal from "./BaseModal.vue";
import V39SelectionDetailPanel from "./V39SelectionDetailPanel.vue";
import {renderV39ScreenIcon} from "../v39/ui/v39-screen-icons.js";
import "../v39/ui/v39-screen-layout.css";

defineProps({
  show:Boolean, title:String, subtitle:String, listLabel:String, categoryLabel:String,
  categories:Array, category:String, rows:Array, selectedId:String, selected:Object, detail:Object,
  preview:Object, activeDetailTab:String, skillTitle:String, emptyText:String, backLabel:String, confirmLabel:String,
  compactPreview:Boolean,
  categoryAttribute:{type:String,default:"data-v39-list2-category"},
  rowAttribute:{type:String,default:"data-v39-list2-option"},
  confirmAttribute:{type:String,default:"data-v39-list2-confirm"}
});
defineEmits(["close", "back", "category", "select", "detail-tab", "confirm"]);
</script>

<template>
  <base-modal :show="show" :title="title" :subtitle="subtitle" :wide="true"
    :close-on-backdrop="false" variant="v39" compact-header @close="$emit('close')">
    <div class="class-screen-layout v39-item-list-screen-2" :class="{ 'no-categories':!categories.length }">
      <section v-if="categories.length" class="class-category-pane">
        <nav class="class-category-tabs" role="tablist" :aria-label="categoryLabel">
          <button v-for="value in categories" :key="value" type="button" role="tab"
            :aria-selected="category === value" :class="{ active:category === value }"
            v-bind="{ [categoryAttribute]:value }" @click="$emit('category',value)">
            <strong>{{ value }}</strong>
          </button>
        </nav>
      </section>

      <section v-if="categories.length || rows.length" class="class-main-pane v39-two-panes">
        <aside class="class-list" aria-label="候補一覧">
          <div class="class-list-head"><span>{{ listLabel || '候補一覧' }}</span><small>{{ rows.length }}件</small></div>
          <button v-for="row in rows" :key="row.id" type="button" class="class-item"
            :class="{ active:selectedId === row.id }" :aria-pressed="selectedId === row.id"
            v-bind="{ [rowAttribute]:row.id }" @click="$emit('select',row.id)">
            <span class="class-item-main">
              <img v-if="row.icon" :src="row.icon" alt="" class="class-item-icon" />
              <span v-else class="class-item-icon-fallback" aria-hidden="true">{{ row.label.slice(0,1) }}</span>
              <span class="class-item-name">{{ row.label }}<small v-if="row.unavailable">未達</small></span>
            </span>
          </button>
          <p v-if="!rows.length" class="class-empty">{{ emptyText || 'この分類に候補がありません。' }}</p>
        </aside>

        <section v-if="selected" class="class-detail" aria-label="選択中の候補の詳細">
          <header class="class-title">
            <div class="class-title-main" :class="{ 'has-preview':preview }">
              <section v-if="preview" class="class-preview-frame" :class="{ compact:compactPreview }" :aria-label="preview.label">
                <div class="class-preview-inner">
                  <div v-if="preview.style" class="class-preview-sprite" :style="preview.style" role="img" :aria-label="preview.label" />
                  <img v-else-if="preview.src" :src="preview.src" :alt="preview.label" class="class-preview-image" />
                  <div v-else class="class-preview-empty" :title="preview.fallback">画像未設定</div>
                </div>
              </section>
              <div class="class-title-copy">
                <h3>{{ selected.label }}</h3>
                <div v-if="selected.type" class="class-title-sub">{{ selected.type }}</div>
                <strong v-if="selected.unavailable" class="class-unavailable">取得条件未達</strong>
              </div>
            </div>
            <p v-if="selected.requirement" class="class-text">取得条件 {{ selected.requirement }}</p>
            <p v-for="reason in selected.reasons" :key="reason" class="class-text">{{ reason }}</p>
            <details v-if="selected.description" class="class-description">
              <summary>詳細説明</summary><p class="class-text">{{ selected.description }}</p>
            </details>
          </header>
          <v39-selection-detail-panel v-bind="detail" :active-tab="activeDetailTab" :skill-title="skillTitle"
            @update:active-tab="$emit('detail-tab',$event)" />
        </section>
        <section v-else class="class-detail class-detail-empty"><strong>候補を選択してください</strong></section>
      </section>
      <p v-else class="class-empty">{{ emptyText }}</p>

      <footer class="class-detail-footer">
        <slot v-if="selected" name="before-actions" />
        <div class="class-actions">
          <button type="button" class="secondary" @click="backLabel ? $emit('back') : $emit('close')">
            <span aria-hidden="true" v-html="renderV39ScreenIcon('戻る')" />{{ backLabel || '戻る' }}
          </button>
          <button type="button" v-bind="{ [confirmAttribute]:'' }" :disabled="!selected || selected.unavailable"
            @click="$emit('confirm')">{{ confirmLabel }}</button>
        </div>
      </footer>
    </div>
  </base-modal>
</template>

<style scoped>
.class-screen-layout {
  min-width:0; min-height:0; height:100%; display:grid;
  grid-template-rows:auto minmax(0,1fr) auto; gap:6px; overflow:hidden;
}
.class-screen-layout.no-categories { grid-template-rows:minmax(0,1fr) auto; }
.class-category-pane {
  min-width:0; min-height:0; padding:3px; border:1px solid var(--picker-line);
  border-radius:6px; background:#0d181c; overflow:hidden;
}
.class-category-tabs {
  display:flex; gap:4px; min-width:0; overflow-x:auto; overscroll-behavior-x:contain;
}
.class-category-tabs button {
  flex:1 0 auto; min-height:34px; display:grid; place-items:center; padding:4px 8px;
  border:1px solid #385159; border-radius:6px; background:#122126; color:#dfe9e8;
  font-size:var(--font-compact); white-space:nowrap; cursor:pointer;
}
.class-category-tabs button.active { border-color:var(--picker-active); background:var(--picker-active-bg); color:#f4fbfa; }
.class-main-pane { min-width:0; min-height:0; overflow:hidden; }
.class-list {
  box-sizing:border-box; display:grid; grid-auto-rows:max-content; align-content:start; gap:4px;
  padding:5px; border:1px solid var(--picker-line); border-radius:6px; background:#0d181c;
}
.class-list-head {
  display:flex; align-items:center; justify-content:space-between; gap:4px;
  min-width:0; padding:2px 3px; color:var(--picker-muted); font-size:var(--font-compact); font-weight:800;
}
.class-list-head span { min-width:0; overflow-wrap:anywhere; }
.class-list-head small { flex:0 0 auto; }
.class-item {
  box-sizing:border-box; width:100%; min-width:0; min-height:40px; display:flex; align-items:center;
  gap:6px; padding:4px 6px; border:1px solid #30464d; border-radius:6px; background:#122126;
  color:#dce7e6; font-size:var(--font-body); font-weight:700; text-align:left; cursor:pointer;
}
.class-item:hover { border-color:#4f7580; background:#162a30; }
.class-item.active { border-color:var(--picker-active); background:var(--picker-active-bg); color:#f3fbfa; }
.class-item-main { display:flex; align-items:center; gap:6px; min-width:0; width:100%; }
.class-item-name { min-width:0; white-space:normal; overflow-wrap:anywhere; line-height:1.2; }
.class-item-name small { display:block; color:#e3c295; font-size:var(--font-compact); }
.class-item-icon,.class-item-icon-fallback {
  width:32px; height:32px; flex:0 0 auto; border:1px solid #45616a; border-radius:5px; background:#17282e;
}
.class-item-icon { object-fit:cover; }
.class-item-icon-fallback {
  display:grid; place-items:center; color:#9ce8f1; font-size:var(--font-size-16); font-weight:900;
}
.class-detail {
  box-sizing:border-box; display:grid; grid-template-rows:minmax(0,auto) minmax(0,1fr); gap:5px; padding:5px;
  min-width:0; min-height:0; overflow:hidden; border:1px solid var(--picker-line); border-radius:6px;
  background:linear-gradient(180deg,#101d22,#0c171b);
}
.class-title { min-width:0; min-height:0; max-height:min(20dvh,112px); overflow:auto; overscroll-behavior:contain; }
@media (max-height:620px) and (orientation:portrait) {
  .class-detail { grid-template-rows:minmax(0,2fr) minmax(0,3fr); }
}
.class-title-main { display:grid; grid-template-columns:minmax(0,1fr); align-items:center; gap:6px; }
.class-title-main.has-preview { grid-template-columns:auto minmax(0,1fr); }
.class-title-copy { min-width:0; }
.class-title h3 { margin:0; color:var(--picker-text); font-size:var(--font-body,14px); line-height:1.2; overflow-wrap:anywhere; }
.class-title-sub { margin-top:2px; color:#90dce7; font-size:var(--font-compact); overflow-wrap:anywhere; }
.class-unavailable { display:block; color:#f0bd9a; font-size:var(--font-compact); }
.class-text { margin:3px 0; color:var(--picker-muted); font-size:var(--font-compact); line-height:1.35; overflow-wrap:anywhere; white-space:pre-line; }
.class-description { color:var(--picker-muted); font-size:var(--font-compact); }
.class-description summary { cursor:pointer; min-height:24px; padding-block:3px; }
.class-preview-frame { display:grid; place-items:center; min-width:0; border:1px solid var(--picker-line); border-radius:5px; background:#091216; }
.class-preview-inner { display:grid; place-items:center; overflow:hidden; }
.class-preview-sprite,.class-preview-image { width:80px; height:80px; max-width:100%; max-height:100%; }
.class-preview-frame.compact .class-preview-sprite,.class-preview-frame.compact .class-preview-image { width:56px; height:56px; }
.class-preview-image { object-fit:contain; }
.class-preview-empty { width:56px; min-height:40px; display:grid; place-items:center; text-align:center; color:var(--picker-muted); font-size:var(--font-compact); overflow-wrap:anywhere; }
.class-detail-empty { grid-template-rows:1fr; place-content:center; text-align:center; color:var(--picker-muted); }
.class-empty { margin:0; padding:8px; border:1px dashed #3d5961; border-radius:6px; background:#0e1a1e; color:var(--picker-muted); font-size:var(--font-secondary); overflow:auto; }
.class-detail-footer { min-width:0; display:grid; gap:3px; }
.class-actions { display:flex; align-items:center; justify-content:space-between; gap:6px; }
.class-actions button {
  display:flex; align-items:center; justify-content:center; gap:4px; flex:1 1 0; min-width:0; min-height:38px;
  padding:4px 8px; border:1px solid var(--picker-active); border-radius:6px; background:#1a4b55;
  color:#f2fbfa; font-size:var(--font-secondary); font-weight:900; overflow-wrap:anywhere; cursor:pointer;
}
.class-actions button.secondary { border-color:#42585f; background:#132126; color:#dce7e6; }
.class-actions button:disabled { opacity:.55; cursor:default; }
.class-actions button:hover:not(:disabled) { background:#205964; }
.class-actions button:focus-visible,.class-item:focus-visible,.class-category-tabs button:focus-visible {
  outline:2px dashed #fff; outline-offset:-3px;
}
@media (min-width:780px) and (orientation:landscape) {
  .class-main-pane { grid-template-columns:minmax(0,2fr) minmax(0,3fr); }
}
</style>

