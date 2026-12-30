import { CapsuleState, Note, NoteDraft, NoteStats } from './types';
import { persistImages, removeAllFiles, removeFiles } from './media';
import { dayKey, uid } from '../utils/util';

/**
 * 本地小笺仓库（Local-first）
 * - 每条小笺单独一个 key：单个 key 上限 1MB，总量上限 10MB
 * - 索引 key 只存 id 列表
 * 以后接入云同步时，实现同样接口的 CloudRepo 即可。
 */
const INDEX_KEY = 'yx:index:v1';
const NOTE_PREFIX = 'yx:note:';
const TOMBSTONE_KEY = 'yx:deleted:v1';

function readTombstones(): Record<string, number> {
  const m = wx.getStorageSync(TOMBSTONE_KEY);
  return m && typeof m === 'object' ? (m as Record<string, number>) : {};
}

function writeTombstones(map: Record<string, number>): void {
  wx.setStorageSync(TOMBSTONE_KEY, map);
}

function readIndex(): string[] {
  const ids = wx.getStorageSync(INDEX_KEY);
  return Array.isArray(ids) ? (ids as string[]) : [];
}

function writeIndex(ids: string[]): void {
  wx.setStorageSync(INDEX_KEY, ids);
}

function readNote(id: string): Note | null {
  const n = wx.getStorageSync(NOTE_PREFIX + id);
  return n && typeof n === 'object' ? (n as Note) : null;
}

function writeNote(note: Note): void {
  try {
    wx.setStorageSync(NOTE_PREFIX + note.id, note);
  } catch (e) {
    throw new Error('本地空间不足，请先导出并清理部分小笺');
  }
}

export function getCapsuleState(note: Note, now = Date.now()): CapsuleState {
  if (note.kind !== 'capsule') return 'none';
  if (note.openedAt) return 'opened';
  if (note.unlockAt && now < note.unlockAt) return 'sealed';
  return 'ready';
}

export function daysUntilUnlock(note: Note, now = Date.now()): number {
  if (!note.unlockAt || now >= note.unlockAt) return 0;
  return Math.max(1, Math.ceil((note.unlockAt - now) / 86400000));
}

