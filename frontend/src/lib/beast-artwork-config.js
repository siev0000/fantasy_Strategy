import {createMonsterSheetLookup} from './artwork-path.js';

// Image-only mapping, four columns by three rows, numbered left to right.
const sheets={
  '魔獣_ユニット集.webp':[
    'マンティコア','キメラ','グリフォン','アウルベア',
    'スフィンクス','ディスプレイサービースト','バシリスク','ハイドラ',
    'ヘルハウンド','ブレット','コカトリス','ヒッポグリフ'
  ],
  '魔獣_ユニット集2.webp':[
    'フェニックス','サラマンダー','ペルーダ','ガーゴイル',
    'アスピドケロン','カトブレパス','クラーケン','オルトロス',
    'ビホルダー','ケルベロス','ペリュトン','ケートス'
  ]
};

const beastSheets=createMonsterSheetLookup(sheets);
export const BEAST_ARTWORK_ENTRIES=beastSheets.entries;
export const resolveBeastArtworkReference=beastSheets.resolve;
