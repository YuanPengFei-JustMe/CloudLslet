import { getSolarTerm } from '../utils/solarTerm';

export interface DailyQuote {
  text: string;
  author: string;
  source?: string;
  /** 可选：与某个节气对应，节气当日优先展示 */
  term?: string;
}

const CACHE_KEY = 'yx:cache:quotes:v2';
const CACHE_TTL = 24 * 60 * 60 * 1000;
const PAGE_SIZE = 20;
const MAX_ITEMS = 400;

/**
 * 公版古诗词与古文精选（作者均已逝世远超 50 年，无版权风险，覆盖全部 24 节气）
 * 如在 CloudBase 创建了 quotes 集合，会自动分页同步覆盖；断网或未建表时使用此内置库。
 */
const BUILTIN_QUOTES: DailyQuote[] = [
  { text: '小寒连大吕，欢鹊垒新巢。', author: '元稹', source: '咏廿四气诗·小寒十二月节', term: '小寒' },
  { text: '大寒宜近火，无事莫开门。', author: '元稹', source: '咏廿四气诗·大寒十二月中', term: '大寒' },
  { text: '春风又绿江南岸，明月何时照我还。', author: '王安石', source: '泊船瓜洲', term: '立春' },
  { text: '随风潜入夜，润物细无声。', author: '杜甫', source: '春夜喜雨', term: '雨水' },
  { text: '微雨众卉新，一雷惊蛰始。', author: '韦应物', source: '观田家', term: '惊蛰' },
  { text: '竹外桃花三两枝，春江水暖鸭先知。', author: '苏轼', source: '惠崇春江晚景', term: '春分' },
  { text: '梨花风起正清明，游子寻春半出城。', author: '吴惟信', source: '苏堤清明即事', term: '清明' },
  { text: '春色满园关不住，一枝红杏出墙来。', author: '叶绍翁', source: '游园不值', term: '谷雨' },
  { text: '绿树阴浓夏日长，楼台倒影入池塘。', author: '高骈', source: '山亭夏日', term: '立夏' },
  { text: '小荷才露尖尖角，早有蜻蜓立上头。', author: '杨万里', source: '小池', term: '小满' },
  { text: '时雨及芒种，四野皆插秧。', author: '陆游', source: '时雨', term: '芒种' },
  { text: '接天莲叶无穷碧，映日荷花别样红。', author: '杨万里', source: '晓出净慈寺送林子方', term: '夏至' },
  { text: '倏忽温风至，因循小暑来。', author: '元稹', source: '咏廿四气诗·小暑六月节', term: '小暑' },
  { text: '桂轮开子夜，萤火照空时。', author: '元稹', source: '咏廿四气诗·大暑六月中', term: '大暑' },
  { text: '银烛秋光冷画屏，轻罗小扇扑流萤。', author: '杜牧', source: '秋夕', term: '立秋' },
  { text: '离离暑云散，袅袅凉风起。', author: '白居易', source: '早秋曲江感怀', term: '处暑' },
  { text: '露从今夜白，月是故乡明。', author: '杜甫', source: '月夜忆舍弟', term: '白露' },
  { text: '空山新雨后，天气晚来秋。', author: '王维', source: '山居秋暝', term: '秋分' },
  { text: '袅袅凉风动，凄凄寒露零。', author: '白居易', source: '池上', term: '寒露' },
  { text: '停车坐爱枫林晚，霜叶红于二月花。', author: '杜牧', source: '山行', term: '霜降' },
  { text: '冻笔新诗懒写，寒炉美酒时温。', author: '李白', source: '立冬', term: '立冬' },
  { text: '晚来天欲雪，能饮一杯无。', author: '白居易', source: '问刘十九', term: '小雪' },
  { text: '疏影横斜水清浅，暗香浮动月黄昏。', author: '林逋', source: '山园小梅', term: '大雪' },
  { text: '天时人事日相催，冬至阳生春又来。', author: '杜甫', source: '小至', term: '冬至' },
  { text: '行到水穷处，坐看云起时。', author: '王维', source: '终南别业' },
  { text: '人间有味是清欢。', author: '苏轼', source: '浣溪沙' },
  { text: '醉后不知天在水，满船清梦压星河。', author: '唐温如', source: '题龙阳县青草湖' },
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
  { text: '晚风庭院落梅初，淡云来往月疏疏。', author: '李清照', source: '浣溪沙' },
  { text: '海上生明月，天涯共此时。', author: '张九龄', source: '望月怀远' },
  { text: '独坐幽篁里，弹琴复长啸。', author: '王维', source: '竹里馆' },
  { text: '春有百花秋有月，夏有凉风冬有雪。', author: '无门慧开', source: '颂平常心是道' },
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

/** 异步从 CloudBase `quotes` 集合循环分页同步日签（解决单次上限 20 条，24 小时缓存） */
export async function syncCloudQuotes(): Promise<boolean> {
  if (!wx.cloud) return false;
  try {
    const cached = wx.getStorageSync(CACHE_KEY) as CachedList | undefined;
    if (cached && Date.now() - cached.at < CACHE_TTL && cached.items.length) {
      return false;
    }
    const db = wx.cloud.database();
    const all: Array<Partial<DailyQuote>> = [];
    let skip = 0;
    while (skip < MAX_ITEMS) {
      const res = await db.collection('quotes').skip(skip).limit(PAGE_SIZE).get();
      const batch = (res.data || []) as Array<Partial<DailyQuote>>;
      all.push(...batch);
      if (batch.length < PAGE_SIZE) break;
      skip += PAGE_SIZE;
    }
    const items: DailyQuote[] = all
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
