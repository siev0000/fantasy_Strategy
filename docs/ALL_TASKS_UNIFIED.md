# 実装ロードマップ / 設計バックログ

Codexは実装・調査・検証のタスクをここに追記する。対応する Issue があればリンクする。ChatGPTで相談中の案や引き渡し待ちの依頼は [ChatGPTからの相談・タスク候補](tasks/CHATGPT_TASKS.md) に置く。ユーザーが実装範囲を承認した案件は、既存の記録を確認してから、こちらの該当項目または Issue に結び付ける。

- [x] **耐性の重複を最大値に統一**。同じ耐性は最大100、0は付与なし。通常戦闘・召喚バトル、装備・パッシブ・一時効果・都市効果に適用し、旧召喚セーブは読み込み時に再計算する。
- [x] **種族・クラス由来の物理軽減の重複を最大値に統一（2026-12-14）**。複数のクラス由来の物理軽減を種族分と比較し、最大値を基礎値に採用する。 <!-- update-history: 仕様変更 -->


## 分割タスクの参照（2026-12-16）

大きなタスク本文は同じ `docs/` の `ALL_TASKS_UNIFIED_*.md` に分割した。旧見出しは互換入口で、リンク先の同名見出しが本文・追記先。未移動の項目は本ファイルが正本。分割先は完了・中止・履歴扱いではない。既存項目の更新は本文側で行い、入口に複製しない。新規案件は該当分野に記録し、対応Issueへリンクする。`<!-- task-detail: FILE -->` の管理行は更新履歴生成と検索の順序を定めるので削除・重複させない。旧行番号リンクは整理前のコミットを参照する。

## タイトル画面の更新情報

掲載対象は、実装完了済みの既存タスク行（`[x]`）の太字見出し末尾に実装日を `（YYYY-MM-DD）` で記載し、行末に分類タグを付ける。記法は `AGENTS.md` を参照。見出しがゲーム内の説明となるためプレイヤー向けに記載する。タグなし・未完了は掲載しない。ネストされた完了行も対象。新規・変更した完了行には分類タグまたは `<!-- update-history-skip: 理由 -->` を明記する。既存の未変更行は対象外。生成JSONは手編集しない。

- [x] **タイトル画面に更新情報を追加（2026-12-14）**。`v39-play-mode-select.js`、`v39-update-history.js`、共通タイトルダイアログ、`config/v39-update-history.json`、`AGENTS.md`。初期履歴は12/11以降の主要完了記録。2026-12-14ユーザー承認により本書を編集原本とし、分類タグ付き完了項目からVite起動・ビルド時にJSONを生成する。承認内容は [ChatGPTタスク](tasks/CHATGPT_TASKS.md#タイトル画面の更新情報2026-12-14-承認実装反映) 参照。 <!-- update-history: 機能追加 -->
- [ ] **検証**：`npm run check:update-history`、`npm run build:front`、`npm run check:docs`、ユーザー実画面確認（開閉・スクロール・元画面保持・既存開始操作）。Codexローカルの未push差分は未確認。 **2026-12-14 再照合：検証待ち**（確認HEAD `9cafa59`）。L11に実装記録あり。現行HEADの check:update-history・build:front・check:docs および実画面は今回未確認。

## ソース共通化

- [x] **エフェクト設定・画像検索とマップ寸法の共通化（2026-12-22）**。設定の単体取得、保存・書き出し、魔獣と妖怪の枠検索、反転指定の取得を整理。移動探索の重複計算を削減。[共通処理の参照先](development/V39_MODULE_STRUCTURE.md#共通処理の参照先)を更新。 <!-- update-history-skip: 既存仕様の内部整理 -->
- [x] **通常戦闘と召喚バトルの詠唱判定・時限効果の共通化（2026-12-22）**。能力値と占有マスの重複計算を削減。[実装の参照先](development/V39_MODULE_STRUCTURE.md#通常戦闘と召喚バトルで修正する場所)を整理し、ガチャの完了記録を分離。 <!-- update-history-skip: 既存仕様の内部整理と文書整理 -->
- [x] 仕様概要・合体ルール・引き継ぎの古い進捗記述を整理し、共通処理の参照先を開発資料に記載。
- [x] 戦闘・AI・経済など38か所の数値変換を `toFiniteNumber` に統合。
- [x] 地形生成の海岸処理、フィールド描画・移動・戦闘演出の座標とシーン取得、画像名の照合、各画面のHTMLエスケープを共通化。未参照のローカル関数とインポートを整理。40シードの地形生成結果、六角形座標、画像名と表示文字の変換を旧実装と比較。

<!-- task-detail: ALL_TASKS_UNIFIED_GACHA.md -->
<!-- task-detail: ALL_TASKS_UNIFIED_GACHA_COMPLETED.md -->

## ガチャバトル

[進行中・確認待ち](ALL_TASKS_UNIFIED_GACHA.md) ／ [完了記録](ALL_TASKS_UNIFIED_GACHA_COMPLETED.md)

#### ガチャUI追加修正（2026-12-10 コード反映・実画面確認待ち）

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_GACHA.md)。

#### ガチャ画面のアイコンと操作導線（2026-12-11 実装済み・画面確認待ち）

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_GACHA.md)。

#### ガチャバトルUI改善 第1工程：データ保護・進行管理（2026-12-11 Codex実装依頼）

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_GACHA.md)。

