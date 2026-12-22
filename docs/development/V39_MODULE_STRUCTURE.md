# v39 モジュール構成

最終整理: 2026-09-21

この文書は **v39ランタイムの現行コード構成** を示す。ゲームルールや数値の正本ではない。ゲーム仕様は `docs/README.md` の優先順位に従い、データ種別・数値は `data/source/export/json` と `config` を優先する。

## 1. 起動入口

- `frontend/index.html` から `/src/v39/bootstrap/v39-bootstrap.js` を読み込む。
- `v39-bootstrap.js` は既存の起動順を維持したまま、`core -> game -> final` の3段階で読み込む。
- ディレクトリ整理を理由に起動順を変更しない。順序変更が必要な場合は依存関係と初期化イベントを確認してから行う。

## 2. ディレクトリ

| ディレクトリ | 主な責務 |
| --- | --- |
| `frontend/src/v39/bootstrap/` | 起動入口、段階ロード、既存モジュール順の管理 |
| `frontend/src/v39/core/` | ゲーム状態ブリッジ、セーブ、ターン、時計、活動ログ |
| `frontend/src/v39/map/` | フィールド実行、マップ表示、視界、地形、カメラ、配置、火山 |
| `frontend/src/v39/combat/` | 戦闘実行、戦闘フィードバック、エフェクト、死亡処理 |
| `frontend/src/v39/unit/` | キャラクター派生値、装備、部隊、移動、待機、物流、指揮 |
| `frontend/src/v39/ai/` | 敵AI、勢力AI、敵生成、巣、略奪、敵ターン演出、計測 |
| `frontend/src/v39/world/` | 拠点、経済、研究、外交、調査、領土修復、ワールド人口 |
| `frontend/src/v39/ui/` | 共通UI、通知、操作UI、表示設定、旧UI接続、入力モーダル、v39テーマCSS |
| `frontend/src/v39/dev/` | テストデータ、テストツール、パフォーマンス計測 |

## 3. v39外に残す共通処理

- `frontend/src/lib/` は、v39だけに閉じない純粋ルール・計算・データ参照ヘルパーを置く。
- `frontend/src/constants/` と `frontend/src/composables/` は既存の共通定義・共通処理として維持する。
- Web Worker は `frontend/src/workers/` に置く。
- Excelから生成する `data/source/export/json/*.json` は生成物であり、コード整理の都合で項目を追加・変更しない。

### 共通処理の参照先

| 対象 | 実装先 |
| --- | --- |
| 数値変換 | [finite-number.js](../../frontend/src/lib/finite-number.js) の `toFiniteNumber`。JavaScriptの変換結果が有限なら採用し、変換できない入力には呼び出し元指定の値を返す（省略時は0）。空文字と `null` は0。 |
| 表示文字列のHTMLエスケープ | [escape-html.js](../../frontend/src/lib/escape-html.js) |
| エフェクト設定 | [v39-effect-setting-values.js](../../frontend/src/lib/v39-effect-setting-values.js) で数値・色・グラデーションと保存処理を共用。[v39-effect-settings.js](../../frontend/src/lib/v39-effect-settings.js) で画像名と連続再生の参照先を照合する。個別の既定値と旧データ移行は各設定に残す。 |
| エフェクト設定の書き出し | [v39-effect-settings.js の画面処理](../../frontend/src/v39/ui/v39-effect-settings.js) の `downloadV39EffectSettings`。個別・複合設定の内容とファイル名は呼び出し側が指定する。 |
| 画像名とシートの枠 | [artwork-path.js](../../frontend/src/lib/artwork-path.js) の `createMonsterSheetLookup` は魔獣・妖怪で共用。出現敵の優先判定は [monster-sheet-artwork.js](../../frontend/src/lib/monster-sheet-artwork.js)、反転の優先順位は [artwork-flip.js](../../frontend/src/lib/artwork-flip.js) に集約。 |
| 六角形とマップの寸法 | [field-tile-geometry.js](../../frontend/src/lib/field-tile-geometry.js) の `fieldWorldSize` を描画・ズーム・静的レイヤーで共用。描画用キャッシュの整数への丸めは呼び出し側で行う。 |
| 移動範囲 | [v39-unit-movement.js](../../frontend/src/v39/unit/v39-unit-movement.js) の `buildReachablePlan`。参加者の検索表は探索ごとに作り、消費APが非負であることを利用して到達コストが改善しない経路を省く。 |
| 戦闘演出の表示位置とフィールドシーンの取得 | [v39-combat-tile-center.js](../../frontend/src/v39/combat/v39-combat-tile-center.js)、[v39-field-scene.js](../../frontend/src/v39/map/v39-field-scene.js) |
| 地形生成の海岸平滑化と侵食 | [island-coastline.js](../../frontend/src/lib/island-coastline.js) |

