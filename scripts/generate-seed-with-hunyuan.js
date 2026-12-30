/**
 * 离线批量起草「每日日签（公版古诗词）」与「今日一问」种子文件（供人工校审后导入 CloudBase）
 *
 * 使用方式（利用成长计划赠送的混元 Token，不硬编码任何密钥）：
 *   $env:CLOUDBASE_AI_BASE_URL="https://<你的环境ID>.api.tcloudbasegateway.com/v1/ai/hunyuan-exp/openapi/v1"
 *   $env:CLOUDBASE_AI_API_KEY="<你的 API Key>"
 *   $env:CLOUDBASE_AI_MODEL="hunyuan-turbos-latest"
 *   node scripts/generate-seed-with-hunyuan.js
 *
 * 输出：
 *   seed/draft_quotes.json   (NDJSON，供人工核对作者逝世满 50 年与出处后并入 seed/quotes.json)
 *   seed/draft_prompts.json  (NDJSON，供人工筛选去重后并入 seed/prompts.json)
 */
const fs = require('fs');
const path = require('path');

const BASE_URL = (process.env.CLOUDBASE_AI_BASE_URL || '').replace(/\/+$/, '');
const API_KEY = process.env.CLOUDBASE_AI_API_KEY || '';
const MODEL = process.env.CLOUDBASE_AI_MODEL || 'hunyuan-turbos-latest';

if (!BASE_URL || !API_KEY) {
  console.error('请先设置环境变量 CLOUDBASE_AI_BASE_URL 与 CLOUDBASE_AI_API_KEY');
  process.exit(1);
}

const PROMPT_THEMES = [
  '今日微小观察',
  '天气与季节感官',
  '自我关照与休息',
  '童年与旧物回忆',
  '读书音乐与灵感',
  '温柔关系与感恩',
  '慢生活与独处',
  '给未来的期待',
];

const TERMS = [
  '立春', '雨水', '惊蛰', '春分', '清明', '谷雨',
  '立夏', '小满', '芒种', '夏至', '小暑', '大暑',
  '立秋', '处暑', '白露', '秋分', '寒露', '霜降',
  '立冬', '小雪', '大雪', '冬至', '小寒', '大寒',
];

async function chatJson(prompt) {
  const res = await fetch(`${BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${API_KEY}`,
    },
    body: JSON.stringify({
      model: MODEL,
      temperature: 0.7,
      messages: [
        { role: 'system', content: '你是一位克制、严谨的中国古典诗词与生活方式编辑，只输出合法 JSON 数组，不要多余解释。' },
        { role: 'user', content: prompt },
      ],
    }),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: ${await res.text()}`);
  }
  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content || '';
  const cleaned = content.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  return JSON.parse(cleaned);
}

async function run() {
  const outDir = path.join(__dirname, '..', 'seed');
  const promptLines = [];

  for (const theme of PROMPT_THEMES) {
    console.log(`正在起草「今日一问」主题：${theme}...`);
    const arr = await chatJson(
      `围绕主题「${theme}」，起草 25 个温和、简短（≤22 字）、不涉及心理测评或说教的日常随笔引导问题。返回 JSON 字符串数组。`,
    );
    if (Array.isArray(arr)) {
      arr.forEach((text) => {
        if (typeof text === 'string' && text.trim()) {
          promptLines.push(JSON.stringify({ text: text.trim() }));
        }
      });
    }
  }
  fs.writeFileSync(path.join(outDir, 'draft_prompts.json'), promptLines.join('\n') + '\n', 'utf8');
  console.log(`已写入 seed/draft_prompts.json（${promptLines.length} 条，请人工校审）`);

  const quoteLines = [];
  for (let i = 0; i < TERMS.length; i += 4) {
    const group = TERMS.slice(i, i + 4);
    console.log(`正在起草节气公版诗词：${group.join('、')}...`);
    const arr = await chatJson(
      `请为节气【${group.join('、')}】各挑选 3 句唐宋及以前（严格公版、作者逝世远超 50 年）的经典名句，务必保证原文、作者、篇名准确。返回 JSON 对象数组，每项字段为 {"text","author","source","term"}。`,
    );
    if (Array.isArray(arr)) {
      arr.forEach((item) => {
        if (item && item.text && item.author) {
          quoteLines.push(
            JSON.stringify({
              text: String(item.text).trim(),
              author: String(item.author).trim(),
              source: item.source ? String(item.source).trim() : '',
              term: item.term ? String(item.term).trim() : '',
            }),
          );
        }
      });
    }
  }
  fs.writeFileSync(path.join(outDir, 'draft_quotes.json'), quoteLines.join('\n') + '\n', 'utf8');
  console.log(`已写入 seed/draft_quotes.json（${quoteLines.length} 条，请人工核对出处后导入）`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
