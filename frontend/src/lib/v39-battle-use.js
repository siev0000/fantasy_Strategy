// One map per combatant in the battle runtime. Flags are not turn deadlines.
const prefix = '戦闘使用済:';
const key = row => prefix + String(row?.無刀元 || row?.名前 || '').trim();
export const limitedToBattle = row => row?.戦闘回数 === 1 && !!String(row.名前 ?? '').trim();
export const usedInBattle = (entries,row) => limitedToBattle(row) && entries?.[key(row)] === true;
export const markBattleUse = row => limitedToBattle(row) ? {[key(row)]:true} : {};
export const isBattleUseEntry = (name,value) => name.startsWith(prefix) && value === true;