export const noteRepo = {
  list(): Note[] {
    return readIndex()
      .map(readNote)
      .filter((n): n is Note => !!n)
      .sort((a, b) => b.createdAt - a.createdAt);
  },

  get(id: string): Note | null {
    return readNote(id);
  },

  save(draft: NoteDraft): Note {
    const now = Date.now();
    const existing = draft.id ? readNote(draft.id) : null;
    const id = existing ? existing.id : uid();

    const images = persistImages(draft.images, id);
    if (existing) {
      removeFiles(existing.images.filter((p) => images.indexOf(p) < 0));
    }

    const kind = existing ? existing.kind : draft.kind || 'note';
    const unlockAt = existing
      ? existing.unlockAt
      : kind === 'capsule'
        ? draft.unlockAt
        : undefined;

    const note: Note = {
      id,
      content: draft.content,
      images,
      mood: draft.mood,
      weather: draft.weather,
      tags: draft.tags,
      prompt: draft.prompt,
      parentId: existing ? existing.parentId : draft.parentId,
      kind,
      unlockAt,
      openedAt: existing ? existing.openedAt : undefined,
      createdAt: existing ? existing.createdAt : now,
      updatedAt: now,
    };
    writeNote(note);

    if (!existing) {
      const ids = readIndex();
      ids.push(id);
      writeIndex(ids);
    }
    return note;
  },

  /** 拆封已到期的时间胶囊 */
  openCapsule(id: string, now = Date.now()): Note | null {
    const note = readNote(id);
    if (!note || note.kind !== 'capsule') return null;
    if (note.unlockAt && now < note.unlockAt) return null;
    if (!note.openedAt) {
      note.openedAt = now;
      note.updatedAt = now;
      writeNote(note);
    }
    return note;
  },

  remove(id: string): void {
    const note = readNote(id);
    if (note) removeFiles(note.images);
    wx.removeStorageSync(NOTE_PREFIX + id);
    writeIndex(readIndex().filter((x) => x !== id));
    const map = readTombstones();
    map[id] = Date.now();
    writeTombstones(map);
  },

  /** 静默删除（云端同步下行删除时调用，避免覆盖远端时间戳） */
  removeLocalOnly(id: string, deletedAt = Date.now()): void {
    const note = readNote(id);
    if (note) removeFiles(note.images);
    wx.removeStorageSync(NOTE_PREFIX + id);
    writeIndex(readIndex().filter((x) => x !== id));
    const map = readTombstones();
    map[id] = deletedAt;
    writeTombstones(map);
  },

  /** 从云端合并写入单条小笺（保留本机已有配图） */
  upsertFromCloud(incoming: Omit<Note, 'images'>): void {
    const existing = readNote(incoming.id);
    const note: Note = {
      ...incoming,
      images: existing ? existing.images : [],
    };
    writeNote(note);
    if (!existing) {
      const ids = readIndex();
      if (ids.indexOf(note.id) < 0) {
        ids.push(note.id);
        writeIndex(ids);
      }
    }
    const map = readTombstones();
    if (map[note.id]) {
      delete map[note.id];
      writeTombstones(map);
    }
  },

  tombstones(): Record<string, number> {
    return readTombstones();
  },

  clearAll(): void {
    readIndex().forEach((id) => wx.removeStorageSync(NOTE_PREFIX + id));
    wx.removeStorageSync(INDEX_KEY);
    wx.removeStorageSync(TOMBSTONE_KEY);
    removeAllFiles();
  },

  stats(notes: Note[] = noteRepo.list()): NoteStats {
    const days = new Set(notes.map((n) => dayKey(n.createdAt)));
    return {
      count: notes.length,
      chars: notes.reduce((s, n) => s + n.content.replace(/\s/g, '').length, 0),
      days: days.size,
    };
  },

  /** 全部已使用的标签（按出现频次降序） */
  allTags(notes: Note[] = noteRepo.list()): string[] {
    const counts: Record<string, number> = {};
    notes.forEach((n) => {
      n.tags.forEach((t) => {
        counts[t] = (counts[t] || 0) + 1;
      });
    });
    return Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
  },

  /** 某封原信（通常是已启封的时间胶囊）下的全部回信，按时间升序 */
  repliesOf(parentId: string, notes: Note[] = noteRepo.list()): Note[] {
    if (!parentId) return [];
    return notes
      .filter((n) => n.parentId === parentId)
      .sort((a, b) => a.createdAt - b.createdAt);
  },

  /** 那年今日：往年同月同日写下的小笺（跳过未拆封的胶囊以免剧透） */
  onThisDay(notes: Note[] = noteRepo.list(), now = new Date()): Note[] {
    const m = now.getMonth();
    const d = now.getDate();
    const y = now.getFullYear();
    const ts = now.getTime();
    return notes.filter((n) => {
      const state = getCapsuleState(n, ts);
      if (state === 'sealed' || state === 'ready') return false;
      const t = new Date(n.createdAt);
      return t.getMonth() === m && t.getDate() === d && t.getFullYear() < y;
    });
  },

  /**
   * 往日回声：优先返回全部「那年今日」；无数据时自动降级返回「上月今日」。
   * 跳过未拆封的时间胶囊，避免提前剧透。
   */
  memoryEchoes(
    notes: Note[] = noteRepo.list(),
    now = new Date(),
  ): { kind: 'year' | 'month'; items: Array<{ note: Note; label: string }> } | null {
    const ts = now.getTime();
    const yearly = noteRepo.onThisDay(notes, now);
    if (yearly.length) {
      return {
        kind: 'year',
        items: yearly.map((note) => ({
          note,
          label: `${now.getFullYear() - new Date(note.createdAt).getFullYear()} 年前的今天`,
        })),
      };
    }

    const prevMonth = now.getMonth() === 0 ? 11 : now.getMonth() - 1;
    const prevYear = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
    const day = now.getDate();
    const monthly = notes.filter((n) => {
      const state = getCapsuleState(n, ts);
      if (state === 'sealed' || state === 'ready') return false;
      const t = new Date(n.createdAt);
      return t.getFullYear() === prevYear && t.getMonth() === prevMonth && t.getDate() === day;
    });
    if (monthly.length) {
      return {
        kind: 'month',
        items: monthly.map((note) => ({
          note,
          label: '上个月的今天',
        })),
      };
    }
    return null;
  },
};
