/**
 * 二十四节气计算（适用于 2000–2099 年，寿星近似公式，零外部依赖）
 */

interface TermDef {
  name: string;
  month: number; // 1-12
  c: number;
  note: string;
}

const TERMS: TermDef[] = [
  { name: '小寒', month: 1, c: 5.4055, note: '岁暮天寒，宜温茶慢写' },
  { name: '大寒', month: 1, c: 20.12, note: '寒极生暖，春信将近' },
  { name: '立春', month: 2, c: 3.87, note: '东风解冻，万物初醒' },
  { name: '雨水', month: 2, c: 18.73, note: '好雨知时，润物无声' },
  { name: '惊蛰', month: 3, c: 5.63, note: '春雷始鸣，草木萌动' },
  { name: '春分', month: 3, c: 20.646, note: '昼夜均分，春色正好' },
  { name: '清明', month: 4, c: 4.81, note: '气清景明，踏青记游' },
  { name: '谷雨', month: 4, c: 20.1, note: '雨生百谷，暮春惜时' },
  { name: '立夏', month: 5, c: 5.52, note: '绿树阴浓，夏日初长' },
  { name: '小满', month: 5, c: 21.04, note: '将满未满，恰得从容' },
  { name: '芒种', month: 6, c: 5.678, note: '时雨及芒种，四野皆插秧' },
  { name: '夏至', month: 6, c: 21.37, note: '昼晷已云极，宵漏自此长' },
  { name: '小暑', month: 7, c: 7.108, note: '温风至，宜静心纳凉' },
  { name: '大暑', month: 7, c: 22.83, note: '腐草为萤，盛夏热烈' },
  { name: '立秋', month: 8, c: 7.5, note: '一叶知秋，凉风有信' },
  { name: '处暑', month: 8, c: 23.13, note: '暑气渐止，天高云淡' },
  { name: '白露', month: 9, c: 7.646, note: '蒹葭苍苍，白露为霜' },
  { name: '秋分', month: 9, c: 23.042, note: '金风玉露，平分秋色' },
  { name: '寒露', month: 10, c: 8.318, note: '露气寒冷，菊韵初芳' },
  { name: '霜降', month: 10, c: 23.438, note: '霜叶红于二月花' },
  { name: '立冬', month: 11, c: 7.438, note: '水始冰，宜藏暖于心' },
  { name: '小雪', month: 11, c: 22.36, note: '晚来天欲雪，能饮一杯无' },
  { name: '大雪', month: 12, c: 7.18, note: '仲冬已深，落雪无声' },
  { name: '冬至', month: 12, c: 21.94, note: '一阳生，昼渐长' },
];

export interface SolarTermInfo {
  /** 当前所处节气名 */
  name: string;
  /** 节气短笺 */
  note: string;
  /** 今天是否正好是节气日 */
  isToday: boolean;
  /** 距下一个节气还有几天 */
  daysToNext: number;
  /** 下一个节气名 */
  nextName: string;
}

function termDay(year: number, def: TermDef): number {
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
  const schedule: Array<{ ts: number; def: TermDef }> = [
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
    isToday: todayTs === current.ts,
    daysToNext: Math.max(1, Math.round((next.ts - todayTs) / 86400000)),
    nextName: next.def.name,
  };
}
