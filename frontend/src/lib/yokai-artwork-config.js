import {createMonsterSheetLookup} from './artwork-path.js';

// Image references only; unit abilities and fusion recipes remain sheet-managed.
// Four columns by three rows, numbered left to right from the top.
const sheets = {
  '妖怪_ユニット集1.webp': [
    '天狗', '河童', '絡新婦', '鬼火',
    '雪女', '鵺', 'がしゃどくろ', '妖狐',
    '九尾狐', '火車', '相柳', '猫又'
  ],
  '妖怪_ユニット集2.webp': [
    '饕餮', '窮奇', '檮杌', '混沌',
    '青龍', '白虎', '朱雀', '玄武',
    '白沢', '麒麟', '応龍', '犼'
  ]
};

const yokaiSheets=createMonsterSheetLookup(sheets,[
  {name:'鬼車',fileName:'モンスター_ユニット集2.webp',slotNumber:8}
]);
export const YOKAI_ARTWORK_ENTRIES=yokaiSheets.entries;
export const resolveYokaiArtworkReference=yokaiSheets.resolve;
