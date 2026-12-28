import { getSolarTerm } from '../utils/solarTerm';

export interface DailyQuote {
  text: string;
  author: string;
  source?: string;
  /** 可选：与某个节气对应，节气当日优先展示 */
  term?: string;
}

const CACHE_KEY = 'yx:cache:quotes:v1';
const CACHE_TTL = 24 * 60 * 60 * 1000;

/**
 * 公版古诗词与古文精选（作者均已逝世远超 50 年，无版权风险）
 * 如在 CloudBase 创建了 quotes 集合，会自动同步覆盖；断网或未建表时使用此内置库。
 */
const BUILTIN_QUOTES: DailyQuote[] = [
  { text: '行到水穷处，坐看云起时。', author: '王维', source: '终南别业' },
  { text: '人间有味是清欢。', author: '苏轼', source: '浣溪沙' },
  { text: '醉后不知天在水，满船清梦压星河。', author: '唐温如', source: '题龙阳县青草湖' },
  { text: '晚来天欲雪，能饮一杯无。', author: '白居易', source: '问刘十九', term: '小雪' },
  { text: '疏影横斜水清浅，暗香浮动月黄昏。', author: '林逋', source: '山园小梅', term: '大雪' },
  { text: '天时人事日相催，冬至阳生春又来。', author: '杜甫', source: '小至', term: '冬至' },
  { text: '小山重叠金明灭，鬓云欲度香腮雪。', author: '温庭筠', source: '菩萨蛮' },
  { text: '春风又绿江南岸，明月何时照我还。', author: '王安石', source: '泊船瓜洲', term: '立春' },
  { text: '随风潜入夜，润物细无声。', author: '杜甫', source: '春夜喜雨', term: '雨水' },
  { text: '竹外桃花三两枝，春江水暖鸭先知。', author: '苏轼', source: '惠崇春江晚景', term: '春分' },
  { text: '梨花风起正清明，游子寻春半出城。', author: '吴惟信', source: '苏堤清明即事', term: '清明' },
  { text: '绿树阴浓夏日长，楼台倒影入池塘。', author: '高骈', source: '山亭夏日', term: '立夏' },
  { text: '小荷才露尖尖角，早有蜻蜓立上头。', author: '杨万里', source: '小池', term: '小满' },
  { text: '接天莲叶无穷碧，映日荷花别样红。', author: '杨万里', source: '晓出净慈寺送林子方', term: '夏至' },
  { text: '银烛秋光冷画屏，轻罗小扇扑流萤。', author: '杜牧', source: '秋夕', term: '立秋' },
  { text: '露从今夜白，月是故乡明。', author: '杜甫', source: '月夜忆舍弟', term: '白露' },
  { text: '空山新雨后，天气晚来秋。', author: '王维', source: '山居秋暝', term: '秋分' },
  { text: '停车坐爱枫林晚，霜叶红于二月花。', author: '杜牧', source: '山行', term: '霜降' },
  { text: '且将新火试新茶，诗酒趁年华。', author: '苏轼', source: '望江南' },
  { text: '偷得浮生半日闲。', author: '李涉', source: '题鹤林寺僧舍' },
  { text: '山中何所有，岭上多白云。', author: '陶弘景', source: '诏问山中何所有赋诗以答' },
  { text: '清风徐来，水波不兴。', author: '苏轼', source: '赤壁赋' },
  { text: '长风破浪会有时，直挂云帆济沧海。', author: '李白', source: '行路难' },
  { text: '采菊东篱下，悠然见南山。', author: '陶渊明', source: '饮酒' },
  { text: '山光悦鸟性，潭影空人心。', author: '常建', source: '题破山寺后禅院' },
  { text: '松风吹解带，山月照弹琴。', author: '王维', source: '酬张少府' },
  { text: '若无闲事挂心头，便是人间好时节。', author: '无门慧开', source: '颂平常心是道' },
  { text: '一蓑烟雨任平生。', author: '苏轼', source: '定风波' },
  { text: '心远地自偏。', author: '陶渊明', source: '饮酒' },
  { text: '风定落花深，帘外拥红堆雪。', author: '李清照', source: '好事近' },
  { text: '月出惊山鸟，时鸣春涧中。', author: '王维', source: '鸟鸣涧' },
  { text: '明月松间照，清泉石上流。', author: '王维', source: '山居秋暝' },
  { text: '星垂平野阔，月涌大江流。', author: '杜甫', source: '旅夜书怀' },
  { text: '江流天地外，山色有无中。', author: '王维', source: '汉江临眺' },
  { text: '小舟从此逝，江海寄余生。', author: '苏轼', source: '临江仙' },
  { text: '休对故人思故国，且将新火试新茶。', author: '苏轼', source: '望江南' },
];

interface CachedList {
  at: number;
  items: DailyQuote[];
}

function readPool(): DailyQuote[] {
  try {
    const cached = wx.getStorageSync(CACHE_KEY) as CachedList | undefined;
    if (cached && Array.isArray(cached.items) && cached.items.length) {
      return cached.items;
    }
  } catch (_) {
    /* ignore */
  }
  return BUILTIN_QUOTES;
}

export function quoteOfDay(date = new Date()): DailyQuote {
  const pool = readPool();
  const term = getSolarTerm(date);
  if (term.isToday) {
    const matched = pool.find((q) => q.term === term.name);
    if (matched) return matched;
  }
  const start = new Date(date.getFullYear(), 0, 0).getTime();
  const dayOfYear = Math.floor((date.getTime() - start) / 86400000);
  return pool[(dayOfYear + date.getFullYear() * 7) % pool.length];
}

export function quoteAttribution(q: DailyQuote): string {
  return q.source ? `${q.author}《${q.source}》` : q.author;
}

/** 异步从 CloudBase `quotes` 集合同步日签（24 小时缓存，失败静默降级） */
export async function syncCloudQuotes(): Promise<boolean> {
  if (!wx.cloud) return false;
  try {
    const cached = wx.getStorageSync(CACHE_KEY) as CachedList | undefined;
    if (cached && Date.now() - cached.at < CACHE_TTL && cached.items.length) {
      return false;
    }
    const db = wx.cloud.database();
    const res = await db.collection('quotes').limit(100).get();
    const raw = (res.data || []) as Array<Partial<DailyQuote>>;
    const items: DailyQuote[] = raw
      .filter((r) => typeof r.text === 'string' && r.text.trim() && typeof r.author === 'string')
      .map((r) => ({
        text: r.text!.trim(),
        author: r.author!.trim(),
        source: typeof r.source === 'string' ? r.source.trim() : undefined,
        term: typeof r.term === 'string' ? r.term.trim() : undefined,
      }));
    if (items.length) {
      wx.setStorageSync(CACHE_KEY, { at: Date.now(), items });
      return true;
    }
  } catch (_) {
    /* 未建表或离线时静默降级至内置公版诗词库 */
  }
  return false;
}
