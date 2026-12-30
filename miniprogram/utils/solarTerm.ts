/**
 * 二十四节气计算（适用于 2000–2099 年，寿星近似公式，零外部依赖）
 */

export type SolarSeason = 'spring' | 'summer' | 'autumn' | 'winter';

export interface SolarTermDef {
  name: string;
  month: number; // 1-12
  c: number;
  note: string;
  season: SolarSeason;
}

const TERMS: SolarTermDef[] = [
  { name: '小寒', month: 1, c: 5.4055, note: '岁暮天寒，宜温茶慢写', season: 'winter' },
  { name: '大寒', month: 1, c: 20.12, note: '寒极生暖，春信将近', season: 'winter' },
  { name: '立春', month: 2, c: 3.87, note: '东风解冻，万物初醒', season: 'spring' },
  { name: '雨水', month: 2, c: 18.73, note: '好雨知时，润物无声', season: 'spring' },
  { name: '惊蛰', month: 3, c: 5.63, note: '春雷始鸣，草木萌动', season: 'spring' },
  { name: '春分', month: 3, c: 20.646, note: '昼夜均分，春色正好', season: 'spring' },
  { name: '清明', month: 4, c: 4.81, note: '气清景明，踏青记游', season: 'spring' },
  { name: '谷雨', month: 4, c: 20.1, note: '雨生百谷，暮春惜时', season: 'spring' },
  { name: '立夏', month: 5, c: 5.52, note: '绿树阴浓，夏日初长', season: 'summer' },
  { name: '小满', month: 5, c: 21.04, note: '将满未满，恰得从容', season: 'summer' },
  { name: '芒种', month: 6, c: 5.678, note: '时雨及芒种，四野皆插秧', season: 'summer' },
  { name: '夏至', month: 6, c: 21.37, note: '昼晷已云极，宵漏自此长', season: 'summer' },
  { name: '小暑', month: 7, c: 7.108, note: '温风至，宜静心纳凉', season: 'summer' },
  { name: '大暑', month: 7, c: 22.83, note: '腐草为萤，盛夏热烈', season: 'summer' },
  { name: '立秋', month: 8, c: 7.5, note: '一叶知秋，凉风有信', season: 'autumn' },
  { name: '处暑', month: 8, c: 23.13, note: '暑气渐止，天高云淡', season: 'autumn' },
  { name: '白露', month: 9, c: 7.646, note: '蒹葭苍苍，白露为霜', season: 'autumn' },
  { name: '秋分', month: 9, c: 23.042, note: '金风玉露，平分秋色', season: 'autumn' },
  { name: '寒露', month: 10, c: 8.318, note: '露气寒冷，菊韵初芳', season: 'autumn' },
  { name: '霜降', month: 10, c: 23.438, note: '霜叶红于二月花', season: 'autumn' },
  { name: '立冬', month: 11, c: 7.438, note: '水始冰，宜藏暖于心', season: 'winter' },
  { name: '小雪', month: 11, c: 22.36, note: '晚来天欲雪，能饮一杯无', season: 'winter' },
  { name: '大雪', month: 12, c: 7.18, note: '仲冬已深，落雪无声', season: 'winter' },
  { name: '冬至', month: 12, c: 21.94, note: '一阳生，昼渐长', season: 'winter' },
];

/** 按传统「立春 → 大寒」顺序排列的二十四节气 */
export const ALL_SOLAR_TERMS: SolarTermDef[] = [...TERMS.slice(2), ...TERMS.slice(0, 2)];

export interface SolarTermInfo {
  /** 当前所处节气名 */
  name: string;
  /** 节气短笺 */
  note: string;
  /** 所属季节 */
  season: SolarSeason;
  /** 今天是否正好是节气日 */
  isToday: boolean;
  /** 距下一个节气还有几天 */
  daysToNext: number;
  /** 下一个节气名 */
  nextName: string;
}

function termDay(year: number, def: SolarTermDef): number {
  const y = year % 100;
  // 1-2 月闰日尚未到来，闰年数按 y-1 计算
  const leap = def.month <= 2 ? Math.floor((y - 1) / 4) : Math.floor(y / 4);
  return Math.floor(y * 0.2422 + def.c) - leap;
}

function startOfDay(y: number, m: number, d: number): number {
  return new Date(y, m - 1, d).getTime();
}

export function getSolarTerm(date = new Date()): SolarTermInfo {
  const y = date.getFullYear();
  const todayTs = startOfDay(y, date.getMonth() + 1, date.getDate());

  // 生成当年及前一年冬至、后一年小寒的时间表，处理跨年边界
  const schedule: Array<{ ts: number; def: SolarTermDef }> = [
    { ts: startOfDay(y - 1, 12, termDay(y - 1, TERMS[23])), def: TERMS[23] },
    ...TERMS.map((def) => ({ ts: startOfDay(y, def.month, termDay(y, def)), def })),
    { ts: startOfDay(y + 1, 1, termDay(y + 1, TERMS[0])), def: TERMS[0] },
  ];

  let current = schedule[0];
  let next = schedule[1];
  for (let i = 0; i < schedule.length - 1; i++) {
    if (todayTs >= schedule[i].ts && todayTs < schedule[i + 1].ts) {
      current = schedule[i];
      next = schedule[i + 1];
      break;
    }
  }

  return {
    name: current.def.name,
    note: current.def.note,
    season: current.def.season,
    isToday: todayTs === current.ts,
    daysToNext: Math.max(1, Math.round((next.ts - todayTs) / 86400000)),
    nextName: next.def.name,
  };
}

/** 返回指定节气最近一次到来（含今天）的日期文案 */
export function getNextTermDate(termName: string, from = new Date()): string {
  const def = TERMS.find((t) => t.name === termName);
  if (!def) return '';
  const y = from.getFullYear();
  const todayTs = startOfDay(y, from.getMonth() + 1, from.getDate());
  const thisYearDay = termDay(y, def);
  const thisYearTs = startOfDay(y, def.month, thisYearDay);
  if (thisYearTs >= todayTs) {
    return `${y}年${def.month}月${thisYearDay}日`;
  }
  const nextYearDay = termDay(y + 1, def);
  return `${y + 1}年${def.month}月${nextYearDay}日`;
}
