import { MOODS } from './meta';
import { getCapsuleState } from './noteRepo';
import { Note } from './types';
import { dayKey, formatDate } from '../utils/util';

export interface AlmanacMood {
  key: string;
  label: string;
  color: string;
  count: number;
  ratio: number;
}

export interface YearReport {
  year: number;
  count: number;
  chars: number;
  days: number;
  longestStreak: number;
  capsuleCount: number;
  busiestMonth: { month: number; count: number } | null;
  topTags: Array<{ tag: string; count: number }>;
  moods: AlmanacMood[];
  firstDate: string;
  lastDate: string;
  closing: string;
}

function calcLongestStreak(dayKeys: string[]): number {
  if (!dayKeys.length) return 0;
  const sorted = Array.from(new Set(dayKeys)).sort();
  let best = 1;
  let cur = 1;
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1].split('-').map(Number);
    const curr = sorted[i].split('-').map(Number);
    const diff = Math.round(
      (new Date(curr[0], curr[1] - 1, curr[2]).getTime() -
        new Date(prev[0], prev[1] - 1, prev[2]).getTime()) /
        86400000,
    );
    if (diff === 1) {
      cur += 1;
      if (cur > best) best = cur;
    } else {
      cur = 1;
    }
  }
  return best;
}

export function availableYears(notes: Note[]): number[] {
  const cur = new Date().getFullYear();
  const set = new Set<number>([cur]);
  notes.forEach((n) => set.add(new Date(n.createdAt).getFullYear()));
  return Array.from(set).sort((a, b) => b - a);
}

export function buildYearReport(notes: Note[], year: number, now = Date.now()): YearReport {
  const inYear = notes
    .filter((n) => new Date(n.createdAt).getFullYear() === year)
    .sort((a, b) => a.createdAt - b.createdAt);

  const dayList = inYear.map((n) => dayKey(n.createdAt));
  const uniqueDays = new Set(dayList);
  const chars = inYear.reduce((s, n) => s + n.content.replace(/\s/g, '').length, 0);
  const capsuleCount = inYear.filter((n) => n.kind === 'capsule').length;

  const monthCounts: Record<number, number> = {};
  const moodCounts: Record<string, number> = {};
  const tagCounts: Record<string, number> = {};

  inYear.forEach((n) => {
    const m = new Date(n.createdAt).getMonth() + 1;
    monthCounts[m] = (monthCounts[m] || 0) + 1;

    const state = getCapsuleState(n, now);
    const hidden = state === 'sealed' || state === 'ready';
    if (!hidden) {
      if (n.mood) moodCounts[n.mood] = (moodCounts[n.mood] || 0) + 1;
      n.tags.forEach((t) => {
        tagCounts[t] = (tagCounts[t] || 0) + 1;
      });
    }
  });

  let busiestMonth: { month: number; count: number } | null = null;
  Object.keys(monthCounts).forEach((k) => {
    const month = Number(k);
    const count = monthCounts[month];
    if (!busiestMonth || count > busiestMonth.count) {
      busiestMonth = { month, count };
    }
  });

  const totalMood = Object.keys(moodCounts).reduce((s, k) => s + moodCounts[k], 0);
  const moods: AlmanacMood[] = MOODS.filter((m) => (moodCounts[m.key] || 0) > 0)
    .map((m) => ({
      key: m.key,
      label: m.label,
      color: m.color,
      count: moodCounts[m.key],
      ratio: totalMood > 0 ? moodCounts[m.key] / totalMood : 0,
    }))
    .sort((a, b) => b.count - a.count);

  const topTags = Object.keys(tagCounts)
    .map((tag) => ({ tag, count: tagCounts[tag] }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 4);

  const closing =
    inYear.length === 0
      ? '新的一年，小岛正静候你的第一行字。'
      : inYear.length >= 50
        ? '这一年，你把许多细碎微光都妥帖收藏进了岛上。'
        : '每一个慢下来的瞬间，都在云屿留了一盏灯。';

  return {
    year,
    count: inYear.length,
    chars,
    days: uniqueDays.size,
    longestStreak: calcLongestStreak(dayList),
    capsuleCount,
    busiestMonth,
    topTags,
    moods,
    firstDate: inYear.length ? formatDate(inYear[0].createdAt) : '',
    lastDate: inYear.length ? formatDate(inYear[inYear.length - 1].createdAt) : '',
    closing,
  };
}
