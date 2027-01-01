# 魔法一覧と確認状況

「次」は[未確認](#open-spells)から。判断が必要な項目だけをまとめる。決定の詳細は[修正待ち一覧](ALL_TASKS_UNIFIED_GACHA.md#spell-data-queue)に残す。

**原本の再確認**　[魔法26件の配分・対象と変換確認](MAGIC_CS_REVIEW_26.md)を別に管理する。J列14件を一括反映、12件維持。26件すべて行動Aで出力確認済み。下記の〇は各項目の決定を示し、変換・戦闘確認は含まない。

## 使い方

- **〇 決定済み** はリンク先の項目を確認済み。Rankや消費だけの決定を射程や範囲に広げない。未反映・実装待ちでも再提案しない。
- **〇 問題なし** は現状維持の合意、または今回の射程・対象・範囲の点検で指定漏れが見当たらなかったもの。威力・実装・演出の検証までは含まない。
- **未確認** は未指定の項目を優先。射程の空欄、対象と範囲の両方が空欄、片方のみ空欄の順に見る。射程0は指定済み。自身・戦場・単体などで指定が成立する場合は省略を不備にしない。
- **照合** は既存の記法や処理を調べるもの。**保留** は一度出した未承認の調整案。どちらも自動で再提案しない。Rank6・7の変更保留は該当行に併記する。
- 決定したら次へ進む前に修正待ち一覧とこの表を同時に更新する。魔法名で既存行を探し、行を移して〇と根拠を記入する。件数も更新する。新規登録後も同じ行を使い、旧JSONの空欄で〇を消さない。

## 集計

2027-01-01に決定済み303件を[原本に反映・照合](ALL_TASKS_UNIFIED_GACHA.md#magic-cs-recorded)。既存286件を更新、四凶4件を新規登録、13件は変更不要。以下のJSONの集計は再出力前の記録。

| 状態 | 件数 |
|---|---:|
| [〇 決定済み](#decided-spells) | 305 |
| [〇 問題なし](#checked-spells) | 83 |
| [未確認](#open-spells) | 0 |
| [照合](#check-spells) | 0 |
| [保留](#deferred-spells) | 0 |
| 合計 | 388 |

2027-01-01の[本体スキル一覧](../data/source/export/json/スキル一覧.json)で行動A・攻撃手段に魔法を含む本体一覧363件に、手段の補完待ち15件、雷の未完成欄で決定済みの3件、範囲表の強化破り・全体と沈黙、新規専用魔法5件を加えた。系統は本体の表記を優先し、新規は決定内容に従う。[本文未完成の候補83件](#draft-spells)は別集計。

<a id="open-spells"></a>

## 未確認

該当なし。

<a id="check-spells"></a>

## 照合

該当なし。原本への反映と本体対応は[修正待ち一覧](ALL_TASKS_UNIFIED_GACHA.md#magic-power-check)で管理する。

<a id="deferred-spells"></a>

## 保留

射程・対象・範囲の保留はなし。[Rank6・7の変更保留](MAGIC_RANK_REVIEW.md#rank-6-7-hold)は別管理。

<a id="decided-spells"></a>

## 〇 決定済み

| 状態 | 系統 | 魔法名 | 確認内容・根拠 |
|---|---|---|---|
| 〇 決定済み | 信仰 | 祓魔 | [消費](ALL_TASKS_UNIFIED_GACHA.md#magic-mp-batch) |
| 〇 決定済み | 信仰 | 神罰 | [上下方向](ALL_TASKS_UNIFIED_GACHA.md#spell-direction-19) ／ [消費](ALL_TASKS_UNIFIED_GACHA.md#magic-mp-batch) |
| 〇 決定済み | 信仰 | 罪の烙印 | 対象・範囲の省略は反映時に照合 ／ [手段・Rank・消費](ALL_TASKS_UNIFIED_GACHA.md#magic-method-13) |
| 〇 決定済み | 信仰 | 聖盾 | Rank3・MP10・AP60。盾、ガード70・光耐性30、3ターン。毎ターン最大まで復元。射程20・味方単体 ／ [手段・Rank・消費](ALL_TASKS_UNIFIED_GACHA.md#magic-method-13) |
| 〇 決定済み | 信仰 | 白銀要塞 | Rank6・MP18・AP60。味方全体に盾、ガード70・遠隔軽減30、3ターン。毎ターン最大まで復元。射程30・炸裂なし ／ [手段・Rank・消費](ALL_TASKS_UNIFIED_GACHA.md#magic-method-13) |
| 〇 決定済み | 光 | 光回折 | [範囲](ALL_TASKS_UNIFIED_GACHA.md#spell-range-20-b) |
| 〇 決定済み | 光 | 暈 | [Rank・MP](ALL_TASKS_UNIFIED_GACHA.md#magic-rank-mp-15) ／ [範囲](ALL_TASKS_UNIFIED_GACHA.md#spell-range-20-b) |
| 〇 決定済み | 光 | 彩雲 | [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) |
| 〇 決定済み | 光 | 光冠 | [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) |
| 〇 決定済み | 光 | 光柱 | [上下方向](ALL_TASKS_UNIFIED_GACHA.md#spell-direction-19) |
| 〇 決定済み | 光 | 光の奔流 | [消費](ALL_TASKS_UNIFIED_GACHA.md#magic-mp-batch) ／ [射程・範囲](ALL_TASKS_UNIFIED_GACHA.md#legacy-magic-range) |
| 〇 決定済み | 光 | 聖光 | [範囲](ALL_TASKS_UNIFIED_GACHA.md#spell-range-20-b) |
| 〇 決定済み | 光 | 蛍の群光 | [消費](ALL_TASKS_UNIFIED_GACHA.md#magic-mp-batch) ／ [射程・範囲](ALL_TASKS_UNIFIED_GACHA.md#legacy-magic-range) ／ [Rank変更保留](MAGIC_RANK_REVIEW.md#rank-6-7-hold) |
| 〇 決定済み | 光 | 地上の光 | [消費](ALL_TASKS_UNIFIED_GACHA.md#magic-mp-batch) ／ [射程・範囲](ALL_TASKS_UNIFIED_GACHA.md#legacy-magic-range) ／ [Rank変更保留](MAGIC_RANK_REVIEW.md#rank-6-7-hold) |
| 〇 決定済み | 光 | 神光 | [上下方向](ALL_TASKS_UNIFIED_GACHA.md#spell-direction-19) |
| 〇 決定済み | 光 | 極光 | [射程・着弾](ALL_TASKS_UNIFIED_GACHA.md#spell-range-14) |
| 〇 決定済み | 光 | 刈り取る光 | Rank2・射程0・前方・光70とガード40 ／ [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) ／ [横・列の変更](ALL_TASKS_UNIFIED_GACHA.md#spell-range-13) |
| 〇 決定済み | 光 | 虹光線 | 縦を直線に統一 ／ [直線・個別指定](ALL_TASKS_UNIFIED_GACHA.md#magic-lines) |
| 〇 決定済み | 光 | 虹光撃 | [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) |
| 〇 決定済み | 光 | 七彩光線 | [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) |
| 〇 決定済み | 光 | 輝く虹 | [射程・着弾](ALL_TASKS_UNIFIED_GACHA.md#spell-range-14) |
| 〇 決定済み | 光 | 光粒 | [消費](ALL_TASKS_UNIFIED_GACHA.md#magic-mp-batch) |
| 〇 決定済み | 光 | 天使の祝福 | 射程10・味方単体。攻撃34・防御33・精神33 ／ [手段・Rank・消費](ALL_TASKS_UNIFIED_GACHA.md#magic-method-13) |
| 〇 決定済み | 光 | 虹の幻影 | 射程20・指定地点・炸裂15 ／ [範囲15件](ALL_TASKS_UNIFIED_GACHA.md#spell-range-final-15) |
| 〇 決定済み | 力場 | 力場弾 | [防御・力場・治癒](ALL_TASKS_UNIFIED_GACHA.md#defense-force-heal-16) |
| 〇 決定済み | 力場 | 衝圧波 | [防御・力場・治癒](ALL_TASKS_UNIFIED_GACHA.md#defense-force-heal-16) |
| 〇 決定済み | 力場 | 偏向膜 | [味方単体](ALL_TASKS_UNIFIED_GACHA.md#support-single-20) ／ [盾・障壁](ALL_TASKS_UNIFIED_GACHA.md#defense-magic-11) |
| 〇 決定済み | 力場 | 拘束界 | [防御・力場・治癒](ALL_TASKS_UNIFIED_GACHA.md#defense-force-heal-16) |
| 〇 決定済み | 力場 | 場断裂 | [防御・力場・治癒](ALL_TASKS_UNIFIED_GACHA.md#defense-force-heal-16) |
| 〇 決定済み | 力場 | 衝圧 | [防御・力場・治癒](ALL_TASKS_UNIFIED_GACHA.md#defense-force-heal-16) |
| 〇 決定済み | 力場 | 分解 | [防御・力場・治癒](ALL_TASKS_UNIFIED_GACHA.md#defense-force-heal-16) |
| 〇 決定済み | 力場 | 圧縮界 | [範囲](ALL_TASKS_UNIFIED_GACHA.md#spell-range-20-b) |
| 〇 決定済み | 力場 | 圧壊掌 | [防御・力場・治癒](ALL_TASKS_UNIFIED_GACHA.md#defense-force-heal-16) |
| 〇 決定済み | 回復 | 軽傷治癒 | [味方単体](ALL_TASKS_UNIFIED_GACHA.md#support-single-20) |
| 〇 決定済み | 回復 | 回復術 | [味方単体](ALL_TASKS_UNIFIED_GACHA.md#support-single-20) |
| 〇 決定済み | 回復 | 中傷治癒 | [味方単体](ALL_TASKS_UNIFIED_GACHA.md#support-single-20) |
| 〇 決定済み | 回復 | 毒治癒 | [味方単体](ALL_TASKS_UNIFIED_GACHA.md#support-single-20) |
| 〇 決定済み | 回復 | 麻痺治癒 | [味方単体](ALL_TASKS_UNIFIED_GACHA.md#support-single-20) |
| 〇 決定済み | 回復 | 重傷治癒 | [味方単体](ALL_TASKS_UNIFIED_GACHA.md#support-single-20) |
| 〇 決定済み | 回復 | 軽傷治癒・範囲 | [射程・着弾](ALL_TASKS_UNIFIED_GACHA.md#spell-range-14) ／ [防御・力場・治癒](ALL_TASKS_UNIFIED_GACHA.md#defense-force-heal-16) |
| 〇 決定済み | 回復 | 致命傷治癒 | [味方単体](ALL_TASKS_UNIFIED_GACHA.md#support-single-20) |
| 〇 決定済み | 回復 | 中傷治癒・範囲 | [射程・着弾](ALL_TASKS_UNIFIED_GACHA.md#spell-range-14) ／ [防御・力場・治癒](ALL_TASKS_UNIFIED_GACHA.md#defense-force-heal-16) |
| 〇 決定済み | 回復 | 大回復術 | [味方単体](ALL_TASKS_UNIFIED_GACHA.md#support-single-20) |
| 〇 決定済み | 回復 | 洗浄 | [味方単体](ALL_TASKS_UNIFIED_GACHA.md#support-single-20) |
| 〇 決定済み | 回復 | 簡易蘇生 | [味方単体](ALL_TASKS_UNIFIED_GACHA.md#support-single-20) |
| 〇 決定済み | 回復 | 大治癒 | [味方単体](ALL_TASKS_UNIFIED_GACHA.md#support-single-20) |
| 〇 決定済み | 回復 | 重傷治癒・範囲 | [射程・着弾](ALL_TASKS_UNIFIED_GACHA.md#spell-range-14) ／ [防御・力場・治癒](ALL_TASKS_UNIFIED_GACHA.md#defense-force-heal-16) |
| 〇 決定済み | 回復 | 蘇生 | [味方単体](ALL_TASKS_UNIFIED_GACHA.md#support-single-20) |
| 〇 決定済み | 回復 | 致命傷治癒・範囲 | [射程・着弾](ALL_TASKS_UNIFIED_GACHA.md#spell-range-14) ／ [防御・力場・治癒](ALL_TASKS_UNIFIED_GACHA.md#defense-force-heal-16) |
| 〇 決定済み | 回復 | 真の蘇生 | [味方単体](ALL_TASKS_UNIFIED_GACHA.md#support-single-20) |
| 〇 決定済み | 回復 | 大治癒・範囲 | [射程・着弾](ALL_TASKS_UNIFIED_GACHA.md#spell-range-14) ／ [防御・力場・治癒](ALL_TASKS_UNIFIED_GACHA.md#defense-force-heal-16) |
| 〇 決定済み | 回復 | 蘇生の光 | [味方単体](ALL_TASKS_UNIFIED_GACHA.md#support-single-20) |
| 〇 決定済み | 地 | 石壁 | 射程20・地点・ガード100配分・4ターン ／ [壁](ALL_TASKS_UNIFIED_GACHA.md#magic-power-check) |
| 〇 決定済み | 地 | 溶岩の壁 | 射程30・地点・ガード70と炎30配分・4ターン・接触時に炎ダメージ ／ [壁](ALL_TASKS_UNIFIED_GACHA.md#magic-power-check) |
| 〇 決定済み | 地 | 地割れ | [地割れ](ALL_TASKS_UNIFIED_GACHA.md#ground-fissure) |
| 〇 決定済み | 地 | 水晶片 | [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) ／ [水晶片](ALL_TASKS_UNIFIED_GACHA.md#crystal-shard) |
| 〇 決定済み | 地 | 地熱噴泉 | [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) ／ [上下方向](ALL_TASKS_UNIFIED_GACHA.md#spell-direction-19) ／ [噴火位置・範囲](ALL_TASKS_UNIFIED_GACHA.md#eruption-origin) |
| 〇 決定済み | 地 | 噴気孔 | [上下方向](ALL_TASKS_UNIFIED_GACHA.md#spell-direction-19) ／ [噴火位置・範囲](ALL_TASKS_UNIFIED_GACHA.md#eruption-origin) |
| 〇 決定済み | 地 | 落石 | [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) ／ [個別指定](ALL_TASKS_UNIFIED_GACHA.md#magic-stones) |
| 〇 決定済み | 地 | 溶岩の嵐 | [個別指定](ALL_TASKS_UNIFIED_GACHA.md#magic-stones) |
| 〇 決定済み | 地 | 水晶槍 | [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) ／ [水晶槍](ALL_TASKS_UNIFIED_GACHA.md#crystal-lance) |
| 〇 決定済み | 地 | 砂地獄 | [流砂・砂地獄](ALL_TASKS_UNIFIED_GACHA.md#sand-trap) |
| 〇 決定済み | 地 | 岩滑り | [地上・高さ](ALL_TASKS_UNIFIED_GACHA.md#rock-slide) |
| 〇 決定済み | 地 | 火山弾 | [着弾](ALL_TASKS_UNIFIED_GACHA.md#volcanic-bomb) |
| 〇 決定済み | 地 | 落石群 | [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) |
| 〇 決定済み | 地 | 土軟化 | [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) |
| 〇 決定済み | 地 | 水晶盾 | [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) ／ [水晶のRank](ALL_TASKS_UNIFIED_GACHA.md#crystal-shield) |
| 〇 決定済み | 地 | 水晶の刃 | Rank4維持・武器生成 ／ [水晶のRank](ALL_TASKS_UNIFIED_GACHA.md#crystal-shield) |
| 〇 決定済み | 地 | 溶岩噴泉 | [上下方向](ALL_TASKS_UNIFIED_GACHA.md#spell-direction-19) ／ [噴火位置・範囲](ALL_TASKS_UNIFIED_GACHA.md#eruption-origin) |
| 〇 決定済み | 地 | 岩屑雪崩 | [地上・高さ](ALL_TASKS_UNIFIED_GACHA.md#rock-slide) |
| 〇 決定済み | 地 | 塁壁 | 範囲確定。効果威力の用途は別途照合 ／ [横・列の変更](ALL_TASKS_UNIFIED_GACHA.md#spell-range-13) ／ [効果の用途](ALL_TASKS_UNIFIED_GACHA.md#magic-power-check) |
| 〇 決定済み | 地 | 溶岩の波 | [横・列の変更](ALL_TASKS_UNIFIED_GACHA.md#spell-range-13) |
| 〇 決定済み | 地 | 土波 | [横・列の変更](ALL_TASKS_UNIFIED_GACHA.md#spell-range-13) |
| 〇 決定済み | 地 | 砂竜巻 | [柱](ALL_TASKS_UNIFIED_GACHA.md#storm-columns) |
| 〇 決定済み | 地 | 火砕流 | [消費](ALL_TASKS_UNIFIED_GACHA.md#magic-mp-batch) ／ [前方](ALL_TASKS_UNIFIED_GACHA.md#pyroclastic-front) |
| 〇 決定済み | 地 | 火山泥流 | [消費](ALL_TASKS_UNIFIED_GACHA.md#magic-mp-batch) ／ [地上限定](ALL_TASKS_UNIFIED_GACHA.md#volcanic-mudflow) |
| 〇 決定済み | 地 | 地震 | [地震](ALL_TASKS_UNIFIED_GACHA.md#earthquake) |
| 〇 決定済み | 地 | 隕石軍 | [範囲](ALL_TASKS_UNIFIED_GACHA.md#spell-range-20-b) ／ [Rank変更保留](MAGIC_RANK_REVIEW.md#rank-6-7-hold) |
| 〇 決定済み | 地 | 濁流 | [地表を流れる前方](ALL_TASKS_UNIFIED_GACHA.md#ground-flow) ／ [Rank変更保留](MAGIC_RANK_REVIEW.md#rank-6-7-hold) |
| 〇 決定済み | 地 | 火砕サージ | [消費](ALL_TASKS_UNIFIED_GACHA.md#magic-mp-batch) ／ [前方](ALL_TASKS_UNIFIED_GACHA.md#pyroclastic-front) |
| 〇 決定済み | 地 | 大地震 | [射程・着弾](ALL_TASKS_UNIFIED_GACHA.md#spell-range-14) |
| 〇 決定済み | 地 | 隕石 | [範囲](ALL_TASKS_UNIFIED_GACHA.md#spell-range-20-b) ／ [Rank変更保留](MAGIC_RANK_REVIEW.md#rank-6-7-hold) |
| 〇 決定済み | 地 | 土石流 | [地表を流れる前方](ALL_TASKS_UNIFIED_GACHA.md#ground-flow) |
| 〇 決定済み | 地 | 砂界 | [射程・着弾](ALL_TASKS_UNIFIED_GACHA.md#spell-range-14) |
| 〇 決定済み | 地 | 破軍崩山 | 専用魔法・Rank7・AP100・MP30・CT10t（CS1099反映済み） ／ [檮杌](ALL_TASKS_UNIFIED_GACHA.md#taowu-rocks) |
| 〇 決定済み | 太陽 | 焼灼光 | [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) |
| 〇 決定済み | 太陽 | 太陽の矢 | [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) |
| 〇 決定済み | 太陽 | 太陽の怒り | [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) |
| 〇 決定済み | 太陽 | 陽炎柱 | [範囲](ALL_TASKS_UNIFIED_GACHA.md#spell-range-20-b) |
| 〇 決定済み | 太陽 | 太陽光線 | 縦を直線に統一 ／ [直線・個別指定](ALL_TASKS_UNIFIED_GACHA.md#magic-lines) |
| 〇 決定済み | 太陽 | 太陽爆発 | [範囲](ALL_TASKS_UNIFIED_GACHA.md#spell-range-20) ／ [Rank維持](MAGIC_RANK_REVIEW.md) |
| 〇 決定済み | 太陽 | 太陽は昇る | [射程・着弾](ALL_TASKS_UNIFIED_GACHA.md#spell-range-14) |
| 〇 決定済み | 悪 | 混沌槌 | 射程30・指定した敵中心・炸裂10・下降 ／ [範囲15件](ALL_TASKS_UNIFIED_GACHA.md#spell-range-final-15) |
| 〇 決定済み | 悪 | 不浄災禍 | 射程30・指定地点・炸裂20 ／ [範囲15件](ALL_TASKS_UNIFIED_GACHA.md#spell-range-final-15) |
| 〇 決定済み | 悪 | 混沌言霊 | 射程40・放射・魔法/声 ／ [範囲15件](ALL_TASKS_UNIFIED_GACHA.md#spell-range-final-15) |
| 〇 決定済み | 悪 | 冒涜 | 射程40・周囲 ／ [範囲15件](ALL_TASKS_UNIFIED_GACHA.md#spell-range-final-15) |
| 〇 決定済み | 月 | 月光柱 | [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) |
| 〇 決定済み | 月 | 月光線 | 縦を直線に統一 ／ [直線・個別指定](ALL_TASKS_UNIFIED_GACHA.md#magic-lines) |
| 〇 決定済み | 月 | 月撃 | [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) |
| 〇 決定済み | 月 | 月狂 | [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) |
| 〇 決定済み | 月 | 月の道 | [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) |
| 〇 決定済み | 月 | 月光爆発 | [範囲](ALL_TASKS_UNIFIED_GACHA.md#spell-range-20) |
| 〇 決定済み | 月 | 月焔 | [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) |
| 〇 決定済み | 未記載 | 謎掛けの呪縛 | 射程20・敵単体・効果:謎掛け。魔力判定後の威力を精神＋max(知識, 看破)で抵抗し、正の差だけ幻覚・拘束。HPダメージなし ／ [固有判定](ALL_TASKS_UNIFIED_GACHA.md#riddle-green-chain) |
| 〇 決定済み | 未記載 | 平地化 | [Rank・消費](ALL_TASKS_UNIFIED_GACHA.md#magic-rank-27) |
| 〇 決定済み | 未記載 | 森化 | [Rank・消費](ALL_TASKS_UNIFIED_GACHA.md#magic-rank-27) |
| 〇 決定済み | 未記載 | 山岳化 | [Rank・消費](ALL_TASKS_UNIFIED_GACHA.md#magic-rank-27) |
| 〇 決定済み | 未記載 | 丘陵化 | [Rank・消費](ALL_TASKS_UNIFIED_GACHA.md#magic-rank-27) |
| 〇 決定済み | 未記載 | 河川化 | [Rank・消費](ALL_TASKS_UNIFIED_GACHA.md#magic-rank-27) |
| 〇 決定済み | 未記載 | 湖化 | [Rank・消費](ALL_TASKS_UNIFIED_GACHA.md#magic-rank-27) |
| 〇 決定済み | 未記載 | 海化 | [Rank・消費](ALL_TASKS_UNIFIED_GACHA.md#magic-rank-27) |
| 〇 決定済み | 未記載 | 砂漠化 | [Rank・消費](ALL_TASKS_UNIFIED_GACHA.md#magic-rank-27) |
| 〇 決定済み | 未記載 | 沼地化 | [Rank・消費](ALL_TASKS_UNIFIED_GACHA.md#magic-rank-27) |
| 〇 決定済み | 未記載 | 薬草繁茂化 | [Rank・消費](ALL_TASKS_UNIFIED_GACHA.md#magic-rank-27) |
| 〇 決定済み | 未記載 | 峡谷化 | [Rank・消費](ALL_TASKS_UNIFIED_GACHA.md#magic-rank-27) |
| 〇 決定済み | 未記載 | 洞窟化 | [Rank・消費](ALL_TASKS_UNIFIED_GACHA.md#magic-rank-27) |
| 〇 決定済み | 未記載 | 雪原化 | [Rank・消費](ALL_TASKS_UNIFIED_GACHA.md#magic-rank-27) |
| 〇 決定済み | 未記載 | 火山化 | [Rank・消費](ALL_TASKS_UNIFIED_GACHA.md#magic-rank-27) |
| 〇 決定済み | 未記載 | 溶岩化 | [Rank・消費](ALL_TASKS_UNIFIED_GACHA.md#magic-rank-27) |
| 〇 決定済み | 未記載 | 死の霧化 | [Rank・消費](ALL_TASKS_UNIFIED_GACHA.md#magic-rank-27) |
| 〇 決定済み | 未記載 | 応龍の豪雨 | [範囲](ALL_TASKS_UNIFIED_GACHA.md#spell-range-20-b) |
| 〇 決定済み | 未記載 | 霊炎 | [消費](ALL_TASKS_UNIFIED_GACHA.md#magic-mp-batch) |
| 〇 決定済み | 未記載 | 狐火幻惑 | [消費](ALL_TASKS_UNIFIED_GACHA.md#magic-mp-batch) |
| 〇 決定済み | 未記載 | 魔眼 | MPなしを維持 ／ [消費](ALL_TASKS_UNIFIED_GACHA.md#magic-mp-batch) |
| 〇 決定済み | 未記載 | 火山灰 | [範囲](ALL_TASKS_UNIFIED_GACHA.md#spell-range-20) |
| 〇 決定済み | 未記載 | 電漿球 | [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) |
| 〇 決定済み | 未記載 | 噴火 | [上下方向](ALL_TASKS_UNIFIED_GACHA.md#spell-direction-19) ／ [噴火位置・範囲](ALL_TASKS_UNIFIED_GACHA.md#eruption-origin) |
| 〇 決定済み | 未記載 | 電漿熱線 | [直線・個別指定](ALL_TASKS_UNIFIED_GACHA.md#magic-lines) |
| 〇 決定済み | 未記載 | 大噴火 | [上下方向](ALL_TASKS_UNIFIED_GACHA.md#spell-direction-19) ／ [噴火位置・範囲](ALL_TASKS_UNIFIED_GACHA.md#eruption-origin) |
| 〇 決定済み | 未記載 | 放射熱線 | [直線・個別指定](ALL_TASKS_UNIFIED_GACHA.md#magic-lines) |
| 〇 決定済み | 未記載 | 獄炎 | [範囲](ALL_TASKS_UNIFIED_GACHA.md#spell-range-20) ／ [Rank変更保留](MAGIC_RANK_REVIEW.md#rank-6-7-hold) |
| 〇 決定済み | 未記載 | 聖炎 | [範囲](ALL_TASKS_UNIFIED_GACHA.md#spell-range-20) |
| 〇 決定済み | 未記載 | 核火山 | [上下方向](ALL_TASKS_UNIFIED_GACHA.md#spell-direction-19) ／ [噴火位置・範囲](ALL_TASKS_UNIFIED_GACHA.md#eruption-origin) |
| 〇 決定済み | 未記載 | 核爆発 | [範囲](ALL_TASKS_UNIFIED_GACHA.md#spell-range-20) |
| 〇 決定済み | 未記載 | 地底噴火 | [上下方向](ALL_TASKS_UNIFIED_GACHA.md#spell-direction-19) ／ [噴火位置・範囲](ALL_TASKS_UNIFIED_GACHA.md#eruption-origin) |
| 〇 決定済み | 未記載 | 新星爆発 | [範囲](ALL_TASKS_UNIFIED_GACHA.md#spell-range-20) |
| 〇 決定済み | 未記載 | 音波 | [消費](ALL_TASKS_UNIFIED_GACHA.md#magic-mp-batch) ／ [範囲](ALL_TASKS_UNIFIED_GACHA.md#spell-range-20) |
| 〇 決定済み | 未記載 | 幻惑 | 射程15・敵単体。幻覚65・呪い35・命中ダメージ ／ [Rank・消費](ALL_TASKS_UNIFIED_GACHA.md#magic-rank-27) |
| 〇 決定済み | 未記載 | 呪詛 | 対象・範囲の省略は反映時に照合 ／ [Rank・消費](ALL_TASKS_UNIFIED_GACHA.md#magic-rank-27) |
| 〇 決定済み | 未記載 | 幻影呪縛 | 対象・範囲の省略は反映時に照合 ／ [Rank・消費](ALL_TASKS_UNIFIED_GACHA.md#magic-rank-27) |
| 〇 決定済み | 未記載 | 破調 | [Rank・消費](ALL_TASKS_UNIFIED_GACHA.md#magic-rank-27) ／ [範囲](ALL_TASKS_UNIFIED_GACHA.md#spell-range-20) |
| 〇 決定済み | 未記載 | 光粒・機 | MPなしを維持 ／ [消費](ALL_TASKS_UNIFIED_GACHA.md#magic-mp-batch) |
| 〇 決定済み | 未記載 | 高励起光粒 | [Rank・消費](ALL_TASKS_UNIFIED_GACHA.md#magic-rank-27) |
| 〇 決定済み | 未記載 | 刺殺の槍 | [Rank・消費](ALL_TASKS_UNIFIED_GACHA.md#magic-rank-27) |
| 〇 決定済み | 未記載 | 沈黙 | [範囲](ALL_TASKS_UNIFIED_GACHA.md#spell-range-20) |
| 〇 決定済み | 未記載 | 植物の絡み | 射程20・敵単体・地上限定 ／ [範囲15件](ALL_TASKS_UNIFIED_GACHA.md#spell-range-final-15) |
| 〇 決定済み | 未記載 | 九尾幻界 | 射程30・周囲を維持。固有効果は別途検討 ／ [範囲15件](ALL_TASKS_UNIFIED_GACHA.md#spell-range-final-15) |
| 〇 決定済み | 植物 | 緑の鎖 | 射程20・炸裂15・拘束 ／ [範囲](ALL_TASKS_UNIFIED_GACHA.md#riddle-green-chain) ／ [Rank維持](MAGIC_RANK_REVIEW.md) |
| 〇 決定済み | 植物 | 蕁麻の爆発 | [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) |
| 〇 決定済み | 植物 | 広がる茨 | [範囲](ALL_TASKS_UNIFIED_GACHA.md#spell-range-20-b) |
| 〇 決定済み | 植物 | 木々渡り | [手段・Rank・消費](ALL_TASKS_UNIFIED_GACHA.md#magic-method-13) |
| 〇 決定済み | 植物 | 広大な森 | Rank6・MP18・AP60。森生成15ターン。射程の数値は記録なし ／ [手段・Rank・消費](ALL_TASKS_UNIFIED_GACHA.md#magic-method-13) |
| 〇 決定済み | 死霊 | 屍骨隆起 | [上下方向](ALL_TASKS_UNIFIED_GACHA.md#spell-direction-19) |
| 〇 決定済み | 死霊 | 魂回収 | [Rank・消費](ALL_TASKS_UNIFIED_GACHA.md#magic-rank-27) |
| 〇 決定済み | 死霊 | 集団衰弱 | 射程30・指定地点・炸裂20 ／ [範囲15件](ALL_TASKS_UNIFIED_GACHA.md#spell-range-final-15) |
| 〇 決定済み | 毒 | 腐蝕の手 | [Rank・MP](ALL_TASKS_UNIFIED_GACHA.md#magic-rank-mp-15) |
| 〇 決定済み | 毒 | 酸滴 | [Rank・MP](ALL_TASKS_UNIFIED_GACHA.md#magic-rank-mp-15) |
| 〇 決定済み | 毒 | 毒霧 | [射程・範囲](ALL_TASKS_UNIFIED_GACHA.md#legacy-magic-range) ／ [Rank維持](MAGIC_RANK_REVIEW.md) |
| 〇 決定済み | 毒 | 酸の落流 | [Rank・MP](ALL_TASKS_UNIFIED_GACHA.md#magic-rank-mp-15) ／ [射程・範囲](ALL_TASKS_UNIFIED_GACHA.md#legacy-magic-range) |
| 〇 決定済み | 毒 | 腐蝕の雨 | [Rank・MP](ALL_TASKS_UNIFIED_GACHA.md#magic-rank-mp-15) ／ [射程・範囲](ALL_TASKS_UNIFIED_GACHA.md#legacy-magic-range) |
| 〇 決定済み | 毒 | 毒の領域 | [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) |
| 〇 決定済み | 毒 | 溶解の熱線 | [直線・個別指定](ALL_TASKS_UNIFIED_GACHA.md#magic-lines) ／ [Rank変更保留](MAGIC_RANK_REVIEW.md#rank-6-7-hold) |
| 〇 決定済み | 毒 | 毒花粉 | [範囲](ALL_TASKS_UNIFIED_GACHA.md#spell-range-20-b) |
| 〇 決定済み | 毒 | 毒針雨 | [上下方向](ALL_TASKS_UNIFIED_GACHA.md#spell-direction-19) |
| 〇 決定済み | 毒 | 猛毒の奔流 | [範囲](ALL_TASKS_UNIFIED_GACHA.md#spell-range-20-b) |
| 〇 決定済み | 水 | 波の盾 | [防御・力場・治癒](ALL_TASKS_UNIFIED_GACHA.md#defense-force-heal-16) ／ [盾・障壁](ALL_TASKS_UNIFIED_GACHA.md#defense-magic-11) |
| 〇 決定済み | 水 | 覆い隠す霧 | [MP](ALL_TASKS_UNIFIED_GACHA.md#magic-mp-15) ／ [範囲](ALL_TASKS_UNIFIED_GACHA.md#spell-range-20) ／ [霧のみ](ALL_TASKS_UNIFIED_GACHA.md#concealing-mist) |
| 〇 決定済み | 水 | 水面副振動 | [範囲](ALL_TASKS_UNIFIED_GACHA.md#spell-range-20-b) |
| 〇 決定済み | 水 | 水の球 | [横・列の変更](ALL_TASKS_UNIFIED_GACHA.md#spell-range-13) |
| 〇 決定済み | 水 | 水流の鎧 | [防御・力場・治癒](ALL_TASKS_UNIFIED_GACHA.md#defense-force-heal-16) ／ [盾・障壁](ALL_TASKS_UNIFIED_GACHA.md#defense-magic-11) |
| 〇 決定済み | 水 | 気象津波 | [横・列の変更](ALL_TASKS_UNIFIED_GACHA.md#spell-range-13) |
| 〇 決定済み | 水 | 聖水 | [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) |
| 〇 決定済み | 水 | 氷流の一撃 | [直線・個別指定](ALL_TASKS_UNIFIED_GACHA.md#magic-lines) |
| 〇 決定済み | 水 | 高潮 | [横・列の変更](ALL_TASKS_UNIFIED_GACHA.md#spell-range-13) |
| 〇 決定済み | 水 | 異常波 | [範囲](ALL_TASKS_UNIFIED_GACHA.md#spell-range-20) |
| 〇 決定済み | 水 | 海の外套 | [防御・力場・治癒](ALL_TASKS_UNIFIED_GACHA.md#defense-force-heal-16) ／ [盾・障壁](ALL_TASKS_UNIFIED_GACHA.md#defense-magic-11) |
| 〇 決定済み | 水 | 渦巻 | [MP](ALL_TASKS_UNIFIED_GACHA.md#magic-mp-15) ／ [直線・個別指定](ALL_TASKS_UNIFIED_GACHA.md#magic-lines) |
| 〇 決定済み | 水 | 氷流渦巻 | [範囲](ALL_TASKS_UNIFIED_GACHA.md#spell-range-20-b) ／ [Rank変更保留](MAGIC_RANK_REVIEW.md#rank-6-7-hold) |
| 〇 決定済み | 水 | 津波 | [横・列の変更](ALL_TASKS_UNIFIED_GACHA.md#spell-range-13) |
| 〇 決定済み | 水 | 大津波 | [横・列の変更](ALL_TASKS_UNIFIED_GACHA.md#spell-range-13) |
| 〇 決定済み | 水 | 乱流 | 射程0・自身・6ターン ／ [手段・Rank・消費](ALL_TASKS_UNIFIED_GACHA.md#magic-method-13) |
| 〇 決定済み | 水 | 流水の足 | 射程0・自身・6ターン ／ [手段・Rank・消費](ALL_TASKS_UNIFIED_GACHA.md#magic-method-13) |
| 〇 決定済み | 水・結界 | 玄冥水界 | 専用魔法・Rank7・AP100・MP30・CT10t ／ [玄武](ALL_TASKS_UNIFIED_GACHA.md#genbu-water-field) |
| 〇 決定済み | 氷 | 氷結の接触 | [MP](ALL_TASKS_UNIFIED_GACHA.md#magic-mp-15) |
| 〇 決定済み | 氷 | 氷華 | [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) |
| 〇 決定済み | 氷 | 冷気の風 | Rank2維持・縦を直線に統一 ／ [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) ／ [直線・個別指定](ALL_TASKS_UNIFIED_GACHA.md#magic-lines) |
| 〇 決定済み | 氷 | 氷針 | [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) |
| 〇 決定済み | 氷 | 凍結 | [Rank・消費](ALL_TASKS_UNIFIED_GACHA.md#magic-rank-27) |
| 〇 決定済み | 氷 | 氷柱の拡散 | 散弾・近距離ほど高威力。距離別の倍率は別件 ／ [射程・範囲](ALL_TASKS_UNIFIED_GACHA.md#legacy-magic-range) |
| 〇 決定済み | 氷 | 細氷 | [Rank・MP](ALL_TASKS_UNIFIED_GACHA.md#magic-rank-mp-15) ／ [範囲](ALL_TASKS_UNIFIED_GACHA.md#spell-range-20-b) ／ [配分・持続](ALL_TASKS_UNIFIED_GACHA.md#diamond-dust-hit) |
| 〇 決定済み | 氷 | 氷霧 | [Rank・MP](ALL_TASKS_UNIFIED_GACHA.md#magic-rank-mp-15) ／ [範囲](ALL_TASKS_UNIFIED_GACHA.md#spell-range-20-b) ／ [配分・持続](ALL_TASKS_UNIFIED_GACHA.md#diamond-dust-hit) |
| 〇 決定済み | 氷 | 凍雨 | [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) ／ [上下方向](ALL_TASKS_UNIFIED_GACHA.md#spell-direction-19) ／ [個別指定](ALL_TASKS_UNIFIED_GACHA.md#magic-stones) |
| 〇 決定済み | 氷 | 冷気放射 | [範囲](ALL_TASKS_UNIFIED_GACHA.md#spell-range-20) |
| 〇 決定済み | 氷 | 広がる凍結 | [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) ／ [個別指定](ALL_TASKS_UNIFIED_GACHA.md#magic-stones) |
| 〇 決定済み | 氷 | 海中氷柱 | [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) ／ [上下方向](ALL_TASKS_UNIFIED_GACHA.md#spell-direction-19) |
| 〇 決定済み | 氷 | 凍結光線 | [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) ／ [MP](ALL_TASKS_UNIFIED_GACHA.md#magic-mp-15) |
| 〇 決定済み | 氷 | 巨大氷柱 | [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) ／ [上下方向](ALL_TASKS_UNIFIED_GACHA.md#spell-direction-19) ／ [MP](ALL_TASKS_UNIFIED_GACHA.md#magic-mp-15) |
| 〇 決定済み | 氷 | 地吹雪 | [射程・着弾](ALL_TASKS_UNIFIED_GACHA.md#spell-range-14) ／ [Rank・MP](ALL_TASKS_UNIFIED_GACHA.md#magic-rank-mp-15) ／ [射程・範囲](ALL_TASKS_UNIFIED_GACHA.md#legacy-magic-range) |
| 〇 決定済み | 氷 | 氷震 | [氷震](ALL_TASKS_UNIFIED_GACHA.md#icequake) |
| 〇 決定済み | 氷 | 極渦 | [手段・Rank・消費](ALL_TASKS_UNIFIED_GACHA.md#magic-method-13) ／ [射程・範囲](ALL_TASKS_UNIFIED_GACHA.md#legacy-magic-range) |
| 〇 決定済み | 炎 | 火炎 | 射程10・放射 ／ [次回の原本更新](ALL_TASKS_UNIFIED_GACHA.md#fire-review-3) |
| 〇 決定済み | 炎 | 火球 | 射程20・着弾地点で炸裂10 ／ [次回の原本更新](ALL_TASKS_UNIFIED_GACHA.md#fire-review-3) |
| 〇 決定済み | 炎 | 燃焼点 | [MP](ALL_TASKS_UNIFIED_GACHA.md#magic-mp-15) |
| 〇 決定済み | 炎 | 炎の雨 | [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) ／ [上下方向](ALL_TASKS_UNIFIED_GACHA.md#spell-direction-19) ／ [射程・着弾](ALL_TASKS_UNIFIED_GACHA.md#spell-range-14) |
| 〇 決定済み | 炎 | 熱線 | [直線・個別指定](ALL_TASKS_UNIFIED_GACHA.md#magic-lines) |
| 〇 決定済み | 炎 | 落下火球 | 射程20・指定地点に炸裂20 ／ [指定地点](ALL_TASKS_UNIFIED_GACHA.md#falling-fireball) |
| 〇 決定済み | 炎 | 炎の壁 | [Rank・MP](ALL_TASKS_UNIFIED_GACHA.md#magic-rank-mp-15) |
| 〇 決定済み | 炎 | 火炎放射 | [射程・範囲](ALL_TASKS_UNIFIED_GACHA.md#legacy-magic-range) |
| 〇 決定済み | 炎 | 火災旋風 | [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) ／ [MP](ALL_TASKS_UNIFIED_GACHA.md#magic-mp-15) ／ [柱](ALL_TASKS_UNIFIED_GACHA.md#storm-columns) |
| 〇 決定済み | 炎 | 火勢前線 | [横・列の変更](ALL_TASKS_UNIFIED_GACHA.md#spell-range-13) |
| 〇 決定済み | 炎 | 炎収束 | [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) |
| 〇 決定済み | 炎 | 燃焼火炎 | [範囲](ALL_TASKS_UNIFIED_GACHA.md#spell-range-20) |
| 〇 決定済み | 炎 | 炎の嵐 | [MP](ALL_TASKS_UNIFIED_GACHA.md#magic-mp-15) ／ [柱](ALL_TASKS_UNIFIED_GACHA.md#firestorm-column) |
| 〇 決定済み | 炎 | 煉獄 | [射程・範囲](ALL_TASKS_UNIFIED_GACHA.md#legacy-magic-range) |
| 〇 決定済み | 炎・光 | 天火 | 専用魔法・Rank7・AP100・MP30・CT10t ／ [朱雀](ALL_TASKS_UNIFIED_GACHA.md#heavenly-fire) ／ [上下方向](ALL_TASKS_UNIFIED_GACHA.md#spell-direction-19) |
| 〇 決定済み | 砂 | 砂塵の嵐 | [柱](ALL_TASKS_UNIFIED_GACHA.md#storm-columns) |
| 〇 決定済み | 空間 | 次元の扉 | [Rank・消費](ALL_TASKS_UNIFIED_GACHA.md#magic-rank-27) |
| 〇 決定済み | 自然 | 生命樹液 | 射程0は指定済み。対象・範囲の省略は反映時に照合 ／ [Rank・消費](ALL_TASKS_UNIFIED_GACHA.md#magic-rank-27) |
| 〇 決定済み | 血 | 肉喰い蝙蝠 | 既存のHP消費を維持 ／ [消費](ALL_TASKS_UNIFIED_GACHA.md#magic-mp-batch) |
| 〇 決定済み | 血 | 血の飛刃 | 既存のHP消費を維持 ／ [消費](ALL_TASKS_UNIFIED_GACHA.md#magic-mp-batch) |
| 〇 決定済み | 血 | 禍つ血 | 既存のHP消費を維持。対象・範囲の省略は反映時に照合 ／ [消費](ALL_TASKS_UNIFIED_GACHA.md#magic-mp-batch) |
| 〇 決定済み | 血 | 深紅の大嵐 | 既存のHP消費を維持 ／ [消費](ALL_TASKS_UNIFIED_GACHA.md#magic-mp-batch) |
| 〇 決定済み | 言霊 | 力の言葉 | 放射 ／ [消費](ALL_TASKS_UNIFIED_GACHA.md#magic-mp-batch) ／ [放射](ALL_TASKS_UNIFIED_GACHA.md#great-storm) |
| 〇 決定済み | 言霊 | 言霊・命 | 魔法/声。射程10・味方単体・攻撃50・命中50 ／ [手段・Rank・消費](ALL_TASKS_UNIFIED_GACHA.md#magic-method-13) ／ [魔法/声](ALL_TASKS_UNIFIED_GACHA.md#word-magic-methods) |
| 〇 決定済み | 言霊 | 言霊・縛 | 攻撃手段は魔法/声。追加の見直しは保留 ／ [魔法/声](ALL_TASKS_UNIFIED_GACHA.md#word-magic-methods) |
| 〇 決定済み | 言霊 | 言霊・黙 | 攻撃手段は魔法/声。追加の見直しは保留 ／ [手段・Rank・消費](ALL_TASKS_UNIFIED_GACHA.md#magic-method-13) ／ [魔法/声](ALL_TASKS_UNIFIED_GACHA.md#word-magic-methods) |
| 〇 決定済み | 言霊 | 言霊・退 | 攻撃手段は魔法/声。追加の見直しは保留 ／ [魔法/声](ALL_TASKS_UNIFIED_GACHA.md#word-magic-methods) |
| 〇 決定済み | 重力 | 超重力 | 射程20・敵単体・移動と速度を3ターン低下 ／ [効果指定](ALL_TASKS_UNIFIED_GACHA.md#magic-power-check) |
| 〇 決定済み | 重力 | 重力の場 | [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) |
| 〇 決定済み | 重力 | 斥力 | [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) |
| 〇 決定済み | 重力 | 潮汐力 | [範囲](ALL_TASKS_UNIFIED_GACHA.md#spell-range-20-b) |
| 〇 決定済み | 重力 | 重力波 | [横・列の変更](ALL_TASKS_UNIFIED_GACHA.md#spell-range-13) ／ [Rank変更保留](MAGIC_RANK_REVIEW.md#rank-6-7-hold) |
| 〇 決定済み | 重力 | 黒穴 | [範囲](ALL_TASKS_UNIFIED_GACHA.md#spell-range-20-b) |
| 〇 決定済み | 重力 | 万物呑喰 | 専用魔法・Rank7・AP100・MP30・CT10t（CS1096反映済み） ／ [饕餮](ALL_TASKS_UNIFIED_GACHA.md#taotie-devour) |
| 〇 決定済み | 重力 | 重力レンズ | 射程40・指定地点・炸裂20 ／ [範囲15件](ALL_TASKS_UNIFIED_GACHA.md#spell-range-final-15) ／ [Rank変更保留](MAGIC_RANK_REVIEW.md#rank-6-7-hold) |
| 〇 決定済み | 金属・光 | 白銀の嵐 | 専用魔法・Rank7・AP100・MP30・CT10t・持続3ターン・各回45％（バッチ補正） ／ [白虎](ALL_TASKS_UNIFIED_GACHA.md#silver-storm) |
| 〇 決定済み | 錬金 | 爆薬 | [消費](ALL_TASKS_UNIFIED_GACHA.md#magic-mp-batch) |
| 〇 決定済み | 闇 | 深い闇 | [Rank・MP](ALL_TASKS_UNIFIED_GACHA.md#magic-rank-mp-15) |
| 〇 決定済み | 闇 | 無月の闇 | [範囲](ALL_TASKS_UNIFIED_GACHA.md#spell-range-20-b) |
| 〇 決定済み | 闇 | 溢れる闇 | [消費](ALL_TASKS_UNIFIED_GACHA.md#magic-mp-batch) ／ [射程・範囲](ALL_TASKS_UNIFIED_GACHA.md#legacy-magic-range) |
| 〇 決定済み | 闇 | 常闇の檻 | [Rank・MP](ALL_TASKS_UNIFIED_GACHA.md#magic-rank-mp-15) |
| 〇 決定済み | 闇 | 常闇の吸引 | [射程・着弾](ALL_TASKS_UNIFIED_GACHA.md#spell-range-14) ／ [消費](ALL_TASKS_UNIFIED_GACHA.md#magic-mp-batch) ／ [射程・範囲](ALL_TASKS_UNIFIED_GACHA.md#legacy-magic-range) |
| 〇 決定済み | 闇 | 影の膜 | 射程0・自身・6ターン ／ [手段・Rank・消費](ALL_TASKS_UNIFIED_GACHA.md#magic-method-13) |
| 〇 決定済み | 闇 | 夜の衣 | [手段・Rank・消費](ALL_TASKS_UNIFIED_GACHA.md#magic-method-13) |
| 〇 決定済み | 闇 | 天地混沌 | 専用魔法・Rank7・AP100・MP30・CT10t（CS1100反映済み） ／ [混沌](ALL_TASKS_UNIFIED_GACHA.md#hundun-chaos) |
| 〇 決定済み | 闇 | 闇減光 | 射程20・指定地点・炸裂10・霧3ターン ／ [範囲15件](ALL_TASKS_UNIFIED_GACHA.md#spell-range-final-15) |
| 〇 決定済み | 闇 | 暗黒星雲 | 射程30・指定地点・炸裂20・盲目と霧3ターン ／ [範囲15件](ALL_TASKS_UNIFIED_GACHA.md#spell-range-final-15) |
| 〇 決定済み | 闇 | 暗闇 | 射程10・敵単体 ／ [範囲15件](ALL_TASKS_UNIFIED_GACHA.md#spell-range-final-15) |
| 〇 決定済み | 闇 | 闇線 | 射程20・直線・貫通維持 ／ [範囲15件](ALL_TASKS_UNIFIED_GACHA.md#spell-range-final-15) |
| 〇 決定済み | 闇 | 虚無の渦 | 射程20・炸裂15・引き寄せ ／ [範囲15件](ALL_TASKS_UNIFIED_GACHA.md#spell-range-final-15) |
| 〇 決定済み | 闇 | 虚無球 | 射程40・炸裂20 ／ [範囲15件](ALL_TASKS_UNIFIED_GACHA.md#spell-range-final-15) |
| 〇 決定済み | 防御 | 盾 | [防御・力場・治癒](ALL_TASKS_UNIFIED_GACHA.md#defense-force-heal-16) ／ [盾・障壁](ALL_TASKS_UNIFIED_GACHA.md#defense-magic-11) |
| 〇 決定済み | 防御 | 硬盾 | [味方単体](ALL_TASKS_UNIFIED_GACHA.md#support-single-20) ／ [盾・障壁](ALL_TASKS_UNIFIED_GACHA.md#defense-magic-11) |
| 〇 決定済み | 防御 | 吸収の帯 | [味方単体](ALL_TASKS_UNIFIED_GACHA.md#support-single-20) ／ [盾・障壁](ALL_TASKS_UNIFIED_GACHA.md#defense-magic-11) |
| 〇 決定済み | 防御 | 弾力球 | [味方単体](ALL_TASKS_UNIFIED_GACHA.md#support-single-20) ／ [盾・障壁](ALL_TASKS_UNIFIED_GACHA.md#defense-magic-11) |
| 〇 決定済み | 防御 | 命の泡 | [味方単体](ALL_TASKS_UNIFIED_GACHA.md#support-single-20) ／ [盾・障壁](ALL_TASKS_UNIFIED_GACHA.md#defense-magic-11) ／ [固有仕様](ALL_TASKS_UNIFIED_GACHA.md#bubble-ward) |
| 〇 決定済み | 防御 | 魔法の守り | [味方単体](ALL_TASKS_UNIFIED_GACHA.md#support-single-20) ／ [盾・障壁](ALL_TASKS_UNIFIED_GACHA.md#defense-magic-11) ／ [固有仕様](ALL_TASKS_UNIFIED_GACHA.md#bubble-ward) |
| 〇 決定済み | 防御 | 三重の盾 | [射程・着弾](ALL_TASKS_UNIFIED_GACHA.md#spell-range-14) ／ [盾・障壁](ALL_TASKS_UNIFIED_GACHA.md#defense-magic-11) |
| 〇 決定済み | 防御 | 聖域・機 | Rank3・MP10・AP60。結界2ターン。射程の数値は記録なし ／ [Rank・消費](ALL_TASKS_UNIFIED_GACHA.md#magic-rank-27) |
| 〇 決定済み | 雷 | 放電 | [雷の確定表](ALL_TASKS_UNIFIED_GACHA.md#lightning-25) |
| 〇 決定済み | 雷 | 放電接触 | [MP](ALL_TASKS_UNIFIED_GACHA.md#magic-mp-15) ／ [雷の確定表](ALL_TASKS_UNIFIED_GACHA.md#lightning-25) |
| 〇 決定済み | 雷 | 雷火 | [雷の確定表](ALL_TASKS_UNIFIED_GACHA.md#lightning-25) |
| 〇 決定済み | 雷 | 電弧放電 | [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) ／ [MP](ALL_TASKS_UNIFIED_GACHA.md#magic-mp-15) ／ [雷の確定表](ALL_TASKS_UNIFIED_GACHA.md#lightning-25) |
| 〇 決定済み | 雷 | 落雷 | [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) ／ [雷の確定表](ALL_TASKS_UNIFIED_GACHA.md#lightning-25) |
| 〇 決定済み | 雷 | 雷雲 | [Rank・MP](ALL_TASKS_UNIFIED_GACHA.md#magic-rank-mp-15) ／ [雷の確定表](ALL_TASKS_UNIFIED_GACHA.md#lightning-25) |
| 〇 決定済み | 雷 | 雷網 | [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) ／ [雷の確定表](ALL_TASKS_UNIFIED_GACHA.md#lightning-25) |
| 〇 決定済み | 雷 | 前駆放電 | [雷の確定表](ALL_TASKS_UNIFIED_GACHA.md#lightning-25) |
| 〇 決定済み | 雷 | 火花放電 | [雷の確定表](ALL_TASKS_UNIFIED_GACHA.md#lightning-25) |
| 〇 決定済み | 雷 | 雷雨 | [Rank・MP](ALL_TASKS_UNIFIED_GACHA.md#magic-rank-mp-15) ／ [雷の確定表](ALL_TASKS_UNIFIED_GACHA.md#lightning-25) |
| 〇 決定済み | 雷 | 青色噴流 | [雷の確定表](ALL_TASKS_UNIFIED_GACHA.md#lightning-25) |
| 〇 決定済み | 雷 | 球雷 | [MP](ALL_TASKS_UNIFIED_GACHA.md#magic-mp-15) ／ [雷の確定表](ALL_TASKS_UNIFIED_GACHA.md#lightning-25) |
| 〇 決定済み | 雷 | 雷嵐 | [MP](ALL_TASKS_UNIFIED_GACHA.md#magic-mp-15) ／ [雷の確定表](ALL_TASKS_UNIFIED_GACHA.md#lightning-25) |
| 〇 決定済み | 雷 | 巨大雷噴流 | [雷の確定表](ALL_TASKS_UNIFIED_GACHA.md#lightning-25) |
| 〇 決定済み | 雷 | 雷円環 | [雷の確定表](ALL_TASKS_UNIFIED_GACHA.md#lightning-25) ／ [Rank変更保留](MAGIC_RANK_REVIEW.md#rank-6-7-hold) |
| 〇 決定済み | 雷 | 正極性落雷 | [Rank・MP](ALL_TASKS_UNIFIED_GACHA.md#magic-rank-mp-15) ／ [雷の確定表](ALL_TASKS_UNIFIED_GACHA.md#lightning-25) |
| 〇 決定済み | 雷 | 側撃雷 | [MP](ALL_TASKS_UNIFIED_GACHA.md#magic-mp-15) ／ [雷の確定表](ALL_TASKS_UNIFIED_GACHA.md#lightning-25) |
| 〇 決定済み | 雷 | 火山雷 | [MP](ALL_TASKS_UNIFIED_GACHA.md#magic-mp-15) ／ [雷の確定表](ALL_TASKS_UNIFIED_GACHA.md#lightning-25) ／ [Rank変更保留](MAGIC_RANK_REVIEW.md#rank-6-7-hold) |
| 〇 決定済み | 雷 | 高層放電 | [MP](ALL_TASKS_UNIFIED_GACHA.md#magic-mp-15) ／ [雷の確定表](ALL_TASKS_UNIFIED_GACHA.md#lightning-25) |
| 〇 決定済み | 雷 | 神雷 | [雷の確定表](ALL_TASKS_UNIFIED_GACHA.md#lightning-25) |
| 〇 決定済み | 雷 | 万雷 | [Rank・MP](ALL_TASKS_UNIFIED_GACHA.md#magic-rank-mp-15) ／ [雷の確定表](ALL_TASKS_UNIFIED_GACHA.md#lightning-25) |
| 〇 決定済み | 雷 | 連鎖球雷 | [雷の確定表](ALL_TASKS_UNIFIED_GACHA.md#lightning-25) ／ [Rank変更保留](MAGIC_RANK_REVIEW.md#rank-6-7-hold) |
| 〇 決定済み | 雷 | 放電の盾 | 本体の未完成欄に残っていても仕様は確定済み ／ [雷の確定表](ALL_TASKS_UNIFIED_GACHA.md#lightning-25) |
| 〇 決定済み | 雷 | 雷誘導 | 本体の未完成欄に残っていても仕様は確定済み ／ [雷の確定表](ALL_TASKS_UNIFIED_GACHA.md#lightning-25) |
| 〇 決定済み | 雷 | 巨大積乱雲 | 本体の未完成欄に残っていても仕様は確定済み ／ [雷の確定表](ALL_TASKS_UNIFIED_GACHA.md#lightning-25) ／ [威力分割](ALL_TASKS_UNIFIED_GACHA.md#thundercloud-power) |
| 〇 決定済み | 雷 | 春雷 | 専用魔法・Rank7・AP100・MP30・CT10t（CS1095反映済み） ／ [青龍](ALL_TASKS_UNIFIED_GACHA.md#spring-thunder) |
| 〇 決定済み | 音 | 超音波 | [範囲](ALL_TASKS_UNIFIED_GACHA.md#spell-range-20) |
| 〇 決定済み | 音 | 低周波 | [範囲](ALL_TASKS_UNIFIED_GACHA.md#spell-range-20) |
| 〇 決定済み | 音 | 定常波 | [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) |
| 〇 決定済み | 音 | 不和の音 | [範囲](ALL_TASKS_UNIFIED_GACHA.md#spell-range-20) |
| 〇 決定済み | 音 | 衝撃音 | [範囲](ALL_TASKS_UNIFIED_GACHA.md#spell-range-20) ／ [Rank変更保留](MAGIC_RANK_REVIEW.md#rank-6-7-hold) |
| 〇 決定済み | 風 | 上昇烈風 | [消費](ALL_TASKS_UNIFIED_GACHA.md#magic-mp-batch) ／ [射程・範囲](ALL_TASKS_UNIFIED_GACHA.md#legacy-magic-range) |
| 〇 決定済み | 風 | 風前線 | [横・列の変更](ALL_TASKS_UNIFIED_GACHA.md#spell-range-13) |
| 〇 決定済み | 風 | 滑降風 | [範囲](ALL_TASKS_UNIFIED_GACHA.md#spell-range-20-b) |
| 〇 決定済み | 風 | 塵旋風 | [柱](ALL_TASKS_UNIFIED_GACHA.md#storm-columns) |
| 〇 決定済み | 風 | 大型下降噴流 | [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) ／ [上下方向](ALL_TASKS_UNIFIED_GACHA.md#spell-direction-19) |
| 〇 決定済み | 風 | 風乱流 | [範囲](ALL_TASKS_UNIFIED_GACHA.md#spell-range-20-b) |
| 〇 決定済み | 風 | 下降噴流 | [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) ／ [上下方向](ALL_TASKS_UNIFIED_GACHA.md#spell-direction-19) |
| 〇 決定済み | 風 | 小型下降噴流 | [射程・範囲](ALL_TASKS_UNIFIED_GACHA.md#legacy-magic-range) |
| 〇 決定済み | 風 | 山越風 | [Rank](ALL_TASKS_UNIFIED_GACHA.md#spell-rank-changes) ／ [横・列の変更](ALL_TASKS_UNIFIED_GACHA.md#spell-range-13) |
| 〇 決定済み | 風 | 竜巻 | [柱](ALL_TASKS_UNIFIED_GACHA.md#storm-columns) |
| 〇 決定済み | 風 | 水上竜巻 | [消費](ALL_TASKS_UNIFIED_GACHA.md#magic-mp-batch) ／ [柱](ALL_TASKS_UNIFIED_GACHA.md#storm-columns) |
| 〇 決定済み | 風 | 風噴流 | 縦を直線に統一 ／ [直線・個別指定](ALL_TASKS_UNIFIED_GACHA.md#magic-lines) |
| 〇 決定済み | 風 | 砂塵暴風 | [全体・吹き飛ばし](ALL_TASKS_UNIFIED_GACHA.md#magic-area-types) ／ [Rank変更保留](MAGIC_RANK_REVIEW.md#rank-6-7-hold) |
| 〇 決定済み | 風 | 大嵐 | [持続](ALL_TASKS_UNIFIED_GACHA.md#great-storm) ／ [Rank変更保留](MAGIC_RANK_REVIEW.md#rank-6-7-hold) |
| 〇 決定済み | 風 | 広莫の凶風 | 専用魔法・Rank7・AP100・MP30・CT10t（CS1097反映済み） ／ [窮奇](ALL_TASKS_UNIFIED_GACHA.md#qiongqi-wind) |

<a id="checked-spells"></a>

## 〇 問題なし

敵を指定して範囲・炸裂を省略した行は、[攻撃準備時の範囲判定](../frontend/src/lib/v39-attack-preparation.js#L99)に合わせて単体扱いとした。対象も空欄の行にはこの判断を適用しない。

| 状態 | 系統 | 魔法名 | 確認内容・根拠 |
|---|---|---|---|
| 〇 問題なし | 光 | 光屈折 | 射程20・味方単体 |
| 〇 問題なし | 光 | 光分光 | 射程20・敵・放射 |
| 〇 問題なし | 光 | 光収束 | 射程30・敵・単体 |
| 〇 問題なし | 光 | 光迷彩 | 射程30・味方単体 |
| 〇 問題なし | 光 | 七彩閃光 | 射程20・敵単体 |
| 〇 問題なし | 光 | 七彩の眼 | 射程30・味方単体 |
| 〇 問題なし | 光 | 七彩放射 | 射程30・敵・放射 |
| 〇 問題なし | 光 | 閃光 | 射程10・敵。範囲省略（単体扱い） |
| 〇 問題なし | 光 | 光線 | 射程20・敵。範囲省略（単体扱い） |
| 〇 問題なし | 光 | 焼け付く光 | 射程10・敵。範囲省略（単体扱い） |
| 〇 問題なし | 光/魔術 | 魔法解除の光 | 射程20・敵。範囲省略（単体扱い） ／ [Rank維持](MAGIC_RANK_REVIEW.md) |
| 〇 問題なし | 地 | 円盤石 | 射程20・敵単体 |
| 〇 問題なし | 地 | 流砂 | 現状維持 ／ [流砂・砂地獄](ALL_TASKS_UNIFIED_GACHA.md#sand-trap) |
| 〇 問題なし | 地 | 砂嵐 | 射程20・周囲・1回。地上と空中に命中 ／ [現状維持](ALL_TASKS_UNIFIED_GACHA.md#spell-data-queue) |
| 〇 問題なし | 地 | 水晶の冠 | 自身 |
| 〇 問題なし | 太陽 | 陽光 | 射程10・敵単体 |
| 〇 問題なし | 太陽 | 太陽熱 | 射程10・敵単体 |
| 〇 問題なし | 太陽 | 太陽の衣 | 射程20・味方単体 |
| 〇 問題なし | 太陽 | 太陽の金属 | 射程40・味方単体 |
| 〇 問題なし | 悪 | 混沌破片 | 射程20・敵単体 |
| 〇 問題なし | 悪 | 善解除 | 射程30・敵単体 |
| 〇 問題なし | 悪 | 不浄霊気 | 射程30・味方単体 |
| 〇 問題なし | 月 | 月光 | 射程10・味方単体 |
| 〇 問題なし | 月 | 月刃 | 射程20・敵単体 |
| 〇 問題なし | 月 | 月の魅惑 | 射程20・敵単体 |
| 〇 問題なし | 月 | 月の刻印 | 射程20・敵単体 |
| 〇 問題なし | 月 | 月弓 | 射程30・敵単体 |
| 〇 問題なし | 月 | 月の金属 | 射程40・味方単体 |
| 〇 問題なし | 月 | 月の出の矢 | 射程40・敵単体 ／ [Rank維持](MAGIC_RANK_REVIEW.md) |
| 〇 問題なし | 未記載 | 罪の炎 | 射程30・敵・円・炸裂10 |
| 〇 問題なし | 未記載 | 強化破り・全体 | 射程20・全体のまま ／ [範囲](ALL_TASKS_UNIFIED_GACHA.md#spell-range-20) |
| 〇 問題なし | 植物 | 植物の拘束 | 射程10・敵単体 |
| 〇 問題なし | 植物 | 森の友 | 自身 |
| 〇 問題なし | 植物 | 棘の植物 | 射程20・敵単体 |
| 〇 問題なし | 植物 | 樹皮の肌 | 射程20・味方単体 |
| 〇 問題なし | 植物 | 輪縄 | 射程20・敵単体 |
| 〇 問題なし | 植物 | 菌糸網 | 自身 |
| 〇 問題なし | 植物 | 聳え立つ大木 | 射程20・単体の壁 |
| 〇 問題なし | 死霊 | 衰弱 | 射程10・敵単体 |
| 〇 問題なし | 死霊 | 霊体凝固 | 射程30・地点・単体 |
| 〇 問題なし | 死霊 | 生命消失 | 射程40・敵単体 |
| 〇 問題なし | 毒 | 腐食の風 | 射程30・敵・放射 |
| 〇 問題なし | 毒 | 超熱融解 | 射程40・敵・単体 ／ [Rank変更保留](MAGIC_RANK_REVIEW.md#rank-6-7-hold) |
| 〇 問題なし | 水 | 雨雲 | 戦場 |
| 〇 問題なし | 水 | 水力 | 射程10・敵。範囲省略（単体扱い） |
| 〇 問題なし | 水 | 川の鞭 | 射程10・敵。範囲省略（単体扱い） |
| 〇 問題なし | 氷 | 冷却 | 射程10・敵・単体 |
| 〇 問題なし | 氷 | 霧氷 | 射程20・敵・単体 |
| 〇 問題なし | 氷 | 雪景色 | 射程20・敵単体 |
| 〇 問題なし | 氷 | 雪曇 | 戦場 |
| 〇 問題なし | 氷 | 吹雪 | 戦場 |
| 〇 問題なし | 氷 | 冷気の光線 | 射程20・敵。範囲省略（単体扱い） |
| 〇 問題なし | 氷 | 氷柱弾 | 射程20・敵。範囲省略（単体扱い） |
| 〇 問題なし | 炎 | 爆燃 | 現状維持 ／ [範囲](ALL_TASKS_UNIFIED_GACHA.md#spell-range-20) |
| 〇 問題なし | 炎/光/回復 | 生命の金炎 | 射程10・周囲 |
| 〇 問題なし | 炎/回復 | 再誕の炎 | 自身 |
| 〇 問題なし | 重力 | 重歪 | 射程10・敵単体 |
| 〇 問題なし | 重力 | 軽量 | 射程10・味方単体 |
| 〇 問題なし | 重力 | 重圧 | 射程20・敵単体 |
| 〇 問題なし | 重力 | 吸引 | 射程20・敵単体 |
| 〇 問題なし | 重力 | 無重力 | 射程20・味方単体 |
| 〇 問題なし | 重力 | 圧壊球 | 射程30・敵単体 |
| 〇 問題なし | 重力 | 重力落下 | 射程30・敵単体 |
| 〇 問題なし | 重力 | 放免 | 射程30・味方単体 |
| 〇 問題なし | 重力 | 潮汐破砕 | 射程40・敵・単体 |
| 〇 問題なし | 重力 | 排斥 | 射程40・敵・放射 ／ [Rank変更保留](MAGIC_RANK_REVIEW.md#rank-6-7-hold) |
| 〇 問題なし | 闇 | 闇遮光 | 射程30・味方単体 |
| 〇 問題なし | 闇 | 安息の闇 | 射程40・地点・周囲・炸裂20 |
| 〇 問題なし | 闇 | 生命力吸収 | 射程10・敵単体 |
| 〇 問題なし | 闇 | 呪闇 | 射程10・敵。範囲省略（単体扱い） |
| 〇 問題なし | 音 | 音収束 | 射程20・敵・単体 |
| 〇 問題なし | 音 | 静音 | 射程20・敵単体 |
| 〇 問題なし | 音 | 音共鳴 | 射程20・敵・単体 |
| 〇 問題なし | 音 | 絶叫 | 射程20・敵・放射 |
| 〇 問題なし | 音 | 音圧波 | 射程30・敵・放射 |
| 〇 問題なし | 音 | 威服 | 射程30・敵単体 |
| 〇 問題なし | 音 | 破砕 | 射程40・敵単体 |
| 〇 問題なし | 風 | 纏風 | 自身 |
| 〇 問題なし | 風 | 雲操作 | 戦場 |
| 〇 問題なし | 風 | 天候操作 | 戦場 |
| 〇 問題なし | 風 | 神息 | 射程40・敵・放射 |
| 〇 問題なし | 風 | 暴風雨 | 戦場 |
| 〇 問題なし | 風 | 突風 | 射程10・敵。範囲省略（単体扱い） |

<a id="draft-spells"></a>

## 本文未完成

本体JSONの「力場弾」から「輝く虹」までの並びで、元行動A・未完成のうち、上の決定済みを除いた候補。攻撃手段が未記入のため魔法かどうかは未確定。Lvは習得Lvで、Rankとは別。

| 状態 | 系統 | 魔法名 | 確認内容・根拠 |
|---|---|---|---|
| 本文未完成 | 光 | 幻日 | Lv3 |
| 本文未完成 | 光 | 光蜃気楼 | Lv5 |
| 本文未完成 | 光 | 夜光雲 | Lv6 |
| 本文未完成 | 光 | 七彩障壁 | Lv5 |
| 本文未完成 | 光 | 七彩結界 | Lv6 |
| 本文未完成 | 力場 | 浮床 | Lv2 |
| 本文未完成 | 地 | 石形成 | Lv1 |
| 本文未完成 | 地 | 燃料の球 | Lv2 |
| 本文未完成 | 地 | 沼水 | Lv2 |
| 本文未完成 | 地 | 大沼 | Lv3 |
| 本文未完成 | 地 | 地盤液状化 | Lv4 |
| 本文未完成 | 地 | 地形変動 | Lv4 |
| 本文未完成 | 地 | 水晶の領域 | Lv5 |
| 本文未完成 | 地 | 反射水晶 | Lv5 |
| 本文未完成 | 地 | 旱魃 | Lv6 |
| 本文未完成 | 地 | 水晶の吹き荒れる世界 | Lv7 |
| 本文未完成 | 太陽 | 白昼 | Lv3 |
| 本文未完成 | 太陽 | 陽光の盾 | Lv3 |
| 本文未完成 | 太陽 | 陽光の帳 | Lv6 |
| 本文未完成 | 悪 | 対善防護 | Lv1 |
| 本文未完成 | 悪 | 悪属性武器 | Lv2 |
| 本文未完成 | 悪 | 対善魔法陣 | Lv3 |
| 本文未完成 | 悪 | 不浄光輪 | Lv5 |
| 本文未完成 | 月 | 月食 | Lv5 |
| 本文未完成 | 月 | 月光の帳 | Lv6 |
| 本文未完成 | 月 | 月は満ちる | Lv7 |
| 本文未完成 | 未記載 | 探知防壁 | Lv6 |
| 本文未完成 | 未記載 | 神聖武器 | Lv5 |
| 本文未完成 | 植物 | 良い木の実 | Lv1 |
| 本文未完成 | 植物 | 急成長 | Lv3 |
| 本文未完成 | 植物 | 茨の肉体 | Lv4 |
| 本文未完成 | 植物 | 樹冠領域 | Lv5 |
| 本文未完成 | 植物 | 森羅 | Lv5 |
| 本文未完成 | 植物 | 聖樹 | Lv6 |
| 本文未完成 | 植物 | 世界樹 | Lv7 |
| 本文未完成 | 植物 | 沙羅双樹の守り | Lv7 |
| 本文未完成 | 死霊 | 霊触 | Lv1 |
| 本文未完成 | 死霊 | 仮生命 | Lv1 |
| 本文未完成 | 死霊 | 死体活性 | Lv2 |
| 本文未完成 | 死霊 | 骨格活性 | Lv2 |
| 本文未完成 | 死霊 | 死蝕 | Lv2 |
| 本文未完成 | 死霊 | 死霊感応 | Lv2 |
| 本文未完成 | 死霊 | 生命流出 | Lv3 |
| 本文未完成 | 死霊 | 死霊停滞 | Lv3 |
| 本文未完成 | 死霊 | 霊体顕現 | Lv4 |
| 本文未完成 | 死霊 | 怨念残留 | Lv4 |
| 本文未完成 | 死霊 | 死霊集積 | Lv5 |
| 本文未完成 | 死霊 | 怨念凝集 | Lv5 |
| 本文未完成 | 死霊 | 屍者群起 | Lv6 |
| 本文未完成 | 死霊 | 死者変異 | Lv6 |
| 本文未完成 | 死霊 | 不死化 | Lv7 |
| 本文未完成 | 死霊 | 死霊領域 | Lv7 |
| 本文未完成 | 死霊 | 生命侵食 | Lv4 |
| 本文未完成 | 毒 | 死体爆弾 | Lv3 |
| 本文未完成 | 毒 | 毒化 | Lv3 |
| 本文未完成 | 毒 | 致死毒 | Lv5 |
| 本文未完成 | 氷 | 極夜 | Lv6 |
| 本文未完成 | 炎 | 炎噴流 | [射程20・直線は確定](ALL_TASKS_UNIFIED_GACHA.md#fire-review-3) ／ Lv2 |
| 本文未完成 | 炎 | 煙幕 | Lv2 |
| 本文未完成 | 炎 | 炎環 | Lv3 |
| 本文未完成 | 闇 | 闇幕 | Lv2 |
| 本文未完成 | 闇 | 影の投射 | Lv3 |
| 本文未完成 | 闇 | 闇蝕 | Lv5 |
| 本文未完成 | 闇 | 闇吸光 | Lv6 |
| 本文未完成 | 闇 | 聖なる闇 | Lv6 |
| 本文未完成 | 音 | 音浮揚 | Lv4 |
| 本文未完成 | 音 | 音相殺 | Lv5 |
| 本文未完成 | 音 | 聖歌 | Lv7 |
| 本文未完成 | 風 | 壁風 | Lv1 |
| 本文未完成 | 風 | 風足 | Lv2 |
| 本文未完成 | 風 | 空足 | Lv4 |
| 本文未完成 | 魂 | 魂視 | Lv1 |
| 本文未完成 | 魂 | 魂感応 | Lv2 |
| 本文未完成 | 魂 | 魂の残響 | Lv3 |
| 本文未完成 | 魂 | 魂干渉 | Lv3 |
| 本文未完成 | 魂 | 魂侵食 | Lv4 |
| 本文未完成 | 魂 | 魂離脱 | Lv5 |
| 本文未完成 | 魂 | 魂転移 | Lv5 |
| 本文未完成 | 魂 | 魂定着 | Lv6 |
| 本文未完成 | 魂 | 魂分裂 | Lv6 |
| 本文未完成 | 魂 | 魂融合 | Lv6 |
| 本文未完成 | 魂 | 魂封印 | Lv7 |
| 本文未完成 | 魂 | 魂崩壊 | Lv7 |
