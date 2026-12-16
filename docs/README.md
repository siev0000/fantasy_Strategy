# ドキュメントの入口

仕様を探すときはここから。全ファイルは [文書一覧](INDEX.md)、追加・更新時は [文書運用ルール](DOCUMENTATION_RULES.md) を参照する。

## 最初に読む資料

- [ChatGPT向けの仕様目次・運用メモ](CHATGPT_GUIDE.md) — ゲームの全体像、テーマ別の参照先、相談内容の残し方。
- [現状ゲーム仕様メモ](現状ゲーム仕様メモ.md): 現在の仕様の概要と実装先。
- [Codexの実装タスク](ALL_TASKS_UNIFIED.md) — 実装・調査・検証の残作業。詳細は同じ階層の `ALL_TASKS_UNIFIED_*.md` に分割し、旧見出しは入口として維持する。進捗は対応 Issue と照合する。更新履歴は入口の `task-detail` 管理行に従って分割先も含め生成する。
- [ChatGPTからの相談・タスク候補](tasks/CHATGPT_TASKS.md) — 仕様相談、アイデア、Codexへの引き渡し待ち。大きな案件詳細は同じ `tasks/CHATGPT_TASKS_*.md` へ分離し、旧見出しを入口として維持する。
- [スプレッドシート更新手順](SPREADSHEET_DATA_WORKFLOW.md): `@game_data` が編集原本。生成JSONを先に直さない。付与・変換対象・個別変更記録は分割先も確認する。
- [クラス・スキル配置ルール](CLASS_SKILL_RULES.md): クラス作成・再設計前の必読資料。共通配置・系統別・P・強化A・攻撃Aの該当分割本文を確認する。
- [ユニット画像生成ルール](UNIT_PORTRAIT_GENERATION_RULES.md): 画像生成・編集前の必読資料。
- [画像素材準備リスト](references/画像素材準備リスト.md): 画像の制作依頼・受領・ゲーム反映状況の共通一覧。

## Codexの軽量な参照方法

スプレッドシート管理データの設計・登録やファイル操作の詳細ルールは [Codexの詳細作業手順](development/CODEX_WORKFLOW.md) の該当節を読む。AGENTS.mdから分離した必須ルールであり、作業対象に応じて適用する。

上の資料は参照先の目次であり、日常作業で全件を全文取得する必要はない。タスク台帳2件と引き継ぎは [検索スクリプト](../scripts/codex-context.mjs) で必要な見出し・行だけ特定する。

```sh
node scripts/codex-context.mjs --search "対象名" --scope tasks
node scripts/codex-context.mjs --open --scope tasks --limit 20
node scripts/codex-context.mjs --search "対象名" --scope chat
node scripts/codex-context.mjs --search "対象名" --scope handoff --history
node scripts/codex-context.mjs --sections --scope tasks
node scripts/codex-context.mjs --sections --scope chat
node scripts/codex-context.mjs --sections --file "docs/CLASS_SKILL_RULES.md"
node scripts/codex-context.mjs --search "配分100" --file "docs/CLASS_SKILL_RULES.md"
```

`--sections` は現在の正本から見出し・開始/終了行・直下のチェック行数を生成する。固定の索引ファイルを増やさない。行番号は毎回取得し、固定値として扱わない。`--file` で任意の docs 内Markdownの検索・目次取得、`--section` で節の部分取得が可能。現状仕様メモ・クラスルール・シート運用の入口にある `spec-detail` 管理行により検索と目次は分割先まで対象にする。節の読み込みには検索結果に出た実際のファイルパスと行番号を使用する。必読指定は該当する分割本文を含む。長い節は `--offset` で続け、長文の省略箇所と必須関連規則は必要に応じて別途確認する。

結果の行番号から該当節を読み、仕様・依存・最新の承認状態を確認する。未チェック行は候補であり、完了・保留等は正本で照合する。再開は [引き継ぎ.txt](../%E5%BC%95%E3%81%8D%E7%B6%99%E3%81%8E.txt) から。整理前の履歴は [保存版](history/handoff-2026-12-16.txt) に保持する。ゲーム内更新情報の生成元である統合タスクの完了行は維持する。

## 目的別の置き場所

- `rules/units/`: 能力・成長・戦闘・部隊・召喚・合体・アンデッド。
- `rules/world/`: 地形・気候・災害・洞窟・敵出現・調査。
- `rules/economy/`: 資源・人口・施設・研究・物流。
- `rules/diplomacy/`: NPC勢力・一般村・交流・クエスト・取引。
- `rules/ui/`: 画面構成・操作・文字・エフェクト。
- `development/`: 起動方法・構成・データ管理・開発手順。
- `tests/`: テスト画面の入口・確認手順。
- `tasks/`: UIなど特定分野の詳細作業一覧。
- `design/`: 設計案・未決事項。採用済み部分と未実装部分を区別する。
- `references/`: 素材準備・参考資料。画像・参考HTMLは `references/assets/`。
- `history/`: 旧メモ・置き換え前の資料・移動履歴。

各ファイルへのリンクは [文書一覧](INDEX.md) にまとめている。`rules/` 内にも暫定値・未実装の節があるため、配置場所だけで実装済みと判断しない。

## 仕様の優先順位

1. 現行コード・`data`・`config`
2. [現状ゲーム仕様メモ](現状ゲーム仕様メモ.md)
3. 対象分野の現行ルール文書
4. [統合タスク一覧](ALL_TASKS_UNIFIED.md)
5. 将来設計・検討案
6. 旧メモ・草案・`progress.md`

`仮`・`暫定`・未承認の将来案は確定仕様として扱わない。一方、ユーザーが確定した仕様は実装未完了でも確定仕様であり、現行コードは実際の挙動の根拠として区別する。作業再開時は最新の引き継ぎと該当する正本・実装タスクを確認し、同一仕様を再提案・再承認しない。承認と原本記録の運用は [スプレッドシート更新手順](SPREADSHEET_DATA_WORKFLOW.md) の最新承認ルールに従う。

## 旧資料について

- [MEMO.md](MEMO.md) は既存参照を維持するため同じ場所に残す。新しい仕様・タスクの集約先にはしない。
- 旧 `NEXT_TASKS.md` / `RULE_TASKS.md` は [文書一覧の履歴欄](INDEX.md) から参照できる。新しい全体タスク一覧を増やさない。
- 整理前の入口は [旧README保存版](history/docs-index-before-2026-10-23.md)、旧パスと移動先は [移動記録](history/document-moves-2026-10-23.json) に保存した。
- 今回の分類は内容の削除・ゲーム仕様の変更ではない。古い記述の内容統合は実装との照合を行ってから別途進める。
