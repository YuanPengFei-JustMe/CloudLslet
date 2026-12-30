import { Mood, Weather } from './types';

/**
 * 写笺自动草稿防丢（yx:draft:v1）
 * 用户写字时防抖保存，切微信回消息被回收或误退页面后可一键继续。
 */
const DRAFT_KEY = 'yx:draft:v1';

export interface NoteDraftCache {
  content: string;
  mood: Mood | '';
  weather: Weather | '';
  tags: string[];
  prompt: string;
  isCapsule: boolean;
  unlockDate: string;
  quickTpl: 'free' | 'book' | 'three';
  updatedAt: number;
}

export function loadDraft(): NoteDraftCache | null {
  try {
    const raw = wx.getStorageSync(DRAFT_KEY);
    if (!raw || typeof raw !== 'object') return null;
    const d = raw as Partial<NoteDraftCache>;
    const content = typeof d.content === 'string' ? d.content : '';
    const tags = Array.isArray(d.tags) ? d.tags.filter((t): t is string => typeof t === 'string') : [];
    if (!content.trim() && !tags.length) return null;
    return {
      content,
      mood: typeof d.mood === 'string' ? (d.mood as Mood | '') : '',
      weather: typeof d.weather === 'string' ? (d.weather as Weather | '') : '',
      tags,
      prompt: typeof d.prompt === 'string' ? d.prompt : '',
      isCapsule: !!d.isCapsule,
      unlockDate: typeof d.unlockDate === 'string' ? d.unlockDate : '',
      quickTpl: d.quickTpl === 'book' || d.quickTpl === 'three' ? d.quickTpl : 'free',
      updatedAt: typeof d.updatedAt === 'number' ? d.updatedAt : Date.now(),
    };
  } catch (_) {
    return null;
  }
}

export function saveDraft(draft: Omit<NoteDraftCache, 'updatedAt'>): void {
  const hasContent = !!draft.content.trim() || draft.tags.length > 0;
  if (!hasContent) {
    clearDraft();
    return;
  }
  try {
    wx.setStorageSync(DRAFT_KEY, {
      ...draft,
      updatedAt: Date.now(),
    });
  } catch (_) {
    /* Storage 已满时静默忽略 */
  }
}

export function clearDraft(): void {
  try {
    wx.removeStorageSync(DRAFT_KEY);
  } catch (_) {
    /* ignore */
  }
}
