import { CONFIG } from '../../config';
import { addCapsuleToCalendar } from '../../services/calendarReminder';
import { clearDraft, loadDraft, NoteDraftCache, saveDraft } from '../../services/draft';
import { pickEcho } from '../../services/echo';
import { suppressNextHide } from '../../services/lock';
import { MOODS, PRESET_TAGS, WEATHERS } from '../../services/meta';
import { noteRepo } from '../../services/noteRepo';
import { requestCapsuleReminder } from '../../services/reminder';
import { blockedMessage, checkText } from '../../services/security';
import { recordTodayStamp } from '../../services/stamps';
import { Mood, Weather } from '../../services/types';
import { excerpt, formatDate, pad } from '../../utils/util';

const MAX_TAGS = 5;

function formatPickerDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function addDaysDate(days: number): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return formatPickerDate(d);
}

function parseDateStart(str: string): number {
  const parts = str.split('-').map(Number);
  return new Date(parts[0], parts[1] - 1, parts[2], 0, 0, 0, 0).getTime();
}

const CAPSULE_PRESETS = [
  { label: '7 天后', days: 7 },
  { label: '30 天后', days: 30 },
  { label: '半年后', days: 180 },
  { label: '一年后', days: 365 },
];

type QuickTplId = 'free' | 'book' | 'three';

const QUICK_TEMPLATES: Array<{ id: QuickTplId; label: string; body: string; autoTag?: string }> = [
  { id: 'free', label: '随笔', body: '' },
  { id: 'book', label: '书摘', body: '「」\n\n—— 摘自《》\n\n此刻感想：', autoTag: '读书摘录' },
  { id: 'three', label: '三件小事', body: '1. \n2. \n3. ', autoTag: '今日小确幸' },
];

const QUICK_TEMPLATE_BODIES = QUICK_TEMPLATES.map((t) => t.body);

interface TagView {
  name: string;
  active: boolean;
  custom: boolean;
}

interface EditInstance {
  _draftTimer: number | null;
  _pendingDraft: NoteDraftCache | null;
  _saved: boolean;
}

function buildTagViews(selected: string[]): TagView[] {
  const views: TagView[] = PRESET_TAGS.map((name) => ({
    name,
    active: selected.indexOf(name) >= 0,
    custom: false,
  }));
  selected.forEach((name) => {
    if (PRESET_TAGS.indexOf(name) < 0) {
      views.push({ name, active: true, custom: true });
    }
  });
  return views;
}

