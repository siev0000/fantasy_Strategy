# エフェクト制作ツール用の再生処理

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