#### ガチャUI再設計の採用版反映（2026-12-11）

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_GACHA.md)。

### 地域探索版の残タスク（2026-12-08）

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_GACHA.md)。

<!-- task-detail: ALL_TASKS_UNIFIED_CS.md -->

## CS威力計算移行・取り込みバッチ（2026-11-28）

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_CS.md)。

<!-- task-detail: ALL_TASKS_UNIFIED_RECENT.md -->

## ユーザー確認用：途中の機能と実装済みの確認待ち（2026-11-20）

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_RECENT.md)。

### スパイ・諜報（実装済み・操作確認待ち）

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_RECENT.md)。

### 実装記録があり、確認結果だけを記入する項目

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_RECENT.md)。

### 古い未チェック行と後続作業が混在する項目

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_RECENT.md)。

## ネームド武器・ネームドキャラ（2026-11-21）

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_RECENT.md)。

## 音設定

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_RECENT.md)。

## 出現敵の画像参照

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_RECENT.md)。

## 魔法別エフェクト設定

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_RECENT.md)。

## フィールド最適化と共通処理・スキルの装備条件（2026-11-20）

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_RECENT.md)。

## 汎用モーダル候補の整理（2026-11-19）

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_RECENT.md)。

## GitHub Issue と照合する残タスク（2026-11-18）

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_RECENT.md)。

## モンスター画像・獲得画面・合成レシピ（2026-11-17）

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_RECENT.md)。

## UI255: 初期種族・配置間隔

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_RECENT.md)。

## クラス更新後の敵出現整合（2026-11-03）

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_RECENT.md)。

## UI236: フェーズと予約計画

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_RECENT.md)。

## 携帯食料の後続（UI227）

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_RECENT.md)。

## 怯みAPダメージ・体幹転倒（2026-11-16再確認：基礎機能は暫定実装・残件あり）

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_RECENT.md)。

### 基礎コード接続を確認

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_RECENT.md)。

### 引き続き未完了・未確認

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_RECENT.md)。

## 威力連動エフェクト・地形破壊・瓦礫撤去（2026-10-27追加）

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_RECENT.md)。

## 自然災害の追加・気候連動・威力調整（2026-10-27追加）

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_RECENT.md)。

## 拠点生産・特産品（UI206）

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_RECENT.md)。

## ユニット実績（UI201）

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_RECENT.md)。

## 魔族の資源消費による上位種化（検討中）

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_RECENT.md)。

## NPCの研究表示・上位資源の確保（追加タスク）

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_RECENT.md)。

## 2026-10-23 文書整理

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_RECENT.md)。

## 2026-10-23 Issue #28 施設接続

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_RECENT.md)。

## 2026-10-20 採用済みの次工程

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_RECENT.md)。

## 直近: モンスター合体（2026-10-16）

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_RECENT.md)。

<!-- task-detail: ALL_TASKS_UNIFIED_QUEUE.md -->

## 0. 状態の意味

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_QUEUE.md)。

### 0-1. 実装完走方針

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_QUEUE.md)。

### 0-2. 直近実装キュー（この順で着手）

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_QUEUE.md)。

#### 2026-10-15 UIの分散・更新負荷（新機能より優先）

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_QUEUE.md)。

