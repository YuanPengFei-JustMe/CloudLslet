import { noteRepo } from './noteRepo';
import { Mood, Note, Weather } from './types';

const BACKUP_APP = 'yunyu-xiaojian';
const BACKUP_VERSION = 1;
const VALID_MOODS: Mood[] = ['calm', 'happy', 'warm', 'low', 'tired', 'anxious'];
const VALID_WEATHERS: Weather[] = ['sunny', 'cloudy', 'rain', 'snow', 'wind'];
const MAX_IMPORT_NOTES = 2000;
const MAX_CONTENT_LEN = 2500;

interface BackupNote {
  id: string;
  content: string;
  mood?: Mood;
  weather?: Weather;
  tags: string[];
  prompt?: string;
  parentId?: string;
  kind: 'note' | 'capsule';
  unlockAt?: number;
  openedAt?: number;
  createdAt: number;
  updatedAt: number;
}

interface BackupPayload {
  app: string;
  version: number;
  exportedAt: number;
  notes: BackupNote[];
}

export interface BackupExportResult {
  json: string;
  count: number;
}

export interface BackupImportResult {
  added: number;
  updated: number;
  skipped: number;
}

function toBackupNote(n: Note): BackupNote {
  return {
    id: n.id,
    content: n.content,
    mood: n.mood,
    weather: n.weather,
    tags: n.tags,
    prompt: n.prompt,
    parentId: n.parentId,
    kind: n.kind,
    unlockAt: n.unlockAt,
    openedAt: n.openedAt,
    createdAt: n.createdAt,
    updatedAt: n.updatedAt,
  };
}

export function exportBackupJson(): BackupExportResult {
  const notes = noteRepo.list();
  const payload: BackupPayload = {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: Date.now(),
    notes: notes.map(toBackupNote),
  };
  return {
    json: JSON.stringify(payload),
    count: notes.length,
  };
}

function sanitizeNote(raw: unknown): Omit<Note, 'images'> | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || !r.id.trim() || r.id.length > 64) return null;
  if (typeof r.content !== 'string') return null;
  if (typeof r.createdAt !== 'number' || !Number.isFinite(r.createdAt) || r.createdAt <= 0) {
    return null;
  }

  const updatedAt =
    typeof r.updatedAt === 'number' && Number.isFinite(r.updatedAt) && r.updatedAt > 0
      ? r.updatedAt
      : r.createdAt;

  const mood =
    typeof r.mood === 'string' && VALID_MOODS.indexOf(r.mood as Mood) >= 0
      ? (r.mood as Mood)
      : undefined;
  const weather =
    typeof r.weather === 'string' && VALID_WEATHERS.indexOf(r.weather as Weather) >= 0
      ? (r.weather as Weather)
      : undefined;
  const tags = Array.isArray(r.tags)
    ? r.tags
        .filter((t): t is string => typeof t === 'string' && !!t.trim())
        .map((t) => t.trim().slice(0, 12))
        .slice(0, 5)
    : [];
  const prompt =
    typeof r.prompt === 'string' && r.prompt.trim() ? r.prompt.trim().slice(0, 200) : undefined;
  const parentId =
    typeof r.parentId === 'string' && r.parentId.trim() && r.parentId.length <= 64
      ? r.parentId.trim()
      : undefined;
  const kind: 'note' | 'capsule' = r.kind === 'capsule' ? 'capsule' : 'note';
  const unlockAt =
    kind === 'capsule' && typeof r.unlockAt === 'number' && Number.isFinite(r.unlockAt)
      ? r.unlockAt
      : undefined;
  const openedAt =
    kind === 'capsule' && typeof r.openedAt === 'number' && Number.isFinite(r.openedAt)
      ? r.openedAt
      : undefined;

  return {
    id: r.id.trim(),
    content: r.content.slice(0, MAX_CONTENT_LEN),
    mood,
    weather,
    tags,
    prompt,
    parentId,
    kind,
    unlockAt,
    openedAt,
    createdAt: r.createdAt,
    updatedAt,
  };
}

/** 非破坏性恢复：按 id 与 updatedAt 合并，保留本机已有记录与配图 */
export function importBackupJson(rawText: string): BackupImportResult {
  const text = (rawText || '').trim();
  if (!text) {
    throw new Error('请先粘贴备份码内容');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (_) {
    throw new Error('备份码格式不正确，请确认完整粘贴');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('备份数据格式无法识别');
  }

  const obj = parsed as Partial<BackupPayload>;
  if (obj.app !== BACKUP_APP || !Array.isArray(obj.notes)) {
    throw new Error('这不是云屿小笺的备份码');
  }

  const list = obj.notes.slice(0, MAX_IMPORT_NOTES);
  let added = 0;
  let updated = 0;
  let skipped = 0;

  list.forEach((item) => {
    const clean = sanitizeNote(item);
    if (!clean) {
      skipped += 1;
      return;
    }
    const existing = noteRepo.get(clean.id);
    if (!existing) {
      noteRepo.upsertFromCloud(clean);
      added += 1;
    } else if (clean.updatedAt > existing.updatedAt) {
      noteRepo.upsertFromCloud(clean);
      updated += 1;
    } else {
      skipped += 1;
    }
  });

  return { added, updated, skipped };
}
