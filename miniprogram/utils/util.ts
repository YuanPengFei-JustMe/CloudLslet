export function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export function pad(n: number): string {
  return n < 10 ? '0' + n : String(n);
}

export function dayKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const WEEK = ['日', '一', '二', '三', '四', '五', '六'];

export function weekday(ts: number): string {
  return '周' + WEEK[new Date(ts).getDay()];
}

export function formatTime(ts: number): string {
  const d = new Date(ts);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatDate(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
}

export function monthLabel(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}年${d.getMonth() + 1}月`;
}

export function greeting(date = new Date()): string {
  const h = date.getHours();
  if (h < 5) return '夜深了';
  if (h < 9) return '早安';
  if (h < 12) return '上午好';
  if (h < 14) return '午安';
  if (h < 18) return '下午好';
  if (h < 22) return '晚上好';
  return '夜深了';
}

const CN_DIGITS = ['〇', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

function cnNumber(n: number): string {
  if (n <= 10) return n === 10 ? '十' : CN_DIGITS[n];
  if (n < 20) return '十' + CN_DIGITS[n - 10];
  const t = Math.floor(n / 10);
  const u = n % 10;
  return CN_DIGITS[t] + '十' + (u ? CN_DIGITS[u] : '');
}

/** 二〇二六年十二月二十八日 */
export function chineseDate(ts: number): string {
  const d = new Date(ts);
  const y = String(d.getFullYear())
    .split('')
    .map((c) => CN_DIGITS[Number(c)])
    .join('');
  return `${y}年${cnNumber(d.getMonth() + 1)}月${cnNumber(d.getDate())}日`;
}

export function excerpt(text: string, max = 80): string {
  const s = text.replace(/\s+/g, ' ').trim();
  return s.length > max ? s.slice(0, max) + '…' : s;
}