### 通常戦闘と召喚バトルで修正する場所

[通常戦闘](../../frontend/src/v39/combat/v39-combat.js) の `canPreviewAttack` と `targetableTiles` は[召喚バトル](../../frontend/src/v39/combat/v39-gacha-match.js) からも呼ぶ。召喚側の `canAim` は騎乗召喚、合体、対象の有無などを扱う。騎乗召喚は召喚専用の可否判定を通る。戦闘の数値・仕様は[戦闘ダメージ・耐性ルール](../rules/units/戦闘ダメージ・耐性ルール.md)を参照。

| 変更したい処理 | 共通の参照先と注意点 |
| --- | --- |
| 詠唱完了と発動 | [v39-casting-rules.js](../../frontend/src/lib/v39-casting-rules.js) の `resolveV39CastSelection` で技名と完了ターンを照合。実行時の `isV39PaidCastRelease` は使用者とAP支払いも確認する。 |
| 使用条件と消費 | [v39-control-status.js](../../frontend/src/lib/v39-control-status.js) の `getV39ActionBlock`、[v39-undead-effects.js](../../frontend/src/lib/v39-undead-effects.js) の `resolveV39CombatPayment`、[v39-combat-engine.js](../../frontend/src/lib/v39-combat-engine.js) の `resolveAttackApCost` を使う。 |
| 現在の能力値と比較表示 | [v39-current-unit-abilities.js](../../frontend/src/lib/v39-current-unit-abilities.js) の `resolveV39CurrentUnitAbilities` と `resolveV39UnitAbilityDisplay`。比較用の基礎値は一時効果を除く。移動を仮定する予測は移動先の状態で再計算する。 |
| 時限効果・変身・移動補正 | [v39-timed-modifiers.js](../../frontend/src/lib/v39-timed-modifiers.js) が陣営別の取得、期限判定、最大値と加算の区別を担当。通常の期限なし効果と、終了ターンが必要な変身を区別する。 |
| 攻撃と命中後の処理 | [v39-combat-engine.js](../../frontend/src/lib/v39-combat-engine.js) で威力・ダメージを算出し、[v39-skill-triggers.js](../../frontend/src/lib/v39-skill-triggers.js) で命中後の効果を処理する。 |

## 4. 依存の基本方針

- `bootstrap/` は各機能ディレクトリを読み込むだけにし、ゲームロジックを持たせない。
- v39各モジュールから共通計算が必要な場合は、既存の `lib/` を再利用する。
- 同じ種類・数値・選択肢をv39側へ複製しない。
- UIは共通ゲーム状態・配列を参照し、HTMLへ仮データを直接置いて後から上書きしない。
- ファイル移動時は静的import、動的import、`new URL(..., import.meta.url)`、`import.meta.glob` の相対パスを同時に更新する。

## 5. bootstrap の段階

### core
状態、共通UI、フィールド基盤、設定、セーブ、ターンを先に初期化する。

### game
配置、ユニット、敵、物流、ワールド処理、戦闘、AIを既存順で初期化する。

### final
キャラクター詳細、土地詳細、地形表示、部隊表示、研究、ドキュメント表示など最終UIを初期化する。

この3段階は責務の整理であり、ゲームターンの処理順を表すものではない。
