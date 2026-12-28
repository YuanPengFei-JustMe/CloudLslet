/**
 * 今日一问：温和的写作引导
 * 支持从 CloudBase `prompts` 集合按日缓存同步；离线或未建表时使用内置静态题库。
 */
const CACHE_KEY = 'yx:cache:prompts:v1';
const CACHE_TTL = 24 * 60 * 60 * 1000;

const BUILTIN_PROMPTS: string[] = [
  '今天让你慢下来的一件小事是什么？',
  '此刻窗外是什么样子的？',
  '最近一次笑出声，是因为什么？',
  '如果给今天起个名字，你会叫它什么？',
  '有没有一句话，最近总在心里打转？',
  '今天吃到的最好吃的一样东西是？',
  '想对一年前的自己说一句什么？',
  '最近读到、听到的一句好话是？',
  '今天有没有被谁温柔地对待？',
  '你最近在期待什么？',
  '描述一种此刻能闻到的气味。',
  '如果明天放假一天，你想怎么过？',
  '最近有什么事，让你觉得自己长大了一点？',
  '写下三件今天值得感谢的小事。',
  '你心里的那座小岛上，有什么？',
  '今天的天空是什么颜色？',
  '最近一次感到安心，是在什么时候？',
  '有什么想做却一直没开始的事？',
  '今天有没有一个瞬间，想把它留住？',
  '如果把今天的心情画成一幅画，会是什么样？',
  '最近反复听的一首歌是？它让你想起什么？',
  '今天放下了什么？',
  '写给十年后的自己一句话。',
  '最近让你心动的一个地方是哪里？',
  '今天的你，比昨天多了解了自己什么？',
  '有什么小习惯，让生活变得更好了一点？',
  '你最想念的一个人，此刻在做什么呢？',
  '今天最安静的时刻是在什么时候？',
  '如果可以给自己写一张便签，你会写什么？',
  '最近一次认真看月亮，是什么时候？',
];

interface CachedPrompts {
  at: number;
  items: string[];
}

function readPool(): string[] {
  try {
    const cached = wx.getStorageSync(CACHE_KEY) as CachedPrompts | undefined;
    if (cached && Array.isArray(cached.items) && cached.items.length) {
      return cached.items;
    }
  } catch (_) {
    /* ignore */
  }
  return BUILTIN_PROMPTS;
}

/** 同一天固定同一个问题，第二天自然更换 */
export function promptOfDay(date = new Date()): string {
  const pool = readPool();
  const start = new Date(date.getFullYear(), 0, 0).getTime();
  const dayOfYear = Math.floor((date.getTime() - start) / 86400000);
  return pool[(dayOfYear + date.getFullYear()) % pool.length];
}

export function randomPrompt(exclude?: string): string {
  const pool = readPool().filter((p) => p !== exclude);
  const src = pool.length ? pool : BUILTIN_PROMPTS;
  return src[Math.floor(Math.random() * src.length)];
}

/** 异步从 CloudBase `prompts` 集合同步题库（24 小时缓存，失败静默降级） */
export async function syncCloudPrompts(): Promise<boolean> {
  if (!wx.cloud) return false;
  try {
    const cached = wx.getStorageSync(CACHE_KEY) as CachedPrompts | undefined;
    if (cached && Date.now() - cached.at < CACHE_TTL && cached.items.length) {
      return false;
    }
    const db = wx.cloud.database();
    const res = await db.collection('prompts').limit(100).get();
    const raw = (res.data || []) as Array<{ text?: string }>;
    const items = raw
      .map((r) => (typeof r.text === 'string' ? r.text.trim() : ''))
      .filter(Boolean);
    if (items.length) {
      wx.setStorageSync(CACHE_KEY, { at: Date.now(), items });
      return true;
    }
  } catch (_) {
    /* 未建表或离线时静默降级 */
  }
  return false;
}
