# エフェクト制作ツール用の再生処理

## 画面演出

四角マス戦闘と実戦確認で v39-screen-effects.js を共用。WebP には焼き込まない。
.playback.json の screenEffects 配列を順に重ね、空配列で無効。省略時は従来の shake 配列、shakePreset（地震・大地震）を使用。

- screenPreset は素材IDで本体の初期値を参照。雷雨・暗闇・毒霧は発動のみ。停止と隕石軍にも適用。個別の screenEffects は初期値より優先する。
- type は shake / dark / flash / invert / tint / mono / zoom / stop / slow。enabled が false なら停止。
- frame は開始コマ（1始まり）。seconds、fadeIn、fadeOut は秒。strength は百分率。tint は color に #RRGGBB を指定。
- target は background（背景）、units（背景とユニット）、all（エフェクトを含む戦闘画面）。ログや操作欄は対象外。
- shake は表示マス幅が強さの基準。axis（x/y/xy）、hz（振動数）、decay（減衰）を指定。
- zoom は focus（target / caster / center）を中心に strength % 拡大。フェードで拡大・復帰する。zoom / stop / slow は戦闘画面共通で、個別レイヤーの target は使わない。
- stop は指定コマを seconds 秒保持。slow は元の seconds 秒分を strength % 減速（上限90%）。重複時は最も遅い速度を使い、停止中はスロー区間を消費しない。全体の再生速度は停止時間にも適用。
- v39-screen-time.js が素材時間と再生時間を変換。命中演出、ユニット、飛翔、分離素材に反映し、画面の外のタイマーや音声は変更しない。
- count は初回を含め1～32回。interval は開始間隔（秒）、最短1コマ。trend は flat（一定）、up（半分から指定値）、down（指定値から半分）。単発時は変化させない。
- intervalRandom と strengthRandom は各値に対する振れ幅（±0～100%）。seed を使い、同じ素材の再生・シーク・ループで再現する。最終コマを超える開始分は再生しない。
- 分離素材では先頭の再生だけが制御。表示設定の戦闘演出は標準・弱め・オフ。動きを減らす設定では揺れ・閃光・色反転・拡大・ヒットストップ・スローを停止。

## 実戦確認の範囲

スキル準拠で対象が射程外なら、配置を保って対象方向の射程内に照準を合わせる。命中は本体の範囲で判定し、有効な照準がなければ演出のみ再生する。自身指定は術者に表示する。手動指定が無効な場合は設定で範囲・配置を修正する。

MyMapCreater がスキル一覧から選んだ行を createAreaPreview().resolve に渡す。直立 SIZ 170 の2体だけの独立した対戦で match.previewArea を実行し、盤面には減衰・遮蔽を含む候補、再生には本体と同じ squareAttackEffectGeometry の結果を渡す。未指定時は単体。手動範囲は範囲検証用の一時的な行で計算し、スキル表・出力には保存しない。炸裂は単体に炸裂値を加え、半径0.5マスの減衰も本体に任せる。

確認はリポジトリ直下で `node scripts/check-effect-preview-area.mjs` を実行する。

## ゲーム用ZIPの取り込み

制作ツールの「出力」でゲーム用ZIPを選ぶ。正方形のコマを横一列にした透過WebPと同名の `*.playback.json` を、ZIP内の `sheets/` ごと `assets/effect/` に配置して再ビルドする。既存ファイルの置換時は差分を確認する。一括出力の manifest.json は出力記録なので、本体の既存マニフェストを上書きしない。素材の選択は既存のスキル・攻撃種別・回数の割当に従う。

