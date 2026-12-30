import { noteRepo } from './noteRepo';
import { Mood, Note, Weather } from './types';

/**
 * 可选个人云同步（仅同步文字与元数据，图片保留在本机以保护隐私）
 * 前提：CloudBase 文档型数据库新建集合 `notes`，权限严格设为「仅创建者可读写」。
 */
const ENABLED_KEY = 'yx:prefs:cloudSync:v1';
const LAST_SYNC_KEY = 'yx:prefs:lastSyncAt:v1';
const COLLECTION = 'notes';
const PAGE_SIZE = 20;

interface CloudNoteDoc {
  _id?: string;
  noteId: string;
  content: string;
  mood: Mood | null;
  weather: Weather | null;
  tags: string[];
  prompt: string | null;
  parentId: string | null;
  kind: 'note' | 'capsule';
  unlockAt: number | null;
  openedAt: number | null;
  createdAt: number;
  updatedAt: number;
  deleted?: boolean;
}

export interface SyncSummary {
  pulled: number;
  pushed: number;
  deleted: number;
}

export function isCloudSyncEnabled(): boolean {
  return !!wx.getStorageSync(ENABLED_KEY);
}

export function setCloudSyncEnabled(enabled: boolean): void {
  wx.setStorageSync(ENABLED_KEY, enabled);
}

export function getLastSyncAt(): number {
  const v = wx.getStorageSync(LAST_SYNC_KEY);
  return typeof v === 'number' ? v : 0;
}

function toCloudPayload(n: Note): Omit<CloudNoteDoc, '_id'> {
  return {
    noteId: n.id,
    content: n.content,
    mood: n.mood ?? null,
    weather: n.weather ?? null,
    tags: n.tags,
    prompt: n.prompt ?? null,
    parentId: n.parentId ?? null,
    kind: n.kind,
    unlockAt: n.unlockAt ?? null,
    openedAt: n.openedAt ?? null,
    createdAt: n.createdAt,
    updatedAt: n.updatedAt,
    deleted: false,
  };
}

async function fetchAllRemote(): Promise<CloudNoteDoc[]> {
  const db = wx.cloud.database();
  const all: CloudNoteDoc[] = [];
  let skip = 0;
  while (true) {
    const res = await db.collection(COLLECTION).skip(skip).limit(PAGE_SIZE).get();
    const batch = (res.data || []) as CloudNoteDoc[];
    all.push(...batch);
    if (batch.length < PAGE_SIZE) break;
    skip += PAGE_SIZE;
  }
  return all;
}

export async function syncWithCloud(): Promise<SyncSummary> {
  if (!wx.cloud) {
    throw new Error('当前基础库不支持云开发');
  }

  const db = wx.cloud.database();
  let remoteDocs: CloudNoteDoc[];
  try {
    remoteDocs = await fetchAllRemote();
  } catch (e) {
    const msg = String((e as { errMsg?: string })?.errMsg || e || '');
    if (msg.indexOf('NOT_EXIST') >= 0 || msg.indexOf('-502005') >= 0) {
      throw new Error(
        '尚未在 CloudBase 创建 notes 集合。请先在控制台新建集合 notes，并将权限设为「仅创建者可读写」。',
      );
    }
    throw new Error('云端连接失败，请稍后重试');
  }

  const remoteById: Record<string, CloudNoteDoc> = {};
  remoteDocs.forEach((d) => {
    if (d.noteId) remoteById[d.noteId] = d;
  });

  const localList = noteRepo.list();
  const localById: Record<string, Note> = {};
  localList.forEach((n) => {
    localById[n.id] = n;
  });
  const tombstones = noteRepo.tombstones();

  let pulled = 0;
  let pushed = 0;
  let deleted = 0;

  // 1. 处理远端记录（下行合并 / 同步墓碑）
  for (const id of Object.keys(remoteById)) {
    const r = remoteById[id];
    const local = localById[id];
    const tombAt = tombstones[id] || 0;

    if (r.deleted) {
      if (local && r.updatedAt >= local.updatedAt) {
        noteRepo.removeLocalOnly(id, r.updatedAt);
        delete localById[id];
        deleted += 1;
      }
      continue;
    }

    if (!local && tombAt > r.updatedAt && r._id) {
      await db.collection(COLLECTION).doc(r._id).update({
        data: { deleted: true, updatedAt: tombAt, content: '', tags: [] },
      });
      deleted += 1;
      continue;
    }

    if (!local || r.updatedAt > local.updatedAt) {
      noteRepo.upsertFromCloud({
        id: r.noteId,
        content: r.content || '',
        mood: r.mood || undefined,
        weather: r.weather || undefined,
        tags: Array.isArray(r.tags) ? r.tags : [],
        prompt: r.prompt || undefined,
        parentId: typeof r.parentId === 'string' && r.parentId ? r.parentId : undefined,
        kind: r.kind === 'capsule' ? 'capsule' : 'note',
        unlockAt: typeof r.unlockAt === 'number' ? r.unlockAt : undefined,
        openedAt: typeof r.openedAt === 'number' ? r.openedAt : undefined,
        createdAt: r.createdAt || r.updatedAt || Date.now(),
        updatedAt: r.updatedAt || Date.now(),
      });
      pulled += 1;
    }
  }

  // 2. 处理本机新增或更新（上行推送）
  for (const id of Object.keys(localById)) {
    const local = localById[id];
    const r = remoteById[id];
    if (!r) {
      await db.collection(COLLECTION).add({ data: toCloudPayload(local) });
      pushed += 1;
    } else if (local.updatedAt > r.updatedAt && r._id) {
      await db.collection(COLLECTION).doc(r._id).update({ data: toCloudPayload(local) });
      pushed += 1;
    }
  }

  wx.setStorageSync(LAST_SYNC_KEY, Date.now());
  return { pulled, pushed, deleted };
}

/** 同步清除云端属于当前用户的全部数据（小笺备份与慢递提醒） */
export async function wipeCloudData(): Promise<boolean> {
  if (!wx.cloud) return false;
  try {
    await wx.cloud.callFunction({ name: 'wipeMyData' });
    wx.removeStorageSync(LAST_SYNC_KEY);
    return true;
  } catch (e) {
    console.warn('[wipeCloudData] skipped or failed', e);
    return false;
  }
}
