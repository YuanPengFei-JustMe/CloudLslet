import { ALL_SOLAR_TERMS, getNextTermDate, getSolarTerm, SolarSeason } from '../utils/solarTerm';
import { formatDate } from '../utils/util';
import { Note } from './types';

/**
 * 24 节气集章（yx:stamps:v1）
 * 节气当日写下一篇小笺即自动点亮对应节气印章；同时支持从已有小笺历史记录中自动补点亮。
 */
const STAMPS_KEY = 'yx:stamps:v1';

const SEASON_COLORS: Record<SolarSeason, string> = {
  spring: '#7D9E7A',
  summer: '#6E9CA0',
  autumn: '#C48B62',
  winter: '#7C9DB2',
};

export interface SolarStampItem {
  name: string;
  season: SolarSeason;
  note: string;
  color: string;
  unlocked: boolean;
  unlockedAt: number;
  unlockedDateText: string;
  nextDateText: string;
  isToday: boolean;
}

function readMap(): Record<string, number> {
  try {
    const raw = wx.getStorageSync(STAMPS_KEY);
    return raw && typeof raw === 'object' ? (raw as Record<string, number>) : {};
  } catch (_) {
    return {};
  }
}

function writeMap(map: Record<string, number>): void {
  try {
    wx.setStorageSync(STAMPS_KEY, map);
  } catch (_) {
    /* ignore */
  }
}

export function clearStamps(): void {
  try {
    wx.removeStorageSync(STAMPS_KEY);
  } catch (_) {
    /* ignore */
  }
}

export function hasStamp(termName: string): boolean {
  return !!readMap()[termName];
}

/** 扫描历史小笺，自动补点亮写于节气当日的印章 */
export function syncStampsFromNotes(notes: Note[]): Record<string, number> {
  const map = readMap();
  let changed = false;
  notes.forEach((n) => {
    const term = getSolarTerm(new Date(n.createdAt));
    if (term.isToday) {
      if (!map[term.name] || n.createdAt < map[term.name]) {
        map[term.name] = n.createdAt;
        changed = true;
      }
    }
  });
  if (changed) writeMap(map);
  return map;
}

/** 写笺保存时调用：若当天正好是节气日，则点亮对应节气印章 */
export function recordTodayStamp(ts = Date.now()): { termName: string; isNew: boolean } | null {
  const term = getSolarTerm(new Date(ts));
  if (!term.isToday) return null;
  const map = readMap();
  const isNew = !map[term.name];
  if (isNew) {
    map[term.name] = ts;
    writeMap(map);
  }
  return { termName: term.name, isNew };
}

export function listSolarStamps(notes?: Note[], now = new Date()): SolarStampItem[] {
  const map = notes ? syncStampsFromNotes(notes) : readMap();
  const todayTerm = getSolarTerm(now);
  return ALL_SOLAR_TERMS.map((def) => {
    const unlockedAt = map[def.name] || 0;
    return {
      name: def.name,
      season: def.season,
      note: def.note,
      color: SEASON_COLORS[def.season],
      unlocked: unlockedAt > 0,
      unlockedAt,
      unlockedDateText: unlockedAt ? formatDate(unlockedAt) : '',
      nextDateText: getNextTermDate(def.name, now),
      isToday: todayTerm.isToday && todayTerm.name === def.name,
    };
  });
}

export function countUnlockedStamps(notes?: Note[]): number {
  const map = notes ? syncStampsFromNotes(notes) : readMap();
  return ALL_SOLAR_TERMS.filter((t) => !!map[t.name]).length;
}
