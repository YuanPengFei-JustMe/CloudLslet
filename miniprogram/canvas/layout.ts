/**
 * 中文排版：逐字折行 + 标点避头尾 + 英文单词不拆分
 */

/** 不能出现在行首的标点（遇到时悬挂在上一行行尾） */
const NO_LINE_START = '，。、；：？！）」』》〉】〕…—,.;:?!)]}%·～~”’';
/** 不能出现在行尾的标点（遇到时移到下一行行首） */
const NO_LINE_END = '（「『《〈【〔“‘([{';

const WORD_CHAR = /[A-Za-z0-9'\-_.@#%&]/;

function tokenize(para: string): string[] {
  const tokens: string[] = [];
  let buf = '';
  Array.from(para).forEach((c) => {
    if (WORD_CHAR.test(c)) {
      buf += c;
    } else {
      if (buf) {
        tokens.push(buf);
        buf = '';
      }
      tokens.push(c);
    }
  });
  if (buf) tokens.push(buf);
  return tokens;
}

export type Measure = (s: string) => number;

export function createMeasure(measureText: (s: string) => number): Measure {
  const cache: Record<string, number> = {};
  return (s: string) => {
    let w = cache[s];
    if (w === undefined) {
      w = measureText(s);
      cache[s] = w;
    }
    return w;
  };
}

export function wrapText(text: string, maxWidth: number, measure: Measure): string[] {
  const lines: string[] = [];
  const paragraphs = (text || '').replace(/\r\n?/g, '\n').split('\n');

  paragraphs.forEach((para) => {
    if (!para.trim()) {
      lines.push('');
      return;
    }

    // 超长英文单词拆成单字符
    const tokens: string[] = [];
    tokenize(para).forEach((t) => {
      if (t.length > 1 && measure(t) > maxWidth) tokens.push(...Array.from(t));
      else tokens.push(t);
    });

    let line = '';
    let width = 0;

    tokens.forEach((tok) => {
      const tw = measure(tok);
      if (line === '' || width + tw <= maxWidth) {
        line += tok;
        width += tw;
        return;
      }

      // 行首禁则：标点悬挂在当前行
      if (NO_LINE_START.indexOf(tok) >= 0) {
        lines.push(line + tok);
        line = '';
        width = 0;
        return;
      }

      // 行尾禁则：把开括号类挪到下一行
      let carry = '';
      while (line.length > 1 && NO_LINE_END.indexOf(line[line.length - 1]) >= 0) {
        carry = line[line.length - 1] + carry;
        line = line.slice(0, -1);
      }
      lines.push(line.replace(/\s+$/, ''));
      line = (carry + tok).replace(/^\s+/, '');
      width = measure(line);
    });

    if (line) lines.push(line);
  });

  // 去掉首尾空行
  while (lines.length && !lines[0]) lines.shift();
  while (lines.length && !lines[lines.length - 1]) lines.pop();
  return lines;
}
