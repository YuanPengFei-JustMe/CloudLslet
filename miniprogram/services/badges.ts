import { dayKey } from '../utils/util';
import { getCapsuleState } from './noteRepo';
import { Note } from './types';

export interface IslandBadge {
  id: string;
  name: string;
  iconText: string;
  desc: string;
  progressText: string;
  unlocked: boolean;
  color: string;
}

function calcLongestStreak(notes: Note[]): number {
  const sorted = Array.from(new Set(notes.map((n) => dayKey(n.createdAt)))).sort();
  if (!sorted.length) return 0;
  let best = 1;
  let cur = 1;
  for (let i = 1; i < sorted.length; i++) {
    const p = sorted[i - 1].split('-').map(Number);
    const c = sorted[i].split('-').map(Number);
    const diff = Math.round(
      (new Date(c[0], c[1] - 1, c[2]).getTime() - new Date(p[0], p[1] - 1, p[2]).getTime()) /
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

export function computeBadges(notes: Note[], now = Date.now()): IslandBadge[] {
  const count = notes.length;
  const chars = notes.reduce((s, n) => s + n.content.replace(/\s/g, '').length, 0);
  const streak = calcLongestStreak(notes);
  const capsules = notes.filter((n) => n.kind === 'capsule').length;
  const moodSet = new Set<string>();
  notes.forEach((n) => {
    const st = getCapsuleState(n, now);
    if (st !== 'sealed' && st !== 'ready' && n.mood) {
      moodSet.add(n.mood);
    }
  });
  const moods = moodSet.size;

  return [
    {
      id: 'first',
      name: '初登云屿',
      iconText: '屿',
      desc: '写下第一篇小笺',
      progressText: count >= 1 ? '已达成' : '0 / 1 篇',
      unlocked: count >= 1,
      color: '#7C9DB2',
    },
    {
      id: 'ten',
      name: '十笺成册',
      iconText: '笺',
      desc: '累计写下 10 篇小笺',
      progressText: count >= 10 ? '已达成' : `${count} / 10 篇`,
      unlocked: count >= 10,
      color: '#8DA68A',
    },
    {
      id: 'streak7',
      name: '七日微光',
      iconText: '光',
      desc: '最长连续记录 7 天',
      progressText: streak >= 7 ? '已达成' : `${streak} / 7 天`,
      unlocked: streak >= 7,
      color: '#E0B96B',
    },
    {
      id: 'capsule',
      name: '慢递寄信人',
      iconText: '封',
      desc: '寄出第一封时间胶囊',
      progressText: capsules >= 1 ? '已达成' : '0 / 1 封',
      unlocked: capsules >= 1,
      color: '#B5473A',
    },
    {
      id: 'chars5k',
      name: '五千字岛主',
      iconText: '墨',
      desc: '累计写下 5000 字',
      progressText: chars >= 5000 ? '已达成' : `${chars} / 5000 字`,
      unlocked: chars >= 5000,
      color: '#8E97A8',
    },
    {
      id: 'mood4',
      name: '四季心色',
      iconText: '色',
      desc: '标记过 4 种不同心情',
      progressText: moods >= 4 ? '已达成' : `${moods} / 4 种`,
      unlocked: moods >= 4,
      color: '#D9A48F',
    },
  ];
}