- `battle-effect` 版1。file は sheets/ からの相対パス。width・height は1コマの寸法、frames・columns はコマ数と列数。標準尺は frames ÷ fps。再生速度や指定尺は本体側で調整する。
- placement は auto（既存設定）、contact（接近）、thrust（刺突）、extend（伸縮）、bite（口元）、travel（飛翔）、ground（接地）、column（柱）、impact（対象発動）。reach は接近後に残す距離をマスで指定。start・end は画像幅に対する根元と先端、または飛翔の始点と終点。anchorY は上端からの接地位置の比率。
- JSON未同梱の既存シートには config/v39-sheet-placement.json の名称別設定を適用する。対象の範囲、高度、判定、実際の移動は戦闘データ側で決定する。前面・背面・ヒットは個別素材で、1枚に合成済みの部品を再生時に分離しない。

## 直線攻撃の発射・本体・着弾

放電と電弧放電はゲーム用ZIPの `sheets/` と `beam/` を一緒に配置する。設定は `placement: "extend"`。合成WebPと同じコマ数・FPSで、`planes` に `beam/名前.launch.webp`、`beam/名前.body.webp`、`beam/名前.hit.webp` の順で記録する。分離素材が揃わない場合は合成版を再生する。

- 本体だけを start〜end の区間で伸縮する。発射・着弾は正方形の中央に描き、`beam.launchSize` と `beam.hitSize` で透明部分を含む一辺をマス指定する。
- `beam.launch` と `beam.arrival` は全尺を1とする先端の出発・到達時点。一定速度で進む先端に合わせて、命中地点までの距離に応じて着弾の再生コマを進める。ミスや射程外には着弾を出さない。画面演出とコマ通知は本体が担当する。
- 制作側で熱線などに追加するときは素材レコードの `beam` に上記4項目と `span`（原画上の始点から終点までの幅比）を設定する。GLSLの `uniform float uBeamPass;` は0が合成、1が発射、2が本体、3が着弾。実戦確認とゲーム用ZIPは同じ定義を参照する。複数レイヤーや旧シェーダーは合成版で出力する。

## 地表と立体の分離

地震・大地震・氷震・地面衝撃はZIPの `sheets/` と `ground/` の両方を `assets/effect/` に配置する。設定の `planes` は地表用 `.floor.webp` と立体用 `.raised.webp` の順。どちらも合成版と同じフレーム数とFPS。合成版は六角形マップと分離ファイルが使えない場合のために残す。

四角マスでは anchorY を地表に合わせる。亀裂・波紋は対象幅に広げ、岩・氷片・土埃は縦横比を保ったまま、幅に合わせて最大6か所に配置する。岩片・土煙・土砂噴出のみの素材は raisedOnly を使用。配置が複数でも演出の通知は一度だけ発行する。スキルの命中判定と射程は変更しない。

## 実戦確認

MyMapCreater の実戦確認用。ゲーム画面への追加読み込みはない。
モーション選択・発動順は v39-effect-player.js、動作フレームと残像は v39-unit-motion.js を使用する。
runtime.mjs は編集中のシートを差し替え、通常命中の例を渡し、制作側のキャンバス用に動作をサンプリングする。
制作FPSでは詠唱動作を素材に重ねる。本体設定では発動前・発動時・命中時の順で処理する。
ユーザーのモーション設定はブラウザの同一オリジン内で読み込む。別ポートや別端末には同期しない。

- ローカルは隣の MyMapCreater の制作サーバーが node scripts/effect-preview/build.cjs の標準出力を使用。
- 公開版は UI Preview Pages で frontend ビルド後に node scripts/effect-preview/build.cjs --pages を実行し、web-vue-dist/battle-runtime.js と既存の assets/effect を同じ公開先に配信。
- 初回はゲーム側を先に公開。制作側の参照先は同一オリジンの /fantasy_Strategy/battle-runtime.js。公開ファイルの手動コピーは不要。
- runtime.mjs の公開インターフェースを変更する際は MyMapCreater/tools/effect-creator/battle-preview.js との互換性を確認。
- 動作確認は物理攻撃の波状刺突、魔法の放電、状態異常の恐怖で行う。左右反転、停止・シーク、制作FPSと本体設定、シート出力にユニットが入らないことを確認する。
