import {combineV39Resistance,normalizeV39ReductionKey,readV39ReductionField} from '../lib/v39-reduction-keys.js';
import {V39_SIZ_STATUS_BALANCE} from '../lib/v39-gameplay-balance.js';

export function formatStatusCompact(status) {
  if (!status) return "-";
  return `HP${status.HP} 攻${status.攻撃} 防${status.防御} 魔${status.魔力} 精${status.精神} 速${status.速度} 命${status.命中} SIZ${status.SIZ}`;
}

export function rowStatusVector(row, options = {}) {
  const fields = Array.isArray(options?.statusGrowthFields) ? options.statusGrowthFields : [];
  const divisor = Number.isFinite(options?.statusGrowthDivisor) ? options.statusGrowthDivisor : 1;
  const toSafeNumber = typeof options?.toSafeNumber === "function"
    ? options.toSafeNumber
    : (value, fallback = 0) => {
      const num = Number(value);
      return Number.isFinite(num) ? num : fallback;
    };

  const out = {};
  for (const key of fields) {
    const value = resolveFieldNumericValue(row, key, toSafeNumber, 0);
    const raw = key === 'APP' ? value : Math.max(0, value);
    const growth = Math.sign(raw) * Math.round(Math.abs(raw) / Math.max(divisor, 1));
    out[key] = key === 'APP' ? growth : Math.max(0, growth);
  }
  return out;
}

export function buildUnitSkillLevelsFromClass(classRow, options = {}) {
  const fields = Array.isArray(options?.skillLevelFields) ? options.skillLevelFields : [];
  const toSafeNumber = typeof options?.toSafeNumber === "function"
    ? options.toSafeNumber
    : (value, fallback = 0) => {
      const num = Number(value);
      return Number.isFinite(num) ? num : fallback;
    };
  const out = {};
  for (const key of fields) {
    const raw = resolveFieldNumericValue(classRow, key, toSafeNumber, 0);
    out[key] = Math.max(0, Math.round(raw));
  }
  return out;
}

export function buildUnitSkillLevelsFromRules(input) {
  const raceRow = input?.raceRow || {};
  const classRow = input?.classRow || {};
  const raceLevelsRaw = input?.raceLevels;
  const classLevelsRaw = input?.classLevels;
  const raceLevelBaseOffset = Number.isFinite(input?.raceLevelBaseOffset) ? input.raceLevelBaseOffset : 0;
  const skillLevelFields = Array.isArray(input?.skillLevelFields) ? input.skillLevelFields : [];
  const statusGrowthDivisor = Number.isFinite(input?.statusGrowthDivisor) ? input.statusGrowthDivisor : 1;
  const toSafeNumber = typeof input?.toSafeNumber === "function"
    ? input.toSafeNumber
    : (value, fallback = 0) => {
      const num = Number(value);
      return Number.isFinite(num) ? num : fallback;
    };

  const raceLevels = Math.max(0, Math.round(toSafeNumber(raceLevelsRaw, 0)));
  const classLevels = Math.max(0, Math.round(toSafeNumber(classLevelsRaw, 0)));
  const effectiveRaceLevels = raceLevels + Math.max(0, Math.round(toSafeNumber(raceLevelBaseOffset, 0)));

  const raceGrowth = multiplyStatusVector(
    rowStatusVector(raceRow, { statusGrowthFields: skillLevelFields, statusGrowthDivisor, toSafeNumber }),
    effectiveRaceLevels,
    toSafeNumber
  );
  const classGrowth = multiplyStatusVector(
    rowStatusVector(classRow, { statusGrowthFields: skillLevelFields, statusGrowthDivisor, toSafeNumber }),
    classLevels,
    toSafeNumber
  );
  return addStatusVectors([raceGrowth, classGrowth], skillLevelFields, toSafeNumber);
}

export function buildUnitResistances(raceRow, classRowOrRows, options = {}) {
  const fields = Array.isArray(options?.resistanceFields) ? options.resistanceFields : [];
  const toSafeNumber = typeof options?.toSafeNumber === "function"
    ? options.toSafeNumber
    : (value, fallback = 0) => {
      const num = Number(value);
      return Number.isFinite(num) ? num : fallback;
    };
  const classRows = Array.isArray(classRowOrRows)
    ? classRowOrRows.filter(row => row && typeof row === "object")
    : (classRowOrRows && typeof classRowOrRows === "object" ? [classRowOrRows] : []);
  const out = {};
  for (const key of fields) {
    const values = [raceRow, ...classRows].map(row => toSafeNumber(readV39ReductionField(row, key), 0));
    if (normalizeV39ReductionKey(key) === '物理軽減') {
      const candidates = values.filter(value => value !== 0);
      out[key] = candidates.length ? Math.round(Math.max(...candidates)) : 0;
    } else {
      out[key] = Math.round(combineV39Resistance(key, ...values));
    }
  }
  return out;
}

function multiplyStatusVector(vector, factor, toSafeNumber) {
  const out = {};
  const scale = Math.max(0, Math.round(toSafeNumber(factor, 0)));
  for (const key of Object.keys(vector || {})) {
    const value = Math.round(toSafeNumber(vector[key], 0) * scale);
    out[key] = key === 'APP' ? value : Math.max(0, value);
  }
  return out;
}