#### 2026-10-15 イベントシートを実行へつなぐ工程

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_QUEUE.md)。

#### 2026-10-12 研究数値効果の接続

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_QUEUE.md)。

#### 2026-10-12 部隊支援クラス（暫定接続済み、原本転記は未完了）

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_QUEUE.md)。

#### 2026-10-12 道具ストック・薬草改良（暫定接続済み、原本転記は未完了）

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_QUEUE.md)。

#### 2026-10-03 データ更新後の優先確認

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_QUEUE.md)。

#### 2026-10-09 非戦闘EXPの付与接続

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_QUEUE.md)。

#### 1. 勝利対象土地の最低限ワールド基盤

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_QUEUE.md)。

#### 2. NPC勢力を通常勢力として追加

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_QUEUE.md)。

#### 3. 最小Botループ

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_QUEUE.md)。

#### 4. Botの二択を実行

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_QUEUE.md)。

#### 5. 共通勝利判定とBot長期テスト

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_QUEUE.md)。

#### 6. 一般村シミュレーション

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_QUEUE.md)。

#### 7. 一般村イベント本実装

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_QUEUE.md)。

### 随時作業

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_QUEUE.md)。

## 1. 現在成立しているゲームループ

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_QUEUE.md)。

<!-- task-detail: ALL_TASKS_UNIFIED_PHASE_0_A.md -->

# Phase 0: 全般棚卸しと現行画面の安定化

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_0_A.md)。

## 0-1. v39画面への機能統合確認

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_0_A.md)。

### 完了条件

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_0_A.md)。

## 0-2. ゲーム状態の正本統一

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_0_A.md)。

### 完了条件

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_0_A.md)。

## 0-3. データ検証と仕様の一元化

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_0_A.md)。

### 完了条件

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_0_A.md)。

# Phase A: 現行ゲームループの完成度を上げる

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_0_A.md)。

## A-1. フィールド直接戦闘の本統合

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_0_A.md)。

### 完了条件

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_0_A.md)。

## A-2. 索敵・調査・接敵処理の整理

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_0_A.md)。

### 確認・調整項目

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_0_A.md)。

## A-3. 地形能力ボーナス

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_0_A.md)。

### 完了条件

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_0_A.md)。

## A-4. 装備システムの完成

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_0_A.md)。

### 完了条件

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_0_A.md)。

## A-5. 陣地・領土ルールの完成

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_0_A.md)。

### 現在確認できる範囲

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_0_A.md)。

### 残タスク

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_0_A.md)。

## A-6. 索敵・Fog of Warの完成

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_0_A.md)。

### 現在確認できる範囲

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_0_A.md)。

### 残タスク

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_0_A.md)。

## A-7. 火山・噴火・溶岩のゲームルール完成

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_0_A.md)。

### 仕様確定

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_0_A.md)。

### ゲームへの影響

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_0_A.md)。

### 状態・UI・検証

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_0_A.md)。

## A-8. AP・スキル・攻撃処理の統一

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_0_A.md)。

### 完了条件

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_0_A.md)。

## A-9. 近接反撃

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_0_A.md)。

### 完了条件

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_0_A.md)。

## A-10. 死亡・死体回収・蘇生

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_0_A.md)。

### 完了条件

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_0_A.md)。

## A-11. ターン処理と時間処理の統一

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_0_A.md)。

### 正式ターン構成

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_0_A.md)。

### 完了条件

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_0_A.md)。

### 後続タスク: ターン終了時の予約行動一括解決

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_0_A.md)。

### 未確定

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_0_A.md)。

<!-- task-detail: ALL_TASKS_UNIFIED_PHASE_B_G.md -->

# Phase B: 都市・研究・内政の拡張

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

## B-1. 研究取得処理

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

### 完了条件

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

### 注意

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

## B-2. 都市施設の拡張

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

### 候補

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

### 完了条件

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

## B-3. 都市規模と専門化

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

### 今後

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

## B-3a. 複数拠点・拠点別人口と拠点管理

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

### 確定方針

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

### 状態構造とセーブ

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

### 下段「拠点」UI

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

### 拠点規模・HP・表示

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

### 領土修復との連携

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

## B-4. 不満度・治安・幸福度

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

### 決めること

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

# Phase C: フィールド世界の拡張

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

## C-1. 一般村

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

