export type Mood = 'calm' | 'happy' | 'warm' | 'low' | 'tired' | 'anxious';
export type Weather = 'sunny' | 'cloudy' | 'rain' | 'snow' | 'wind';
export type CapsuleState = 'none' | 'sealed' | 'ready' | 'opened';

export interface Note {
  id: string;
  content: string;
  /** 本地永久路径（wx.env.USER_DATA_PATH 下） */
  images: string[];
  mood?: Mood;
  weather?: Weather;
  tags: string[];
  /** 来自「今日一问」的引导问题 */
  prompt?: string;
  /** 拆封回信关联的原信 ID */
  parentId?: string;
  kind: 'note' | 'capsule';
  /** 胶囊解锁时间戳（解锁日 00:00:00） */
  unlockAt?: number;
  /** 胶囊实际拆封时间戳 */
  openedAt?: number;
  createdAt: number;
  updatedAt: number;
}

export type NoteDraft = Pick<Note, 'content' | 'images' | 'mood' | 'weather' | 'tags' | 'prompt'> & {
  id?: string;
  parentId?: string;
  kind?: 'note' | 'capsule';
  unlockAt?: number;
};

export interface NoteStats {
  count: number;
  chars: number;
  days: number;
}