Page({
  data: {
    id: '',
    replyToId: '',
    replyOriginDate: '',
    replyOriginExcerpt: '',
    prompt: '',
    content: '',
    images: [] as string[],
    mood: '' as Mood | '',
    weather: '' as Weather | '',
    tags: [] as string[],
    tagViews: buildTagViews([]),
    customTag: '',
    isCapsule: false,
    unlockDate: addDaysDate(30),
    activePresetDays: 30,
    minUnlockDate: addDaysDate(1),
    maxUnlockDate: addDaysDate(3650),
    capsulePresets: CAPSULE_PRESETS,
    moods: MOODS,
    weathers: WEATHERS,
    maxLen: CONFIG.maxContentLength,
    maxImages: CONFIG.maxImages,
    maxTags: MAX_TAGS,
    quickTpl: 'free' as QuickTplId,
    quickTemplates: QUICK_TEMPLATES,
    draftBanner: false,
    echoModal: null as {
      title: string;
      text: string;
      color: string;
      savedId: string;
      isCapsule: boolean;
      unlockAt: number;
      stampedTerm: string;
      calendarAdded: boolean;
    } | null,
    saving: false,
  },

  onLoad(query: Record<string, string | undefined>) {
    const self = this as unknown as EditInstance;
    self._draftTimer = null;
    self._pendingDraft = null;
    self._saved = false;

    // 1. 编辑已有小笺
    if (query.id) {
      const note = noteRepo.get(query.id);
      if (note) {
        wx.setNavigationBarTitle({ title: '修改小笺' });
        const tags = [...note.tags];
        this.setData({
          id: note.id,
          prompt: note.prompt || '',
          content: note.content,
          images: [...note.images],
          mood: note.mood || '',
          weather: note.weather || '',
          tags,
          tagViews: buildTagViews(tags),
        });
        return;
      }
    }

    // 2. 拆封回信模式（关联原信 parentId）
    if (query.replyTo) {
      const origin = noteRepo.get(query.replyTo);
      if (origin) {
        wx.setNavigationBarTitle({ title: '回信给过去的自己' });
        this.setData({
          replyToId: origin.id,
          replyOriginDate: formatDate(origin.createdAt),
          replyOriginExcerpt: excerpt(origin.content, 60) || '（一封图片慢递）',
        });
        return;
      }
    }

    // 3. 带参数的快捷入口（今日一问 / 日签摘抄 / 寄慢递）
    const patch: Record<string, unknown> = {};
    if (query.prompt) {
      try {
        patch.prompt = decodeURIComponent(query.prompt);
      } catch (_) {
        patch.prompt = query.prompt;
      }
    }
    if (query.content) {
      try {
        patch.content = decodeURIComponent(query.content);
      } catch (_) {
        patch.content = query.content;
      }
    }
    if (query.tag) {
      let t = query.tag;
      try {
        t = decodeURIComponent(query.tag);
      } catch (_) {
        /* use raw */
      }
      patch.tags = [t];
      patch.tagViews = buildTagViews([t]);
    }
    if (query.capsule === '1') {
      patch.isCapsule = true;
      wx.setNavigationBarTitle({ title: '云屿慢递' });
    }

    if (Object.keys(patch).length) {
      this.setData(patch);
      return;
    }

    // 4. 空白新建：若存在未写完的草稿，提示继续或丢弃
    const draft = loadDraft();
    if (draft) {
      self._pendingDraft = draft;
      this.setData({ draftBanner: true });
    }
  },

  onHide() {
    this.flushDraft();
  },

  onUnload() {
    this.flushDraft();
  },

  canPersistDraft(): boolean {
    const self = this as unknown as EditInstance;
    return !this.data.id && !this.data.replyToId && !self._saved && !this.data.draftBanner;
  },

  scheduleDraftSave() {
    if (!this.canPersistDraft()) return;
    const self = this as unknown as EditInstance;
    if (self._draftTimer) clearTimeout(self._draftTimer);
    self._draftTimer = setTimeout(() => {
      self._draftTimer = null;
      this.flushDraft();
    }, 800) as unknown as number;
  },

  flushDraft() {
    const self = this as unknown as EditInstance;
    if (self._draftTimer) {
      clearTimeout(self._draftTimer);
      self._draftTimer = null;
    }
    if (!this.canPersistDraft()) return;
    saveDraft({
      content: this.data.content,
      mood: this.data.mood,
      weather: this.data.weather,
      tags: this.data.tags,
      prompt: this.data.prompt,
      isCapsule: this.data.isCapsule,
      unlockDate: this.data.unlockDate,
      quickTpl: this.data.quickTpl,
    });
  },

  onRestoreDraft() {
    const self = this as unknown as EditInstance;
    const d = self._pendingDraft;
    self._pendingDraft = null;
    if (!d) {
      this.setData({ draftBanner: false });
      return;
    }
    if (d.isCapsule) {
      wx.setNavigationBarTitle({ title: '云屿慢递' });
    }
    const restoredDate = d.unlockDate || this.data.unlockDate;
    const preset = CAPSULE_PRESETS.find((p) => addDaysDate(p.days) === restoredDate);
    this.setData({
      draftBanner: false,
      content: d.content,
      mood: d.mood,
      weather: d.weather,
      tags: d.tags,
      tagViews: buildTagViews(d.tags),
      prompt: d.prompt,
      isCapsule: d.isCapsule,
      unlockDate: restoredDate,
      activePresetDays: preset ? preset.days : 0,
      quickTpl: d.quickTpl,
    });
  },

  onDiscardDraft() {
    const self = this as unknown as EditInstance;
    self._pendingDraft = null;
    clearDraft();
    this.setData({ draftBanner: false });
  },

  onContentInput(e: WechatMiniprogram.Input) {
    this.setData({ content: e.detail.value });
    this.scheduleDraftSave();
  },

  onClearPrompt() {
    this.setData({ prompt: '' });
    this.scheduleDraftSave();
  },

  onPickQuickTpl(e: WechatMiniprogram.BaseEvent) {
    const id = e.currentTarget.dataset.id as QuickTplId;
    if (!id || id === this.data.quickTpl) return;
    const tpl = QUICK_TEMPLATES.find((t) => t.id === id);
    if (!tpl) return;

    const apply = () => {
      let nextTags = [...this.data.tags];
      if (tpl.autoTag && nextTags.indexOf(tpl.autoTag) < 0 && nextTags.length < MAX_TAGS) {
        nextTags = [...nextTags, tpl.autoTag];
      }
      this.setData({
        quickTpl: id,
        content: tpl.body,
        tags: nextTags,
        tagViews: buildTagViews(nextTags),
      });
      this.scheduleDraftSave();
    };

    const trimmed = this.data.content.trim();
    const isDefaultBody =
      !trimmed || QUICK_TEMPLATE_BODIES.some((b) => b && b.trim() === trimmed);
    if (isDefaultBody) {
      apply();
      return;
    }

    wx.showModal({
      title: `切换为「${tpl.label}」？`,
      content: '当前已写下的正文将被模板内容替换。',
      confirmText: '替换',
      success: (res) => {
        if (res.confirm) apply();
      },
    });
  },

  onCloseEcho() {
    this.setData({ echoModal: null });
    wx.navigateBack({
      fail: () => wx.reLaunch({ url: '/pages/index/index' }),
    });
  },

  onEchoToStudio() {
    const m = this.data.echoModal;
    this.setData({ echoModal: null });
    if (m && m.savedId) {
      wx.redirectTo({ url: `/pages/studio/studio?id=${m.savedId}` });
    } else {
      wx.navigateBack({ fail: () => wx.reLaunch({ url: '/pages/index/index' }) });
    }
  },

  async onEchoAddCalendar() {
    const m = this.data.echoModal;
    if (!m || !m.unlockAt || m.calendarAdded) return;
    const ok = await addCapsuleToCalendar(m.unlockAt);
    if (ok) {
      this.setData({ 'echoModal.calendarAdded': true });
    }
  },

  noop() {},

  onChooseImage() {
    const remain = this.data.maxImages - this.data.images.length;
    if (remain <= 0) return;
    suppressNextHide();
    wx.chooseMedia({
      count: remain,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      sizeType: ['compressed'],
      success: (res) => {
        const added = res.tempFiles.map((f) => f.tempFilePath);
        this.setData({
          images: [...this.data.images, ...added].slice(0, this.data.maxImages),
        });
      },
      fail: (err) => {
        if (err.errMsg && err.errMsg.indexOf('cancel') >= 0) return;
        console.warn('[chooseMedia]', err);
      },
    });
  },

  onPreviewImage(e: WechatMiniprogram.BaseEvent) {
    const current = e.currentTarget.dataset.url as string;
    suppressNextHide();
    wx.previewImage({ current, urls: this.data.images });
  },

  onRemoveImage(e: WechatMiniprogram.BaseEvent) {
    const idx = Number(e.currentTarget.dataset.index);
    const images = this.data.images.filter((_, i) => i !== idx);
    this.setData({ images });
  },

  onPickMood(e: WechatMiniprogram.BaseEvent) {
    const key = e.currentTarget.dataset.key as Mood;
    this.setData({ mood: this.data.mood === key ? '' : key });
    this.scheduleDraftSave();
  },

  onPickWeather(e: WechatMiniprogram.BaseEvent) {
    const key = e.currentTarget.dataset.key as Weather;
    this.setData({ weather: this.data.weather === key ? '' : key });
    this.scheduleDraftSave();
  },

  onToggleTag(e: WechatMiniprogram.BaseEvent) {
    const tag = e.currentTarget.dataset.tag as string;
    const { tags } = this.data;
    if (tags.indexOf(tag) >= 0) {
      const next = tags.filter((t) => t !== tag);
      this.setData({ tags: next, tagViews: buildTagViews(next) });
      this.scheduleDraftSave();
      return;
    }
    if (tags.length >= MAX_TAGS) {
      wx.showToast({ title: `最多选 ${MAX_TAGS} 个标签`, icon: 'none' });
      return;
    }
    const next = [...tags, tag];
    this.setData({ tags: next, tagViews: buildTagViews(next) });
    this.scheduleDraftSave();
  },

  onCustomTagInput(e: WechatMiniprogram.Input) {
    this.setData({ customTag: e.detail.value });
  },

  onAddCustomTag() {
    const tag = this.data.customTag.trim().replace(/^#+/, '').slice(0, 10);
    if (!tag) return;
    if (this.data.tags.indexOf(tag) >= 0) {
      this.setData({ customTag: '' });
      return;
    }
    if (this.data.tags.length >= MAX_TAGS) {
      wx.showToast({ title: `最多选 ${MAX_TAGS} 个标签`, icon: 'none' });
      return;
    }
    const next = [...this.data.tags, tag];
    this.setData({
      tags: next,
      tagViews: buildTagViews(next),
      customTag: '',
    });
    this.scheduleDraftSave();
  },

  onToggleCapsule(e: WechatMiniprogram.SwitchChange) {
    const isCapsule = e.detail.value;
    this.setData({ isCapsule });
    wx.setNavigationBarTitle({ title: isCapsule ? '云屿慢递' : '写一笺' });
    this.scheduleDraftSave();
  },

  onPickCapsulePreset(e: WechatMiniprogram.BaseEvent) {
    const days = Number(e.currentTarget.dataset.days);
    this.setData({
      unlockDate: addDaysDate(days),
      activePresetDays: days,
    });
    this.scheduleDraftSave();
  },

  onUnlockDateChange(e: WechatMiniprogram.PickerChange) {
    this.setData({
      unlockDate: String(e.detail.value),
      activePresetDays: 0,
    });
    this.scheduleDraftSave();
  },

  async onSave() {
    if (this.data.saving) return;
    const content = this.data.content.trim();
    if (!content && !this.data.images.length) {
      wx.showToast({ title: '先写点什么，或配一张图吧', icon: 'none' });
      return;
    }

    const isCapsule = !this.data.id && !this.data.replyToId && this.data.isCapsule;
    const unlockAt = isCapsule ? parseDateStart(this.data.unlockDate) : undefined;
    if (isCapsule && (!unlockAt || unlockAt <= Date.now())) {
      wx.showToast({ title: '请选择今天之后的解锁日期', icon: 'none' });
      return;
    }

    this.setData({ saving: true });
    wx.showLoading({ title: isCapsule ? '正在火漆封存' : '正在收笺', mask: true });
    try {
      const textToCheck = [content, ...this.data.tags].join(' ').trim();
      const verdict = await checkText(textToCheck, 2500);
      if (verdict === 'risky') {
        wx.hideLoading();
        blockedMessage();
        return;
      }

      const saved = noteRepo.save({
        id: this.data.id || undefined,
        parentId: this.data.replyToId || undefined,
        content,
        images: this.data.images,
        mood: this.data.mood || undefined,
        weather: this.data.weather || undefined,
        tags: this.data.tags,
        prompt: this.data.prompt || undefined,
        kind: isCapsule ? 'capsule' : 'note',
        unlockAt,
      });

      const self = this as unknown as EditInstance;
      self._saved = true;
      if (self._draftTimer) {
        clearTimeout(self._draftTimer);
        self._draftTimer = null;
      }
      if (!this.data.id && !this.data.replyToId) {
        clearDraft();
      }

      const stamped = !this.data.id ? recordTodayStamp(saved.createdAt) : null;

      wx.hideLoading();
      if (isCapsule && unlockAt) {
        await requestCapsuleReminder(saved.id, unlockAt);
      }
      const echo = pickEcho(this.data.mood || undefined, isCapsule);
      this.setData({
        echoModal: {
          ...echo,
          savedId: saved.id,
          isCapsule,
          unlockAt: unlockAt || 0,
          stampedTerm: stamped && stamped.isNew ? stamped.termName : '',
          calendarAdded: false,
        },
      });
    } catch (e) {
      wx.hideLoading();
      const msg = e instanceof Error ? e.message : '保存失败，请重试';
      wx.showModal({ title: '未能保存', content: msg, showCancel: false });
    } finally {
      this.setData({ saving: false });
    }
  },
});