### 主な実装候補

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

## C-2. 放浪者

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

## C-3. 探索イベント / レア資源

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

## C-4. フィールド自然発生 / 災害

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

### アンデッド自然発生

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

### 災害発生

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

# Phase D: 外交・国家システム

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

## D-1. 国家方針

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

## D-2. 外交

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

# Phase E: AI / マルチプレイ

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

## E-1. 敵勢力AI

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

### モンスター戦闘AIの残タスク

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

### 巣経済・食料不足探索AI

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

## E-1B. NPC国家AI / Bot戦

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

### 確定方針

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

### 当面の最小Botループ

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

### 実装タスク

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

### 未確定

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

## E-2. ワールドマップのマルチプレイ

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

# Phase F: 勝利条件 / 後続・保留システム

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

### 2026-10-11 実装状況

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

# Phase G: 品質・性能・運用

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

## G-1. 自動テスト

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

## G-2. 性能とメモリ

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

## G-3. UI一貫性と操作性

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_PHASE_B_G.md)。

<!-- task-detail: ALL_TASKS_UNIFIED_ROADMAP.md -->

# 現在の推奨実装順

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_ROADMAP.md)。

## 随時作業: 敵・ユニット画像 / 出現敵データ整理

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_ROADMAP.md)。

## 1. 勝利対象土地の最低限のワールド基盤

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_ROADMAP.md)。

## 2. NPC勢力を通常勢力として追加できるようにする

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_ROADMAP.md)。

## 3. 最小Botループを実装する

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_ROADMAP.md)。

## 4. Botの二つの目的を実行可能にする

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_ROADMAP.md)。

### 他勢力を倒す

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_ROADMAP.md)。

### 勝利対象土地を確保する

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_ROADMAP.md)。

## 5. 共通勝利判定とBot長期テスト

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_ROADMAP.md)。

## 6. 一般村シミュレーションを完成させる

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_ROADMAP.md)。

## 7. 一般村イベントエンジンを本実装

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_ROADMAP.md)。

## 8. 残りの世界・国家システム

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_ROADMAP.md)。

## 9. マルチプレイ・性能・UI仕上げ

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_ROADMAP.md)。

# 仕様を決め直す必要がある項目

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_ROADMAP.md)。

# ドキュメント運用

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_ROADMAP.md)。

## 2026-10-02 追加: 備蓄表示・領土外採取・船着き場

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_ROADMAP.md)。

## 洞窟マップ（2026-10-04）

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_ROADMAP.md)。

### 2026-10-07 追加: 洞窟の敵出現・隊列移動

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_ROADMAP.md)。

### 2026-10-08 洞窟生成・索敵

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_ROADMAP.md)。

### 2026-10-07 追加: 洞窟の高度・立体化（後回し）

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_ROADMAP.md)。

## 運用ルール

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_ROADMAP.md)。

### 2026-10-13 部隊編制・地上追従移動

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_ROADMAP.md)。

### 2026-10-13 追加仕様の実装状況

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_ROADMAP.md)。

### 2026-10-13 死体配置の自然発生テスト

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_ROADMAP.md)。

### 2026-10-13 部隊条件パッシブ・育成上位クラス

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_ROADMAP.md)。

### 2026-10-14 召喚・呼集

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_ROADMAP.md)。

### 2026-10-14 追加対応

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_ROADMAP.md)。

### 2026-10-14 呼集の部隊加入

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_ROADMAP.md)。

### 2026-10-21 UI53 村UIの現行整理

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_ROADMAP.md)。

### 2026-11-17 ゴーレム合体・召喚体組み込み（仕様決定／実装未確認）

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_ROADMAP.md)。

### パイロットクラスとゴーレム搭乗

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_ROADMAP.md)。

<!-- task-detail: ALL_TASKS_UNIFIED_ISSUES.md -->

## GitHub Issue一覧（Codex参照用・2026-11-18）

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_ISSUES.md)。

### 旧資料移植済みCSの一括修正・未登録クラス管理（2026-12-09）

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_ISSUES.md)。

#### クラス別修正チェックリスト（初回スナップショット）

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_ISSUES.md)。

#### 新規設計待ちクラス（52件、先に移植修正）

詳細・追記先：[同名見出しのタスク本文](ALL_TASKS_UNIFIED_ISSUES.md)。