function resolveFieldNumericValue(row, fieldKey, toSafeNumber, fallback = 0) {
  const key = String(fieldKey || "").trim();
  if (!key) return fallback;
  const aliases = [key];
  if (key === "魔術") aliases.push("魔法技術");
  if (key === "魔法技術") aliases.push("魔術");
  for (const aliasKey of aliases) {
    const value = toSafeNumber(row?.[aliasKey], NaN);
    if (Number.isFinite(value)) return value;
  }
  return fallback;
}

function addStatusVectors(vectors, fields, toSafeNumber) {
  const out = {};
  for (const field of fields) out[field] = 0;
  for (const vec of vectors) {
    if (!vec) continue;
    for (const field of fields) {
      const value = Math.round(toSafeNumber(vec[field], 0));
      out[field] += field === 'APP' ? value : Math.max(0, value);
    }
  }
  return out;
}

export function buildCharacterStatusFromRules(input) {
  const raceRow = input?.raceRow || {};
  const classRow = input?.classRow || {};
  const level = input?.level;
  const raceLevelsOption = input?.raceLevels;
  const classLevelsOption = input?.classLevels;
  const isHumanRace = !!input?.isHumanRace;
  const statusGrowthFields = Array.isArray(input?.statusGrowthFields) ? input.statusGrowthFields : [];
  const toSafeNumber = typeof input?.toSafeNumber === "function"
    ? input.toSafeNumber
    : (value, fallback = 0) => {
      const num = Number(value);
      return Number.isFinite(num) ? num : fallback;
    };

  const initialLevelMin = Number.isFinite(input?.initialLevelMin) ? input.initialLevelMin : 1;
  const initialLevelMax = Number.isFinite(input?.initialLevelMax) ? input.initialLevelMax : 99;
  const baseRaceLevel = Number.isFinite(input?.baseRaceLevel) ? input.baseRaceLevel : 0;
  const bonusRaceLevel = Number.isFinite(input?.bonusRaceLevel) ? input.bonusRaceLevel : 0;
  const humanClassBonusLevel = Number.isFinite(input?.humanClassBonusLevel) ? input.humanClassBonusLevel : 0;
  const statusGrowthDivisor = Number.isFinite(input?.statusGrowthDivisor) ? input.statusGrowthDivisor : 1;
  const raceLevelBaseOffset = Number.isFinite(input?.raceLevelBaseOffset) ? input.raceLevelBaseOffset : 0;
  const defaultSizBase = Number.isFinite(input?.defaultSizBase) ? input.defaultSizBase : 100;

  const safeLevel = Math.max(
    initialLevelMin,
    Math.min(initialLevelMax, Math.round(toSafeNumber(level, initialLevelMin)))
  );
  const defaultRaceLevels = baseRaceLevel + bonusRaceLevel;
  const hasFixedRaceLevels = raceLevelsOption !== undefined && raceLevelsOption !== null;
  const raceLevels = hasFixedRaceLevels
    ? Math.max(0, Math.round(toSafeNumber(raceLevelsOption, defaultRaceLevels)))
    : defaultRaceLevels;
  const defaultClassPerLevelGain = Math.max(0, safeLevel - 1);
  const defaultClassBonus = isHumanRace ? humanClassBonusLevel : 0;
  const hasFixedClassLevels = classLevelsOption !== undefined && classLevelsOption !== null;
  const classLevels = hasFixedClassLevels
    ? Math.max(0, Math.round(toSafeNumber(classLevelsOption, defaultClassPerLevelGain + defaultClassBonus)))
    : (defaultClassPerLevelGain + defaultClassBonus);
  const classPerLevelGain = hasFixedClassLevels ? classLevels : defaultClassPerLevelGain;
  const classBonus = hasFixedClassLevels ? 0 : defaultClassBonus;
  const effectiveRaceLevels = raceLevels + Math.max(0, Math.round(toSafeNumber(raceLevelBaseOffset, 0)));

  const raceGrowth = multiplyStatusVector(
    rowStatusVector(raceRow, { statusGrowthFields, statusGrowthDivisor, toSafeNumber }),
    effectiveRaceLevels,
    toSafeNumber
  );
  const classGrowth = multiplyStatusVector(
    rowStatusVector(classRow, { statusGrowthFields, statusGrowthDivisor, toSafeNumber }),
    classLevels,
    toSafeNumber
  );
  const mergedGrowth = addStatusVectors([raceGrowth, classGrowth], statusGrowthFields, toSafeNumber);
  const sizBase = Math.max(V39_SIZ_STATUS_BALANCE.minimumSiz, Math.round(toSafeNumber(raceRow?.SIZ, toSafeNumber(classRow?.SIZ, defaultSizBase))));
  const status = {
    ...mergedGrowth,
    SIZ: sizBase
  };

  return {
    level: safeLevel,
    raceLevels,
    effectiveRaceLevels,
    classLevels,
    classBonus,
    classPerLevelGain,
    status
  };
}
